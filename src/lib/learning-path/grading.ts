/**
 * Learning Path — grading (Phase 1)
 *
 * Deterministic answer grading and verdict aggregation, ported from Study-Mate's
 * `practice-evaluator` skill (MIT, (c) Cattofu).
 *
 * These live in the domain layer rather than beside the service that calls them
 * for two reasons:
 *
 * 1. **They must not depend on a model.** Upstream's evaluator ran inside an
 *    agent, so grading was as available as the model was. Here grading is local,
 *    so a learner's attempt is graded identically whether or not `DEEPSEEK_API_KEY`
 *    is set — and a provider outage can never change a recorded verdict.
 * 2. **They must be testable without a server.** Pure functions, no imports.
 */

// ============================================================
// Question shape
// ============================================================

export interface GradableQuestion {
  id: string;
  type: 'single-choice' | 'multiple-choice' | 'short-answer';
  question: string;
  correctAnswer: string | string[];
  explanation: string;
  points: number;
}

export interface GradedItem {
  questionId: string;
  verdict: PracticeVerdictLike;
  answer: string;
  note: string;
  isCorrect: boolean;
}

type PracticeVerdictLike = 'pass' | 'partial_pass' | 'fail';

// ============================================================
// gradeQuestion
// ============================================================

/**
 * Compare a submitted answer against the expected one.
 *
 * Normalisation is deliberately conservative. It forgives casing, surrounding
 * whitespace, trailing punctuation and leading articles, because penalising
 * "the transpose" for not matching "Transpose" measures nothing about
 * understanding.
 *
 * It deliberately does NOT do fuzzy matching. A wrong answer graded as right is
 * worse than a right answer graded as needing review: the first silently
 * corrupts the mastery record with no signal that anything went wrong, while the
 * second is visible and recoverable. That asymmetry drives every choice here.
 */
export function gradeQuestion(
  question: GradableQuestion,
  answer: string | string[] | undefined,
): boolean {
  if (answer === undefined) return false;

  if (question.type === 'multiple-choice') {
    return gradeMultipleChoice(question.correctAnswer, answer);
  }

  const expected = Array.isArray(question.correctAnswer)
    ? question.correctAnswer.join(' ')
    : question.correctAnswer;
  const received = Array.isArray(answer) ? answer.join(' ') : answer;

  const normalizedExpected = normalizeText(expected);
  const normalizedReceived = normalizeText(received);

  if (normalizedExpected.length === 0) return false;
  if (normalizedExpected === normalizedReceived) return true;

  // Multiple accepted answers given as a list.
  if (Array.isArray(question.correctAnswer)) {
    return question.correctAnswer.some((alt) => normalizeText(alt) === normalizedReceived);
  }

  // A natural-language answer that contains the expected answer as a phrase:
  // "well, it is the transpose" should pass. Guarded by a length floor so a
  // one- or two-character expected answer cannot match by containment.
  if (normalizedExpected.length >= 3 && normalizedReceived.includes(normalizedExpected)) {
    return true;
  }

  return false;
}

/**
 * Grade a select-all-that-apply answer: the submitted set must match exactly.
 *
 * Subset matching would be friendlier and wrong. A learner who ticks one of
 * three correct boxes has not demonstrated the item, and accepting them would
 * inflate mastery on the single most common way to get multiple-choice wrong.
 *
 * "Several different answers would all be accepted" is a *different* shape — that
 * belongs to a `short-answer` question whose `correctAnswer` is a list, which
 * `gradeQuestion` handles by accepting any listed alternative. Conflating the
 * two here is what would make this function untrustworthy.
 */
function gradeMultipleChoice(
  correctAnswer: string | string[],
  answer: string | string[],
): boolean {
  const expected = Array.isArray(correctAnswer) ? correctAnswer : [correctAnswer];
  const received = Array.isArray(answer) ? answer : [answer];

  if (expected.length !== received.length) return false;

  const norm = (values: string[]) => values.map(normalizeText).sort();
  return JSON.stringify(norm(expected)) === JSON.stringify(norm(received));
}

const ARTICLES = new Set(['a', 'an', 'the']);

export function normalizeText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[.,!?;:]+$/g, '')
    .replace(/\s+/g, ' ')
    .split(' ')
    .filter((token) => !ARTICLES.has(token))
    .join(' ');
}

export function formatAnswer(answer: string | string[] | undefined): string {
  if (answer === undefined) return '';
  return Array.isArray(answer) ? answer.join(', ') : answer;
}

// ============================================================
// aggregateVerdict
// ============================================================

/**
 * Collapse per-question verdicts into one attempt verdict.
 *
 * Three levels, matching Study-Mate's `assessment.schema.json`. There is
 * deliberately **no numeric threshold**: a percentage rule would let 9 wrong out
 * of 10 report as a pass. Study-Mate grades the *shape* of the attempt — did the
 * learner get everything, nothing, or some of it.
 */
export function aggregateVerdict(
  results: readonly { verdict: PracticeVerdictLike }[],
): PracticeVerdictLike {
  if (results.length === 0) return 'fail';
  if (results.every((r) => r.verdict === 'pass')) return 'pass';
  if (results.every((r) => r.verdict === 'fail')) return 'fail';
  return 'partial_pass';
}

/**
 * Grade a whole bank.
 *
 * An unanswered question counts as `fail`, not `partial_pass`: the learner
 * attempted the bank and left a gap in it. Distinguishing the two here means
 * `aggregateVerdict` can stay a pure shape check.
 */
export function gradeBank(
  questions: readonly GradableQuestion[],
  answers: readonly { questionId: string; answer: string | string[] }[],
): GradedItem[] {
  return questions.map((question) => {
    const submitted = answers.find((a) => a.questionId === question.id);
    const correct = gradeQuestion(question, submitted?.answer);

    return {
      questionId: question.id,
      verdict: correct ? 'pass' : 'fail',
      answer: formatAnswer(submitted?.answer),
      note: correct
        ? ''
        : question.explanation || 'Revisit the learning objective for this node.',
      isCorrect: correct,
    };
  });
}

// ============================================================
// Narrative
// ============================================================

/**
 * Build the mandatory note for a graded attempt.
 *
 * Always non-empty. The Postgres trigger and `buildPracticeAttempt()` both reject
 * an attempt whose verdict is not `pass` without one, so this function is the
 * single place that decides what gets said.
 */
export function buildAttemptNote(
  verdict: PracticeVerdictLike,
  results: readonly GradedItem[],
  tier: string,
): string {
  if (verdict === 'pass') {
    return `All ${results.length} item(s) correct at tier ${tier}.`;
  }

  const missed = results.filter((r) => !r.isCorrect);
  const reasons = missed
    .map((r) => r.note)
    .filter((note) => note.trim().length > 0)
    .slice(0, 3)
    .join(' ');

  return reasons.trim().length > 0
    ? `${missed.length} of ${results.length} item(s) missed at tier ${tier}: ${reasons.trim()}`
    : `${missed.length} of ${results.length} item(s) missed at tier ${tier}.`;
}

export function buildFeedback(
  verdict: PracticeVerdictLike,
  results: readonly GradedItem[],
): string {
  const correct = results.filter((r) => r.isCorrect).length;
  if (verdict === 'pass') return `All ${correct} correct.`;
  return `${correct}/${results.length} correct.`;
}

export function buildNextStep(verdict: PracticeVerdictLike, tier: string): string {
  if (verdict === 'pass') {
    return tier === 'L4'
      ? 'This node is complete. Move on to the next node.'
      : `Attempt the next tier above ${tier}.`;
  }
  if (verdict === 'fail') {
    return `Revisit the lesson for this node, then retry ${tier}.`;
  }
  return `Review the missed items, then retry ${tier}.`;
}