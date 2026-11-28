import { NextRequest } from 'next/server';
import { createRequestId, jsonError, jsonSuccess, parseJsonBody } from '@/lib/server/api-utils';
import { getRequestSession, hashPassword, verifyPassword } from '@/modules/identity';
import { firstRow, query } from '@/modules/kernel';

/**
 * Change the password of the signed-in account. Other sessions are intentionally
 * left alone: the product has no session list UI yet, and silently signing the
 * learner out of their other devices is worse than asking them to do it.
 */
export async function POST(request: NextRequest) {
  const requestId = createRequestId();
  const session = await getRequestSession(request);
  if (!session) return jsonError(requestId, 'Please sign in.', 401, 'AUTH_NOT_AUTHENTICATED');

  const body = await parseJsonBody<{ currentPassword?: string; newPassword?: string }>(request);
  const current = body?.currentPassword ?? '';
  const next = body?.newPassword ?? '';
  if (next.length < 8) {
    return jsonError(requestId, 'New password must be at least 8 characters.', 400, 'PASSWORD_TOO_SHORT');
  }
  if (current === next) {
    return jsonError(requestId, 'New password must differ from the current one.', 400, 'PASSWORD_UNCHANGED');
  }

  const result = await query<{ password_hash: string }>(
    `SELECT password_hash FROM app_users WHERE id = $1 LIMIT 1`,
    [session.uid],
  );
  const row = firstRow(result);
  if (!row || !verifyPassword(current, row.password_hash)) {
    return jsonError(requestId, 'Current password is incorrect.', 403, 'PASSWORD_INVALID');
  }

  await query(`UPDATE app_users SET password_hash = $2 WHERE id = $1`, [session.uid, hashPassword(next)]);
  return jsonSuccess(requestId, { updated: true }, 200);
}
