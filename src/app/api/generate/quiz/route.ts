import { NextRequest } from 'next/server';
import { withLearnerProfile } from '@/lib/server/learner-profile';
import { checkRateLimit, createRequestId, getClientIp, jsonError, jsonSuccess, parseJsonBody } from '@/lib/server/api-utils';
import { callDeepSeekJson } from '@/modules/kernel';
import { getRequestSession } from '@/modules/identity';
import type { QuizQuestion, QuizQuestionType } from '@/lib/types';

const QUIZ_LANG_MAP: Record<string, string> = {
  'zh-CN': '简体中文',
  'en-US': 'English',
  'es-ES': 'Español',
};

interface QuizGenerationBody {
  topic: string;
  language: 'zh-CN' | 'en-US' | 'es-ES';
  questionCount?: number;
  questionTypes?: QuizQuestionType[];
}

function buildQuizSystemPrompt(lang: string, questionCount: number, questionTypes: QuizQuestionType[]): string {
  const langLabel = QUIZ_LANG_MAP[lang] ?? 'English';
  const typesStr = questionTypes
    .map((t) => {
      if (t === 'single-choice') return '"single-choice"';
      if (t === 'multiple-choice') return '"multiple-choice"';
      return '"short-answer"';
    })
    .join(', ');

  return `You are an expert quiz designer AI.
Generate exactly ${questionCount} quiz questions about the topic provided.
Each question must be one of these types: ${typesStr}.

Return a strict JSON object with a "questions" array. Each question must have:
- id: unique string (e.g. "q1", "q2")
- type: one of ${typesStr}
- question: string (the question text in ${langLabel})
- options: string[] (only for single-choice and multiple-choice, 2-4 options)
- correctAnswer: string | string[] (the correct option text, or array of correct texts for multiple-choice)
- explanation: string (brief explanation of the correct answer in ${langLabel})
- points: number (1-5, total should be reasonable for the difficulty)

Return only valid JSON. No markdown, no extra text.`;
}

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'generate-quiz', startMs } as const;
  const ip = getClientIp(request);

  const rate = checkRateLimit({
    key: 'generate-quiz',
    identifier: ip,
    limit: 30,
    windowMs: 60_000,
  });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  const body = await parseJsonBody<QuizGenerationBody>(request);

  // P1-4：画像只认服务端会话。无会话时保持匿名可用，但不读任何人的画像。
  const session = await getRequestSession(request).catch((err: unknown) => {
    // 会话读取失败（DB 抖动等）按匿名处理，不让生成接口整体 500；但必须留痕。
    console.warn('[learner-profile] session read failed', err instanceof Error ? err.message : err);
    return null;
  });
  const profileLearnerId = session?.uid ?? null;

  if (!body?.topic || typeof body.topic !== 'string' || body.topic.trim().length === 0) {
    return jsonError(requestId, 'Missing or empty topic', 400, 'MISSING_TOPIC', undefined, logContext);
  }

  const language = ['zh-CN', 'en-US', 'es-ES'].includes(body.language) ? body.language : 'en-US';
  const questionCount = Math.min(Math.max(Number(body.questionCount) || 5, 1), 20);
  const questionTypes: QuizQuestionType[] = (
    body.questionTypes?.filter((t) =>
      ['single-choice', 'multiple-choice', 'short-answer'].includes(t)
    ) ?? ['single-choice']
  );

  const systemPrompt = (
    await withLearnerProfile(
      [buildQuizSystemPrompt(language, questionCount, questionTypes)],
      profileLearnerId,
      { language },
    )
  ).join('\n\n');

  try {
    const response = await callDeepSeekJson<{ questions: QuizQuestion[] }>([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: `Generate ${questionCount} quiz questions about: ${body.topic.trim()}` },
    ]);

    const questions = Array.isArray(response.questions) ? response.questions : [];

    return jsonSuccess(
      requestId,
      { questions, topic: body.topic.trim(), language, questionCount: questions.length },
      200,
      logContext,
    );
  } catch (err) {
    console.error('[generate-quiz]', err);
    return jsonError(
      requestId,
      'Failed to generate quiz',
      500,
      'QUIZ_GENERATION_FAILED',
      { error: err instanceof Error ? err.message : String(err) },
      logContext,
    );
  }
}
