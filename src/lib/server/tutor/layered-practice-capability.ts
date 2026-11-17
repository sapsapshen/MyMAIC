/**
 * Layered Practice — Study-Mate `layered-practice` skill, ported (Phase 1)
 *
 * Upstream (MIT, (c) Cattofu) this was a markdown protocol read by an agent
 * running inside DeepSeek Harness. Here it is a server capability that produces
 * a validated question bank for one node at one difficulty tier.
 *
 * The porting rule that matters: Study-Mate's rubric, its ceiling rules and its
 * "concept nodes cap at L3" constraint are all enforced in `mastery.ts` as pure
 * functions. This module only *composes* them with a prompt — it does not
 * re-implement any of the rules, so there is exactly one place where the rubric
 * can be wrong.
 */

import { callDeepSeekJson } from '@/modules/kernel';
import { getTeachingPrefs } from '@/lib/server/learning-paths-repo';
import { formatTeachingPrefs } from '@/lib/learning-path/mastery';
import { generatedPracticeBankSchema, type GeneratedPracticeBank } from '@/lib/learning-path/schema';
import { KIND_RULES, TIER_RUBRIC, UNIVERSAL_PRACTICE_RULES } from '@/lib/learning-path/rubric';
import type {
  CurriculumNode,
  LearnerTeachingPrefs,
  Misconception,
  PracticeKind,
  PracticeTier,
} from '@/lib/learning-path/schema';
import type { UiLanguage } from '@/lib/i18n';

// ============================================================
// Result
// ============================================================

export interface LayeredPracticeRequest {
  learnerId: string;
  node: CurriculumNode;
  tier: PracticeTier;
  kind: PracticeKind;
  uiLanguage: UiLanguage;
  /** Open misconceptions for this node, so the bank can target them. */
  misconceptions?: Misconception[];
  /** Highest tier already passed, used only to word the difficulty relative to it. */
  highestTierPassed?: PracticeTier | null;
}

export interface LayeredPracticeResult {
  tier: PracticeTier;
  kind: PracticeKind;
  bank: GeneratedPracticeBank;
  /** True when generation failed and a deterministic bank was substituted. */
  degraded: boolean;
}

export class LayeredPracticeError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'LayeredPracticeError';
    this.code = code;
  }
}

// ============================================================
// generateLayeredPractice
// ============================================================

/**
 * Generate a question bank for one node at one tier.
 *
 * Never throws for model reasons: on any failure it returns a deterministic
 * fallback bank with `degraded: true`. A learner asking for practice and getting
 * an error is strictly worse than getting a simple question about the node they
 * selected, and the flag lets the UI say which one they got.
 */
export async function generateLayeredPractice(
  request: LayeredPracticeRequest,
): Promise<LayeredPracticeResult> {
  const { node, tier, kind } = request;

  const prefs = await safeLoadPrefs(request.learnerId);
  const misconceptionBlock = buildMisconceptionBlock(request.misconceptions ?? []);

  try {
    const response = await callDeepSeekJson<GeneratedPracticeBank>(
      [
        { role: 'system', content: buildSystemPrompt(tier, kind, prefs) },
        {
          role: 'user',
          content: [
            `Learning objective: ${node.objective}`,
            node.problem ? `Driving problem: ${node.problem}` : '',
            node.concepts.length > 0 ? `Concepts covered: ${node.concepts.join(', ')}` : '',
            misconceptionBlock,
            `Write the questions in ${request.uiLanguage}.`,
            'Return strict JSON only.',
          ]
            .filter(Boolean)
            .join('\n\n'),
        },
      ],
      { temperature: tier === 'L1' ? 0.3 : 0.6, maxTokens: 1600 },
    );

    const parsed = generatedPracticeBankSchema.safeParse({
      ...response,
      tier,
      kind,
    });

    if (!parsed.success) {
      return {
        tier,
        kind,
        bank: fallbackBank(node, tier, kind, request.uiLanguage),
        degraded: true,
      };
    }

    return { tier, kind, bank: parsed.data, degraded: false };
  } catch {
    return {
      tier,
        kind,
      bank: fallbackBank(node, tier, kind, request.uiLanguage),
      degraded: true,
    };
  }
}

// ============================================================
// Prompt construction
// ============================================================

/**
 * Ported from Study-Mate's `layered-practice` SKILL.md.
 *
 * Two rules from upstream are preserved verbatim in intent because they are what
 * makes layered practice different from a generic quiz:
 *
 * 1. One tier per call. Asking for "a mix of easy and hard" produces a bank
 *    where the model drifts to the easiest items, which is how tier labels
 *    become meaningless.
 * 2. Every distractor must be a plausible mistake. A question that can be
 *    answered by elimination without knowledge measures nothing.
 */
function buildSystemPrompt(
  tier: PracticeTier,
  kind: PracticeKind,
  prefs: LearnerTeachingPrefs | null,
): string {
  const rubric = TIER_RUBRIC[tier];

  return [
    `You write layered practice questions for exactly one difficulty tier: ${tier} (${rubric.cognitive}).`,
    '',
    `Tier ${tier} instruction:`,
    rubric.instruction,
    '',
    `Question kind: ${kind}. ${KIND_RULES[kind]}`,
    '',
    'Rules:',
    ...UNIVERSAL_PRACTICE_RULES.map((rule) => `- ${rule}`),
    '',
    'Return strict JSON:',
    '{ "tier": "' + tier + '", "kind": "' + kind + '", "questions": [ { "id", "type", "question", "options"?, "correctAnswer", "explanation", "points" } ] }',
    '`type` must be one of: single-choice, multiple-choice, short-answer.',
    '',
    formatTeachingPrefs(prefs),
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Turn the misconception ledger into prompt context.
 *
 * This is the payoff of porting MEMORY.md: a misconception recorded three weeks
 * ago is re-surfaced here, so the practice targets the actual gap rather than
 * re-testing whatever the lesson happened to cover.
 */
function buildMisconceptionBlock(misconceptions: Misconception[]): string {
  const active = misconceptions.filter((m) => !m.resolved);
  if (active.length === 0) return '';

  const lines = active.slice(0, 5).map((m) => {
    const repeat = m.occurrenceCount > 1 ? ` (seen ${m.occurrenceCount} times)` : '';
    return `- "${m.topic}": the learner ${m.misunderstanding}${repeat}`;
  });

  return [
    'Known misconceptions to target. At least one question must address each of these,',
    'phrased so a learner who still holds the misconception answers incorrectly:',
    ...lines,
  ].join('\n');
}

// ============================================================
// Fallback
// ============================================================

/**
 * Deterministic bank used when generation is unavailable.
 *
 * Not a placeholder: it asks the learner to state the objective in their own
 * words and to give one example, which is a genuine L1/L2 exercise and keeps
 * the attempt recordable so progress still advances.
 */
function fallbackBank(
  node: CurriculumNode,
  tier: PracticeTier,
  kind: PracticeKind,
  uiLanguage: UiLanguage,
): GeneratedPracticeBank {
  const base = {
    tier,
    kind,
    questions: [
      {
        id: `${node.nodeKey}-${tier}-fb-0`,
        type: 'short-answer' as const,
        question:
          uiLanguage === 'zh-CN'
            ? `用自己的话说明「${node.title}」要解决的问题。`
            : uiLanguage === 'es-ES'
              ? `Explica con tus propias palabras qué problema resuelve "${node.title}".`
              : `In your own words, state the problem that "${node.title}" addresses.`,
        correctAnswer: node.objective.slice(0, 40),
        explanation: node.objective,
        points: 2,
      },
    ],
  };

  if (tier === 'L1') return base;

  return {
    ...base,
    questions: [
      ...base.questions,
      {
        id: `${node.nodeKey}-${tier}-fb-1`,
        type: 'short-answer' as const,
        question:
          uiLanguage === 'zh-CN'
            ? `举一个「${node.title}」的具体例子，并说明它为什么成立。`
            : uiLanguage === 'es-ES'
              ? `Da un ejemplo concreto de "${node.title}" y explica por qué es válido.`
              : `Give a concrete example of "${node.title}" and explain why it holds.`,
        correctAnswer: node.practice.slice(0, 40) || node.concepts[0] || node.title,
        explanation: node.practice || node.objective,
        points: 3,
      },
    ],
  };
}

// ============================================================

async function safeLoadPrefs(learnerId: string): Promise<LearnerTeachingPrefs | null> {
  try {
    return await getTeachingPrefs(learnerId);
  } catch {
    // No database configured, or the query failed. Learner memory is an
    // enhancement to the prompt, never a reason to fail the request.
    return null;
  }
}