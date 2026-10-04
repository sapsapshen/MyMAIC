/**
 * Learning Path — prompt context tests (Phase 4)
 *
 * Study-Mate's MEMORY.md carried a rule with no enforcement: the learner's
 * established level and preferences "take precedence over any generic guidance".
 * That was a convention inside a prompt file, so nothing checked it.
 *
 * `buildLearnerContext` is where the rule became executable, so these tests are
 * about the rule holding rather than about string formatting.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildLearnerContext,
  injectLearnerContext,
} from './prompt.ts';
import {
  EMPTY_TEACHING_PREFS,
  type CurriculumGraph,
  type LearnerTeachingPrefs,
  type Misconception,
  type NodeStatus,
} from './schema.ts';

const NOW = 1_700_000_000_000;

function prefs(overrides: Partial<LearnerTeachingPrefs> = {}): LearnerTeachingPrefs {
  return { ...EMPTY_TEACHING_PREFS, learnerId: 'L', ...overrides };
}

function misconception(overrides: Partial<Misconception> = {}): Misconception {
  return {
    id: 'm1',
    learnerId: 'L',
    subjectId: 'S',
    nodeId: 'N',
    topic: 'Eigenvalues',
    question: 'When does a matrix have an eigenvalue?',
    misunderstanding: 'Confuses eigenvalues with singular values.',
    answerSummary: 'Av = lambda v for some nonzero v.',
    followUp: '',
    importance: 'medium',
    resolved: false,
    occurrenceCount: 1,
    firstSeenAt: NOW,
    lastSeenAt: NOW,
    resolvedAt: null,
    ...overrides,
  };
}

function node(id: string, status: NodeStatus, title = `Node ${id}`) {
  return {
    id,
    subjectId: 'S',
    ordinal: 0,
    nodeKey: id,
    title,
    kind: 'concept' as const,
    objective: `Understand ${title}.`,
    problem: '',
    concepts: [],
    practice: '',
    pitfalls: [],
    realWorld: '',
    resources: [],
    sceneId: null,
    progress: null,
    effectiveMastery: status === 'not_started' ? 0 : 0.8,
    effectiveStatus: status,
  };
}

function graph(nodes: ReturnType<typeof node>[], unlocked: string[] = []): CurriculumGraph {
  return {
    subject: {
      id: 'S',
      learnerId: 'L',
      slug: 'linear-algebra',
      name: 'Linear Algebra',
      goal: 'Master it.',
      status: 'in_progress',
      sourceClassroomId: null,
      source: 'manual',
      degraded: false,
      createdAt: NOW,
      updatedAt: NOW,
    },
    nodes,
    edges: [],
    order: nodes.map((n) => n.id),
    depth: 1,
    unlocked,
    blockedBy: {},
    orderIsDegraded: false,
  };
}

// ============================================================
// Precedence rule
// ============================================================

test('an empty context produces no block at all', () => {
  const context = buildLearnerContext({ language: 'en-US' });
  assert.equal(context.block, '');
  assert.deepEqual(context.sources, []);
});

test('the block states that recorded facts outrank the default approach', () => {
  const context = buildLearnerContext({
    language: 'en-US',
    prefs: prefs({ teachingStyle: 'worked examples first' }),
  });
  assert.match(context.block, /preference wins/);
  assert.match(context.block, /Do not re-explain/);
  assert.match(context.block, /Do not re-ask/);
});

test('preferences contribute and are reported as a source', () => {
  const context = buildLearnerContext({
    language: 'en-US',
    prefs: prefs({ teachingStyle: 'socratic' }),
  });
  assert.ok(context.sources.includes('prefs'));
  assert.match(context.block, /socratic/);
});

test('empty preferences contribute nothing', () => {
  const context = buildLearnerContext({ language: 'en-US', prefs: prefs() });
  assert.equal(context.block, '');
});

// ============================================================
// Ledger
// ============================================================

test('open misconceptions are surfaced with their corrections', () => {
  const context = buildLearnerContext({
    language: 'en-US',
    misconceptions: [misconception()],
  });
  assert.ok(context.sources.includes('ledger'));
  assert.match(context.block, /Eigenvalues/);
  assert.match(context.block, /Av = lambda v/);
});

test('resolved misconceptions are not surfaced', () => {
  const context = buildLearnerContext({
    language: 'en-US',
    misconceptions: [misconception({ resolved: true })],
  });
  assert.equal(context.block, '');
});

test('the ledger is truncated so it cannot crowd out the question', () => {
  const many = Array.from({ length: 20 }, (_, i) =>
    misconception({ id: `m${i}`, topic: `Topic${i}` }),
  );
  const context = buildLearnerContext({ language: 'en-US', misconceptions: many });
  const listed = context.block.split('\n').filter((line: string) => line.startsWith('- Topic'));
  assert.ok(listed.length <= 5, `expected at most 5, got ${listed.length}`);
});

// ============================================================
// Curriculum position
// ============================================================

test('position reports what is in progress', () => {
  const context = buildLearnerContext({
    language: 'en-US',
    graph: graph([node('a', 'learning', 'Vectors'), node('b', 'not_started', 'Matrices')]),
  });
  assert.ok(context.sources.includes('position'));
  assert.match(context.block, /Currently working on: Vectors/);
});

test('position distinguishes available from locked nodes', () => {
  const g = graph(
    [node('a', 'not_started', 'Vectors'), node('b', 'not_started', 'Matrices')],
    ['a'],
  );
  g.blockedBy = { b: ['a'] };

  const context = buildLearnerContext({ language: 'en-US', graph: g });
  assert.match(context.block, /Available next: Vectors/);
  assert.match(context.block, /Not yet available: Matrices \(needs Vectors\)/);
});

test('position surfaces decaying nodes', () => {
  const context = buildLearnerContext({
    language: 'en-US',
    graph: graph([node('a', 'needs_review', 'Determinants')]),
  });
  assert.match(context.block, /Needs revisiting: Determinants/);
});

test('position reports verified work distinctly from conceptual mastery', () => {
  const context = buildLearnerContext({
    language: 'en-US',
    graph: graph([
      node('a', 'can_apply_independently', 'Vectors'),
      node('b', 'project_verified', 'Build a solver'),
    ]),
  });
  assert.match(context.block, /Already secure: Vectors/);
  assert.match(context.block, /Build a solver \(Verified by project\)/);
});

test('a large curriculum is summarised rather than enumerated', () => {
  const many = Array.from({ length: 20 }, (_, i) => node(`n${i}`, 'learning', `Topic ${i}`));
  const context = buildLearnerContext({ language: 'en-US', graph: graph(many) });

  assert.match(context.block, /20 knowledge points/);
  assert.ok(!context.block.includes('Topic 0'), 'should not enumerate nodes in a large graph');
});

test('an empty graph contributes nothing', () => {
  const context = buildLearnerContext({ language: 'en-US', graph: graph([]) });
  assert.equal(context.block, '');
});

test('a missing graph contributes nothing but does not break the rest', () => {
  const context = buildLearnerContext({
    language: 'en-US',
    graph: null,
    prefs: prefs({ teachingStyle: 'analogy-driven' }),
  });
  assert.deepEqual(context.sources, ['prefs']);
  assert.match(context.block, /analogy-driven/);
});

// ============================================================
// All three sources
// ============================================================

test('all three sources combine into one block', () => {
  const context = buildLearnerContext({
    language: 'en-US',
    prefs: prefs({ teachingStyle: 'socratic' }),
    misconceptions: [misconception()],
    graph: graph([node('a', 'learning', 'Vectors')]),
  });
  assert.deepEqual(context.sources, ['prefs', 'ledger', 'position']);
  assert.match(context.block, /Learner memory/);
  assert.match(context.block, /Known misconceptions/);
  assert.match(context.block, /Currently working on/);
});

test('the header appears exactly once regardless of source count', () => {
  const context = buildLearnerContext({
    language: 'en-US',
    prefs: prefs({ teachingStyle: 'socratic' }),
    misconceptions: [misconception()],
    graph: graph([node('a', 'learning')]),
  });
  const occurrences = context.block.split('## What is already established').length - 1;
  assert.equal(occurrences, 1);
});

// ============================================================
// Injection
// ============================================================

test('injection appends the block last', () => {
  const context = buildLearnerContext({
    language: 'en-US',
    prefs: prefs({ teachingStyle: 'socratic' }),
  });
  const parts = injectLearnerContext(['Role.', 'Task.', ''], context);
  assert.equal(parts.length, 3);
  assert.equal(parts[0], 'Role.');
  assert.match(parts[2], /What is already established/);
});

test('injection strips empty parts and adds nothing when the block is empty', () => {
  const empty = buildLearnerContext({ language: 'en-US' });
  assert.deepEqual(injectLearnerContext(['Role.', '', 'Task.'], empty), ['Role.', 'Task.']);
});

test('injection does not mutate the input array', () => {
  const parts = ['Role.'];
  const context = buildLearnerContext({
    language: 'en-US',
    prefs: prefs({ teachingStyle: 'socratic' }),
  });
  injectLearnerContext(parts, context);
  assert.deepEqual(parts, ['Role.']);
});