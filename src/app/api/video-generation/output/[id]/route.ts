import { createReadStream } from 'node:fs';
import { access, stat } from 'node:fs/promises';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { createRequestId, jsonError } from '@/lib/server/api-utils';
import { getRequestSession } from '@/modules/identity';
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

  // The file is classroom content, not a public asset: playing it inline was
  // anonymous while the classroom itself required a session. Sign-in is now
  // required for both paths, and downloads additionally require teacher access.
  const session = await getRequestSession(request);
  if (!session) {
    return jsonError(requestId, 'Please sign in to view generated videos.', 401, 'AUTH_NOT_AUTHENTICATED', undefined, logContext);
  }
  if (shouldDownload && !hasPaidTeacherAccess(session)) {
    return jsonError(requestId, 'Paid teacher access is required to download generated videos.', 403, 'AUTH_TEACHER_REQUIRED', undefined, logContext);
  }

  try {
    await access(filePath);
  } catch {
    return jsonError(requestId, 'Video output not found', 404, 'VIDEO_OUTPUT_NOT_FOUND', undefined, logContext);
  }

  const { size } = await stat(filePath);
  const nodeStream = createReadStream(filePath);

  const webStream = new ReadableStream({
    start(controller) {
      nodeStream.on('data', (chunk: Buffer | string) => {
        controller.enqueue(typeof chunk === 'string' ? new TextEncoder().encode(chunk) : new Uint8Array(chunk));
      });
      nodeStream.on('end', () => {
        controller.close();
      });
      nodeStream.on('error', (err) => {
        controller.error(err);
      });
    },
    cancel() {
      nodeStream.destroy();
    },
  });

  return new Response(webStream, {
    status: 200,
    headers: {
      'Content-Type': 'video/mp4',
      'Content-Length': String(size),
      'Cache-Control': 'private, no-store',
      'Content-Disposition': `${shouldDownload ? 'attachment' : 'inline'}; filename="${params.id}.mp4"`,
    },
  });
}
