import { NextRequest } from 'next/server';
import { checkRateLimit, createRequestId, getClientIp, jsonError, jsonSuccess, parseJsonBody } from '@/lib/server/api-utils';
import { mapZodIssues, webSearchBodySchema, type WebSearchBody } from '@/lib/server/api-route-schemas';
import { performWebSearch } from '@/modules/generation';

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'web-search', startMs } as const;
  const ip = getClientIp(request);
  const rate = checkRateLimit({ key: 'web-search', identifier: ip, limit: 30, windowMs: 60_000 });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  const body = await parseJsonBody<WebSearchBody>(request);
  const parsedBody = webSearchBodySchema.safeParse(body || {});
  if (!parsedBody.success) {
    return jsonError(
      requestId,
      'Invalid web-search request payload.',
      400,
      'WEB_SEARCH_INVALID_PAYLOAD',
      { issues: mapZodIssues(parsedBody.error.issues) },
      logContext,
    );
  }

  try {
    const result = await performWebSearch(parsedBody.data.draft, { signal: request.signal });
    return jsonSuccess(requestId, result, 200, logContext);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Web search failed unexpectedly.';
    const notConfigured = message.includes('WEB_SEARCH_NOT_CONFIGURED');
    return jsonError(
      requestId,
      notConfigured ? 'Web search is not configured on this deployment.' : 'Web search failed at provider.',
      notConfigured ? 503 : 502,
      notConfigured ? 'WEB_SEARCH_NOT_CONFIGURED' : 'WEB_SEARCH_PROVIDER_FAILED',
      { detail: message },
      logContext,
    );
  }
}
