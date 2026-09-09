import { NextRequest, NextResponse } from 'next/server';
import { createRequestId, jsonError, parseJsonBody } from '@/lib/server/api-utils';
import { loginBodySchema, mapZodIssues, type LoginBody } from '@/lib/server/api-route-schemas';
import { buildAuthSessionView } from '@/lib/server/auth/auth-view';
import { verifyPassword } from '@/lib/server/auth/password';
import { attachSessionCookie, createSession, findUserByEmail } from '@/lib/server/auth/session';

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