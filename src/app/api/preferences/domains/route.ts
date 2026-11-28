import { NextRequest } from 'next/server';
import { createRequestId, jsonError, jsonSuccess, parseJsonBody } from '@/lib/server/api-utils';
import { LEARNING_DOMAIN_GROUP_IDS, LEARNING_DOMAIN_IDS } from '@/lib/learning-domains';
import {
  getRequestSession,
  getUserCustomDomains,
  getUserDomains,
  updateUserCustomDomains,
  updateUserDomains,
  type StoredCustomDomain,
} from '@/modules/identity';

const VALID_DOMAIN_IDS = new Set<string>(LEARNING_DOMAIN_IDS);
const VALID_GROUPS = new Set<string>(LEARNING_DOMAIN_GROUP_IDS);
const MAX_CUSTOM = 20;

function parseCustom(input: unknown): StoredCustomDomain[] | null {
  if (!Array.isArray(input) || input.length > MAX_CUSTOM) return null;
  const seen = new Set<string>();
  const result: StoredCustomDomain[] = [];
  for (const entry of input) {
    if (!entry || typeof entry !== 'object') return null;
    const { id, groupId, label, description } = entry as Record<string, unknown>;
    if (typeof id !== 'string' || !/^custom:[a-z0-9-]{6,80}$/.test(id) || seen.has(id)) return null;
    if (typeof groupId !== 'string' || !VALID_GROUPS.has(groupId)) return null;
    const cleanLabel = typeof label === 'string' ? label.trim().slice(0, 40) : '';
    if (!cleanLabel) return null;
    seen.add(id);
    result.push({
      id,
      groupId,
      label: cleanLabel,
      description: typeof description === 'string' ? description.trim().slice(0, 120) : undefined,
    });
  }
  return result;
}

export async function GET(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'preferences-domains', startMs } as const;

  const session = await getRequestSession(request);
  if (!session) {
    return jsonError(requestId, 'Authentication required', 401, 'AUTH_REQUIRED', undefined, logContext);
  }

  const [domains, custom] = await Promise.all([
    getUserDomains(session.uid),
    getUserCustomDomains(session.uid),
  ]);
  return jsonSuccess(requestId, { domains, custom }, 200, logContext);
}

export async function PUT(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'preferences-domains', startMs } as const;

  const session = await getRequestSession(request);
  if (!session) {
    return jsonError(requestId, 'Authentication required', 401, 'AUTH_REQUIRED', undefined, logContext);
  }

  const body = await parseJsonBody<{ domains?: unknown; custom?: unknown }>(request);
  if (!body || !Array.isArray(body.domains) || body.domains.length > VALID_DOMAIN_IDS.size + MAX_CUSTOM) {
    return jsonError(requestId, 'Invalid learning domains', 400, 'PREFERENCES_DOMAINS_INVALID', undefined, logContext);
  }

  const existingCustom = body.custom === undefined ? await getUserCustomDomains(session.uid) : parseCustom(body.custom);
  if (!existingCustom) {
    return jsonError(requestId, 'Invalid custom domains', 400, 'PREFERENCES_DOMAINS_INVALID', undefined, logContext);
  }
  const customIds = new Set(existingCustom.map((entry) => entry.id));

  const domains = body.domains.filter((id): id is string => typeof id === 'string');
  if (domains.some((id) => !VALID_DOMAIN_IDS.has(id) && !customIds.has(id))) {
    return jsonError(requestId, 'Unknown learning domain', 400, 'PREFERENCES_DOMAINS_INVALID', undefined, logContext);
  }

  const [savedDomains, savedCustom] = await Promise.all([
    updateUserDomains(session.uid, domains),
    body.custom === undefined ? existingCustom : updateUserCustomDomains(session.uid, existingCustom),
  ]);
  return jsonSuccess(requestId, { domains: savedDomains, custom: savedCustom }, 200, logContext);
}
