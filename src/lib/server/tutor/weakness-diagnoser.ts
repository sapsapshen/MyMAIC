/**
 * Weakness Diagnoser — Phase 3
 *
 * Generates targeted diagnostic questions based on learner profile weak concepts.
 */

import { callDeepSeekJson } from '@/modules/kernel';
import { getOrCreateLearnerProfile } from '@/lib/server/memory';
import { withLearnerProfile } from '@/lib/server/learner-profile';

export interface DiagnosticQuestion {
  id: string;
  concept: string;
  question: string;
  options?: string[];
  correctAnswer?: string;
  explanation: string;
  hint: string;
}

export interface DiagnosisSession {
  learnerId: string;
  concept: string;
  questions: DiagnosticQuestion[];
  currentIndex: number;
  answers: Array<{ questionId: string; correct: boolean }>;
}

export async function startDiagnosis(
  learnerId: string,
  concept?: string,
  /** 画像块语言。由调用方从会话取（/api/tutor → claims.language）；缺省走 withLearnerProfile 默认。 */
  language?: string,
): Promise<DiagnosisSession | null> {
  const profile = await getOrCreateLearnerProfile(learnerId);
  const targetConcept = concept || profile.weakConcepts[0];

  if (!targetConcept) {
    return null;
  }

  const questions = await generateDiagnosticQuestions(
    targetConcept,
    profile.preferredStyle,
    learnerId,
    language,
  );

  return {
    learnerId,
    concept: targetConcept,
    questions,
    currentIndex: 0,
    answers: [],
  };
}

async function generateDiagnosticQuestions(
  concept: string,
  style: 'step-by-step' | 'overview-first' | 'analogy-driven' | 'practice-heavy',
  /** 画像来自它；诊断题要贴着这个 learner 的已知误区出，而不是通用三连问。 */
  learnerId: string,
  /** 画像块语言（同 startDiagnosis）。 */
  language?: string,
): Promise<DiagnosticQuestion[]> {
  const styleHints: Record<typeof style, string> = {
    'step-by-step': 'Build questions from simple to complex, one step at a time.',
    'overview-first': 'Start with a high-level conceptual question, then drill down.',
    'analogy-driven': 'Use relatable analogies in questions when possible.',
    'practice-heavy': 'Focus on application and problem-solving questions.',
  };

  try {
    const response = await callDeepSeekJson<{
      questions: Array<{
        question: string;
        options: string[];
        correctAnswer: string;
        explanation: string;
        hint: string;
      }>;
    }>(
      [
        {
          role: 'system',
          content: (
            await withLearnerProfile(
              [
                'You generate diagnostic questions to pinpoint learner misunderstandings. Return strict JSON with key "questions" containing 3 items.',
              ],
              learnerId,
              { ...(language ? { language: language as never } : {}) },
            )
          ).join('\n\n'),
        },
        {
          role: 'user',
          content: [
            `Concept to diagnose: ${concept}`,
            `Learner style: ${style} (${styleHints[style]})`,
            'Each question should have 4 options, one correct answer, a short explanation, and a gentle hint.',
            'Questions should progressively reveal whether the learner has a surface misunderstanding or a deep conceptual gap.',
          ].join('\n\n'),
        },
      ],
      {
        temperature: 0.4,
        maxTokens: 800,
      },
    );

    return (response.questions || []).map((q, i) => ({
      id: `diag-${concept}-${i}`,
      concept,
      question: q.question,
      options: q.options,
      correctAnswer: q.correctAnswer,
      explanation: q.explanation,
      hint: q.hint,
    }));
  } catch {
    // Fallback questions
    return [
      {
        id: `diag-${concept}-0`,
        concept,
        question: `What is the core idea behind "${concept}"?`,
        options: ['Option A', 'Option B', 'Option C', 'Option D'],
        correctAnswer: 'Option A',
        explanation: 'This tests foundational understanding.',
        hint: 'Think about the simplest definition.',
      },
      {
        id: `diag-${concept}-1`,
        concept,
        question: `Which of the following best describes how "${concept}" is applied?`,
        options: ['Option A', 'Option B', 'Option C', 'Option D'],
        correctAnswer: 'Option B',
        explanation: 'Application-level check.',
        hint: 'Consider a real-world example.',
      },
    ];
  }
}

export function evaluateAnswer(
  session: DiagnosisSession,
  questionId: string,
  answer: string,
): { correct: boolean; explanation: string; hint: string; nextQuestion?: DiagnosticQuestion } {
  const question = session.questions.find((q) => q.id === questionId);
  if (!question) {
    return { correct: false, explanation: 'Question not found.', hint: '' };
  }

  const correct = question.correctAnswer === answer;
  session.answers.push({ questionId, correct });

  const nextIndex = session.answers.length;
  const nextQuestion = session.questions[nextIndex];

  return {
    correct,
    explanation: question.explanation,
    hint: correct ? '' : question.hint,
    nextQuestion,
  };
}

export function getDiagnosisSummary(session: DiagnosisSession): {
  concept: string;
  total: number;
  correct: number;
  masteryLevel: 'weak' | 'developing' | 'strong';
} {
  const total = session.answers.length;
  const correct = session.answers.filter((a) => a.correct).length;
  const ratio = total > 0 ? correct / total : 0;

  let masteryLevel: 'weak' | 'developing' | 'strong' = 'weak';
  if (ratio >= 0.8) masteryLevel = 'strong';
  else if (ratio >= 0.5) masteryLevel = 'developing';

  return { concept: session.concept, total, correct, masteryLevel };
}
