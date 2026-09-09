import { NextRequest } from 'next/server';
import { checkRateLimit, createRequestId, getClientIp, jsonError, jsonSuccess, parseJsonBody } from '@/lib/server/api-utils';
import { searchExternalVideos } from '@/lib/server/content-pipeline';
import type { CourseDraft } from '@/lib/types';

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'video-search-external', startMs } as const;
  const ip = getClientIp(request);
  const rate = checkRateLimit({ key: 'video-search-external', identifier: ip, limit: 30, windowMs: 60_000 });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  const body = await parseJsonBody<{ draft?: CourseDraft }>(request);

  if (!body?.draft) {
    return jsonError(requestId, 'Missing draft payload', 400, 'MISSING_DRAFT_PAYLOAD', undefined, logContext);
  }

  const videos = await searchExternalVideos(body.draft);
  return jsonSuccess(requestId, { videos }, 200, logContext);
}
