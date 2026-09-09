import { NextRequest, NextResponse } from 'next/server';
import { getRequestSession } from '@/lib/server/auth/session';

export async function GET(request: NextRequest) {
  const claims = await getRequestSession(request);

  if (!claims) {
    return NextResponse.json({ authenticated: false, claims: null }, { status: 401 });
  }

  return NextResponse.json({ authenticated: true, claims }, { status: 200 });
}