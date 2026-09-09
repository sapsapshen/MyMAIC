import { NextRequest } from 'next/server';
import { getRequestSession } from '@/lib/server/auth/session';
import { getServerClassroom } from '@/lib/server/classroom-repo';
import { createRequestId, jsonError, jsonSuccess } from '@/lib/server/api-utils';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const startMs = Date.now();
  const request = _request;
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'classroom-get', startMs } as const;
  const session = await getRequestSession(request);
  if (!session) {
    return jsonError(requestId, 'Please sign in to access this classroom.', 401, 'AUTH_NOT_AUTHENTICATED', undefined, logContext);
  }
  const { id } = await context.params;
  const classroom = await getServerClassroom(id, session.uid);

  if (!classroom) {
    return jsonError(requestId, 'Classroom not found', 404, 'CLASSROOM_NOT_FOUND', undefined, logContext);
  }

  return jsonSuccess(requestId, { classroom }, 200, logContext);
}
