/**
 * Review Quiz Generator — Phase 3
 *
 * Generates spaced-repetition-style quizzes targeting weak concepts.
 */

import { callDeepSeekJson } from '@/modules/kernel';
import { getOrCreateLearnerProfile } from '@/lib/server/memory';
import type { QuizQuestion, QuizQuestionType } from '@/lib/types';
import { withLearnerProfile } from '@/lib/server/learner-profile';

export interface ReviewQuiz {
  quizId: string;
  learnerId: string;
  concept: string;
  questions: QuizQuestion[];
  createdAt: number;
}

export async function generateReviewQuiz(
  learnerId: string,
  options: {
    concept?: string;
    questionCount?: number;
    includeExplanations?: boolean;
    /** 画像块的语言。由调用方从会话里取（/api/tutor → claims.language）。 */
    language?: string;
  } = {},
): Promise<ReviewQuiz | null> {
  const profile = await getOrCreateLearnerProfile(learnerId);
  const concept = options.concept || profile.weakConcepts[0];

  if (!concept) {
    return null;
  }

  const count = Math.min(options.questionCount ?? 5, 10);
  const questions = await generateQuestionsForConcept(
    concept,
    count,
    profile.preferredStyle,
    options.includeExplanations,
    learnerId,
    options.language,
  );

  return {
    quizId: `review-${learnerId}-${Date.now()}`,
    learnerId,
    concept,
    questions,
    createdAt: Date.now(),
  };
}

async function generateQuestionsForConcept(
  concept: string,
  count: number,
  style: 'step-by-step' | 'overview-first' | 'analogy-driven' | 'practice-heavy',
  includeExplanations: boolean | undefined,
  /** 画像来自它；复习题要贴着这个 learner 已暴露的误区，而不是通用题库。 */
  learnerId: string,
  /** 画像块语言。由调用方从会话取（/api/tutor → claims.language）；缺省走 withLearnerProfile 默认。 */
  language?: string,
): Promise<QuizQuestion[]> {
  const styleHints: Record<typeof style, string> = {
    'step-by-step': 'Each question should build on the previous. Provide scaffolding.',
    'overview-first': 'Start with a big-picture question, then ask for details.',
    'analogy-driven': 'Use analogies to make abstract concepts concrete.',
    'practice-heavy': 'Emphasize calculation, application, and hands-on problems.',
  };

  try {
    const response = await callDeepSeekJson<{
      questions: Array<{
        type: QuizQuestionType;
        question: string;
        options?: string[];
        correctAnswer: string | string[];
        explanation?: string;
        points?: number;
      }>;
    }>(
      [
        {
          role: 'system',
          content: (
            await withLearnerProfile(
              [
                'You generate review quiz questions for spaced repetition. Return strict JSON with key "questions". Mix single-choice and short-answer questions.',
              ],
              learnerId,
              { ...(language ? { language: language as never } : {}) },
            )
          ).join('\n\n'),
        },
        {
          role: 'user',
          content: [
            `Concept: ${concept}`,
            `Number of questions: ${count}`,
            `Learner style: ${style} (${styleHints[style]})`,
            'Generate questions that target common misconceptions.',
            'For single-choice: provide 4 options.',
            'For short-answer: keep the expected answer to 1-3 words.',
          ].join('\n\n'),
        },
      ],
      {
        temperature: 0.5,
        maxTokens: 1200,
      },
    );

    return (response.questions || []).map((q, i) => ({
      id: `q-${concept}-${i}`,
      type: q.type || 'single-choice',
      question: q.question,
      options: q.options,
      correctAnswer: q.correctAnswer,
      explanation: includeExplanations ? q.explanation : undefined,
      points: q.points ?? 10,
    }));
  } catch {
    // Fallback quiz
    return Array.from({ length: count }).map((_, i) => ({
      id: `q-${concept}-${i}`,
      type: 'single-choice' as QuizQuestionType,
      question: `Review question ${i + 1} about "${concept}"`,
      options: ['A', 'B', 'C', 'D'],
      correctAnswer: 'A',
      explanation: 'Fallback explanation.',
      points: 10,
    }));
  }
}

/**
 * Score a completed review quiz and return results.
 */
export function scoreReviewQuiz(
  quiz: ReviewQuiz,
  answers: Array<{ questionId: string; answer: string | string[] }>,
): {
  score: number;
  totalPoints: number;
  percentage: number;
  weakAreas: string[];
} {
  let score = 0;
  let totalPoints = 0;
  const missedConcepts = new Set<string>();

  for (const question of quiz.questions) {
    totalPoints += question.points;
    const userAnswer = answers.find((a) => a.questionId === question.id);
    if (!userAnswer) {
      missedConcepts.add(question.question);
      continue;
    }

    const isCorrect = Array.isArray(question.correctAnswer)
      ? JSON.stringify((userAnswer.answer as string[]).sort()) === JSON.stringify(question.correctAnswer.sort())
      : String(userAnswer.answer).trim().toLowerCase() === String(question.correctAnswer).trim().toLowerCase();

    if (isCorrect) {
      score += question.points;
    } else {
      missedConcepts.add(question.question);
    }
  }

  return {
    score,
    totalPoints,
    percentage: totalPoints > 0 ? Math.round((score / totalPoints) * 100) : 0,
    weakAreas: Array.from(missedConcepts).slice(0, 3),
  };
}
