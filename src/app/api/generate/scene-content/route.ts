import { NextRequest } from 'next/server';
import { checkRateLimit, createRequestId, getClientIp, jsonError, jsonSuccess, parseJsonBody } from '@/lib/server/api-utils';
import { generateSceneContent } from '@/lib/server/content-pipeline';
import type { CourseDraft, ResearchSource } from '@/lib/types';

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'scene-content', startMs } as const;
  const ip = getClientIp(request);
  const rate = checkRateLimit({ key: 'scene-content', identifier: ip, limit: 60, windowMs: 60_000 });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  const body = await parseJsonBody<{
    draft: CourseDraft;
    sceneIndex?: number;
    sources?: ResearchSource[];
  }>(request);

  if (!body?.draft) {
    return jsonError(requestId, 'Missing draft payload', 400, 'MISSING_DRAFT_PAYLOAD', undefined, logContext);
  }

  const result = await generateSceneContent(body.draft, body.sceneIndex ?? 0, body.sources ?? []);
  return jsonSuccess(requestId, result, 200, logContext);
}
