import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit, createRequestId, getClientIp, jsonError, parseJsonBody } from '@/lib/server/api-utils';
import { loginBodySchema, mapZodIssues, type LoginBody } from '@/lib/server/api-route-schemas';
import { buildAuthSessionView } from '@/modules/identity';
import { verifyPassword } from '@/modules/identity';
import { attachSessionCookie, createSession, findUserByEmail } from '@/modules/identity';

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'auth-login', startMs } as const;
  const body = await parseJsonBody<LoginBody>(request);
  const parsed = loginBodySchema.safeParse(body ?? {});

  if (!parsed.success) {
    return jsonError(
      requestId,
      'Invalid login payload.',
      400,
      'AUTH_LOGIN_INVALID_PAYLOAD',
      { issues: mapZodIssues(parsed.error.issues) },
      logContext,
    );
  }

  // Shadow first: RATE_LIMIT_MODE=shadow logs would_block and never returns 429.
  const ip = getClientIp(request);
  const rate = checkRateLimit({
    key: 'auth-login',
    identifier: ip + '|' + parsed.data.email.trim().toLowerCase(),
    limit: 10,
    windowMs: 60_000,
    shadow: process.env.RATE_LIMIT_MODE === 'shadow',
  });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many login attempts', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  const user = await findUserByEmail(parsed.data.email);
  if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
    return jsonError(requestId, 'Incorrect email or password.', 401, 'AUTH_INVALID_CREDENTIALS', undefined, logContext);
  }

  const claims = await createSession(user.id);
  const session = await buildAuthSessionView(claims);
  const response = NextResponse.json({ requestId, session }, { status: 200 });
  await attachSessionCookie(response, claims);
  return response;
}