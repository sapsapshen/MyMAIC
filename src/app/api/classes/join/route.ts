import { NextRequest } from 'next/server';
import { checkRateLimit, createRequestId, getClientIp, jsonError, jsonSuccess, parseJsonBody } from '@/lib/server/api-utils';
import { getRequestSession } from '@/modules/identity';
import { firstRow, query } from '@/modules/kernel';

/** Join a class with the code the teacher read out. */
export async function POST(request: NextRequest) {
  const requestId = createRequestId();
  const session = await getRequestSession(request);
  if (!session) {
    return jsonError(requestId, 'Please sign in.', 401, 'AUTH_NOT_AUTHENTICATED');
  }
  const rate = checkRateLimit({ key: 'classes-join', identifier: getClientIp(request), limit: 20, windowMs: 60_000 });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', { retryAfterSec: rate.retryAfterSec });
  }

  const body = await parseJsonBody<{ code?: string }>(request);
  const joinCode = body?.code?.trim().toUpperCase().replace(/\s+/g, '');
  if (!joinCode) {
    return jsonError(requestId, 'Enter the class code.', 400, 'CLASS_CODE_REQUIRED');
  }
  // Codes are generated as six characters. Rejecting anything else here keeps
  // "ABC" from turning into a confusing 404, and matches the input's maxlength.
  if (!/^[A-Z0-9]{6}$/.test(joinCode)) {
    return jsonError(requestId, 'A join code is 6 letters or digits.', 400, 'CLASS_CODE_INVALID');
  }

  const found = await query<{ id: string; name: string; owner_user_id: string }>(
    `SELECT id, name, owner_user_id FROM classes WHERE join_code = $1 LIMIT 1`,
    [joinCode],
  );
  const classroom = firstRow(found);
  if (!classroom) {
    return jsonError(requestId, 'No class uses that code.', 404, 'CLASS_NOT_FOUND');
  }

  await query(
    `INSERT INTO class_members(class_id, user_id, role) VALUES ($1, $2, 'student')
     ON CONFLICT (class_id, user_id) DO NOTHING`,
    [classroom.id, session.uid],
  );

  return jsonSuccess(requestId, {
    class: { id: classroom.id, name: classroom.name, joinCode },
  }, 200);
}
