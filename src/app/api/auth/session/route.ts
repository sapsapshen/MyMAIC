import { NextRequest, NextResponse } from 'next/server';
import { createRequestId } from '@/lib/server/api-utils';
import { buildAuthSessionView } from '@/lib/server/auth/auth-view';
import { attachSessionCookie, getRequestSession, refreshSession } from '@/lib/server/auth/session';

export async function GET(request: NextRequest) {
  const requestId = createRequestId();
  const lite = request.nextUrl.searchParams.get('lite') === '1';
  const claims = await getRequestSession(request);
  const nextClaims = claims ? await refreshSession(claims.sid, claims.uid) : null;
  const response = NextResponse.json(
    { requestId, session: await buildAuthSessionView(nextClaims ?? claims, { lite }) },
    { status: 200 },
  );

  if (nextClaims) {
    await attachSessionCookie(response, nextClaims);
  }

  return response;
}