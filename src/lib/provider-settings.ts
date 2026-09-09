import type { ProviderSecrets, ProviderSettings, TtsStabilityPresetId } from '@/lib/types';

export const MINIMUM_LOCAL_TTS_PRESETS: Record<Exclude<TtsStabilityPresetId, 'custom'>, {
  id: Exclude<TtsStabilityPresetId, 'custom'>;
  seed: number;
  nfe: number;
  guidanceMethod: 'cfg' | 'apg';
  guidanceStrength: number;
  timeoutMs: number;
}> = {
  balanced: {
    id: 'balanced',
    seed: 1024,
    nfe: 6,
    guidanceMethod: 'apg',
    guidanceStrength: 4,
    timeoutMs: 360000,
  },
  stable: {
    id: 'stable',
    seed: 2048,
    nfe: 8,
    guidanceMethod: 'apg',
    guidanceStrength: 5,
    timeoutMs: 480000,
  },
  fast: {
    id: 'fast',
    seed: 512,
    nfe: 4,
    guidanceMethod: 'cfg',
    guidanceStrength: 3,
    timeoutMs: 240000,
  },
};

export const DEFAULT_PROVIDER_SETTINGS: ProviderSettings = {
  asr: {
    providerId: 'mock',
    openaiApiKey: '',
    openaiBaseUrl: 'https://api.openai.com/v1',
    openaiModel: 'whisper-1',
    timeoutMs: 30000,
  },
  tts: {
    providerId: 'edge-tts',
    openaiApiKey: '',
    openaiBaseUrl: 'https://api.openai.com/v1',
    openaiModel: 'gpt-4o-mini-tts',
    openaiVoice: 'alloy',
    timeoutMs: MINIMUM_LOCAL_TTS_PRESETS.balanced.timeoutMs,
    tuningPreset: 'balanced',
    device: 'auto',
    mirror: 'hf-mirror',
    nfe: MINIMUM_LOCAL_TTS_PRESETS.balanced.nfe,
    guidanceMethod: MINIMUM_LOCAL_TTS_PRESETS.balanced.guidanceMethod,
    guidanceStrength: MINIMUM_LOCAL_TTS_PRESETS.balanced.guidanceStrength,
    seed: MINIMUM_LOCAL_TTS_PRESETS.balanced.seed,
  },
  video: {
    generationProvider: 'local-ppt-slideshow',
    openaiApiKey: '',
    openaiBaseUrl: '',
    openaiModel: 'local-ppt-slideshow',
    timeoutMs: 60000,
  },
};

export const DEFAULT_PROVIDER_SECRETS: ProviderSecrets = {
  asr: { openaiApiKey: '' },
  tts: { openaiApiKey: '' },
  video: { openaiApiKey: '' },
};

function normalizeVideoModel(value: unknown) {
  const raw = String(value || '').trim();
  if (!raw) return DEFAULT_PROVIDER_SETTINGS.video.openaiModel;
  return raw;
}

function normalizeTimeout(value: unknown, fallback: number) {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function normalizeInteger(value: unknown, fallback: number, minimum = 1) {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isInteger(parsed) && parsed >= minimum ? parsed : fallback;
}

function normalizeGuidanceMethod(value: unknown): 'cfg' | 'apg' {
  return String(value || '').trim().toLowerCase() === 'cfg' ? 'cfg' : 'apg';
}

function normalizeTtsDevice(value: unknown): 'auto' | 'cuda' | 'cpu' {
  const normalized = String(value || '').trim().toLowerCase();
  if (normalized === 'cuda' || normalized === 'cpu') return normalized;
  return 'auto';
}

function normalizeTtsMirror(value: unknown): 'huggingface' | 'hf-mirror' {
  return String(value || '').trim().toLowerCase() === 'hf-mirror' ? 'hf-mirror' : 'huggingface';
}

function normalizeTtsPreset(value: unknown): TtsStabilityPresetId {
  const normalized = String(value || '').trim().toLowerCase();
  if (normalized === 'stable' || normalized === 'fast' || normalized === 'custom') return normalized;
  return 'balanced';
}

export function applyMinimumLocalTtsPreset(
  settings: ProviderSettings['tts'],
  presetId: Exclude<TtsStabilityPresetId, 'custom'>,
): ProviderSettings['tts'] {
  const preset = MINIMUM_LOCAL_TTS_PRESETS[presetId];
  return {
    ...settings,
    tuningPreset: presetId,
    seed: preset.seed,
    nfe: preset.nfe,
    guidanceMethod: preset.guidanceMethod,
    guidanceStrength: preset.guidanceStrength,
    timeoutMs: preset.timeoutMs,
  };
}

export function normalizeProviderSettings(input: unknown): ProviderSettings {
  const source = (input || {}) as Partial<ProviderSettings>;

  return {
    asr: {
      providerId: source.asr?.providerId === 'openai-whisper' ? 'openai-whisper' : 'mock',
      openaiApiKey: String(source.asr?.openaiApiKey || '').trim(),
      openaiBaseUrl: String(source.asr?.openaiBaseUrl || DEFAULT_PROVIDER_SETTINGS.asr.openaiBaseUrl).trim(),
      openaiModel: String(source.asr?.openaiModel || DEFAULT_PROVIDER_SETTINGS.asr.openaiModel).trim(),
      timeoutMs: normalizeTimeout(source.asr?.timeoutMs, DEFAULT_PROVIDER_SETTINGS.asr.timeoutMs),
    },
    tts: {
      providerId: 'edge-tts',
      openaiApiKey: String(source.tts?.openaiApiKey || '').trim(),
      openaiBaseUrl: String(source.tts?.openaiBaseUrl || DEFAULT_PROVIDER_SETTINGS.tts.openaiBaseUrl).trim(),
      openaiModel: String(source.tts?.openaiModel || DEFAULT_PROVIDER_SETTINGS.tts.openaiModel).trim(),
      openaiVoice: String(source.tts?.openaiVoice || DEFAULT_PROVIDER_SETTINGS.tts.openaiVoice).trim(),
      tuningPreset: normalizeTtsPreset(source.tts?.tuningPreset ?? DEFAULT_PROVIDER_SETTINGS.tts.tuningPreset),
      timeoutMs: normalizeTimeout(source.tts?.timeoutMs, DEFAULT_PROVIDER_SETTINGS.tts.timeoutMs),
      device: normalizeTtsDevice(source.tts?.device ?? DEFAULT_PROVIDER_SETTINGS.tts.device),
      mirror: normalizeTtsMirror(source.tts?.mirror ?? DEFAULT_PROVIDER_SETTINGS.tts.mirror),
      nfe: normalizeInteger(source.tts?.nfe, DEFAULT_PROVIDER_SETTINGS.tts.nfe),
      guidanceMethod: normalizeGuidanceMethod(source.tts?.guidanceMethod ?? DEFAULT_PROVIDER_SETTINGS.tts.guidanceMethod),
      guidanceStrength: normalizeTimeout(source.tts?.guidanceStrength, DEFAULT_PROVIDER_SETTINGS.tts.guidanceStrength),
      seed: normalizeInteger(source.tts?.seed, DEFAULT_PROVIDER_SETTINGS.tts.seed, 0),
    },
    video: {
      generationProvider: 'local-ppt-slideshow',
      openaiApiKey: String(source.video?.openaiApiKey || '').trim(),
      openaiBaseUrl: String(source.video?.openaiBaseUrl || DEFAULT_PROVIDER_SETTINGS.video.openaiBaseUrl).trim(),
      openaiModel: normalizeVideoModel(source.video?.openaiModel),
      timeoutMs: normalizeTimeout(source.video?.timeoutMs, DEFAULT_PROVIDER_SETTINGS.video.timeoutMs),
    },
  };
}

export function normalizeProviderSecrets(input: unknown): ProviderSecrets {
  const source = (input || {}) as Partial<ProviderSecrets>;

  return {
    asr: {
      openaiApiKey: String(source.asr?.openaiApiKey || '').trim(),
    },
    tts: {
      openaiApiKey: String(source.tts?.openaiApiKey || '').trim(),
    },
    video: {
      openaiApiKey: String(source.video?.openaiApiKey || '').trim(),
    },
  };
}

export function stripProviderSecrets(settings: ProviderSettings): ProviderSettings {
  return {
    ...settings,
    asr: { ...settings.asr, openaiApiKey: '' },
    tts: { ...settings.tts, openaiApiKey: '' },
    video: { ...settings.video, openaiApiKey: '' },
  };
}

export function extractProviderSecrets(settings: ProviderSettings): ProviderSecrets {
  return {
    asr: {
      openaiApiKey: settings.asr.openaiApiKey.trim(),
    },
    tts: {
      openaiApiKey: settings.tts.openaiApiKey.trim(),
    },
    video: {
      openaiApiKey: settings.video.openaiApiKey.trim(),
    },
  };
}

export function applyProviderSecrets(
  settings: ProviderSettings,
  secrets: ProviderSecrets,
): ProviderSettings {
  return {
    ...settings,
    asr: {
      ...settings.asr,
      openaiApiKey: secrets.asr.openaiApiKey,
    },
    tts: {
      ...settings.tts,
      openaiApiKey: secrets.tts.openaiApiKey,
    },
    video: {
      ...settings.video,
      openaiApiKey: secrets.video.openaiApiKey,
    },
  };
}

export function buildMinimumLocalTtsRuntimeSettings(settings: ProviderSettings['tts']) {
  return {
    providerId: settings.providerId,
    timeoutMs: settings.timeoutMs,
    device: settings.device,
    mirror: settings.mirror,
    nfe: settings.nfe,
    guidanceMethod: settings.guidanceMethod,
    guidanceStrength: settings.guidanceStrength,
    seed: settings.seed,
  };
}

export function buildVideoGenerationRuntimeSettings(settings: ProviderSettings) {
  return {
    generationProvider: settings.video.generationProvider,
    openaiApiKey: settings.video.openaiApiKey,
    openaiBaseUrl: settings.video.openaiBaseUrl,
    openaiModel: settings.video.openaiModel,
    ttsProviderId: settings.tts.providerId,
    ttsTimeoutMs: settings.tts.timeoutMs,
    ttsDevice: settings.tts.device,
    ttsMirror: settings.tts.mirror,
    ttsNfe: settings.tts.nfe,
    ttsGuidanceMethod: settings.tts.guidanceMethod,
    ttsGuidanceStrength: settings.tts.guidanceStrength,
    ttsSeed: settings.tts.seed,
  };
}
