import { randomBytes } from 'node:crypto';
import { NextRequest } from 'next/server';
import { createRequestId, jsonError, jsonSuccess } from '@/lib/server/api-utils';
import { getRequestSession } from '@/modules/identity';
import { firstRow, query } from '@/modules/kernel';
import { getServerClassroom } from '@/lib/server/classroom-repo';

interface RouteContext {
  params: Promise<{ id: string }>;
}

async function ownedClassroom(request: NextRequest, id: string) {
  const session = await getRequestSession(request);
  if (!session) return { error: jsonError(createRequestId(), 'Please sign in.', 401, 'AUTH_NOT_AUTHENTICATED') };
  const classroom = await getServerClassroom(id, session.uid);
  if (!classroom) return { error: jsonError(createRequestId(), 'Classroom not found.', 404, 'CLASSROOM_NOT_FOUND') };
  return { session, classroom };
}

/** Return the current share token (if any). */
export async function GET(request: NextRequest, context: RouteContext) {
  const requestId = createRequestId();
  const { id } = await context.params;
  const owned = await ownedClassroom(request, id);
  if ('error' in owned) return owned.error;
  const result = await query<{ share_token: string | null }>(
    `SELECT share_token FROM classrooms WHERE id = $1 AND owner_user_id = $2 LIMIT 1`,
    [id, owned.session.uid],
  );
  return jsonSuccess(requestId, { token: firstRow(result)?.share_token ?? null }, 200);
}

/** Create or rotate a public read-only link. */
export async function POST(request: NextRequest, context: RouteContext) {
  const requestId = createRequestId();
  const { id } = await context.params;
  const owned = await ownedClassroom(request, id);
  if ('error' in owned) return owned.error;
  const token = `shr_${randomBytes(18).toString('hex')}`;
  await query(
    `UPDATE classrooms SET share_token = $1 WHERE id = $2 AND owner_user_id = $3`,
    [token, id, owned.session.uid],
  );
  return jsonSuccess(requestId, { token, path: `/s/${token}` }, 201);
}

/** Revoke the link; existing URLs stop resolving because the row is cleared. */
export async function DELETE(request: NextRequest, context: RouteContext) {
  const requestId = createRequestId();
  const { id } = await context.params;
  const owned = await ownedClassroom(request, id);
  if ('error' in owned) return owned.error;
  await query(
    `UPDATE classrooms SET share_token = NULL WHERE id = $1 AND owner_user_id = $2`,
    [id, owned.session.uid],
  );
  return jsonSuccess(requestId, { revoked: true }, 200);
}
