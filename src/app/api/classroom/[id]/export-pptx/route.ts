import { NextRequest } from 'next/server';
import { getRequestSession } from '@/lib/server/auth/session';
import { getServerClassroom } from '@/lib/server/classroom-repo';
import { createRequestId, jsonError } from '@/lib/server/api-utils';
import { exportClassroomToPptx, type ClassroomSlide } from '@/lib/classroom-export';
import { hasPaidTeacherAccess } from '@/lib/account';
import type { GeneratedScene } from '@/lib/types';

const MAX_EXPORT_SCENES = 120;
const MAX_BULLETS_PER_SLIDE = 12;
const MAX_TEXT_CHARS = 500;
const MAX_CLASSROOM_BYTES = 512_000;

function clampText(value: string | null | undefined) {
  return (value ?? '').trim().slice(0, MAX_TEXT_CHARS);
}

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const request = _request;
  const requestId = createRequestId();
  const startMs = Date.now();
  const logContext = { request, routeKey: 'classroom-export-pptx', startMs } as const;
  const session = await getRequestSession(request);

  if (!session) {
    return jsonError(requestId, 'Please sign in before exporting PPTX.', 401, 'AUTH_NOT_AUTHENTICATED', undefined, logContext);
  }

  if (!hasPaidTeacherAccess(session)) {
    return jsonError(requestId, 'Teacher subscription required to export PPTX.', 403, 'AUTH_TEACHER_REQUIRED', undefined, logContext);
  }

  const { id } = await context.params;
  const classroom = await getServerClassroom(id, session.uid);

  if (!classroom) {
    return jsonError(requestId, 'Classroom not found', 404, 'CLASSROOM_NOT_FOUND', undefined, logContext);
  }

  if (Buffer.byteLength(JSON.stringify(classroom), 'utf8') > MAX_CLASSROOM_BYTES) {
    return jsonError(requestId, 'Classroom export payload is too large.', 413, 'PPTX_EXPORT_TOO_LARGE', undefined, logContext);
  }

  try {
    const body = await _request.json().catch(() => ({}));
    const { includeSpeakerNotes = true } = body as { includeSpeakerNotes?: boolean };

    if ((classroom.scenes?.length ?? 0) > MAX_EXPORT_SCENES) {
      return jsonError(requestId, 'Classroom has too many scenes to export as a single PPTX.', 413, 'PPTX_EXPORT_TOO_MANY_SCENES', undefined, logContext);
    }

    // Convert classroom scenes to export slides
    const slides: ClassroomSlide[] = (classroom.scenes ?? []).map((scene: GeneratedScene) => ({
      title: clampText(scene.title) || 'Slide',
      bullets: ((scene.beats?.length ? scene.beats : [scene.summary]) ?? [])
        .map((beat) => clampText(beat))
        .filter(Boolean)
        .slice(0, MAX_BULLETS_PER_SLIDE),
    }));

    if (slides.length === 0) {
      slides.push({
        title: 'Classroom Overview',
        bullets: [classroom.title ?? 'Untitled classroom session'],
      });
    }

    const pptxBytes = await exportClassroomToPptx({
      title: classroom.title ?? 'MyMAIC Classroom',
      language: 'en-US',
      slides,
      includeSpeakerNotes,
    });

    const bytes = Buffer.from(pptxBytes);

    const filename = `${(classroom.title ?? 'classroom')
      .replace(/[^a-zA-Z0-9\u4e00-\u9fa5]+/g, '-')
      .slice(0, 40)}.pptx`;

    return new Response(bytes, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'X-Request-Id': requestId,
      },
    });
  } catch (err) {
    console.error('[classroom-export-pptx]', err);
    return jsonError(
      requestId,
      'Failed to generate PPTX',
      500,
      'PPTX_EXPORT_FAILED',
      undefined,
      logContext,
    );
  }
}
