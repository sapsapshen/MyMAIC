/**
 * Learning Path — student service tests
 *
 * Covers the deterministic core of the practice loop: answer grading, verdict
 * aggregation, and ledger insight derivation. These are the functions that decide
 * a learner's mastery, and they must behave identically with or without a model
 * provider configured — which is exactly why none of them call one.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  aggregateVerdict,
  buildAttemptNote,
  buildFeedback,
  buildNextStep,
  formatAnswer,
  gradeBank,
  gradeQuestion,
} from './grading.ts';
import {
  IMPORTANCE_RANK,
  STALE_AFTER_DAYS,
  deriveLedgerInsights,
  formatLedgerForPrompt,
  prioritizeMisconceptions,
  topicsOverlap,
} from './ledger.ts';
import {
  EVIDENCE_MIN_TIER,
  MIN_EVIDENCE_LENGTH,
  checkEvidenceLength,
  isEvidenceTier,
} from './evidence.ts';
import { KIND_RULES, TIER_RUBRIC, UNIVERSAL_PRACTICE_RULES } from './rubric.ts';
import { MAX_TIER_BY_KIND, highestTierPassedFromAttempts } from './mastery.ts';
import { PRACTICE_TIERS, type Misconception, type PracticeVerdict } from './schema.ts';

const NOW = 1_700_000_000_000;

function question(overrides: Partial<Parameters<typeof gradeQuestion>[0]> = {}) {
  return {
    id: 'q1',
    type: 'single-choice' as const,
    question: 'What is the transpose of a matrix?',
    correctAnswer: 'flip rows and columns' as string | string[],
    explanation: 'Swapping row and column indices.',
    points: 2,
    ...overrides,
  };
}

// ============================================================
// gradeQuestion — single choice
// ============================================================

test('a single-choice answer matches exactly', () => {
  assert.equal(gradeQuestion(question(), 'flip rows and columns'), true);
});

test('a single-choice answer is case and whitespace insensitive', () => {
  assert.equal(gradeQuestion(question(), '  Flip Rows And Columns  '), true);
});

test('a single-choice answer tolerates trailing punctuation', () => {
  assert.equal(gradeQuestion(question(), 'flip rows and columns.'), true);
});

test('a single-choice answer ignores a leading article', () => {
  assert.equal(gradeQuestion(question(), 'the flip rows and columns'), true);
});

test('a wrong single-choice answer does not match', () => {
  assert.equal(gradeQuestion(question(), 'rotate by 90 degrees'), false);
});

test('an omitted answer is incorrect, never an error', () => {
  assert.equal(gradeQuestion(question(), undefined), false);
});

// ============================================================
// gradeQuestion — containment
// ============================================================

test('a sentence containing the expected answer passes', () => {
  assert.equal(
    gradeQuestion(question(), 'Well, it is the flip rows and columns operation.'),
    true,
  );
});

test('a very short expected answer is NOT matched by mere containment', () => {
  // Guards against a short expected answer matching any answer containing that
  // letter sequence, which would inflate mastery.
  assert.equal(gradeQuestion(question({ correctAnswer: 'a' }), 'banana'), false);
});

test('an empty answer does not match', () => {
  assert.equal(gradeQuestion(question(), ''), false);
});

// ============================================================
// gradeQuestion — multiple choice
// ============================================================

test('multiple-choice passes on the exact set regardless of order', () => {
  const q = question({ type: 'multiple-choice', correctAnswer: ['a', 'b', 'c'] });
  assert.equal(gradeQuestion(q, ['c', 'a', 'b']), true);
});

test('multiple-choice fails on a partial set', () => {
  const q = question({ type: 'multiple-choice', correctAnswer: ['a', 'b', 'c'] });
  assert.equal(gradeQuestion(q, ['a', 'b']), false);
});

test('multiple-choice fails on a superset', () => {
  const q = question({ type: 'multiple-choice', correctAnswer: ['a', 'b'] });
  assert.equal(gradeQuestion(q, ['a', 'b', 'c']), false);
});

test('multiple-choice accepts a bare string for a single-select set', () => {
  const q = question({ type: 'multiple-choice', correctAnswer: ['only'] });
  assert.equal(gradeQuestion(q, 'only'), true);
});

test('a partial select-all set is rejected even though every entry is correct', () => {
  // The single most common multiple-choice mistake. Accepting it would inflate
  // mastery, so a subset must not count.
  const q = question({ type: 'multiple-choice', correctAnswer: ['transpose', 'flip', 'reflect'] });
  assert.equal(gradeQuestion(q, ['flip']), false);
});

test('a short-answer question accepts any of several listed alternatives', () => {
  // "Several acceptable answers" is a short-answer shape, not a select-all shape.
  const q = question({ type: 'short-answer', correctAnswer: ['transpose', 'flip'] });
  assert.equal(gradeQuestion(q, 'flip'), true);
  assert.equal(gradeQuestion(q, 'transpose'), true);
  assert.equal(gradeQuestion(q, 'rotate'), false);
});

// ============================================================
// aggregateVerdict
// ============================================================

const verdict = (v: PracticeVerdict) => ({ verdict: v });

test('an all-pass bank passes', () => {
  assert.equal(aggregateVerdict([verdict('pass'), verdict('pass')]), 'pass');
});

test('an all-fail bank fails', () => {
  assert.equal(aggregateVerdict([verdict('fail'), verdict('fail')]), 'fail');
});

test('a mixed bank is a partial pass', () => {
  assert.equal(aggregateVerdict([verdict('pass'), verdict('fail')]), 'partial_pass');
});

test('a partial_pass item mixed in makes the bank a partial pass, not a pass', () => {
  assert.equal(
    aggregateVerdict([verdict('pass'), verdict('pass'), verdict('partial_pass')]),
    'partial_pass',
  );
});

test('a partial_pass item mixed with a fail is still a partial pass', () => {
  assert.equal(aggregateVerdict([verdict('partial_pass'), verdict('fail')]), 'partial_pass');
});

test('an empty bank fails rather than passing vacuously', () => {
  assert.equal(aggregateVerdict([]), 'fail');
});

test('one wrong item out of ten is a partial pass, not a pass', () => {
  const results = Array.from({ length: 9 }, () => verdict('pass')).concat(verdict('fail'));
  assert.equal(aggregateVerdict(results), 'partial_pass');
});

// ============================================================
// formatAnswer
// ============================================================

test('formatAnswer renders arrays and undefined predictably', () => {
  assert.equal(formatAnswer(['a', 'b']), 'a, b');
  assert.equal(formatAnswer('single'), 'single');
  assert.equal(formatAnswer(undefined), '');
});

// ============================================================
// Ledger insights
// ============================================================

function misconception(overrides: Partial<Misconception> = {}): Misconception {
  return {
    id: 'm1',
    learnerId: 'L',
    subjectId: 'S',
    nodeId: 'N',
    topic: 'Eigenvalues',
    question: 'When does a matrix have an eigenvalue?',
    misunderstanding: 'Confuses eigenvalues with singular values.',
    answerSummary: 'An eigenvalue exists when Av = lambda v for some nonzero v.',
    followUp: 'Work through a 2x2 example.',
    importance: 'medium',
    resolved: false,
    occurrenceCount: 1,
    firstSeenAt: NOW,
    lastSeenAt: NOW,
    resolvedAt: null,
    ...overrides,
  };
}

test('an empty ledger reports clean', () => {
  const insights = deriveLedgerInsights([]);
  assert.equal(insights.length, 1);
  assert.equal(insights[0].kind, 'clean');
});

test('resolved entries do not generate nudges', () => {
  const insights = deriveLedgerInsights([
    misconception({ occurrenceCount: 5, resolved: true, lastSeenAt: NOW - 40 * 86_400_000 }),
  ]);
  assert.equal(insights[0].kind, 'clean');
});

test('three or more occurrences trigger a repeat-offender nudge', () => {
  const insights = deriveLedgerInsights([misconception({ occurrenceCount: 3 })]);
  const repeat = insights.find((i) => i.kind === 'repeat_offender');
  assert.ok(repeat);
  assert.match(repeat.message, /3 or more times/);
});

test('a single repeat-offender reads in the singular, plural in the plural', () => {
  const one = deriveLedgerInsights([misconception({ occurrenceCount: 3 })]);
  assert.match(one.find((i) => i.kind === 'repeat_offender')!.message, /1 misconception has recurred/);

  const two = deriveLedgerInsights([
    misconception({ id: 'a', occurrenceCount: 3 }),
    misconception({ id: 'b', occurrenceCount: 4 }),
  ]);
  assert.match(two.find((i) => i.kind === 'repeat_offender')!.message, /2 misconceptions have recurred/);
});

test('two occurrences do not trigger the repeat nudge', () => {
  const insights = deriveLedgerInsights([misconception({ occurrenceCount: 2 })]);
  assert.equal(insights.find((i) => i.kind === 'repeat_offender'), undefined);
});

test('an entry untouched for over two weeks is stale', () => {
  const insights = deriveLedgerInsights(
    [misconception({ lastSeenAt: NOW - 15 * 86_400_000 })],
    { now: NOW },
  );
  const stale = insights.find((i) => i.kind === 'stale');
  assert.ok(stale);
  assert.match(stale.message, /over 14 days/);
});

test('an entry touched yesterday is not stale', () => {
  const insights = deriveLedgerInsights([misconception({ lastSeenAt: NOW - 86_400_000 })], { now: NOW });
  assert.equal(insights.find((i) => i.kind === 'stale'), undefined);
});

test('an open misconception overlapping the next node is flagged as blocking', () => {
  const insights = deriveLedgerInsights([misconception({ topic: 'Eigenvalues' })], {
    now: NOW,
    nextNodeTitles: ['Eigenvalues and diagonalisation'],
  });
  assert.ok(insights.find((i) => i.kind === 'blocking_next'));
});

test('an unrelated next node does not flag blocking', () => {
  const insights = deriveLedgerInsights([misconception({ topic: 'Eigenvalues' })], {
    now: NOW,
    nextNodeTitles: ['Photochemistry'],
  });
  assert.equal(insights.find((i) => i.kind === 'blocking_next'), undefined);
});

// ============================================================
// Ledger prompt rendering
// ============================================================

test('formatLedgerForPrompt is empty when nothing is open', () => {
  assert.equal(formatLedgerForPrompt([]), '');
  assert.equal(formatLedgerForPrompt([misconception({ resolved: true })]), '');
});

test('formatLedgerForPrompt orders by importance', () => {
  const out = formatLedgerForPrompt([
    misconception({ id: 'low', topic: 'LowTopic', importance: 'low' }),
    misconception({ id: 'high', topic: 'HighTopic', importance: 'high' }),
    misconception({ id: 'med', topic: 'MedTopic', importance: 'medium' }),
  ]);
  assert.ok(out.indexOf('HighTopic') < out.indexOf('MedTopic'));
  assert.ok(out.indexOf('MedTopic') < out.indexOf('LowTopic'));
});

test('formatLedgerForPrompt respects the limit', () => {
  const entries = Array.from({ length: 12 }, (_, i) =>
    misconception({ id: `m${i}`, topic: `Topic${i}` }),
  );
  const out = formatLedgerForPrompt(entries, 3);
  assert.equal(out.split('\n').filter((l) => l.startsWith('- ')).length, 3);
});

test('formatLedgerForPrompt states the correction, not just the gap', () => {
  const out = formatLedgerForPrompt([misconception()]);
  assert.match(out, /fix:/);
});

// ============================================================
// Cross-module invariants
// ============================================================

test('IMPORTANCE_RANK orders high before medium before low', () => {
  assert.ok(IMPORTANCE_RANK.high < IMPORTANCE_RANK.medium);
  assert.ok(IMPORTANCE_RANK.medium < IMPORTANCE_RANK.low);
});

test('every tier has a rubric entry', () => {
  for (const tier of PRACTICE_TIERS) {
    const rubric = TIER_RUBRIC[tier];
    assert.ok(rubric, `missing rubric for ${tier}`);
    assert.ok(rubric.cognitive.length > 0);
    assert.ok(rubric.instruction.length > 40, `rubric for ${tier} is too thin`);
  }
});

test('evidence thresholds rise from concept to lab', () => {
  assert.ok(MIN_EVIDENCE_LENGTH.concept < MIN_EVIDENCE_LENGTH.practice);
  assert.ok(MIN_EVIDENCE_LENGTH.practice < MIN_EVIDENCE_LENGTH.lab);
});

test('the L4 rubric states it is gated on non-concept nodes', () => {
  assert.match(TIER_RUBRIC.L4.instruction, /practice and lab nodes/);
  assert.equal(MAX_TIER_BY_KIND.concept, 'L3');
});

test('every tier has a short learner-facing summary', () => {
  for (const tier of PRACTICE_TIERS) {
    assert.ok(TIER_RUBRIC[tier].summary.length > 20, `summary for ${tier} is too thin`);
  }
});

test('every question kind has a rule', () => {
  for (const kind of ['concept', 'hands_on', 'evidence_check'] as const) {
    assert.ok(KIND_RULES[kind].length > 20);
  }
});

test('the hands-on rule demands checkable output', () => {
  assert.match(KIND_RULES.hands_on, /checked against real output/);
});

test('the universal rules forbid mixing tiers', () => {
  assert.ok(UNIVERSAL_PRACTICE_RULES.some((r) => /requested tier/.test(r)));
});

test('the universal rules forbid elimination-answerable questions', () => {
  assert.ok(UNIVERSAL_PRACTICE_RULES.some((r) => /elimination/.test(r)));
});

test('highestTierPassedFromAttempts handles nulls, gaps and order', () => {
  assert.equal(highestTierPassedFromAttempts([]), null);
  assert.equal(highestTierPassedFromAttempts([null, undefined]), null);
  assert.equal(highestTierPassedFromAttempts(['L1', null, 'L3', 'L2']), 'L3');
  assert.equal(highestTierPassedFromAttempts(['L4', 'L1']), 'L4');
});

// ============================================================
// Evidence thresholds
// ============================================================

test('checkEvidenceLength accepts evidence above the threshold', () => {
  assert.equal(checkEvidenceLength('lab', 'x'.repeat(MIN_EVIDENCE_LENGTH.lab)).ok, true);
});

test('checkEvidenceLength rejects empty and whitespace evidence', () => {
  for (const value of ['', '   ', null, undefined]) {
    const result = checkEvidenceLength('concept', value);
    assert.equal(result.ok, false, `accepted: ${String(value)}`);
    assert.equal(result.code, 'EVIDENCE_REQUIRED');
  }
});

test('checkEvidenceLength rejects evidence one character below the threshold', () => {
  const result = checkEvidenceLength('practice', 'x'.repeat(MIN_EVIDENCE_LENGTH.practice - 1));
  assert.equal(result.ok, false);
  assert.equal(result.code, 'EVIDENCE_TOO_SHORT');
});

test('checkEvidenceLength accepts evidence exactly at the threshold', () => {
  assert.equal(checkEvidenceLength('practice', 'x'.repeat(MIN_EVIDENCE_LENGTH.practice)).ok, true);
});

test('checkEvidenceLength tells the learner to paste output, not describe it', () => {
  const result = checkEvidenceLength('lab', 'too short');
  assert.match(result.message ?? '', /actual output/);
});

test('evidence is only accepted from L3 upward', () => {
  assert.equal(EVIDENCE_MIN_TIER, 'L3');
  assert.equal(isEvidenceTier('L1'), false);
  assert.equal(isEvidenceTier('L2'), false);
  assert.equal(isEvidenceTier('L3'), true);
  assert.equal(isEvidenceTier('L4'), true);
});

// ============================================================
// gradeBank
// ============================================================

test('gradeBank marks an unanswered question as failed, not partial', () => {
  const results = gradeBank([question(), question({ id: 'q2' })], [
    { questionId: 'q1', answer: 'flip rows and columns' },
  ]);
  assert.equal(results[0].verdict, 'pass');
  assert.equal(results[1].verdict, 'fail');
  assert.equal(aggregateVerdict(results), 'partial_pass');
});

test('gradeBank carries the explanation into the miss note', () => {
  const results = gradeBank([question()], []);
  assert.match(results[0].note, /Swapping row and column indices/);
});

test('gradeBank supplies a fallback note when there is no explanation', () => {
  const results = gradeBank([question({ explanation: '' })], []);
  assert.match(results[0].note, /learning objective/);
});

test('buildAttemptNote is never empty, for any verdict', () => {
  const results = gradeBank([question()], []);
  for (const verdict of ['pass', 'partial_pass', 'fail'] as const) {
    assert.ok(buildAttemptNote(verdict, results, 'L2').trim().length > 0, verdict);
  }
});

test('buildAttemptNote names the misses and the tier', () => {
  const results = gradeBank([question()], []);
  const note = buildAttemptNote('fail', results, 'L3');
  assert.match(note, /tier L3/);
  assert.match(note, /Swapping row and column indices/);
});

test('buildFeedback reports the correct ratio', () => {
  const results = gradeBank([question(), question({ id: 'q2' })], [
    { questionId: 'q1', answer: 'flip rows and columns' },
    { questionId: 'q2', answer: 'flip rows and columns' },
  ]);
  assert.equal(buildFeedback('pass', results), 'All 2 correct.');
  assert.equal(buildFeedback('partial_pass', gradeBank([question()], [])), '0/1 correct.');
});

test('buildNextStep escalates on a pass and remediates otherwise', () => {
  assert.match(buildNextStep('pass', 'L4'), /next node/);
  assert.match(buildNextStep('pass', 'L2'), /next tier/);
  assert.match(buildNextStep('fail', 'L2'), /Revisit the lesson/);
  assert.match(buildNextStep('partial_pass', 'L2'), /Review the missed items/);
});

// ============================================================
// Ledger ordering
// ============================================================

test('prioritizeMisconceptions orders by importance, then recurrence, then recency', () => {
  const prioritized = prioritizeMisconceptions([
    misconception({ id: 'low', importance: 'low', occurrenceCount: 9 }),
    misconception({ id: 'high-single', importance: 'high', occurrenceCount: 1 }),
    misconception({ id: 'high-many', importance: 'high', occurrenceCount: 5 }),
  ]);
  assert.deepEqual(prioritized.map((m) => m.id), ['high-many', 'high-single', 'low']);
});

test('prioritizeMisconceptions excludes resolved entries', () => {
  const prioritized = prioritizeMisconceptions([misconception({ resolved: true })]);
  assert.deepEqual(prioritized, []);
});

test('STALE_AFTER_DAYS is two weeks', () => {
  assert.equal(STALE_AFTER_DAYS, 14);
});

test('topicsOverlap matches in either direction', () => {
  assert.equal(topicsOverlap('eigenvalue', ['Eigenvalues and diagonalisation']), true);
  assert.equal(topicsOverlap('Eigenvalues and diagonalisation', ['eigenvalue']), true);
  assert.equal(topicsOverlap('eigenvalue', ['Photochemistry']), false);
  assert.equal(topicsOverlap('   ', ['anything']), false);
});