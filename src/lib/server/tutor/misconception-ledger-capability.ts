/**
 * Misconception Ledger — Study-Mate `progress.yaml misconceptions[]`, ported (Phase 1)
 *
 * Upstream (MIT, (c) Cattofu) `weakConcepts` was a flat list of strings inside
 * progress.yaml. Two things were wrong with that for a hosted product:
 *
 * 1. It was write-only. Nothing could be *resolved*, so a fixed misconception
 *    looked identical to a live one forever.
 * 2. It was lossy. Knowing a learner struggles with "eigenvalues" is not enough
 *    to teach them differently; you need the specific wrong idea and the question
 *    that exposed it.
 *
 * So the ledger promotes each entry to a structured record with `occurrence_count`
 * and a resolvable state, and this module owns turning a graded attempt into
 * entries — and back into prompt context.
 */

import { callDeepSeekJson } from '@/modules/kernel';
import {
  generatedMisconceptionsSchema,
  type CurriculumNode,
  type GeneratedPracticeQuestion,
  type Misconception,
  type MisconceptionImportance,
  type PracticeQuestionResult,
  type PracticeVerdict,
} from '@/lib/learning-path/schema';
import type { UiLanguage } from '@/lib/i18n';
import { withLearnerProfile } from '@/lib/server/learner-profile';

export interface MisconceptionExtractionRequest {
  learnerId: string;
  subjectId: string;
  node: CurriculumNode;
  tier: string;
  kind: string;
  verdict: PracticeVerdict;
  questions: GeneratedPracticeQuestion[];
  results: PracticeQuestionResult[];
  uiLanguage: UiLanguage;
}

export interface MisconceptionExtraction {
  entries: Array<{
    nodeId: string;
    topic: string;
    question: string;
    misunderstanding: string;
    answerSummary?: string;
    followUp?: string;
    importance?: MisconceptionImportance;
  }>;
  degraded: boolean;
}

/**
 * Extract misconceptions from a graded attempt.
 *
 * Returns an empty list for a clean pass without calling the model at all: a
 * correct answer is evidence of understanding, and asking a model to invent
 * misconceptions from it would only pollute the ledger.
 */
export async function extractMisconceptions(
  request: MisconceptionExtractionRequest,
): Promise<MisconceptionExtraction> {
  const missed = request.results.filter((r) => r.verdict !== 'pass');
  if (missed.length === 0) {
    return { entries: [], degraded: false };
  }

  const byQuestionId = new Map(request.questions.map((q) => [q.id, q]));
  const observations = missed
    .map((result) => {
      const question = byQuestionId.get(result.questionId);
      if (!question) return null;
      return [
        `Question: ${question.question}`,
        question.correctAnswer !== undefined && question.correctAnswer !== ''
          ? `Expected: ${formatAnswer(question.correctAnswer)}`
          : '',
        `Learner answered: ${formatAnswer(result.answer)}`,
        question.explanation ? `Key point: ${question.explanation}` : '',
      ]
        .filter(Boolean)
        .join('\n');
    })
    .filter((entry): entry is string => entry !== null);

  if (observations.length === 0) {
    return { entries: [], degraded: false };
  }

  try {
    const response = await callDeepSeekJson<unknown>(
      [
        {
          role: 'system',
          content: (
            await withLearnerProfile(
              [buildSystemPrompt(request.uiLanguage)],
              request.learnerId,
              { language: request.uiLanguage },
            )
          ).join('\n\n'),
        },
        {
          role: 'user',
          content: [
            `Topic: ${request.node.title}`,
            `Learning objective: ${request.node.objective}`,
            request.node.concepts.length > 0
              ? `Concepts covered: ${request.node.concepts.join(', ')}`
              : '',
            `Overall verdict: ${request.verdict} at tier ${request.tier}`,
            '',
            'Missed items:',
            ...observations,
            '',
            'Write topic, question, misunderstanding and answerSummary in ' +
              `${request.uiLanguage}. Return strict JSON only.`,
          ]
            .filter(Boolean)
            .join('\n\n'),
        },
      ],
      { temperature: 0.3, maxTokens: 1200 },
    );

    const parsed = generatedMisconceptionsSchema.safeParse(response);
    if (!parsed.success || parsed.data.misconceptions.length === 0) {
      return { entries: fallbackEntries(request, observations), degraded: true };
    }

    return {
      entries: parsed.data.misconceptions.map((m) => ({
        nodeId: request.node.id,
        topic: m.topic,
        question: m.question,
        misunderstanding: m.misunderstanding,
        answerSummary: m.answerSummary,
        followUp: m.followUp,
        importance: m.importance,
      })),
      degraded: false,
    };
  } catch {
    return { entries: fallbackEntries(request, observations), degraded: true };
  }
}

/**
 * Deterministic entries when extraction is unavailable.
 *
 * Derived from the learner's own answer rather than invented, so the ledger stays
 * truthful even on the degraded path — it just carries less insight.
 */
function fallbackEntries(
  request: MisconceptionExtractionRequest,
  observations: string[],
): MisconceptionExtraction['entries'] {
  const byQuestionId = new Map(request.questions.map((q) => [q.id, q]));
  const missed = request.results.filter((r) => r.verdict !== 'pass');

  return missed
    .slice(0, 4)
    .map((result, index) => {
      const question = byQuestionId.get(result.questionId);
      const observation = observations[index] ?? '';
      return {
        nodeId: request.node.id,
        topic: question?.question
          ? truncate(question.question, 80)
          : request.node.concepts[0] ?? request.node.title,
        question: question?.question ?? observation.slice(0, 160),
        misunderstanding: result.answer
          ? `Answered "${truncate(result.answer, 60)}", which was not correct here.`
          : 'Left unanswered on a tier this node has reached.',
        answerSummary: question?.explanation ?? '',
        followUp: `Revisit: ${request.node.objective}`,
        importance: request.verdict === 'fail' ? ('high' as const) : ('medium' as const),
      };
    });
}

function buildSystemPrompt(uiLanguage: UiLanguage): string {
  return [
    'You extract specific misconceptions from a graded attempt.',
    '',
    'Rules:',
    '- Record the wrong *idea*, not just that the answer was wrong.',
    '- Do not invent a misconception the evidence does not support.',
    '- `topic` should be the narrowest concept the mistake belongs to.',
    '- `answerSummary` is the correction, in one or two sentences.',
    '- `followUp` is a concrete action that would resolve the misconception.',
    '- `importance` is high when the misconception would block later work.',
    `- Write all prose fields in ${uiLanguage}.`,
    '',
    'Return strict JSON:',
    '{ "misconceptions": [ { "topic", "question", "misunderstanding",',
    '  "answerSummary", "followUp", "importance": "low" | "medium" | "high" } ] }',
  ].join('\n');
}

function formatAnswer(value: string | string[] | undefined): string {
  if (value === undefined) return '';
  return Array.isArray(value) ? value.join(', ') : value;
}

function truncate(text: string, max: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1)}…`;
}
