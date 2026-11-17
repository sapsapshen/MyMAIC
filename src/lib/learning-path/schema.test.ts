/**
 * Learning Path — contract tests
 *
 * The Zod schemas are the LLM boundary. Study-Mate validated its generated YAML
 * with draft-07 JSON Schema; here the same job is done with Zod at the point
 * where model output enters the system, which is the only place it can be
 * enforced. These tests pin the guarantees the API layer depends on when it
 * hands validation issues back to the model for a repair attempt.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MISCONCEPTION_IMPORTANCE,
  NODE_KINDS,
  NODE_KEY_PATTERN,
  NODE_STATUSES,
  PRACTICE_KINDS,
  PRACTICE_TIERS,
  PRACTICE_VERDICTS,
  RESOURCE_TYPES,
  SLUG_PATTERN,
  SUBJECT_SOURCES,
  SUBJECT_STATUSES,
  generatedCurriculumSchema,
  generatedEdgeSchema,
  generatedMisconceptionsSchema,
  generatedNodeSchema,
  generatedPracticeBankSchema,
  nodeKindSchema,
  nodeStatusSchema,
} from './schema.ts';

// ============================================================
// Enum tables
// ============================================================

test('every enum table is non-empty and free of duplicates', () => {
  const tables: Array<[string, readonly string[]]> = [
    ['NODE_KINDS', NODE_KINDS],
    ['NODE_STATUSES', NODE_STATUSES],
    ['PRACTICE_TIERS', PRACTICE_TIERS],
    ['PRACTICE_KINDS', PRACTICE_KINDS],
    ['PRACTICE_VERDICTS', PRACTICE_VERDICTS],
    ['MISCONCEPTION_IMPORTANCE', MISCONCEPTION_IMPORTANCE],
    ['SUBJECT_STATUSES', SUBJECT_STATUSES],
    ['SUBJECT_SOURCES', SUBJECT_SOURCES],
    ['RESOURCE_TYPES', RESOURCE_TYPES],
  ];

  for (const [name, values] of tables) {
    assert.ok(values.length > 0, `${name} is empty`);
    assert.equal(new Set(values).size, values.length, `${name} has duplicates`);
  }
});

test('practice tiers are exactly L1..L4', () => {
  assert.deepEqual([...PRACTICE_TIERS], ['L1', 'L2', 'L3', 'L4']);
});

test('zod enums accept every declared member and reject anything else', () => {
  for (const kind of NODE_KINDS) assert.equal(nodeKindSchema.safeParse(kind).success, true);
  assert.equal(nodeKindSchema.safeParse('experiment').success, false);
  assert.equal(nodeKindSchema.safeParse('').success, false);

  for (const status of NODE_STATUSES) assert.equal(nodeStatusSchema.safeParse(status).success, true);
  assert.equal(nodeStatusSchema.safeParse('done').success, false);
});

// ============================================================
// Identifier patterns
// ============================================================

test('node key pattern accepts kebab and dotted lowercase forms', () => {
  for (const key of ['vectors', 'linear-algebra', 'matrix.mul', 'a1.b2-c3']) {
    assert.match(key, NODE_KEY_PATTERN, key);
  }
});

test('node key pattern rejects uppercase, spaces, leading separators and CJK', () => {
  for (const key of ['Vectors', 'vector coordinates', '-leading', 'trailing-', '向量', 'a--b']) {
    assert.doesNotMatch(key, NODE_KEY_PATTERN, key);
  }
});

test('subject slug pattern is stricter than the node key pattern', () => {
  assert.match('linear-algebra', SLUG_PATTERN);
  assert.doesNotMatch('matrix.mul', SLUG_PATTERN, 'subject slugs must not contain dots');
});

// ============================================================
// generatedNodeSchema
// ============================================================

const validNode = {
  key: 'vectors',
  title: 'Vectors',
  kind: 'concept',
  objective: 'Understand magnitude and direction.',
};

test('generatedNodeSchema accepts a minimal valid node and fills defaults', () => {
  const parsed = generatedNodeSchema.parse(validNode);
  assert.equal(parsed.key, 'vectors');
  assert.deepEqual(parsed.concepts, []);
  assert.deepEqual(parsed.pitfalls, []);
  assert.deepEqual(parsed.resources, []);
  assert.equal(parsed.practice, '');
});

test('generatedNodeSchema lowercases the key so model casing cannot fork the graph', () => {
  const parsed = generatedNodeSchema.parse({ ...validNode, key: 'Vectors' });
  assert.equal(parsed.key, 'vectors');
});

test('generatedNodeSchema rejects a key that breaks the pattern even after lowercasing', () => {
  const result = generatedNodeSchema.safeParse({ ...validNode, key: '向量基础' });
  assert.equal(result.success, false);
});

test('generatedNodeSchema rejects a node with no objective', () => {
  const result = generatedNodeSchema.safeParse({ key: 'vectors', title: 'Vectors', kind: 'concept', objective: '' });
  assert.equal(result.success, false);
});

test('generatedNodeSchema rejects a title that is too short to be useful', () => {
  const result = generatedNodeSchema.safeParse({ ...validNode, title: 'a' });
  assert.equal(result.success, false);
});

test('generatedNodeSchema rejects unknown kinds and unknown resource types', () => {
  assert.equal(generatedNodeSchema.safeParse({ ...validNode, kind: 'experiment' }).success, false);
  assert.equal(
    generatedNodeSchema.safeParse({
      ...validNode,
      resources: [{ title: 't', url: 'u', type: 'blog' }],
    }).success,
    false,
  );
});

test('generatedNodeSchema caps list lengths so a runaway model cannot flood the db', () => {
  const result = generatedNodeSchema.safeParse({
    ...validNode,
    concepts: Array.from({ length: 40 }, (_, i) => `c${i}`),
  });
  assert.equal(result.success, false);
});

// ============================================================
// generatedEdgeSchema
// ============================================================

test('generatedEdgeSchema requires a substantive reason', () => {
  const result = generatedEdgeSchema.safeParse({ from: 'a', to: 'b', reason: 'why' });
  assert.equal(result.success, false);
  if (!result.success) {
    assert.match(JSON.stringify(result.error.issues), /one sentence/);
  }
});

test('generatedEdgeSchema accepts a real sentence and normalises casing', () => {
  const parsed = generatedEdgeSchema.parse({
    from: 'Vectors',
    to: 'Matrices',
    reason: 'A matrix is a rectangular array, so vectors come first.',
  });
  assert.equal(parsed.from, 'vectors');
  assert.equal(parsed.to, 'matrices');
});

// ============================================================
// generatedCurriculumSchema
// ============================================================

test('generatedCurriculumSchema rejects a curriculum with a single node', () => {
  const result = generatedCurriculumSchema.safeParse({ nodes: [validNode], edges: [] });
  assert.equal(result.success, false);
});

test('generatedCurriculumSchema accepts a two-node curriculum with no edges', () => {
  const parsed = generatedCurriculumSchema.parse({
    nodes: [validNode, { ...validNode, key: 'matrices', title: 'Matrices' }],
    edges: [],
  });
  assert.equal(parsed.edges.length, 0);
});

test('generatedCurriculumSchema defaults a missing edges array to empty', () => {
  const parsed = generatedCurriculumSchema.parse({
    nodes: [validNode, { ...validNode, key: 'matrices', title: 'Matrices' }],
  });
  assert.deepEqual(parsed.edges, []);
});

test('generatedCurriculumSchema rejects a curriculum with too many nodes', () => {
  const nodes = Array.from({ length: 80 }, (_, i) => ({ ...validNode, key: `k${i}`, title: `Title ${i}` }));
  assert.equal(generatedCurriculumSchema.safeParse({ nodes, edges: [] }).success, false);
});

// ============================================================
// generatedPracticeBankSchema
// ============================================================

const validQuestion = {
  id: 'q1',
  type: 'single-choice',
  question: 'What is the norm of a unit vector?',
  correctAnswer: '1',
  explanation: 'By definition.',
  points: 2,
};

test('generatedPracticeBankSchema accepts a bank and defaults points', () => {
  const parsed = generatedPracticeBankSchema.parse({
    tier: 'L2',
    kind: 'concept',
    questions: [{ ...validQuestion, points: undefined }],
  });
  assert.equal(parsed.questions[0].points, 1);
});

test('generatedPracticeBankSchema rejects an empty question list', () => {
  const result = generatedPracticeBankSchema.safeParse({ tier: 'L1', kind: 'concept', questions: [] });
  assert.equal(result.success, false);
});

test('generatedPracticeBankSchema rejects an unknown tier or kind', () => {
  assert.equal(
    generatedPracticeBankSchema.safeParse({ tier: 'L5', kind: 'concept', questions: [validQuestion] }).success,
    false,
  );
  assert.equal(
    generatedPracticeBankSchema.safeParse({ tier: 'L1', kind: 'essay', questions: [validQuestion] }).success,
    false,
  );
});

test('generatedPracticeBankSchema rejects a question type outside the quiz renderer', () => {
  const result = generatedPracticeBankSchema.safeParse({
    tier: 'L1',
    kind: 'concept',
    questions: [{ ...validQuestion, type: 'essay' }],
  });
  assert.equal(result.success, false);
});

test('generatedPracticeBankSchema rejects out-of-range points', () => {
  assert.equal(
    generatedPracticeBankSchema.safeParse({ tier: 'L1', kind: 'concept', questions: [{ ...validQuestion, points: 0 }] }).success,
    false,
  );
  assert.equal(
    generatedPracticeBankSchema.safeParse({ tier: 'L1', kind: 'concept', questions: [{ ...validQuestion, points: 999 }] }).success,
    false,
  );
});

test('generatedPracticeBankSchema accepts array correct answers for multiple choice', () => {
  const parsed = generatedPracticeBankSchema.parse({
    tier: 'L1',
    kind: 'concept',
    questions: [{ ...validQuestion, type: 'multiple-choice', correctAnswer: ['a', 'b'] }],
  });
  assert.deepEqual(parsed.questions[0].correctAnswer, ['a', 'b']);
});

// ============================================================
// generatedMisconceptionsSchema
// ============================================================

test('generatedMisconceptionsSchema accepts an empty list', () => {
  const parsed = generatedMisconceptionsSchema.parse({ misconceptions: [] });
  assert.deepEqual(parsed.misconceptions, []);
});

test('generatedMisconceptionsSchema defaults importance to medium', () => {
  const parsed = generatedMisconceptionsSchema.parse({
    misconceptions: [{
      topic: 'Determinants',
      question: 'When is a determinant zero?',
      misunderstanding: 'Thinks it is only zero for singular values.',
    }],
  });
  assert.equal(parsed.misconceptions[0].importance, 'medium');
});

test('generatedMisconceptionsSchema rejects an unknown importance', () => {
  const result = generatedMisconceptionsSchema.safeParse({
    misconceptions: [{
      topic: 't',
      question: 'q that is long enough',
      misunderstanding: 'm that is long enough',
      importance: 'critical',
    }],
  });
  assert.equal(result.success, false);
});

test('generatedMisconceptionsSchema rejects a list longer than the cap', () => {
  const misconceptions = Array.from({ length: 20 }, (_, i) => ({
    topic: `t${i}`,
    question: 'a question long enough',
    misunderstanding: 'a misunderstanding long enough',
  }));
  assert.equal(generatedMisconceptionsSchema.safeParse({ misconceptions }).success, false);
});