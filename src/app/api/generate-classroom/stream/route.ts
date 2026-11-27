import { NextRequest } from 'next/server';
import { getGenerationStepsForDraft, mockApiError, type MockApiErrorKey } from '@/lib/mock';
import type { UiLanguage } from '@/lib/i18n';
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
import { consumeCredit, getCreditBalance, refundCredit } from '@/modules/billing';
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

function buildGenerationStepsForStream(draft: GenerateClassroomStreamBody['draft'], language: UiLanguage) {
  return getGenerationStepsForDraft(draft, language).filter(
    (step) => step.id !== 'pdf-analysis' && step.id !== 'web-search',
  );
}

function localizedError(language: UiLanguage, key: MockApiErrorKey, detail?: string): string {
  const base = mockApiError(language, key);
  return detail ? `${base} ${detail}` : base;
}

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'generate-classroom-stream', startMs } as const;
  const session = await getRequestSession(request);

  // 先解析请求体，才能按客户端语言返回三语错误；签名校验顺序不变。
  const requestBody = (await request.json().catch(() => null)) as GenerateClassroomStreamBody | null;
  const language: UiLanguage = requestBody?.language ?? 'zh-CN';
  if (!session) {
    return jsonError(requestId, localizedError(language, 'signInRequired'), 401, 'AUTH_NOT_AUTHENTICATED', undefined, logContext);
  }

  // 两条付费路径：教师订阅（不限次）或预付额度（按次扣）。
  // 额度余额不进 session 令牌 —— 令牌 30 天有效，余额要实时准确，所以每次查库。
  const hasSubscription = hasPaidTeacherAccess(session);
  const creditBalance = hasSubscription ? 0 : await getCreditBalance(session.uid);
  const paidWithCredit = !hasSubscription && creditBalance > 0;
  if (!hasSubscription && !paidWithCredit) {
    return jsonError(
      requestId,
      localizedError(language, 'teacherOrCreditRequired'),
      402,
      'SUBSCRIPTION_OR_CREDIT_REQUIRED',
      { packsUrl: '/api/billing/packs' },
      logContext,
    );
  }
  const ip = getClientIp(request);
  const rate = checkRateLimit({ key: 'generate-classroom-stream', identifier: ip, limit: 30, windowMs: 60_000 });
  if (!rate.allowed) {
    return jsonError(requestId, localizedError(language, 'tooManyRequests'), 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  const parsedBody = generateClassroomStreamBodySchema.safeParse(requestBody || {});
  if (!parsedBody.success) {
    return jsonError(
      requestId,
      localizedError(language, 'invalidPayload'),
      400,
      'GENERATION_STREAM_INVALID_PAYLOAD',
      { issues: mapZodIssues(parsedBody.error.issues) },
      logContext,
    );
  }
  const payload = parsedBody.data;

  // 先把步骤算完再预占：buildGenerationStepsForStream 若在此处抛错，
  // 那时还没有扣额度，不会出现「预占成功、对象没建起来、额度被吞」。
  const encoder = new TextEncoder();
  const steps = buildGenerationStepsForStream(payload.draft, language);

  // 预占额度：余额检查与扣减之间原本隔着几十秒生成窗口，N 个并发请求会同时
  // 看到 balance=1、全都生成成功、只有一个扣款成功 —— 1 份额度换 N 节课。
  // 预占把这个窗口关掉；落库成功才算交付，失败则回补。
  let reservedGrantId: string | null = null;
  if (!hasSubscription) {
    reservedGrantId = await consumeCredit({
      userId: session.uid,
      reason: 'classroom-generation',
      reference: payload.classroomId,
    });
    if (!reservedGrantId) {
      return jsonError(
        requestId,
        localizedError(language, 'creditExhausted'),
        402,
        'CREDIT_EXHAUSTED',
        { packsUrl: '/api/billing/packs' },
        logContext,
      );
    }
  }
  let classroomSaved = false;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let failureMessage: string | null = null;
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
        // 额度已在生成前预占，落库成功即视为交付，不再扣减。
        classroomSaved = true;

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
        // 只记录错误；额度回补与错误事件统一放到 finally，避免回补失败或
        // enqueue 抛错时漏退额度。失败请求绝不能扣用户的课时。
        failureMessage = localizedError(
          language,
          'generationFailed',
          error instanceof Error ? error.message : undefined,
        );
      } finally {
        if (reservedGrantId && !classroomSaved) {
          await refundCredit(reservedGrantId, payload.classroomId).catch((refundError: unknown) => {
            console.error('[generate-classroom] credit refund failed', {
              reservedGrantId,
              message: refundError instanceof Error ? refundError.message : String(refundError),
            });
          });
        }
        if (failureMessage) {
          try {
            controller.enqueue(encoder.encode(sse({ type: 'error', message: failureMessage })));
          } catch (enqueueError) {
            console.warn('[generate-classroom] error event could not be enqueued', enqueueError);
          }
        }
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
