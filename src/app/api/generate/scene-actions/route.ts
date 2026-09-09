import { NextRequest } from 'next/server';
import { checkRateLimit, createRequestId, getClientIp, jsonError, jsonSuccess, parseJsonBody } from '@/lib/server/api-utils';
import { generateSceneActions } from '@/lib/server/content-pipeline';
import type { SceneContentResult } from '@/lib/types';

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'scene-actions', startMs } as const;
  const ip = getClientIp(request);
  const rate = checkRateLimit({ key: 'scene-actions', identifier: ip, limit: 60, windowMs: 60_000 });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  const body = await parseJsonBody<{ content: SceneContentResult }>(request);

  if (!body?.content) {
    return jsonError(requestId, 'Missing scene content payload', 400, 'MISSING_SCENE_CONTENT', undefined, logContext);
  }

  const result = await generateSceneActions(body.content);
  return jsonSuccess(requestId, result, 200, logContext);
}
