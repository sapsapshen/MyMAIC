import { NextRequest } from 'next/server';
import { buildClassroomPayload, buildScenesFromPptPreview, getGenerationStepsForDraft } from '@/lib/mock';
import { checkRateLimit, createRequestId, getClientIp, jsonError } from '@/lib/server/api-utils';
import {
  generateClassroomStreamBodySchema,
  mapZodIssues,
  type GenerateClassroomStreamBody,
} from '@/lib/server/api-route-schemas';
import { getRequestSession } from '@/lib/server/auth/session';
import { saveServerClassroom } from '@/lib/server/classroom-repo';
import { bootstrapSubjectFromClassroom } from '@/lib/server/learning-paths-repo';
import { hasPaidTeacherAccess } from '@/lib/account';
import type {
  GenerationDoneEvent,
  GenerationErrorEvent,
  GenerationStepEvent,
} from '@/lib/types';

function sse(data: GenerationStepEvent | GenerationDoneEvent | GenerationErrorEvent) {
  return `data: ${JSON.stringify(data)}\n\n`;
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildGenerationStepsForStream(draft: GenerateClassroomStreamBody['draft']) {
  return getGenerationStepsForDraft(draft).filter(
    (step) => step.id !== 'pdf-analysis' && step.id !== 'web-search',
  );
}

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'generate-classroom-stream', startMs } as const;
  const session = await getRequestSession(request);
  if (!session || !hasPaidTeacherAccess(session)) {
    return jsonError(requestId, 'Teacher subscription required to generate classrooms.', 403, 'AUTH_TEACHER_REQUIRED', undefined, logContext);
  }
  const ip = getClientIp(request);
  const rate = checkRateLimit({ key: 'generate-classroom-stream', identifier: ip, limit: 30, windowMs: 60_000 });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  const body = (await request.json().catch(() => null)) as GenerateClassroomStreamBody | null;
  const parsedBody = generateClassroomStreamBodySchema.safeParse(body || {});
  if (!parsedBody.success) {
    return jsonError(
      requestId,
      'Invalid generation stream payload.',
      400,
      'GENERATION_STREAM_INVALID_PAYLOAD',
      { issues: mapZodIssues(parsedBody.error.issues) },
      logContext,
    );
  }
  const payload = parsedBody.data;

  const encoder = new TextEncoder();
  const steps = buildGenerationStepsForStream(payload.draft);

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for (const step of steps) {
          controller.enqueue(
            encoder.encode(
              sse({
                type: 'step',
                stepId: step.id,
                statusMessage: step.description,
              }),
            ),
          );
          await wait(380);
        }

        const classroomScenes = payload.pptPreview?.slides?.length
          ? buildScenesFromPptPreview(payload.pptPreview)
          : undefined;
        const classroom = buildClassroomPayload(payload.classroomId, payload.classroomTitle, payload.draft, {
          scenes: classroomScenes,
        });
        await saveServerClassroom(classroom, session.uid);

        // Study-Mate integration (Phase 1): derive the learner's prerequisite
        // path from the classroom that was just generated.
        //
        // Deterministic and cheap — a classroom scene sequence *is* a teaching
        // order — so this runs inline rather than adding a step to the stream.
        // Failures are swallowed on purpose: a missing learning path must never
        // turn a successful classroom generation into an error, and the teacher
        // can always create the subject explicitly from the panel.
        try {
          await bootstrapSubjectFromClassroom(session.uid, classroom);
        } catch (error) {
          console.warn('[learning-path] bootstrap failed after classroom generation', {
            classroomId: classroom.id,
            message: error instanceof Error ? error.message : String(error),
          });
        }

        controller.enqueue(
          encoder.encode(
            sse({
              type: 'done',
              classroom,
            }),
          ),
        );
      } catch (error) {
        controller.enqueue(
          encoder.encode(
            sse({
              type: 'error',
              message: error instanceof Error ? error.message : 'Generation failed unexpectedly.',
            }),
          ),
        );
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
