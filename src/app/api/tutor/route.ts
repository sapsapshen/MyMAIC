import { NextRequest } from 'next/server';
import {
  checkRateLimit,
  createRequestId,
  getClientIp,
  jsonError,
  jsonSuccess,
  parseJsonBody,
} from '@/lib/server/api-utils';
import {
  createTutorSession,
  loadTutorSession,
  runTutorReply,
  generateLearningInsights,
  generateCoWriterDraft,
  polishCoWriterDraft,
  generateStudentNavigatorArtifacts,
  listTutorSessions,
  generateReviewQuiz,
  startDiagnosis,
  evaluateAnswer,
  getDiagnosisSummary,
  scoreReviewQuiz,
  listCapabilities,
} from '@/lib/server/tutor';
import { z } from 'zod';
import { getRequestSession } from '@/modules/identity';
import { getCreditBalance } from '@/modules/billing';

/**
 * 前端为「未绑定形态」生成的一次性学习者标识前缀（`standalone-<ts>-<rand>`）。
 * 与 `src/app/tutor/TutorPageClient.tsx` 的同名常量必须一致——改一处就要改两处。
 * K-14 用它区分「匿名临时 id」与「别人的真实 learnerId」：前者库里没有画像材料，
 * 放行；后者会读到他人画像，必须 403。
 */
const STANDALONE_LEARNER_PREFIX = 'standalone-';

/* ============================================================
   GET — list sessions or load a specific session
   ============================================================ */
export async function GET(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'tutor', startMs } as const;
  const ip = getClientIp(request);
  const rate = checkRateLimit({ key: 'tutor', identifier: ip, limit: 60, windowMs: 60_000 });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  const { searchParams } = new URL(request.url);
  const learnerId = searchParams.get('learnerId');
  const sessionId = searchParams.get('sessionId');

  if (sessionId) {
    const session = await loadTutorSession(sessionId);
    if (!session) {
      return jsonError(requestId, 'Session not found', 404, 'TUTOR_SESSION_NOT_FOUND', undefined, logContext);
    }
    return jsonSuccess(requestId, { session }, 200, logContext);
  }

  if (learnerId) {
    const sessions = await listTutorSessions(learnerId);
    return jsonSuccess(requestId, { sessions }, 200, logContext);
  }

  return jsonSuccess(requestId, { capabilities: listCapabilities() }, 200, logContext);
}

/* ============================================================
   POST — create session, send message, or run capability
   ============================================================ */
const createSessionSchema = z.object({
  action: z.literal('create-session'),
  learnerId: z.string().min(1),
  linkedClassroomId: z.string().optional(),
  knowledgeBaseId: z.string().optional(),
  uiLanguage: z.enum(['zh-CN', 'en-US', 'es-ES']).optional(),
  initialCapabilities: z.array(z.enum(['post-class-qna', 'weakness-diagnosis', 'review-quiz', 'deep-research', 'socratic-dialogue'])).optional(),
  initialMessages: z.array(z.object({
    id: z.string(),
    role: z.enum(['user', 'tutor', 'system', 'teacher', 'assistant', 'student']),
    text: z.string(),
    timestamp: z.number(),
    metadata: z.record(z.string(), z.unknown()).optional(),
  })).optional(),
});

const classroomAgentSchema = z.object({
  id: z.string(),
  name: z.string(),
  role: z.enum(['teacher', 'assistant', 'student']),
  persona: z.string(),
  accentColor: z.string(),
});

const classroomHistorySchema = z.object({
  id: z.string(),
  role: z.enum(['teacher', 'assistant', 'student']),
  speaker: z.string(),
  text: z.string(),
  createdAt: z.number(),
});

const sendMessageSchema = z.object({
  action: z.literal('send-message'),
  sessionId: z.string().min(1),
  message: z.string().min(1),
  capability: z.enum(['post-class-qna', 'weakness-diagnosis', 'review-quiz', 'deep-research', 'socratic-dialogue']).optional(),
  classroomContext: z.object({
    classroomId: z.string().min(1),
    classroomTitle: z.string().optional(),
    subject: z.string().optional(),
    updatedAt: z.number().optional(),
    agents: z.array(classroomAgentSchema),
    history: z.array(classroomHistorySchema).optional(),
  }).optional(),
});

const generateQuizSchema = z.object({
  action: z.literal('generate-quiz'),
  learnerId: z.string().min(1),
  concept: z.string().optional(),
  questionCount: z.number().int().min(1).max(10).optional(),
});

const startDiagnosisSchema = z.object({
  action: z.literal('start-diagnosis'),
  learnerId: z.string().min(1),
  concept: z.string().optional(),
});

const submitDiagnosisSchema = z.object({
  action: z.literal('submit-diagnosis'),
  session: z.object({
    learnerId: z.string(),
    concept: z.string(),
    questions: z.array(z.any()),
    currentIndex: z.number(),
    answers: z.array(z.object({ questionId: z.string(), correct: z.boolean() })),
  }),
  questionId: z.string(),
  answer: z.string(),
});

const scoreQuizSchema = z.object({
  action: z.literal('score-quiz'),
  quiz: z.any(),
  answers: z.array(z.object({ questionId: z.string(), answer: z.union([z.string(), z.array(z.string())]) })),
});

const coWriterOutputTypeSchema = z.enum([
  'summary-article',
  'topic-report',
  'knowledge-graph',
  'revision-notes',
  'glossary',
  'question-bank',
]);

const generateCoWriterDraftSchema = z.object({
  action: z.literal('generate-cowriter-draft'),
  uiLanguage: z.enum(['zh-CN', 'en-US', 'es-ES']),
  outputType: coWriterOutputTypeSchema,
  studentGoal: z.string().max(2400).optional(),
  classroomId: z.string().min(1).optional(),
  contextDigest: z.string().min(1),
});

const polishCoWriterDraftSchema = z.object({
  action: z.literal('polish-cowriter-draft'),
  uiLanguage: z.enum(['zh-CN', 'en-US', 'es-ES']),
  outputType: coWriterOutputTypeSchema,
  studentGoal: z.string().max(2400).optional(),
  classroomId: z.string().min(1).optional(),
  contextDigest: z.string().min(1),
  draft: z.string().min(1),
});

const studentNavigatorSchema = z.object({
  action: z.literal('generate-student-navigator'),
  uiLanguage: z.enum(['zh-CN', 'en-US', 'es-ES']),
  contextDigest: z.string().min(1),
  learnerGoal: z.string().max(2400).optional(),
  learnerStage: z.string().max(64).optional(),
  scenarioPrompt: z.string().max(2400).optional(),
  stakeholderRoles: z.array(z.string().min(1).max(120)).max(8).optional(),
});

const learningInsightsSchema = z.object({
  action: z.literal('generate-learning-insights'),
  sessionId: z.string().min(1).optional(),
  learnerId: z.string().min(1),
  uiLanguage: z.enum(['zh-CN', 'en-US', 'es-ES']).optional(),
  classroomContext: z.object({
    classroomId: z.string().min(1).optional(),
    classroomTitle: z.string().optional(),
    subject: z.string().optional(),
    scenes: z.array(z.object({
      title: z.string().min(1),
      summary: z.string().optional(),
    })).optional(),
    sources: z.array(z.object({
      title: z.string().min(1),
      kind: z.string().optional(),
    })).optional(),
    transcript: z.array(z.object({
      speaker: z.string().min(1),
      role: z.enum(['teacher', 'assistant', 'student']).optional(),
      text: z.string().min(1),
    })).optional(),
    agents: z.array(z.object({
      name: z.string().optional(),
      role: z.enum(['teacher', 'assistant', 'student']),
    })).optional(),
  }).optional(),
  diagnosisSummary: z.object({
    concept: z.string().min(1),
    total: z.number().int().min(1),
    correct: z.number().int().min(0),
    masteryLevel: z.enum(['weak', 'developing', 'strong']),
  }).optional(),
  quizScore: z.object({
    score: z.number().min(0),
    totalPoints: z.number().min(1),
    percentage: z.number().min(0).max(100),
    weakAreas: z.array(z.string()),
  }).optional(),
}).superRefine((value, context) => {
  if (value.diagnosisSummary && value.diagnosisSummary.correct > value.diagnosisSummary.total) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['diagnosisSummary', 'correct'],
      message: 'diagnosisSummary.correct cannot exceed diagnosisSummary.total',
    });
  }

  if (value.quizScore) {
    if (value.quizScore.score > value.quizScore.totalPoints) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['quizScore', 'score'],
        message: 'quizScore.score cannot exceed quizScore.totalPoints',
      });
    }

    const expectedPercentage = Number(((value.quizScore.score / value.quizScore.totalPoints) * 100).toFixed(1));
    const delta = Math.abs(expectedPercentage - value.quizScore.percentage);
    if (delta > 1) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['quizScore', 'percentage'],
        message: 'quizScore.percentage must align with score and totalPoints',
      });
    }
  }
});

const postSchema = z.union([
  createSessionSchema,
  sendMessageSchema,
  generateQuizSchema,
  startDiagnosisSchema,
  submitDiagnosisSchema,
  scoreQuizSchema,
  learningInsightsSchema,
  generateCoWriterDraftSchema,
  polishCoWriterDraftSchema,
  studentNavigatorSchema,
]);

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'tutor', startMs } as const;

  // 这条路由的每个 action 都会调 LLM。匿名可调等于把模型密钥挂在门口：
  // 先要登录态，再谈限流（限流拦得住频率，拦不住成本）。
  const claims = await getRequestSession(request);
  if (!claims) {
    return jsonError(
      requestId,
      'Please sign in before using the tutor.',
      401,
      'AUTH_NOT_AUTHENTICATED',
      undefined,
      logContext,
    );
  }

  // 登录不等于有权益。注册接口 201 直接下发 cookie，没有邮箱验证、没有限流，
  // 所以「有账号」的成本就是一次 POST。这里必须要求订阅或额度，
  // 否则匿名白嫖只是换成了「自己填个邮箱就能白嫖」。
  //
  // K-14 顺序说明：这一步**必须晚于** learnerId 归属校验（下面 `TUTOR_LEARNER_MISMATCH`），
  // 否则越权请求会先撞 402「额度不足」，把「你在读别人画像」掩盖成「你没充值」，
  // 既误导客户端也让审计看不到越权尝试。

  const ip = getClientIp(request);
  const rate = checkRateLimit({ key: 'tutor', identifier: ip, limit: 30, windowMs: 60_000 });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  const body = await parseJsonBody<unknown>(request);
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(requestId, 'Invalid payload', 400, 'TUTOR_INVALID_PAYLOAD', {
      issues: parsed.error.issues,
    }, logContext);
  }

  try {
    const data = parsed.data;

    // K-14（P1，数据泄露）：tutor 的 learnerId 语义是「学习者标识」，合法来源只有两种——
    //   ① 本人会话 uid：登录用户读自己的画像；
    //   ② `standalone-*` 匿名临时 id：前端为未绑定形态生成的，库里没有画像材料。
    // 其余一律拒绝。改造前这里的 learnerId 直通下游 createTutorSession / generateReviewQuiz /
    // startDiagnosis，而那两个能力层会用它调 withLearnerProfile 注入画像——结果是登录用户 A
    // 用自己的额度（getCreditBalance(claims.uid)）却读到 B 的画像。
    // 不静默改写成 claims.uid：那会让客户端以为在操作别人的空间，掩盖越权尝试。
    // 只有带 learnerId 的 action 才校验（send-message 等分支没有这个字段）。
    const requestedLearnerId = (data as { learnerId?: string }).learnerId;
    // Older clients sent the classroom id in this field. It is not a learner
    // and it never identified another person's profile, so map it to the
    // caller instead of answering 403 -- the alternative is a dead "quiz"
    // button for every classroom suggestion without an owner id.
    const requestedIsClassroom = Boolean(requestedLearnerId?.startsWith('classroom-'));
    if (
      requestedLearnerId
      && !requestedIsClassroom
      && requestedLearnerId !== claims.uid
      && !requestedLearnerId.startsWith(STANDALONE_LEARNER_PREFIX)
    ) {
      return jsonError(
        requestId,
        'learnerId does not belong to the current session',
        403,
        'TUTOR_LEARNER_MISMATCH',
        undefined,
        logContext,
      );
    }

    // 校验已通过：requestedLearnerId 要么等于 claims.uid，要么是 standalone-* 临时 id。
    // 下游一律用这个值——否则 standalone 用户会被强制写成 uid，与上面的豁免前后不一致
    // （豁免允许它存在，下游却不认它，等于豁免形同虚设）。
    const effectiveLearnerId = requestedIsClassroom ? claims.uid : (requestedLearnerId ?? claims.uid);

    // 登录不等于有权益（原逻辑，位置后移：见上方 K-14 顺序说明）。
    if (claims.entitlements.length === 0) {
      const creditBalance = await getCreditBalance(claims.uid);
      if (creditBalance <= 0) {
        return jsonError(
          requestId,
          'A subscription or a lesson credit is required to use the tutor.',
          402,
          'SUBSCRIPTION_OR_CREDIT_REQUIRED',
          { packsUrl: '/api/billing/packs' },
          logContext,
        );
      }
    }

    switch (data.action) {
      case 'create-session': {
        const session = await createTutorSession(effectiveLearnerId, {
          linkedClassroomId: data.linkedClassroomId,
          knowledgeBaseId: data.knowledgeBaseId,
          uiLanguage: data.uiLanguage,
          initialCapabilities: data.initialCapabilities,
          initialMessages: data.initialMessages,
        });
        return jsonSuccess(requestId, { session }, 201, logContext);
      }

      case 'send-message': {
        const result = await runTutorReply({
          sessionId: data.sessionId,
          message: data.message,
          capability: data.capability,
          classroomContext: data.classroomContext,
        });
        return jsonSuccess(requestId, result, 200, logContext);
      }

      case 'generate-quiz': {
        const quiz = await generateReviewQuiz(effectiveLearnerId, {
          concept: data.concept,
          questionCount: data.questionCount,
          language: claims.language,
        });
        if (!quiz) {
          return jsonError(requestId, 'No weak concepts found to generate quiz', 400, 'TUTOR_NO_WEAK_CONCEPTS', undefined, logContext);
        }
        return jsonSuccess(requestId, { quiz }, 200, logContext);
      }

      case 'start-diagnosis': {
        const diagnosis = await startDiagnosis(effectiveLearnerId, data.concept, claims.language);
        if (!diagnosis) {
          return jsonError(requestId, 'No weak concepts found to diagnose', 400, 'TUTOR_NO_WEAK_CONCEPTS', undefined, logContext);
        }
        return jsonSuccess(requestId, { diagnosis }, 200, logContext);
      }

      case 'submit-diagnosis': {
        const result = evaluateAnswer(data.session, data.questionId, data.answer);
        const summary = getDiagnosisSummary(data.session);
        return jsonSuccess(requestId, { result, summary }, 200, logContext);
      }

      case 'score-quiz': {
        const result = scoreReviewQuiz(data.quiz, data.answers);
        return jsonSuccess(requestId, { result }, 200, logContext);
      }

      case 'generate-cowriter-draft': {
        const result = await generateCoWriterDraft({
          uiLanguage: data.uiLanguage,
          outputType: data.outputType,
          studentGoal: data.studentGoal,
          classroomId: data.classroomId,
          contextDigest: data.contextDigest,
        });
        return jsonSuccess(requestId, result, 200, logContext);
      }

      case 'polish-cowriter-draft': {
        const result = await polishCoWriterDraft({
          uiLanguage: data.uiLanguage,
          outputType: data.outputType,
          studentGoal: data.studentGoal,
          classroomId: data.classroomId,
          contextDigest: data.contextDigest,
          draft: data.draft,
        });
        return jsonSuccess(requestId, result, 200, logContext);
      }

      case 'generate-student-navigator': {
        const artifacts = await generateStudentNavigatorArtifacts({
          uiLanguage: data.uiLanguage,
          contextDigest: data.contextDigest,
          learnerStage: data.learnerStage,
          learnerGoal: data.learnerGoal,
          scenarioPrompt: data.scenarioPrompt,
          stakeholderRoles: data.stakeholderRoles,
        });
        return jsonSuccess(requestId, { artifacts }, 200, logContext);
      }

      case 'generate-learning-insights': {
        if (data.sessionId) {
          const tutorSession = await loadTutorSession(data.sessionId);
          if (!tutorSession) {
            return jsonError(requestId, 'Session not found', 404, 'TUTOR_SESSION_NOT_FOUND', undefined, logContext);
          }

          if (tutorSession.learnerId !== effectiveLearnerId) {
            return jsonError(requestId, 'Learner does not match session', 400, 'TUTOR_LEARNER_SESSION_MISMATCH', undefined, logContext);
          }

          if (
            tutorSession.linkedClassroomId
            && data.classroomContext?.classroomId !== tutorSession.linkedClassroomId
          ) {
            return jsonError(requestId, 'Classroom does not match session', 400, 'TUTOR_CLASSROOM_SESSION_MISMATCH', undefined, logContext);
          }
        }

        const insights = await generateLearningInsights({
          learnerId: effectiveLearnerId,
          uiLanguage: data.uiLanguage,
          classroomContext: data.classroomContext,
          diagnosisSummary: data.diagnosisSummary,
          quizScore: data.quizScore,
        });
        return jsonSuccess(requestId, { insights }, 200, logContext);
      }

      default:
        return jsonError(requestId, 'Unknown action', 400, 'TUTOR_UNKNOWN_ACTION', undefined, logContext);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return jsonError(requestId, message, 500, 'TUTOR_OPERATION_FAILED', undefined, logContext);
  }
}
