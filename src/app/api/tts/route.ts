import { NextRequest } from 'next/server';
import { getTTSProviderCapabilities } from '@/lib/server/tts-providers';
import { normalizeNarrationText } from '@/lib/server/tts-text';
import { checkRateLimit, createRequestId, getClientIp, jsonError, jsonSuccess, parseJsonBody } from '@/lib/server/api-utils';
import { getRequestSession } from '@/lib/server/auth/session';

interface TTSRequest {
  text?: string;
  language?: 'zh-CN' | 'en-US' | 'es-ES';
  rate?: number;
  volume?: number;
  providerId?: string;
  providerOptions?: {
    timeoutMs?: number;
  };
}

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'tts', startMs } as const;

  // Authentication required
  const session = await getRequestSession(request);
  if (!session) {
    return jsonError(requestId, 'Authentication required', 401, 'AUTH_REQUIRED', undefined, logContext);
  }

  const ip = getClientIp(request);
  const rate = checkRateLimit({ key: 'tts', identifier: `${session.uid}:${ip}`, limit: 40, windowMs: 60_000 });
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

    const rate_ = Math.min(2, Math.max(0.5, body.rate ?? 1));
    const volume = Math.min(1, Math.max(0, body.volume ?? 1));
    const language = body.language === 'zh-CN' || body.language === 'en-US' || body.language === 'es-ES'
      ? body.language
      : 'zh-CN';
    const normalizedText = normalizeNarrationText(body.text, language);

    if (!normalizedText) {
      return jsonError(requestId, 'No valid text remained after TTS normalization', 400, 'TTS_INVALID_TEXT', undefined, logContext);
    }

    // Only use server-side provider config; never forward client-supplied API keys
    const runtimeOptions = {
      providerId: body.providerId,
      timeoutMs: body.providerOptions?.timeoutMs,
    };

    const capabilities = getTTSProviderCapabilities(runtimeOptions);

    const result = {
      normalizedText,
      language,
      rate: rate_,
      volume,
      provider: capabilities.selectedProvider,
      audioUrl: null,
    };

    return jsonSuccess(requestId, result, 200, {
      ...logContext,
      provider: result.provider,
    });
  } catch (error) {
    console.error(`[tts] ${requestId} error:`, error);
    return jsonError(
      requestId,
      'TTS processing failed',
      500,
      'TTS_ROUTE_UNKNOWN_ERROR',
      undefined,
      logContext,
    );
  }
}
