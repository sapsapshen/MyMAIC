import { getASRProviderCapabilities } from '@/lib/server/asr-providers';
import { getTTSProviderCapabilities } from '@/lib/server/tts-providers';
import { normalizeProviderSettings } from '@/lib/provider-settings';
import { createRequestId, jsonSuccess } from '@/lib/server/api-utils';
import { NextRequest } from 'next/server';
import type { ProviderSettings } from '@/lib/types';

function getCapabilities(providerSettings?: ProviderSettings) {
  const asrOptions = providerSettings
    ? {
        providerId: providerSettings.asr.providerId,
        openaiApiKey: providerSettings.asr.openaiApiKey,
        openaiBaseUrl: providerSettings.asr.openaiBaseUrl,
        openaiModel: providerSettings.asr.openaiModel,
        timeoutMs: providerSettings.asr.timeoutMs,
      }
    : undefined;

  const ttsOptions = providerSettings
    ? {
        providerId: providerSettings.tts.providerId,
        openaiApiKey: providerSettings.tts.openaiApiKey,
        openaiBaseUrl: providerSettings.tts.openaiBaseUrl,
        openaiModel: providerSettings.tts.openaiModel,
        openaiVoice: providerSettings.tts.openaiVoice,
        timeoutMs: providerSettings.tts.timeoutMs,
        device: providerSettings.tts.device,
        mirror: providerSettings.tts.mirror,
        nfe: providerSettings.tts.nfe,
        guidanceMethod: providerSettings.tts.guidanceMethod,
        guidanceStrength: providerSettings.tts.guidanceStrength,
        seed: providerSettings.tts.seed,
      }
    : undefined;

  const generationProvider = 'local-ppt-slideshow';
  const generationEnabled = true;

  return {
    asr: getASRProviderCapabilities(asrOptions),
    tts: getTTSProviderCapabilities(ttsOptions),
    video: {
      externalSearch: true,
      internalSearch: true,
      generation: generationEnabled,
      generationProvider,
    },
  };
}

export async function GET(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'health-get', startMs } as const;
  return jsonSuccess(requestId, {
    status: 'ok',
    capabilities: getCapabilities(),
  }, 200, logContext);
}

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'health-post', startMs } as const;
  const body = (await request.json().catch(() => ({}))) as { providerSettings?: unknown };
  const providerSettings = normalizeProviderSettings(body.providerSettings);

  return jsonSuccess(requestId, {
    status: 'ok',
    capabilities: getCapabilities(providerSettings),
  }, 200, logContext);
}
