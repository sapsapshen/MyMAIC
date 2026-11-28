import { randomBytes } from 'node:crypto';
import { NextRequest } from 'next/server';
import { createRequestId, jsonError, jsonSuccess, parseJsonBody } from '@/lib/server/api-utils';
import { getRequestSession } from '@/modules/identity';
import { firstRow, query } from '@/modules/kernel';
import { getServerClassroom } from '@/lib/server/classroom-repo';

interface RouteContext {
  params: Promise<{ id: string }>;
}

/** Assign one of the teacher's own classrooms to a class. */
export async function POST(request: NextRequest, context: RouteContext) {
  const requestId = createRequestId();
  const session = await getRequestSession(request);
  if (!session) {
    return jsonError(requestId, 'Please sign in.', 401, 'AUTH_NOT_AUTHENTICATED');
  }
  const { id } = await context.params;

  const owned = await query<{ id: string }>(
    `SELECT id FROM classes WHERE id = $1 AND owner_user_id = $2 LIMIT 1`,
    [id, session.uid],
  );
  if (!firstRow(owned)) {
    return jsonError(requestId, 'Class not found.', 404, 'CLASS_NOT_FOUND');
  }

  const body = await parseJsonBody<{ classroomId?: string; title?: string }>(request);
  const classroomId = body?.classroomId?.trim();
  if (!classroomId) {
    return jsonError(requestId, 'Pick a classroom to assign.', 400, 'CLASSROOM_REQUIRED');
  }
  // Only the owner's classroom may be assigned: an arbitrary id would let a
  // teacher publish someone else's lesson to their own roster.
  const classroom = await getServerClassroom(classroomId, session.uid);
  if (!classroom) {
    return jsonError(requestId, 'Classroom not found.', 404, 'CLASSROOM_NOT_FOUND');
  }

  const assignmentId = `asg_${randomBytes(8).toString('hex')}`;
  await query(
    `INSERT INTO class_assignments(id, class_id, classroom_id, title)
     VALUES ($1, $2, $3, $4)`,
    [assignmentId, id, classroomId, body?.title?.trim().slice(0, 120) || classroom.title],
  );

  return jsonSuccess(requestId, {
    assignment: { id: assignmentId, classroomId, title: body?.title?.trim() || classroom.title },
  }, 201);
}
