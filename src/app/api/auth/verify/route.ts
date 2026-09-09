import { NextRequest } from 'next/server';
import { createRequestId, jsonError } from '@/lib/server/api-utils';

export async function POST(request: NextRequest) {
  return jsonError(
    createRequestId(),
    'Legacy access-code verification is disabled. Use /api/auth/login or /api/auth/register.',
    410,
    'AUTH_LEGACY_VERIFY_DISABLED',
    undefined,
    { request, routeKey: 'auth-verify-legacy', startMs: Date.now() },
  );
}
