import { NextRequest, NextResponse } from 'next/server';
import { createRequestId, jsonError } from '@/lib/server/api-utils';
import { clearSessionCookie, getRequestSession, revokeSession } from '@/lib/server/auth/session';

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'auth-logout', startMs } as const;
  const claims = await getRequestSession(request);

  if (!claims) {
    return jsonError(requestId, 'No active session.', 401, 'AUTH_NOT_AUTHENTICATED', undefined, logContext);
  }

  await revokeSession(claims.sid);
  const response = NextResponse.json({ requestId, ok: true }, { status: 200 });
  clearSessionCookie(response);
  return response;
}