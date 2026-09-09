import { NextRequest } from 'next/server';
import {
  checkRateLimit,
  createRequestId,
  getClientIp,
  jsonError,
  jsonSuccess,
  parseJsonBody,
} from '@/lib/server/api-utils';
import { retrieveFromKnowledgeBase, formatRetrievalResultsForPrompt } from '@/lib/server/knowledge-hub';
import { z } from 'zod';

const searchSchema = z.object({
  baseId: z.string().min(1),
  query: z.string().min(1),
  topK: z.number().int().min(1).max(20).optional(),
});

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'knowledge-base-search', startMs } as const;
  const ip = getClientIp(request);
  const rate = checkRateLimit({ key: 'knowledge-base-search', identifier: ip, limit: 60, windowMs: 60_000 });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  const body = await parseJsonBody<unknown>(request);
  const parsed = searchSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(requestId, 'Invalid payload', 400, 'KB_SEARCH_INVALID_PAYLOAD', {
      issues: parsed.error.issues,
    }, logContext);
  }

  try {
    const results = await retrieveFromKnowledgeBase(parsed.data.baseId, parsed.data.query, {
      topK: parsed.data.topK ?? 5,
      keywordWeight: 1.0,
    });

    return jsonSuccess(
      requestId,
      {
        results,
        formatted: formatRetrievalResultsForPrompt(results),
        resultCount: results.length,
      },
      200,
      logContext,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return jsonError(requestId, message, 500, 'KB_SEARCH_FAILED', undefined, logContext);
  }
}
