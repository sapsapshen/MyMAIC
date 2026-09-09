import { NextRequest } from 'next/server';
import { createRequestId, jsonError, jsonSuccess } from '@/lib/server/api-utils';
import { getPptGenerationTask } from '@/lib/server/ppt-task-status';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, context: RouteContext) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'video-generation-ppt-task', startMs } as const;
  const params = await context.params;
  const task = await getPptGenerationTask(params.id);

  if (!task) {
    return jsonError(requestId, 'PPT generation task not found', 404, 'PPT_TASK_NOT_FOUND', undefined, logContext);
  }

  return jsonSuccess(requestId, { task }, 200, logContext);
}
