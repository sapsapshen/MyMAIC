import { NextRequest } from 'next/server';
import { getTTSProviderCapabilities } from '@/lib/server/tts-providers';
import { MINIMUM_TTS_GPU_REQUIRED_MESSAGE } from '@/lib/server/minimum-tts';
import { normalizeNarrationText } from '@/lib/server/tts-text';
import { checkRateLimit, createRequestId, getClientIp, jsonError, jsonSuccess, parseJsonBody } from '@/lib/server/api-utils';

interface TTSRequest {
  text?: string;
  language?: 'zh-CN' | 'en-US' | 'es-ES';
  rate?: number;
  volume?: number;
  providerId?: string;
  providerOptions?: {
    openaiApiKey?: string;
    openaiBaseUrl?: string;
    openaiModel?: string;
    openaiVoice?: string;
    timeoutMs?: number;
  };
}

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'tts', startMs } as const;
  const ip = getClientIp(request);
  const rate = checkRateLimit({ key: 'tts', identifier: ip, limit: 40, windowMs: 60_000 });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  try {
    const body = await parseJsonBody<TTSRequest>(request);

    if (!body?.text || body.text.trim().length === 0) {
      return jsonError(requestId, 'No text provided for TTS', 400, 'TTS_MISSING_TEXT', undefined, logContext);
    }

    const rate = Math.min(2, Math.max(0.5, body.rate ?? 1));
    const volume = Math.min(1, Math.max(0, body.volume ?? 1));
    const language = body.language === 'zh-CN' || body.language === 'en-US' || body.language === 'es-ES'
      ? body.language
      : 'zh-CN';
    const normalizedText = normalizeNarrationText(body.text, language);

    if (!normalizedText) {
      return jsonError(requestId, 'No valid text remained after TTS normalization', 400, 'TTS_INVALID_TEXT', undefined, logContext);
    }

    const runtimeOptions = {
      providerId: body.providerId,
      openaiApiKey: body.providerOptions?.openaiApiKey,
      openaiBaseUrl: body.providerOptions?.openaiBaseUrl,
      openaiModel: body.providerOptions?.openaiModel,
      openaiVoice: body.providerOptions?.openaiVoice,
      timeoutMs: body.providerOptions?.timeoutMs,
    };

    const capabilities = getTTSProviderCapabilities(runtimeOptions);
    if (capabilities.selectedProvider === 'minimum-local' && false) {
      return jsonError(requestId, MINIMUM_TTS_GPU_REQUIRED_MESSAGE, 412, 'TTS_GPU_REQUIRED', undefined, logContext);
    }

    const result = {
      normalizedText,
      language,
      rate,
      volume,
      provider: capabilities.selectedProvider,
      audioUrl: null,
    };

    return jsonSuccess(requestId, result, 200, {
      ...logContext,
      provider: result.provider,
    });
  } catch (error) {
    return jsonError(
      requestId,
      error instanceof Error ? error.message : 'Unknown TTS error',
      500,
      'TTS_ROUTE_UNKNOWN_ERROR',
      undefined,
      logContext,
    );
  }
}
