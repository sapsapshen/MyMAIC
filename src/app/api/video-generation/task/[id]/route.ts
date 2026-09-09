import { NextRequest } from 'next/server';
import { createRequestId, jsonError, jsonSuccess } from '@/lib/server/api-utils';
import { getVideoGenerationTask } from '@/lib/server/video-task-status';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: NextRequest, context: RouteContext) {
  const startMs = Date.now();
  const request = _request;
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'video-generation-task', startMs } as const;
  const params = await context.params;
  const task = await getVideoGenerationTask(params.id);

  if (!task) {
    return jsonError(requestId, 'Video generation task not found', 404, 'VIDEO_TASK_NOT_FOUND', undefined, logContext);
  }

  return jsonSuccess(requestId, { task }, 200, {
    ...logContext,
    mode: task.mode,
    activeEngine: task.activeEngine,
    renderEngine: task.renderEngine,
  });
}
