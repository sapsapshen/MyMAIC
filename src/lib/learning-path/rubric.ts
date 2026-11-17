/**
 * Learning Path — tier rubric (Phase 1)
 *
 * Ported from Study-Mate's `.dsh/skills/layered-practice/SKILL.md`
 * (MIT, (c) Cattofu — https://github.com/Miaotofu01/Study-Mate).
 *
 * Upstream this rubric was prose inside a prompt file, which meant it could only
 * be read by an agent that happened to load that skill, and could never be shown
 * to a learner or asserted in a test. Here it is data.
 *
 * That matters for three consumers that upstream did not have:
 * - the generation prompt (injects `instruction` verbatim)
 * - the learner-facing UI (shows `cognitive`, so the tier name means something)
 * - the unit tests (assert the ceiling rules stay consistent with mastery.ts)
 */

// ============================================================
// Tier rubric
// ============================================================

export const TIER_RUBRIC: Record<
  'L1' | 'L2' | 'L3' | 'L4',
  { cognitive: string; summary: string; instruction: string }
> = {
  L1: {
    cognitive: 'Recall',
    summary: 'Recall or recognise a fact, notation, or definition.',
    instruction:
      'Ask the learner to recall or recognise a definition, a notation, or a single fact. ' +
      'The answer must be unambiguous and present in the lesson material.',
  },
  L2: {
    cognitive: 'Apply',
    summary: 'Apply one idea to a new but simple situation.',
    instruction:
      'Ask the learner to apply one idea they already have to a new but simple situation. ' +
      'Exactly one step of reasoning. Do not require combining two ideas.',
  },
  L3: {
    cognitive: 'Analyse',
    summary: 'Justify, decompose, or distinguish between similar ideas.',
    instruction:
      'Ask the learner to break a problem into parts, justify why a step is valid, or ' +
      'distinguish between two similar ideas and say what separates them. ' +
      'At least two steps of reasoning.',
  },
  L4: {
    cognitive: 'Produce',
    summary: 'Design, prove, optimise, or build something checkable.',
    instruction:
      'Ask the learner to produce something: design, prove, optimise, or build. ' +
      'There must be a correct answer that can be judged, and the learner must show work. ' +
      'This tier is only available on practice and lab nodes.',
  },
};

// ============================================================
// Question-kind rules
// ============================================================

/**
 * Per-kind constraints on question shape.
 *
 * `hands_on` questions must be checkable against runnable output — that is what
 * the evidence-check step later reads. Stating it here means the generated bank
 * is genuinely usable by the tier above rather than being ungradable prose.
 */
export const KIND_RULES: Record<'concept' | 'hands_on' | 'evidence_check', string> = {
  concept: 'A conceptual question the learner answers from understanding alone.',
  hands_on:
    'A task the learner performs or runs. State the exact artifact to produce, and make ' +
    'the expected result specific enough that it can be checked against real output.',
  evidence_check:
    'The learner supplies evidence they produced. The question must state exactly what ' +
    'evidence satisfies it, so a grader can verify it without guessing.',
};

/**
 * Prompt rules shared by every tier, preserved from upstream because they are
 * what makes layered practice differ from a generic quiz.
 *
 * 1. One tier per call. Asking for "a mix of easy and hard" produces a bank where
 *    the model drifts to the easiest items, which is exactly how tier labels stop
 *    meaning anything.
 * 2. Every distractor must be a plausible mistake. A question answerable by
 *    elimination without knowledge measures nothing.
 */
export const UNIVERSAL_PRACTICE_RULES: readonly string[] = [
  'All questions must be at the requested tier. Do not include easier or harder items.',
  'Every distractor must be a mistake a learner would genuinely make, not an obviously wrong filler.',
  'A question that can be answered by elimination without understanding must be rewritten.',
  'Never ask about material outside the learning objective you are given.',
  'short-answer answers must be 1-3 words and objectively checkable.',
];