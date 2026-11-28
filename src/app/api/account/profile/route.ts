import { NextRequest } from 'next/server';
import { createRequestId, jsonError, jsonSuccess, parseJsonBody } from '@/lib/server/api-utils';
import { getRequestSession } from '@/modules/identity';
import { query } from '@/modules/kernel';

export async function PATCH(request: NextRequest) {
  const requestId = createRequestId();
  const session = await getRequestSession(request);
  if (!session) return jsonError(requestId, 'Please sign in.', 401, 'AUTH_NOT_AUTHENTICATED');

  const body = await parseJsonBody<{ displayName?: string; preferredLanguage?: string }>(request);
  const displayName = body?.displayName?.trim().slice(0, 80);
  const language = ['zh-CN', 'en-US', 'es-ES'].includes(body?.preferredLanguage ?? '')
    ? body!.preferredLanguage!
    : undefined;
  if (!displayName && !language) {
    return jsonError(requestId, 'Nothing to update.', 400, 'PROFILE_EMPTY');
  }

  await query(
    `UPDATE app_users
        SET display_name = COALESCE($2, display_name),
            preferred_language = COALESCE($3, preferred_language)
      WHERE id = $1`,
    [session.uid, displayName || null, language || null],
  );
  return jsonSuccess(requestId, { updated: true, displayName: displayName || undefined }, 200);
}
