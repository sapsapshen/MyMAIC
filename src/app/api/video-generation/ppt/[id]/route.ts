import { readFile } from 'node:fs/promises';
import { NextRequest } from 'next/server';
import { createRequestId, jsonError } from '@/lib/server/api-utils';
import { resolveStoredPptDeck } from '@/lib/server/pptx-preview-extractor';
import { getRequestSession } from '@/lib/server/auth/session';
import { hasPaidTeacherAccess } from '@/lib/account';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, context: RouteContext) {
  const requestId = createRequestId();
  const startMs = Date.now();
  const logContext = { request, routeKey: 'video-generation-ppt-output', startMs } as const;
  const params = await context.params;
  const resolved = await resolveStoredPptDeck(params.id);
  if (!resolved) {
    return jsonError(requestId, 'PPT output not found', 404, 'VIDEO_PPT_OUTPUT_NOT_FOUND', undefined, logContext);
  }

  const shouldDownload = request.nextUrl.searchParams.get('download') === '1';
  if (shouldDownload) {
    const session = await getRequestSession(request);
    if (!session) {
      return jsonError(requestId, 'Please sign in before downloading PPTX.', 401, 'AUTH_NOT_AUTHENTICATED', undefined, logContext);
    }
    if (!hasPaidTeacherAccess(session)) {
      return jsonError(requestId, 'Paid teacher access is required to download generated PPTX.', 403, 'AUTH_TEACHER_REQUIRED', undefined, logContext);
    }
  }
  const bytes = await readFile(resolved.filePath);
  const isLegacyPpt = resolved.ext === '.ppt';
  
  // 使用简化的文件名，避免 URL 编码问题
  const fileName = `classroom-deck-${params.id.split('-')[0]}${resolved.ext}`;
  const fileNameEncoded = encodeURIComponent(fileName);
  
  return new Response(bytes, {
    status: 200,
    headers: {
      'Content-Type': isLegacyPpt
        ? 'application/vnd.ms-powerpoint'
        : 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'Cache-Control': shouldDownload ? 'private, no-store' : 'public, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': `${shouldDownload ? 'attachment' : 'inline'}; filename="${fileName}"; filename*=UTF-8''${fileNameEncoded}`,
    },
  });
}
