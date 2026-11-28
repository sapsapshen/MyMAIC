import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit, createRequestId, getClientIp, jsonError, parseJsonBody } from '@/lib/server/api-utils';
import { mapZodIssues, registerBodySchema, type RegisterBody } from '@/lib/server/api-route-schemas';
import { normalizeLearningDomains } from '@/lib/learning-domains';
import { buildAuthSessionView } from '@/modules/identity';
import { hashPassword } from '@/modules/identity';
import { attachSessionCookie, createSession, registerAccount } from '@/modules/identity';

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'auth-register', startMs } as const;
  const body = await parseJsonBody<RegisterBody>(request);
  const parsed = registerBodySchema.safeParse(body ?? {});

  if (!parsed.success) {
    return jsonError(
      requestId,
      'Invalid registration payload.',
      400,
      'AUTH_REGISTER_INVALID_PAYLOAD',
      { issues: mapZodIssues(parsed.error.issues) },
      logContext,
    );
  }

  // Shadow first: sizes the limit without ever enforcing it.
  const rate = checkRateLimit({
    key: 'auth-register',
    identifier: getClientIp(request),
    limit: 5,
    windowMs: 600_000,
    shadow: process.env.RATE_LIMIT_MODE === 'shadow',
  });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many registration attempts', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  // RFC 2606 / 6761 reserved names can never receive mail. Allowing them made
  // "register with example.com and use the product" a working path, which is
  // what the assessment report recorded.
  const domain = parsed.data.email.split('@')[1]?.toLowerCase() ?? '';
  const reserved = domain === 'localhost'
    || ['example.com', 'example.org', 'example.net', 'test.com', 'test.local'].includes(domain)
    || domain.endsWith('.invalid') || domain.endsWith('.test') || domain.endsWith('.localhost');
  if (reserved) {
    return jsonError(requestId, 'Please use a real email address.', 422, 'AUTH_EMAIL_DOMAIN_RESERVED', undefined, logContext);
  }

  try {
    const userId = await registerAccount({
      email: parsed.data.email,
      passwordHash: hashPassword(parsed.data.password),
      displayName: parsed.data.displayName,
      language: parsed.data.language,
      domains: normalizeLearningDomains(parsed.data.domains),
    });
    const claims = await createSession(userId);
    const session = await buildAuthSessionView(claims);
    const response = NextResponse.json({ requestId, session }, { status: 201 });
    await attachSessionCookie(response, claims);
    return response;
  } catch (error) {
    const pgError = error as { code?: string };
    if (pgError.code === '23505') {
      return jsonError(requestId, 'An account with this email already exists.', 409, 'AUTH_EMAIL_EXISTS', undefined, logContext);
    }

    return jsonError(
      requestId,
      error instanceof Error ? error.message : 'Failed to create account.',
      500,
      'AUTH_REGISTER_FAILED',
      undefined,
      logContext,
    );
  }
}