import { NextRequest } from 'next/server';
import { getRequestSession } from '@/modules/identity';
import { getServerClassroom, saveServerClassroom } from '@/lib/server/classroom-repo';
import { classroomVideoPatchSchema } from '@/lib/server/api-route-schemas';
import { createRequestId, jsonError, jsonSuccess } from '@/lib/server/api-utils';
import type { ClassroomPayload, VideoGenerationProviderId, VideoGenerationRenderEngineId } from '@/lib/types';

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

/**
 * Records the classroom's finished video in the stored payload.
 *
 * The generation stream already attaches a video that was ready at build time; this covers the
 * one that finishes later. Without it the play control only exists on the device that happened to
 * poll the task.
 */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'classroom-video-patch', startMs } as const;
  const session = await getRequestSession(request);
  if (!session) {
    return jsonError(requestId, 'Please sign in to update this classroom.', 401, 'AUTH_NOT_AUTHENTICATED', undefined, logContext);
  }

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = classroomVideoPatchSchema.safeParse(body ?? null);
  if (!parsed.success) {
    return jsonError(requestId, 'Invalid classroom video payload.', 400, 'CLASSROOM_VIDEO_INVALID', undefined, logContext);
  }

  const classroom = await getServerClassroom(id, session.uid);
  if (!classroom) {
    return jsonError(requestId, 'Classroom not found', 404, 'CLASSROOM_NOT_FOUND', undefined, logContext);
  }

  const { outputUrl, taskId, mode, renderEngine } = parsed.data.generatedVideo;
  const updated: ClassroomPayload = {
    ...classroom,
    generatedVideo: {
      classroomId: classroom.id,
      classroomTitle: classroom.title,
      outputUrl,
      taskId,
      mode: mode as VideoGenerationProviderId | undefined,
      renderEngine: renderEngine as VideoGenerationRenderEngineId | undefined,
      updatedAt: Date.now(),
    },
  };
  await saveServerClassroom(updated, session.uid);
  return jsonSuccess(requestId, { classroom: updated }, 200, logContext);
}
