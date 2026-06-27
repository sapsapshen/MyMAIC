import {
  type MinimumTTSRuntimeOptions,
} from '@/lib/server/minimum-tts';
import {
  getEdgeTTSRuntimeCapabilities,
  synthesizeEdgeSpeechBatchToFiles,
  synthesizeEdgeSpeechToFile,
  type EdgeTTSRuntimeOptions,
} from '@/lib/server/edge-tts';
import { promises as fs } from 'node:fs';
import path from 'node:path';

export type TTSProviderId = 'mock' | 'minimum-local' | 'edge-tts';

export interface TTSResult {
  normalizedText: string;
  language: 'zh-CN' | 'en-US' | 'es-ES';
  rate: number;
  volume: number;
  provider: string;
  audioUrl: string | null;
}

export class TTSProviderError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 500, code = 'TTS_PROVIDER_ERROR') {
    super(message);
    this.name = 'TTSProviderError';
    this.status = status;
    this.code = code;
  }
}

interface ProviderInput {
  text: string;
  language: 'zh-CN' | 'en-US' | 'es-ES';
  rate: number;
  volume: number;
}

export interface TTSProviderRuntimeOptions extends MinimumTTSRuntimeOptions, EdgeTTSRuntimeOptions {
  providerId?: string;
  openaiApiKey?: string;
  openaiBaseUrl?: string;
  openaiModel?: string;
  openaiVoice?: string;
}

interface BatchItemInput {
  text: string;
  outputPath: string;
  language?: 'zh-CN' | 'en-US' | 'es-ES';
  rate?: number;
  volume?: number;
}

function normalizeRequestedProviderId(value?: string): TTSProviderId {
  return value === 'minimum-local' || value === 'edge-tts' || value === 'mock'
    ? value
    : 'edge-tts';
}

function resolveActiveProviderId(options?: TTSProviderRuntimeOptions): TTSProviderId {
  const requestedProviderId = normalizeRequestedProviderId(options?.providerId);
  const edgeRuntime = getEdgeTTSRuntimeCapabilities(options);

  if (requestedProviderId !== 'edge-tts') {
    if (requestedProviderId === 'mock') {
      return 'mock';
    }
    throw new TTSProviderError('TTS provider is locked to edge-tts.', 400, 'TTS_PROVIDER_LOCKED_TO_EDGE');
  }

  if (!edgeRuntime.enabled) {
    throw new TTSProviderError(
      `Edge TTS runtime is not ready. edgeTtsCommand=${edgeRuntime.edgeTtsCommand}, commandExists=${edgeRuntime.commandExists}`,
      412,
      'TTS_EDGE_RUNTIME_NOT_READY',
    );
  }

  return 'edge-tts';
}

async function synthesizeWithEdgeProvider(
  input: ProviderInput,
  options?: TTSProviderRuntimeOptions,
): Promise<TTSResult> {
  const workDir = path.join(process.cwd(), '.tmp', 'tts');
  const outputPath = path.join(workDir, `tts-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.mp3`);

  try {
    await synthesizeEdgeSpeechToFile({
      text: input.text,
      outputPath,
      language: input.language,
      rate: input.rate,
      volume: input.volume,
      options,
    });

    return {
      normalizedText: input.text,
      language: input.language,
      rate: input.rate,
      volume: input.volume,
      provider: 'edge-tts',
      audioUrl: null,
    };
  } catch (error) {
    throw new TTSProviderError(
      error instanceof Error ? error.message : 'Edge TTS failed.',
      500,
      'TTS_EDGE_FAILED',
    );
  } finally {
    await fs.unlink(outputPath).catch(() => undefined);
  }
}

export async function synthesizeSpeech(params: {
  providerId?: string;
  text: string;
  language: 'zh-CN' | 'en-US' | 'es-ES';
  rate: number;
  volume: number;
  runtimeOptions?: TTSProviderRuntimeOptions;
}): Promise<TTSResult> {
  const input: ProviderInput = {
    text: params.text,
    language: params.language,
    rate: params.rate,
    volume: params.volume,
  };

  const providerId = resolveActiveProviderId({
    ...params.runtimeOptions,
    providerId: params.providerId,
  });

  if (providerId === 'edge-tts') {
    return synthesizeWithEdgeProvider(input, params.runtimeOptions);
  }

  throw new TTSProviderError(`Unsupported TTS provider: ${providerId}`, 400, 'TTS_PROVIDER_UNSUPPORTED');
}

export async function synthesizeSpeechToFile(params: {
  providerId?: string;
  text: string;
  outputPath: string;
  language?: 'zh-CN' | 'en-US' | 'es-ES';
  rate?: number;
  volume?: number;
  runtimeOptions?: TTSProviderRuntimeOptions;
}) {
  const providerId = resolveActiveProviderId({
    ...params.runtimeOptions,
    providerId: params.providerId,
  });

  if (providerId === 'edge-tts') {
    await synthesizeEdgeSpeechToFile({
      text: params.text,
      outputPath: params.outputPath,
      language: params.language,
      rate: params.rate,
      volume: params.volume,
      options: params.runtimeOptions,
    });
    return providerId;
  }

  throw new TTSProviderError(`Unsupported TTS provider: ${providerId}`, 400, 'TTS_PROVIDER_UNSUPPORTED');
}

export async function synthesizeSpeechBatchToFiles(params: {
  providerId?: string;
  items: BatchItemInput[];
  runtimeOptions?: TTSProviderRuntimeOptions;
  onProgress?: (progress: { completed: number; total: number; outputPath: string }) => void | Promise<void>;
}) {
  const providerId = resolveActiveProviderId({
    ...params.runtimeOptions,
    providerId: params.providerId,
  });

  if (providerId === 'edge-tts') {
    await synthesizeEdgeSpeechBatchToFiles({
      items: params.items.map((item) => ({
        text: item.text,
        outputPath: item.outputPath,
        language: item.language,
        rate: item.rate,
        volume: item.volume,
      })),
      options: params.runtimeOptions,
      onProgress: params.onProgress,
    });
    return providerId;
  }

  throw new TTSProviderError(`Unsupported TTS provider: ${providerId}`, 400, 'TTS_PROVIDER_UNSUPPORTED');
}

export function getTTSProviderCapabilities(runtimeOptions?: TTSProviderRuntimeOptions) {
  const edgeRuntime = getEdgeTTSRuntimeCapabilities(runtimeOptions);
  const selectedProvider = edgeRuntime.enabled ? 'edge-tts' : 'mock';

  return {
    selectedProvider,
    gpu: {
      available: false,
      count: 0,
      names: [],
      reason: 'TTS uses Edge TTS (cloud-based, no GPU required).',
    },
    providers: {
      mock: {
        enabled: false,
      },
      'minimum-local': {
        enabled: false,
        pythonCommand: '',
        cliPath: '',
        modelDir: '',
        effectiveDevice: 'cpu',
      },
      'edge-tts': {
        enabled: edgeRuntime.enabled,
        edgeTtsCommand: edgeRuntime.edgeTtsCommand,
        voiceZh: edgeRuntime.voiceZh,
        voiceEn: edgeRuntime.voiceEn,
        voiceEs: edgeRuntime.voiceEs,
      },
    },
  };
}
