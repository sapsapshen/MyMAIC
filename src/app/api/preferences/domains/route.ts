import { NextRequest } from 'next/server';
import { createRequestId, jsonError, jsonSuccess, parseJsonBody } from '@/lib/server/api-utils';
import { LEARNING_DOMAIN_IDS } from '@/lib/learning-domains';
import { getRequestSession, getUserDomains, updateUserDomains } from '@/modules/identity';

const VALID_DOMAIN_IDS = new Set<string>(LEARNING_DOMAIN_IDS);
const MAX_DOMAINS = LEARNING_DOMAIN_IDS.length;

export async function GET(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'preferences-domains', startMs } as const;

  const session = await getRequestSession(request);
  if (!session) {
    return jsonError(requestId, 'Authentication required', 401, 'AUTH_REQUIRED', undefined, logContext);
  }

  const domains = await getUserDomains(session.uid);
  return jsonSuccess(requestId, { domains }, 200, logContext);
}

export async function PUT(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'preferences-domains', startMs } as const;

  const session = await getRequestSession(request);
  if (!session) {
    return jsonError(requestId, 'Authentication required', 401, 'AUTH_REQUIRED', undefined, logContext);
  }

  const body = await parseJsonBody<{ domains?: unknown }>(request);
  if (
    !body
    || !Array.isArray(body.domains)
    || body.domains.length > MAX_DOMAINS
    || !body.domains.every((id): id is string => typeof id === 'string' && VALID_DOMAIN_IDS.has(id))
  ) {
    return jsonError(requestId, 'Invalid learning domains', 400, 'PREFERENCES_DOMAINS_INVALID', undefined, logContext);
  }

  const domains = await updateUserDomains(session.uid, body.domains);
  return jsonSuccess(requestId, { domains }, 200, logContext);
}
