export interface TranscriptionResult {
  transcript: string;
  provider: string;
  language: 'zh-CN' | 'en-US' | 'es-ES';
}

export type ASRProviderId = 'mock' | 'openai-whisper';

export class ASRProviderError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 500, code = 'ASR_PROVIDER_ERROR') {
    super(message);
    this.name = 'ASRProviderError';
    this.status = status;
    this.code = code;
  }
}

interface ProviderInput {
  audio?: Buffer;
  fallbackText?: string;
  language: 'zh-CN' | 'en-US' | 'es-ES';
  mimeType?: string;
}

interface OpenAIWhisperConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  timeoutMs: number;
}

export interface ASRProviderRuntimeOptions {
  providerId?: string;
  openaiApiKey?: string;
  openaiBaseUrl?: string;
  openaiModel?: string;
  timeoutMs?: number;
}

function getWhisperConfigFromRuntime(options?: ASRProviderRuntimeOptions): OpenAIWhisperConfig {
  const apiKey =
    options?.openaiApiKey || process.env.OPENAI_API_KEY || process.env.ASR_OPENAI_API_KEY || '';
  const baseUrl =
    options?.openaiBaseUrl ||
    process.env.OPENAI_BASE_URL ||
    process.env.ASR_OPENAI_BASE_URL ||
    'https://api.openai.com/v1';
  const model = options?.openaiModel || process.env.ASR_OPENAI_MODEL || 'whisper-1';
  const timeoutMs = Number(options?.timeoutMs || process.env.ASR_TIMEOUT_MS || '30000');

  return {
    apiKey,
    baseUrl,
    model,
    timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 30000,
  };
}

function resolveProviderId(requested?: string, runtimeFallback?: string): ASRProviderId {
  const explicit = (requested || runtimeFallback || '').trim().toLowerCase();
  if (explicit) {
    return explicit === 'openai-whisper' || explicit === 'openai' || explicit === 'whisper'
      ? 'openai-whisper'
      : 'mock';
  }

  const configured = (process.env.ASR_PROVIDER || '').trim().toLowerCase();
  if (configured === 'mock') return 'mock';

  return process.env.OPENAI_API_KEY || process.env.ASR_OPENAI_API_KEY
    ? 'openai-whisper'
    : 'mock';
}

export async function transcribeWithMockProvider(
  input: ProviderInput,
): Promise<TranscriptionResult> {
  if (input.fallbackText && input.fallbackText.trim().length > 0) {
    return {
      transcript: input.fallbackText.trim(),
      provider: 'mock-transcription-text',
      language: input.language,
    };
  }

  if (!input.audio || input.audio.byteLength === 0) {
    throw new ASRProviderError('No audio payload found for transcription.', 400, 'ASR_EMPTY_AUDIO');
  }

  throw new ASRProviderError(
    'Server-side ASR is not configured. Set OPENAI_API_KEY (Whisper) or send a client transcript.',
    412,
    'ASR_NOT_CONFIGURED',
  );
}

async function transcribeWithOpenAIWhisper(
  input: ProviderInput,
  config: OpenAIWhisperConfig,
): Promise<TranscriptionResult> {
  if (!input.audio || input.audio.byteLength === 0) {
    throw new ASRProviderError('No audio payload found for transcription.', 400, 'ASR_EMPTY_AUDIO');
  }

  if (!config.apiKey) {
    throw new ASRProviderError(
      'OpenAI API key is missing for whisper transcription.',
      500,
      'ASR_MISSING_API_KEY',
    );
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), config.timeoutMs);

  try {
    const form = new FormData();
    form.append(
      'file',
      new Blob([new Uint8Array(input.audio)], { type: input.mimeType || 'audio/webm' }),
      'audio.webm',
    );
    form.append('model', config.model);
    form.append('response_format', 'json');
    form.append('language', input.language === 'zh-CN' ? 'zh' : input.language === 'es-ES' ? 'es' : 'en');

    const response = await fetch(`${config.baseUrl.replace(/\/$/, '')}/audio/transcriptions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: form,
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => 'Unknown ASR provider error');
      throw new ASRProviderError(
        `OpenAI whisper request failed (${response.status}): ${errorText}`,
        502,
        'ASR_PROVIDER_HTTP_ERROR',
      );
    }

    const payload = (await response.json()) as { text?: string };
    const transcript = payload.text?.trim();

    if (!transcript) {
      throw new ASRProviderError('ASR provider returned empty transcript.', 502, 'ASR_EMPTY_TRANSCRIPT');
    }

    return {
      transcript,
      provider: `openai-whisper:${config.model}`,
      language: input.language,
    };
  } catch (error) {
    if (error instanceof ASRProviderError) {
      throw error;
    }

    if ((error as Error).name === 'AbortError') {
      throw new ASRProviderError('ASR provider request timed out.', 504, 'ASR_TIMEOUT');
    }

    throw new ASRProviderError(
      error instanceof Error ? error.message : 'Unexpected ASR provider failure.',
      500,
      'ASR_UNKNOWN_ERROR',
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function transcribeAudio(params: {
  providerId?: string;
  audio?: Buffer;
  fallbackText?: string;
  language: 'zh-CN' | 'en-US' | 'es-ES';
  mimeType?: string;
  runtimeOptions?: ASRProviderRuntimeOptions;
}): Promise<TranscriptionResult> {
  const providerId = resolveProviderId(params.providerId, params.runtimeOptions?.providerId);
  const input: ProviderInput = {
    audio: params.audio,
    fallbackText: params.fallbackText,
    language: params.language,
    mimeType: params.mimeType,
  };

  if (providerId === 'openai-whisper') {
    const config = getWhisperConfigFromRuntime(params.runtimeOptions);
    return transcribeWithOpenAIWhisper(input, config);
  }

  return transcribeWithMockProvider(input);
}

export function getASRProviderCapabilities(runtimeOptions?: ASRProviderRuntimeOptions) {
  const configuredProvider = resolveProviderId(undefined, runtimeOptions?.providerId);
  const whisperConfig = getWhisperConfigFromRuntime(runtimeOptions);

  return {
    selectedProvider: configuredProvider,
    providers: {
      mock: {
        enabled: true,
      },
      'openai-whisper': {
        enabled: Boolean(whisperConfig.apiKey),
        model: whisperConfig.model,
        baseUrl: whisperConfig.baseUrl,
      },
    },
  };
}
