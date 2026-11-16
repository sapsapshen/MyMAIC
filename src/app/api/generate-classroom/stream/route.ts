import { NextRequest } from 'next/server';
import { getGenerationStepsForDraft } from '@/lib/mock';
import { checkRateLimit, createRequestId, getClientIp, jsonError } from '@/lib/server/api-utils';
import {
  generateClassroomStreamBodySchema,
  mapZodIssues,
  type GenerateClassroomStreamBody,
} from '@/lib/server/api-route-schemas';
import { getRequestSession } from '@/modules/identity';
import { saveServerClassroom } from '@/lib/server/classroom-repo';
import { getVideoGenerationTask } from '@/lib/server/video-task-status';
import { bootstrapSubjectFromClassroom } from '@/lib/server/learning-paths-repo';
import { hasPaidTeacherAccess } from '@/lib/account';
import { generateClassroom } from '@/modules/generation';
import type {
  GenerationDoneEvent,
  GenerationErrorEvent,
  GenerationStepEvent,
} from '@/lib/types';

export const runtime = 'nodejs';

function sse(data: GenerationStepEvent | GenerationDoneEvent | GenerationErrorEvent) {
  return `data: ${JSON.stringify(data)}\n\n`;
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
      const emitStep = (stepId: GenerationStepEvent['stepId'], statusMessage: string) => {
        const step = steps.find((candidate) => candidate.id === stepId);
        if (!step) return;
        controller.enqueue(encoder.encode(sse({ type: 'step', stepId, statusMessage })));
      };

      try {
        const result = await generateClassroom({
          classroomId: payload.classroomId,
          classroomTitle: payload.classroomTitle,
          draft: payload.draft,
          sources: payload.sources ?? [],
          parsedPdf: payload.parsedPdf ?? null,
          pptPreview: payload.pptPreview ?? null,
        }, {
          onStep: emitStep,
        });

        // The deck and the finished video ride along in the classroom record: browsers keep their
        // own copies, but a classroom opened elsewhere would otherwise have no slides and no
        // playable video.
        const videoTask = payload.videoGenerationTaskId
          ? await getVideoGenerationTask(payload.videoGenerationTaskId).catch(() => null)
          : null;
        const generatedVideo = videoTask?.status === 'completed' && videoTask.outputUrl
          ? {
              classroomId: payload.classroomId,
              classroomTitle: result.classroom.title,
              outputUrl: videoTask.outputUrl,
              mode: videoTask.mode,
              renderEngine: videoTask.renderEngine,
              taskId: videoTask.id,
              updatedAt: Date.now(),
            }
          : null;
        const classroomWithPreview = {
          ...result.classroom,
          pptPreview: payload.pptPreview ?? null,
          ...(payload.videoGenerationTaskId ? { videoTaskId: payload.videoGenerationTaskId } : {}),
          ...(generatedVideo ? { generatedVideo } : {}),
        };
        await saveServerClassroom(classroomWithPreview, session.uid);

        // A classroom scene sequence is a teaching order, so the learner path can
        // be derived inline. A bootstrap failure must not fail generation.
        try {
          await bootstrapSubjectFromClassroom(session.uid, result.classroom);
        } catch (error) {
          console.warn('[learning-path] bootstrap failed after classroom generation', {
            classroomId: result.classroom.id,
            message: error instanceof Error ? error.message : String(error),
          });
        }

        controller.enqueue(
          encoder.encode(
            sse({
              type: 'done',
              classroom: classroomWithPreview,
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
