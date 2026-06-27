import { NextRequest } from 'next/server';
import { ASRProviderError, transcribeAudio } from '@/lib/server/asr-providers';
import { checkRateLimit, createRequestId, getClientIp, jsonError, jsonSuccess, parseJsonBody } from '@/lib/server/api-utils';

interface TranscriptionRequest {
  fallbackText?: string;
  language?: 'zh-CN' | 'en-US' | 'es-ES';
  providerId?: string;
  providerOptions?: {
    openaiApiKey?: string;
    openaiBaseUrl?: string;
    openaiModel?: string;
    timeoutMs?: number;
  };
}

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'transcription', startMs } as const;
  const ip = getClientIp(request);
  const rate = checkRateLimit({ key: 'transcription', identifier: ip, limit: 20, windowMs: 60_000 });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  try {
    const contentType = request.headers.get('content-type') || '';

    if (contentType.includes('multipart/form-data')) {
      const form = await request.formData();
      const audio = form.get('audio');
      const languageRaw = form.get('language');
      const providerRaw = form.get('providerId');
      const language = languageRaw === 'zh-CN' || languageRaw === 'en-US' || languageRaw === 'es-ES'
        ? languageRaw
        : 'zh-CN';
      const providerId = typeof providerRaw === 'string' ? providerRaw : undefined;
      const openaiApiKeyRaw = form.get('openaiApiKey');
      const openaiBaseUrlRaw = form.get('openaiBaseUrl');
      const openaiModelRaw = form.get('openaiModel');
      const timeoutMsRaw = form.get('timeoutMs');

      if (!(audio instanceof File)) {
        return jsonError(requestId, 'No audio file provided', 400, 'ASR_MISSING_AUDIO_FILE', undefined, logContext);
      }

      const buffer = Buffer.from(await audio.arrayBuffer());
      const result = await transcribeAudio({
        providerId,
        audio: buffer,
        language,
        mimeType: audio.type,
        runtimeOptions: {
          providerId,
          openaiApiKey: typeof openaiApiKeyRaw === 'string' ? openaiApiKeyRaw : undefined,
          openaiBaseUrl: typeof openaiBaseUrlRaw === 'string' ? openaiBaseUrlRaw : undefined,
          openaiModel: typeof openaiModelRaw === 'string' ? openaiModelRaw : undefined,
          timeoutMs:
            typeof timeoutMsRaw === 'string' && timeoutMsRaw.trim().length > 0
              ? Number(timeoutMsRaw)
              : undefined,
        },
      });

      return jsonSuccess(requestId, result, 200, {
        ...logContext,
        provider: result.provider,
      });
    }

    const body = await parseJsonBody<TranscriptionRequest>(request);
    const language = body?.language === 'zh-CN' || body?.language === 'en-US' || body?.language === 'es-ES'
      ? body.language
      : 'zh-CN';

    if (!body?.fallbackText || body.fallbackText.trim().length === 0) {
      return jsonError(
        requestId,
        'No audio or fallback transcription text provided',
        400,
        'ASR_MISSING_TEXT_FALLBACK',
        undefined,
        logContext,
      );
    }

    const result = await transcribeAudio({
      providerId: body.providerId,
      fallbackText: body.fallbackText,
      language,
      runtimeOptions: {
        providerId: body.providerId,
        openaiApiKey: body.providerOptions?.openaiApiKey,
        openaiBaseUrl: body.providerOptions?.openaiBaseUrl,
        openaiModel: body.providerOptions?.openaiModel,
        timeoutMs: body.providerOptions?.timeoutMs,
      },
    });

    return jsonSuccess(requestId, result, 200, {
      ...logContext,
      provider: result.provider,
    });
  } catch (error) {
    if (error instanceof ASRProviderError) {
      return jsonError(requestId, error.message, error.status, error.code, undefined, logContext);
    }

    return jsonError(
      requestId,
      error instanceof Error ? error.message : 'Unknown transcription error',
      500,
      'ASR_ROUTE_UNKNOWN_ERROR',
      undefined,
      logContext,
    );
  }
}
