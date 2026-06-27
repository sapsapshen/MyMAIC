import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { createRequestId, jsonError } from '@/lib/server/api-utils';
import { getRequestSession } from '@/lib/server/auth/session';
import { VIDEO_OUTPUT_DIR } from '@/lib/server/video-task-state';
import { hasPaidTeacherAccess } from '@/lib/account';

interface RouteContext {
  params: Promise<{ id: string }>;
}

function getOutputPath(taskId: string) {
  return path.join(VIDEO_OUTPUT_DIR, `${taskId}.mp4`);
}

export async function GET(request: NextRequest, context: RouteContext) {
  const requestId = createRequestId();
  const startMs = Date.now();
  const logContext = { request, routeKey: 'video-generation-output', startMs } as const;
  const params = await context.params;
  const filePath = getOutputPath(params.id);
  const shouldDownload = request.nextUrl.searchParams.get('download') === '1';

  if (shouldDownload) {
    const session = await getRequestSession(request);
    if (!session) {
      return jsonError(requestId, 'Please sign in before downloading generated videos.', 401, 'AUTH_NOT_AUTHENTICATED', undefined, logContext);
    }
    if (!hasPaidTeacherAccess(session)) {
      return jsonError(requestId, 'Paid teacher access is required to download generated videos.', 403, 'AUTH_TEACHER_REQUIRED', undefined, logContext);
    }
  }

  try {
    await access(filePath);
  } catch {
    return jsonError(requestId, 'Video output not found', 404, 'VIDEO_OUTPUT_NOT_FOUND', undefined, logContext);
  }

  const bytes = await readFile(filePath);
  return new Response(bytes, {
    status: 200,
    headers: {
      'Content-Type': 'video/mp4',
      'Cache-Control': shouldDownload ? 'private, no-store' : 'public, max-age=86400',
      'Content-Disposition': `${shouldDownload ? 'attachment' : 'inline'}; filename="${params.id}.mp4"`,
    },
  });
}
