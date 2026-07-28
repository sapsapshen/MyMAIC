import { NextRequest } from 'next/server';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { normalizeNarrationText } from '@/lib/server/tts-text';
import { synthesizeSpeechToFile, TTSProviderError } from '@/lib/server/tts-providers';
import { checkRateLimit, createRequestId, getClientIp, jsonError, parseJsonBody } from '@/lib/server/api-utils';
import { getRequestSession } from '@/lib/server/auth/session';

interface EdgeTTSRequest {
  text?: string;
  language?: 'zh-CN' | 'en-US' | 'es-ES';
  rate?: number;
  volume?: number;
  providerOptions?: {
    timeoutMs?: number;
  };
}

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

function allowsAnonymousLocalPreview(request: NextRequest) {
  if (process.env.NODE_ENV === 'production') return false;

  return ['localhost', '127.0.0.1', '::1', '[::1]'].includes(request.nextUrl.hostname);
}

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'tts-audio', startMs, provider: 'edge-tts' } as const;
  const session = await getRequestSession(request);

  // Classroom previews are intentionally usable before sign-in on localhost.
  // Keep deployed environments authenticated because Edge TTS is a metered,
  // server-side capability.
  if (!session && !allowsAnonymousLocalPreview(request)) {
    return jsonError(requestId, 'Authentication required', 401, 'AUTH_REQUIRED', undefined, logContext);
  }

  const ip = getClientIp(request);
  const rateLimitIdentity = session?.uid ?? `local-preview:${ip}`;
  const rateLimit = checkRateLimit({ key: 'tts-audio', identifier: rateLimitIdentity, limit: 40, windowMs: 60_000 });
  if (!rateLimit.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rateLimit.retryAfterSec,
    }, logContext);
  }

  let outputPath: string | null = null;
  try {
    const body = await parseJsonBody<EdgeTTSRequest>(request);
    if (!body?.text || body.text.trim().length === 0) {
      return jsonError(requestId, 'No text provided for TTS', 400, 'TTS_MISSING_TEXT', undefined, logContext);
    }

    const language = body.language === 'en-US' || body.language === 'es-ES' ? body.language : 'zh-CN';
    const text = normalizeNarrationText(body.text, language);
    if (!text) {
      return jsonError(requestId, 'No valid text remained after TTS normalization', 400, 'TTS_INVALID_TEXT', undefined, logContext);
    }

    const rate = clamp(body.rate ?? 1, 0.5, 2);
    const volume = clamp(body.volume ?? 1, 0, 1);
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'mymaic-edge-tts-'));
    outputPath = path.join(tempDir, `${requestId}.wav`);

    await synthesizeSpeechToFile({
      providerId: 'edge-tts',
      text,
      outputPath,
      language,
      rate,
      volume,
      runtimeOptions: {
        providerId: 'edge-tts',
        timeoutMs: body.providerOptions?.timeoutMs,
      },
    });

    const audio = await fs.readFile(outputPath);
    console.info(`[tts-audio] ${JSON.stringify({ requestId, provider: 'edge-tts', status: 200, latencyMs: Date.now() - startMs })}`);
    return new Response(audio, {
      status: 200,
      headers: {
        'Content-Type': 'audio/wav',
        'Content-Length': String(audio.byteLength),
        'Cache-Control': 'private, no-store, max-age=0',
        'X-TTS-Provider': 'edge-tts',
        'X-Request-Id': requestId,
      },
    });
  } catch (error) {
    const providerError = error instanceof TTSProviderError ? error : null;
    const message = providerError?.message || (error instanceof Error ? error.message : 'Edge TTS processing failed.');
    const code = providerError?.code || 'TTS_EDGE_FAILED';
    const status = providerError?.status || 500;
    console.error(`[tts-audio] ${JSON.stringify({ requestId, provider: 'edge-tts', status, latencyMs: Date.now() - startMs, code, error: message })}`);
    return jsonError(requestId, message, status, code, undefined, logContext);
  } finally {
    if (outputPath) {
      await fs.rm(path.dirname(outputPath), { recursive: true, force: true }).catch(() => undefined);
    }
  }
}
