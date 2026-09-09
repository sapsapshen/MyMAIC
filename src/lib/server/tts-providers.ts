import {
  type MinimumTTSRuntimeOptions,
} from '@/lib/server/minimum-tts';
import {
  getEdgeTTSRuntimeCapabilities,
  synthesizeEdgeSpeechBatchToFiles,
  synthesizeEdgeSpeechToFile,
  type EdgeTTSRuntimeOptions,
} from '@/lib/server/edge-tts';
import {
  getGTTSRuntimeCapabilities,
  synthesizeGTTSSpeechBatchToFiles,
  synthesizeGTTSSpeechToFile,
  type GTTSRuntimeOptions,
} from '@/lib/server/gtts';
import { promises as fs } from 'node:fs';
import path from 'node:path';

export type TTSProviderId = 'mock' | 'minimum-local' | 'edge-tts' | 'gtts';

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

export interface TTSProviderRuntimeOptions extends MinimumTTSRuntimeOptions, EdgeTTSRuntimeOptions, GTTSRuntimeOptions {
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
  if (value === 'minimum-local' || value === 'edge-tts' || value === 'mock' || value === 'gtts') {
    return value;
  }
  return 'edge-tts';
}

/**
 * Resolve the active TTS provider with fallback chain: edge-tts → gTTS.
 * If edge-tts is available, use it. Otherwise fall back to gTTS.
 * Only throws if NEITHER engine is available.
 */
function resolveActiveProviderId(options?: TTSProviderRuntimeOptions): TTSProviderId {
  const requestedProviderId = normalizeRequestedProviderId(options?.providerId);

  if (requestedProviderId === 'mock') {
    return 'mock';
  }

  const edgeRuntime = getEdgeTTSRuntimeCapabilities(options);
  const gttsRuntime = getGTTSRuntimeCapabilities(options);

  // If a specific provider is requested and available, use it
  if (requestedProviderId === 'gtts') {
    if (gttsRuntime.enabled) return 'gtts';
    // gTTS requested but unavailable — try edge-tts as reverse fallback
    if (edgeRuntime.enabled) return 'edge-tts';
    throw new TTSProviderError(
      'No TTS runtime available. Install edge-tts (pip install edge-tts) or gTTS (pip install gTTS).',
      412,
      'TTS_NO_RUNTIME_AVAILABLE',
    );
  }

  // Default chain: edge-tts → gTTS
  if (edgeRuntime.enabled) {
    return 'edge-tts';
  }

  if (gttsRuntime.enabled) {
    return 'gtts';
  }

  throw new TTSProviderError(
    `No TTS runtime available. edgeTtsCommand=${edgeRuntime.edgeTtsCommand} exists=${edgeRuntime.commandExists}, gttsCommand=${gttsRuntime.gttsCommand} exists=${gttsRuntime.commandExists}. Install: pip install edge-tts gTTS`,
    412,
    'TTS_NO_RUNTIME_AVAILABLE',
  );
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

async function synthesizeWithGTTSProvider(
  input: ProviderInput,
  options?: TTSProviderRuntimeOptions,
): Promise<TTSResult> {
  const workDir = path.join(process.cwd(), '.tmp', 'tts');
  const outputPath = path.join(workDir, `tts-gtts-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.wav`);

  try {
    await synthesizeGTTSSpeechToFile({
      text: input.text,
      outputPath,
      language: input.language,
      rate: input.rate,
      options,
    });

    return {
      normalizedText: input.text,
      language: input.language,
      rate: input.rate,
      volume: input.volume,
      provider: 'gtts',
      audioUrl: null,
    };
  } catch (error) {
    throw new TTSProviderError(
      error instanceof Error ? error.message : 'gTTS failed.',
      500,
      'TTS_GTTS_FAILED',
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
    try {
      return await synthesizeWithEdgeProvider(input, params.runtimeOptions);
    } catch (edgeError) {
      // Fallback to gTTS on edge-tts failure
      const gttsRuntime = getGTTSRuntimeCapabilities(params.runtimeOptions);
      if (gttsRuntime.enabled) {
        console.warn('[tts-providers] edge-tts failed, falling back to gTTS:', edgeError instanceof Error ? edgeError.message : edgeError);
        return synthesizeWithGTTSProvider(input, params.runtimeOptions);
      }
      throw edgeError;
    }
  }

  if (providerId === 'gtts') {
    return synthesizeWithGTTSProvider(input, params.runtimeOptions);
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
    try {
      await synthesizeEdgeSpeechToFile({
        text: params.text,
        outputPath: params.outputPath,
        language: params.language,
        rate: params.rate,
        volume: params.volume,
        options: params.runtimeOptions,
      });
      return providerId;
    } catch (edgeError) {
      // Fallback to gTTS on edge-tts failure
      const gttsRuntime = getGTTSRuntimeCapabilities(params.runtimeOptions);
      if (gttsRuntime.enabled) {
        console.warn('[tts-providers] edge-tts failed for file synthesis, falling back to gTTS:', edgeError instanceof Error ? edgeError.message : edgeError);
        await synthesizeGTTSSpeechToFile({
          text: params.text,
          outputPath: params.outputPath,
          language: params.language,
          rate: params.rate,
          options: params.runtimeOptions,
        });
        return 'gtts' as TTSProviderId;
      }
      throw edgeError;
    }
  }

  if (providerId === 'gtts') {
    await synthesizeGTTSSpeechToFile({
      text: params.text,
      outputPath: params.outputPath,
      language: params.language,
      rate: params.rate,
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
    try {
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
    } catch (edgeError) {
      // Fallback entire batch to gTTS
      const gttsRuntime = getGTTSRuntimeCapabilities(params.runtimeOptions);
      if (gttsRuntime.enabled) {
        console.warn('[tts-providers] edge-tts batch failed, falling back to gTTS:', edgeError instanceof Error ? edgeError.message : edgeError);
        await synthesizeGTTSSpeechBatchToFiles({
          items: params.items.map((item) => ({
            text: item.text,
            outputPath: item.outputPath,
            language: item.language,
            rate: item.rate,
          })),
          options: params.runtimeOptions,
          onProgress: params.onProgress,
        });
        return 'gtts' as TTSProviderId;
      }
      throw edgeError;
    }
  }

  if (providerId === 'gtts') {
    await synthesizeGTTSSpeechBatchToFiles({
      items: params.items.map((item) => ({
        text: item.text,
        outputPath: item.outputPath,
        language: item.language,
        rate: item.rate,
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
  const gttsRuntime = getGTTSRuntimeCapabilities(runtimeOptions);
  const selectedProvider = edgeRuntime.enabled ? 'edge-tts' : gttsRuntime.enabled ? 'gtts' : 'none';

  return {
    selectedProvider,
    gpu: {
      available: false,
      count: 0,
      names: [],
      reason: 'TTS uses Edge TTS / gTTS (cloud-based, no GPU required).',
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
      gtts: {
        enabled: gttsRuntime.enabled,
        gttsCommand: gttsRuntime.gttsCommand,
      },
    },
  };
}
