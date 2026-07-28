import { NextRequest } from 'next/server';
import { getRequestSession } from '@/lib/server/auth/session';
import { listServerClassrooms } from '@/lib/server/classroom-repo';
import { createRequestId, jsonSuccess } from '@/lib/server/api-utils';

export async function GET(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'classroom-list', startMs } as const;

  const session = await getRequestSession(request);
  if (!session) {
    // Not signed in: return an empty list so the client can fall back to
    // its local recent-classroom cache without treating this as an error.
    return jsonSuccess(requestId, { classrooms: [] }, 200, logContext);
  }

  const classrooms = await listServerClassrooms(session.uid);
  return jsonSuccess(requestId, { classrooms }, 200, logContext);
}
