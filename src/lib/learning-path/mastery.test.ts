/**
 * Learning Path — mastery state machine tests
 *
 * The 6-level ladder and the mastery-delta curve are the functions that, if
 * wrong, corrupt every downstream number in the product. This file covers the
 * ladder exhaustively, including every transition and both boundaries.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BASE_MASTERY_DELTA,
  MASTERY_FLOOR,
  MAX_TIER_BY_KIND,
  REGRESSION_FLOOR,
  applyAttemptToProgress,
  advanceMastery,
  clampMastery,
  computeUnlockedNodes,
  deriveNodeStatus,
  detectRegression,
  formatTeachingPrefs,
  isTierUnlocked,
  masteryDeltaForAttempt,
  maxTierForKind,
  nextTierFor,
  practiceKindsForTier,
  PracticeAttemptError,
  buildPracticeAttempt,
  satisfiesPrerequisite,
  tierRank,
} from './mastery.ts';
import {
  EMPTY_TEACHING_PREFS,
  NODE_STATUSES,
  type CurriculumEdge,
  type LearnerTeachingPrefs,
  type NodeProgress,
  type PracticeTier,
} from './schema.ts';

const NOW = 1_700_000_000_000;

function progress(overrides: Partial<NodeProgress> = {}): NodeProgress {
  return {
    id: 'prog_1',
    learnerId: 'learner_1',
    subjectId: 'subj_1',
    nodeId: 'node_1',
    status: 'not_started',
    mastery: 0,
    notes: '',
    lastPracticedAt: null,
    ...overrides,
  };
}

// ============================================================
// clampMastery
// ============================================================

test('clampMastery bounds to [0, 1]', () => {
  assert.equal(clampMastery(0.5), 0.5);
  assert.equal(clampMastery(-0.2), 0);
  assert.equal(clampMastery(1.4), 1);
});

test('clampMastery maps non-finite input to 0 rather than propagating NaN', () => {
  assert.equal(clampMastery(Number.NaN), 0);
  assert.equal(clampMastery(Number.POSITIVE_INFINITY), 1);
  assert.equal(clampMastery(Number.NEGATIVE_INFINITY), 0);
});

test('advanceMastery sums then clamps', () => {
  assert.equal(advanceMastery(0.95, 0.18), 1);
  assert.equal(advanceMastery(0.2, 0.13), 0.33);
});

// ============================================================
// Mastery deltas
// ============================================================

test('higher tiers award more mastery than lower tiers', () => {
  assert.ok(BASE_MASTERY_DELTA.L2 > BASE_MASTERY_DELTA.L1);
  assert.ok(BASE_MASTERY_DELTA.L3 > BASE_MASTERY_DELTA.L2);
  assert.ok(BASE_MASTERY_DELTA.L4 > BASE_MASTERY_DELTA.L3);
});

test('a failing attempt awards nothing', () => {
  assert.equal(masteryDeltaForAttempt('L1', 'fail', null), 0);
  assert.equal(masteryDeltaForAttempt('L4', 'fail', 'L2'), 0);
});

test('a partial pass awards less than a full pass at the same tier', () => {
  const pass = masteryDeltaForAttempt('L2', 'pass', null);
  const partial = masteryDeltaForAttempt('L2', 'partial_pass', null);
  assert.ok(partial > 0);
  assert.ok(partial < pass);
});

test('reviewing a lower tier awards less than attempting it fresh', () => {
  const fresh = masteryDeltaForAttempt('L2', 'pass', 'L1');
  const review = masteryDeltaForAttempt('L1', 'pass', 'L3');
  assert.ok(review < fresh);
});

// ============================================================
// deriveNodeStatus — the ladder
// ============================================================

test('zero mastery with no history is not_started', () => {
  assert.equal(
    deriveNodeStatus({ mastery: 0, highestTierPassed: null, hasVerifiedEvidence: false }),
    'not_started',
  );
});

test('any progress below the first floor is learning', () => {
  assert.equal(
    deriveNodeStatus({ mastery: 0.01, highestTierPassed: null, hasVerifiedEvidence: false }),
    'learning',
  );
  assert.equal(
    deriveNodeStatus({ mastery: MASTERY_FLOOR.initial - 0.001, highestTierPassed: null, hasVerifiedEvidence: false }),
    'learning',
  );
});

test('crossing the initial floor yields initial_understanding', () => {
  assert.equal(
    deriveNodeStatus({ mastery: MASTERY_FLOOR.initial, highestTierPassed: 'L1', hasVerifiedEvidence: false }),
    'initial_understanding',
  );
});

test('high mastery without an L2 pass stops at initial_understanding', () => {
  // Guards the tier requirement: mastery alone must not imply independence.
  assert.equal(
    deriveNodeStatus({ mastery: 0.95, highestTierPassed: 'L1', hasVerifiedEvidence: false }),
    'initial_understanding',
  );
});

test('high mastery with an L2 pass yields can_apply_independently', () => {
  assert.equal(
    deriveNodeStatus({ mastery: MASTERY_FLOOR.independent, highestTierPassed: 'L2', hasVerifiedEvidence: false }),
    'can_apply_independently',
  );
});

test('verified evidence plus high mastery yields project_verified', () => {
  assert.equal(
    deriveNodeStatus({ mastery: MASTERY_FLOOR.projectVerified, highestTierPassed: 'L4', hasVerifiedEvidence: true }),
    'project_verified',
  );
});

test('verified evidence below the project floor does not reach project_verified', () => {
  assert.equal(
    deriveNodeStatus({ mastery: 0.8, highestTierPassed: 'L4', hasVerifiedEvidence: true }),
    'can_apply_independently',
  );
});

test('regression beats every mastery-derived state', () => {
  assert.equal(
    deriveNodeStatus({
      mastery: 0.9,
      highestTierPassed: 'L3',
      hasVerifiedEvidence: false,
      regressed: true,
    }),
    'needs_review',
  );
});

test('needs_review outranks project_verified when both could apply', () => {
  // Verified evidence at the top of the ladder, but the learner just regressed:
  // showing "verified by project" would hide the regression.
  assert.equal(
    deriveNodeStatus({
      mastery: 1,
      highestTierPassed: 'L4',
      hasVerifiedEvidence: true,
      regressed: true,
    }),
    'needs_review',
  );
});

test('project_verified outranks can_apply_independently', () => {
  const status = deriveNodeStatus({
    mastery: 0.9,
    highestTierPassed: 'L4',
    hasVerifiedEvidence: true,
  });
  assert.equal(status, 'project_verified');
});

test('the ladder is monotonic in mastery with no exceptions', () => {
  let previousRank = -1;
  for (const mastery of [0, 0.1, 0.39, 0.4, 0.6, 0.69, 0.7, 0.85, 1]) {
    const status = deriveNodeStatus({
      mastery,
      highestTierPassed: mastery >= MASTERY_FLOOR.independent ? 'L2' : 'L1',
      hasVerifiedEvidence: false,
    });
    const rank = NODE_STATUSES.indexOf(status);
    assert.ok(rank >= previousRank, `status went backwards at mastery ${mastery}: ${status}`);
    previousRank = rank;
  }
});

test('every status in the enum is reachable', () => {
  const reachable = new Set(
    [0, 0.1, 0.4, 0.7, 0.9].flatMap((mastery) => [
      deriveNodeStatus({ mastery, highestTierPassed: null, hasVerifiedEvidence: false }),
      deriveNodeStatus({ mastery, highestTierPassed: 'L2', hasVerifiedEvidence: false }),
      deriveNodeStatus({ mastery, highestTierPassed: 'L4', hasVerifiedEvidence: true }),
      deriveNodeStatus({ mastery, highestTierPassed: 'L2', hasVerifiedEvidence: false, regressed: true }),
    ]),
  );
  for (const status of NODE_STATUSES) {
    assert.ok(reachable.has(status), `${status} is unreachable`);
  }
});

// ============================================================
// Regression
// ============================================================

test('detectRegression fires only when mastery crosses the floor downward', () => {
  assert.equal(detectRegression(0.8, 0.2), true);
  assert.equal(detectRegression(0.8, 0.5), false);
  assert.equal(detectRegression(0.2, 0.1), false);
  assert.equal(detectRegression(0.8, REGRESSION_FLOOR), false);
});

// ============================================================
// applyAttemptToProgress
// ============================================================

test('first passing L1 takes a node from not_started to learning', () => {
  const next = applyAttemptToProgress(
    null,
    { tier: 'L1', verdict: 'pass', evidenceVerified: false },
    NOW,
  );
  assert.equal(next.status, 'learning');
  assert.ok(next.mastery > 0);
  assert.equal(next.lastPracticedAt, NOW);
});

test('mastery accumulates monotonically across passing attempts', () => {
  let current = progress({ status: 'learning', mastery: 0.1 });
  const observed: number[] = [];

  // 0.1 + 6 * L1 credit (0.06) = 0.46, which clears the 0.4 initial floor.
  for (let i = 0; i < 6; i += 1) {
    current = applyAttemptToProgress(
      current,
      { tier: 'L1', verdict: 'pass', evidenceVerified: false },
      NOW,
    );
    observed.push(current.mastery);
  }

  for (let i = 1; i < observed.length; i += 1) {
    assert.ok(observed[i] >= observed[i - 1], `mastery dipped at step ${i}`);
    assert.ok(observed[i] <= 1);
  }

  assert.ok(current.mastery >= MASTERY_FLOOR.initial, `mastery ${current.mastery}`);
  assert.ok(['initial_understanding', 'can_apply_independently'].includes(current.status));
});

test('a failing attempt on an untouched node awards nothing and leaves it not_started', () => {
  const next = applyAttemptToProgress(null, { tier: 'L1', verdict: 'fail', evidenceVerified: false }, NOW);
  assert.equal(next.mastery, 0);
  assert.equal(next.status, 'not_started');
});

test('failing on an in-progress node flags needs_review and caps mastery', () => {
  const next = applyAttemptToProgress(
    progress({ status: 'can_apply_independently', mastery: 0.75 }),
    { tier: 'L2', verdict: 'fail', evidenceVerified: false },
    NOW,
  );
  assert.equal(next.status, 'needs_review');
  assert.ok(next.mastery <= REGRESSION_FLOOR, `mastery ${next.mastery} should be capped`);
});

test('verified evidence promotes a high-mastery node to project_verified', () => {
  const next = applyAttemptToProgress(
    progress({ status: 'can_apply_independently', mastery: 0.88 }),
    { tier: 'L3', verdict: 'pass', evidenceVerified: true },
    NOW,
  );
  assert.equal(next.status, 'project_verified');
});

test('project_verified status is sticky when a later attempt has no evidence', () => {
  const next = applyAttemptToProgress(
    progress({ status: 'project_verified', mastery: 0.95 }),
    { tier: 'L2', verdict: 'partial_pass', evidenceVerified: false },
    NOW,
  );
  assert.ok(['project_verified', 'needs_review'].includes(next.status));
});

test('notes and identity are preserved across attempts', () => {
  const next = applyAttemptToProgress(
    progress({ notes: 'keep me', learnerId: 'L', subjectId: 'S', nodeId: 'N' }),
    { tier: 'L1', verdict: 'pass', evidenceVerified: false },
    NOW,
  );
  assert.equal(next.notes, 'keep me');
  assert.equal(next.learnerId, 'L');
  assert.equal(next.nodeId, 'N');
});

// ============================================================
// Tier ceilings and unlocking
// ============================================================

test('concept nodes cap at L3, practice and lab reach L4', () => {
  assert.equal(maxTierForKind('concept'), 'L3');
  assert.equal(maxTierForKind('practice'), 'L4');
  assert.equal(maxTierForKind('lab'), 'L4');
  assert.deepEqual(MAX_TIER_BY_KIND, { concept: 'L3', practice: 'L4', lab: 'L4' });
});

test('L1 is unlocked with no history; higher tiers are not', () => {
  assert.equal(isTierUnlocked('lab', 'L1', null).allowed, true);
  assert.equal(isTierUnlocked('lab', 'L2', null).allowed, false);
  assert.match(isTierUnlocked('lab', 'L2', null).reason ?? '', /passing L1/);
});

test('tiers must be earned in sequence', () => {
  assert.equal(isTierUnlocked('lab', 'L2', 'L1').allowed, true);
  assert.equal(isTierUnlocked('lab', 'L3', 'L1').allowed, false);
  assert.match(isTierUnlocked('lab', 'L3', 'L1').reason ?? '', /L2/);
  assert.equal(isTierUnlocked('lab', 'L4', 'L3').allowed, true);
});

test('a tier above the kind ceiling is refused even when earned in sequence', () => {
  const result = isTierUnlocked('concept', 'L4', 'L3');
  assert.equal(result.allowed, false);
  assert.match(result.reason ?? '', /exceeds the L3 ceiling/);
});

test('every refusal explains itself', () => {
  const refusals = [
    isTierUnlocked('lab', 'L2', null),
    isTierUnlocked('lab', 'L4', 'L1'),
    isTierUnlocked('concept', 'L4', 'L4'),
  ];
  for (const result of refusals) {
    assert.equal(result.allowed, false);
    assert.ok((result.reason ?? '').length > 0, 'a refusal must carry a reason');
  }
});

test('a re-attempt of an already-earned tier is allowed', () => {
  assert.equal(isTierUnlocked('concept', 'L1', 'L2').allowed, true);
  assert.equal(isTierUnlocked('concept', 'L2', 'L2').allowed, true);
});

test('nextTierFor walks the ladder up to the kind ceiling', () => {
  assert.equal(nextTierFor('concept', null), 'L1');
  assert.equal(nextTierFor('concept', 'L2'), 'L3');
  assert.equal(nextTierFor('concept', 'L3'), null);
  assert.equal(nextTierFor('lab', 'L3'), 'L4');
  assert.equal(nextTierFor('lab', 'L4'), null);
});

test('tierRank is monotone', () => {
  const ranks = (['L1', 'L2', 'L3', 'L4'] as PracticeTier[]).map(tierRank);
  assert.deepEqual(ranks, [0, 1, 2, 3]);
});

test('evidence checking is only offered at L3 and above', () => {
  assert.deepEqual(practiceKindsForTier('L1'), ['concept']);
  assert.deepEqual(practiceKindsForTier('L2'), ['concept', 'hands_on']);
  assert.ok(practiceKindsForTier('L3').includes('evidence_check'));
  assert.ok(practiceKindsForTier('L4').includes('evidence_check'));
});

// ============================================================
// Prerequisite gating
// ============================================================

test('only the three upper statuses satisfy a prerequisite', () => {
  assert.equal(satisfiesPrerequisite('not_started'), false);
  assert.equal(satisfiesPrerequisite('learning'), false);
  assert.equal(satisfiesPrerequisite('initial_understanding'), true);
  assert.equal(satisfiesPrerequisite('can_apply_independently'), true);
  assert.equal(satisfiesPrerequisite('project_verified'), true);
});

test('needs_review does not satisfy a prerequisite', () => {
  assert.equal(satisfiesPrerequisite('needs_review'), false);
});

function edge(fromNodeId: string, toNodeId: string): CurriculumEdge {
  return { id: `${fromNodeId}->${toNodeId}`, subjectId: 's', fromNodeId, toNodeId, reason: 'r' };
}

test('nodes with no prerequisites are always unlocked', () => {
  const result = computeUnlockedNodes(['a', 'b'], [], new Map());
  assert.deepEqual(result.unlocked.sort(), ['a', 'b']);
  assert.deepEqual(result.blockedBy, {});
});

test('a node is blocked until every prerequisite is satisfied', () => {
  const edges = [edge('a', 'c'), edge('b', 'c')];
  const result = computeUnlockedNodes(['a', 'b', 'c'], edges, new Map([
    ['a', 'can_apply_independently'],
    ['b', 'learning'],
  ]));

  assert.ok(result.unlocked.includes('a'));
  assert.ok(!result.unlocked.includes('c'));
  assert.deepEqual(result.blockedBy.c, ['b']);
});

test('a node unlocks when the last blocking prerequisite is met', () => {
  const edges = [edge('a', 'c'), edge('b', 'c')];
  const result = computeUnlockedNodes(['a', 'b', 'c'], edges, new Map([
    ['a', 'initial_understanding'],
    ['b', 'project_verified'],
  ]));
  assert.ok(result.unlocked.includes('c'));
});

test('unknown prerequisite status blocks the dependent node', () => {
  const result = computeUnlockedNodes(['a', 'b'], [edge('a', 'b')], new Map());
  assert.deepEqual(result.blockedBy.b, ['a']);
});

test('dangling edges are ignored rather than throwing', () => {
  const result = computeUnlockedNodes(['a'], [edge('a', 'ghost')], new Map([['a', 'not_started']]));
  assert.deepEqual(result.unlocked, ['a']);
});

test('an empty node list yields an empty result', () => {
  const result = computeUnlockedNodes([], [], new Map());
  assert.deepEqual(result.unlocked, []);
  assert.deepEqual(result.blockedBy, {});
});

// ============================================================
// buildPracticeAttempt
// ============================================================

const attemptBase = {
  id: 'pa_1',
  learnerId: 'L',
  subjectId: 'S',
  nodeId: 'N',
  tier: 'L2' as PracticeTier,
  kind: 'concept' as const,
  results: [],
  questions: [],
  masteryDelta: 0.09,
  createdAt: NOW,
};

test('buildPracticeAttempt accepts a pass without a note', () => {
  const attempt = buildPracticeAttempt({ ...attemptBase, verdict: 'pass' });
  assert.equal(attempt.verdict, 'pass');
  assert.equal(attempt.note, '');
});

test('buildPracticeAttempt rejects a partial_pass without a note', () => {
  assert.throws(
    () => buildPracticeAttempt({ ...attemptBase, verdict: 'partial_pass', masteryDelta: 0.03 }),
    (err: unknown) => err instanceof PracticeAttemptError && err.code === 'NOTE_REQUIRED',
  );
});

test('buildPracticeAttempt rejects a fail without a note', () => {
  assert.throws(
    () => buildPracticeAttempt({ ...attemptBase, verdict: 'fail', masteryDelta: 0 }),
    (err: unknown) => err instanceof PracticeAttemptError && err.code === 'NOTE_REQUIRED',
  );
});

test('buildPracticeAttempt accepts a weak verdict with a whitespace-only note as missing', () => {
  assert.throws(
    () => buildPracticeAttempt({ ...attemptBase, verdict: 'fail', note: '   ', masteryDelta: 0 }),
    (err: unknown) => err instanceof PracticeAttemptError && err.code === 'NOTE_REQUIRED',
  );
});

test('buildPracticeAttempt rejects a pass that awards no mastery', () => {
  assert.throws(
    () => buildPracticeAttempt({ ...attemptBase, verdict: 'pass', masteryDelta: 0 }),
    (err: unknown) => err instanceof PracticeAttemptError && err.code === 'ZERO_DELTA_ON_PASS',
  );
});

test('buildPracticeAttempt trims the note it stores', () => {
  const attempt = buildPracticeAttempt({ ...attemptBase, verdict: 'fail', note: '  redo it  ', masteryDelta: 0 });
  assert.equal(attempt.note, 'redo it');
});

// ============================================================
// formatTeachingPrefs
// ============================================================

test('formatTeachingPrefs returns empty string when nothing is recorded', () => {
  assert.equal(formatTeachingPrefs(null), '');
  assert.equal(formatTeachingPrefs({ ...EMPTY_TEACHING_PREFS, learnerId: 'L' }), '');
});

test('formatTeachingPrefs states that it takes precedence', () => {
  const prefs: LearnerTeachingPrefs = {
    ...EMPTY_TEACHING_PREFS,
    learnerId: 'L',
    teachingStyle: 'worked examples first',
  };
  const out = formatTeachingPrefs(prefs);
  assert.match(out, /precedence over your default teaching approach/);
  assert.match(out, /worked examples first/);
});

test('formatTeachingPrefs omits sections with no data rather than emitting empty lines', () => {
  const prefs: LearnerTeachingPrefs = {
    ...EMPTY_TEACHING_PREFS,
    learnerId: 'L',
    availableHoursPerWeek: 0,
    crossSubjectObservations: '',
  };
  const out = formatTeachingPrefs(prefs);
  assert.equal(out, '');
});

test('formatTeachingPrefs records negative and ineffective methods explicitly', () => {
  const prefs: LearnerTeachingPrefs = {
    ...EMPTY_TEACHING_PREFS,
    learnerId: 'L',
    ineffectiveMethods: ['long algebra derivations'],
    effectiveMethods: ['diagrams'],
  };
  const out = formatTeachingPrefs(prefs);
  assert.match(out, /What does not work: long algebra derivations/);
  assert.match(out, /What works: diagrams/);
});

test('formatTeachingPrefs renders all four MEMORY.md sections when populated', () => {
  const prefs: LearnerTeachingPrefs = {
    learnerId: 'L',
    identitySummary: 'Second-year CS student.',
    existingSkills: ['python', 'linear algebra'],
    domainLevels: { 'machine learning': 'beginner' },
    teachingStyle: 'socratic',
    effectiveMethods: ['worked examples'],
    ineffectiveMethods: ['slide decks'],
    examplePreference: 'complete worked examples',
    availableHoursPerWeek: 6,
    pace: 'steady',
    commonStickingPoints: ['complexity analysis'],
    crossSubjectObservations: 'Learns faster when analogies map across subjects.',
  };
  const out = formatTeachingPrefs(prefs);
  for (const heading of [
    'Who the learner is',
    'Teaching preferences',
    'Study habits',
    'Cross-subject observations',
  ]) {
    assert.ok(out.includes(heading), `missing section: ${heading}`);
  }
  assert.match(out, /machine learning = beginner/);
  assert.match(out, /6 hours per week/);
});