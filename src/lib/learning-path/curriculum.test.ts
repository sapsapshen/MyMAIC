/**
 * Learning Path — curriculum assembly tests
 *
 * Ids are derived rather than generated so that re-bootstrapping the same
 * classroom is idempotent. That property is load-bearing: migration 002 seeds
 * subjects with an `ON CONFLICT DO NOTHING` upsert and expects the node ids
 * derived from it to be stable across runs.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  edgeId,
  edgeKeyMap,
  isValidSlug,
  materializeCurriculum,
  nodeId,
  rowToEdge,
  rowToSubject,
  subjectId as makeSubjectId,
} from './curriculum.ts';
import { validateCurriculum } from './validate.ts';
import type { DraftCurriculumNode, LearningSubject, SubjectStatus, SubjectSource } from './schema.ts';

const SUBJECT = { id: 'subj_abc' };

function node(nodeKey: string, ordinal: number): DraftCurriculumNode {
  return {
    nodeKey,
    ordinal,
    title: `Title ${nodeKey}`,
    kind: 'concept',
    objective: `Understand ${nodeKey}.`,
    problem: '',
    concepts: [],
    practice: '',
    pitfalls: [],
    realWorld: '',
    resources: [],
    sceneId: null,
  };
}

// ============================================================
// Id derivation
// ============================================================

test('node ids are deterministic', () => {
  assert.equal(nodeId('subj_1', 'vectors'), nodeId('subj_1', 'vectors'));
  assert.notEqual(nodeId('subj_1', 'vectors'), nodeId('subj_2', 'vectors'));
});

test('edge ids are directional', () => {
  assert.notEqual(edgeId('s', 'a', 'b'), edgeId('s', 'b', 'a'));
});

test('subject ids are deterministic per learner and slug', () => {
  assert.equal(makeSubjectId('L', 'linear-algebra'), makeSubjectId('L', 'linear-algebra'));
  assert.notEqual(makeSubjectId('L', 'a'), makeSubjectId('M', 'a'));
});

test('isValidSlug matches the subject slug contract', () => {
  assert.equal(isValidSlug('linear-algebra'), true);
  assert.equal(isValidSlug('matrix.mul'), false);
});

// ============================================================
// materializeCurriculum
// ============================================================

test('materializeCurriculum assigns stable ids and preserves ordinals', () => {
  const draft = { nodes: [node('a', 0), node('b', 1)], edges: [{ fromKey: 'a', toKey: 'b', reason: 'a reason long enough' }] };
  const { nodes, edges } = materializeCurriculum(SUBJECT, draft);

  assert.equal(nodes[0].id, nodeId(SUBJECT.id, 'a'));
  assert.equal(nodes[0].subjectId, SUBJECT.id);
  assert.deepEqual(nodes.map((n) => n.ordinal), [0, 1]);
  assert.equal(edges[0].fromNodeId, nodes[0].id);
  assert.equal(edges[0].toNodeId, nodes[1].id);
});

test('a materialized curriculum validates once converted back to keys', () => {
  // validateCurriculum() takes the *draft* shape on purpose: it runs at the LLM
  // boundary, before rows exist. Persisted edges are keyed by database id, so
  // they must be mapped back through edgeKeyMap() before validation. This test
  // pins that supported path rather than validating persisted rows directly.
  const draft = {
    nodes: [node('a', 0), node('b', 1), node('c', 2)],
    edges: [
      { fromKey: 'a', toKey: 'b', reason: 'a reason long enough' },
      { fromKey: 'b', toKey: 'c', reason: 'another reason long enough' },
    ],
  };
  const { nodes, edges } = materializeCurriculum(SUBJECT, draft);
  const keyed = edgeKeyMap(edges, new Map(nodes.map((n) => [n.id, n.nodeKey])));

  const validated = validateCurriculum(nodes, keyed);
  assert.equal(validated.ok, true, JSON.stringify(validated.issues));
});

test('materializeCurriculum drops edges pointing at unknown nodes', () => {
  const draft = {
    nodes: [node('a', 0), node('b', 1)],
    edges: [
      { fromKey: 'a', toKey: 'b', reason: 'a reason long enough' },
      { fromKey: 'a', toKey: 'ghost', reason: 'another reason long enough' },
    ],
  };
  const { edges } = materializeCurriculum(SUBJECT, draft);
  assert.equal(edges.length, 1);
});

test('materializeCurriculum drops self loops', () => {
  const draft = {
    nodes: [node('a', 0), node('b', 1)],
    edges: [
      { fromKey: 'a', toKey: 'a', reason: 'a reason long enough' },
      { fromKey: 'a', toKey: 'b', reason: 'another reason long enough' },
    ],
  };
  const { edges } = materializeCurriculum(SUBJECT, draft);
  assert.equal(edges.length, 1);
});

test('materializeCurriculum dedupes repeated edges', () => {
  const draft = {
    nodes: [node('a', 0), node('b', 1)],
    edges: [
      { fromKey: 'a', toKey: 'b', reason: 'a reason long enough' },
      { fromKey: 'a', toKey: 'b', reason: 'a duplicate reason' },
    ],
  };
  const { edges } = materializeCurriculum(SUBJECT, draft);
  assert.equal(edges.length, 1);
});

test('materializeCurriculum is idempotent', () => {
  const draft = {
    nodes: [node('a', 0), node('b', 1)],
    edges: [{ fromKey: 'a', toKey: 'b', reason: 'a reason long enough' }],
  };
  assert.deepEqual(materializeCurriculum(SUBJECT, draft), materializeCurriculum(SUBJECT, draft));
});

test('materializeCurriculum deep-copies arrays so callers cannot alias node data', () => {
  const source = { ...node('a', 0), concepts: ['vector'], pitfalls: ['sign'] };
  const { nodes } = materializeCurriculum(SUBJECT, { nodes: [source], edges: [] });
  nodes[0].concepts.push('mutated');
  nodes[0].pitfalls.length = 0;
  assert.deepEqual(source.concepts, ['vector']);
  assert.deepEqual(source.pitfalls, ['sign']);
});

test('materializeCurriculum repairs a non-integer ordinal by falling back to array position', () => {
  const draft = { nodes: [node('a', 0), { ...node('b', 0), ordinal: 1.5 as unknown as number }], edges: [] };
  const { nodes } = materializeCurriculum(SUBJECT, draft);
  assert.deepEqual(nodes.map((n) => n.ordinal), [0, 1]);
});

test('materializeCurriculum handles an empty draft', () => {
  const result = materializeCurriculum(SUBJECT, { nodes: [], edges: [] });
  assert.deepEqual(result.nodes, []);
  assert.deepEqual(result.edges, []);
});

// ============================================================
// Row mapping
// ============================================================

const EPOCH = Date.UTC(2026, 0, 15);

test('rowToSubject maps snake_case columns and parses timestamps', () => {
  const row = {
    id: 'subj_1',
    learner_id: 'L',
    slug: 'linear-algebra',
    name: 'Linear Algebra',
    goal: 'Master it.',
    status: 'in_progress' as SubjectStatus,
    source_classroom_id: 'cls_1',
    source: 'classroom_bootstrap' as SubjectSource,
    degraded: false,
    created_at: new Date(EPOCH),
    updated_at: new Date(EPOCH),
  };
  const subject: LearningSubject = rowToSubject(row);

  assert.equal(subject.learnerId, 'L');
  assert.equal(subject.sourceClassroomId, 'cls_1');
  assert.equal(subject.source, 'classroom_bootstrap');
  assert.equal(subject.degraded, false);
  assert.equal(subject.createdAt, EPOCH);
  assert.equal(subject.updatedAt, EPOCH);
});

test('rowToSubject accepts ISO string timestamps from the pg text parser', () => {
  const subject = rowToSubject({
    id: 'subj_1',
    learner_id: 'L',
    slug: 's',
    name: 'S',
    goal: '',
    status: 'in_progress',
    source_classroom_id: null,
    source: 'manual',
    degraded: true,
    created_at: '2026-01-15T00:00:00.000Z',
    updated_at: '2026-01-15T00:00:00.000Z',
  });
  assert.equal(subject.createdAt, EPOCH);
  assert.equal(subject.degraded, true);
  assert.equal(subject.sourceClassroomId, null);
});

test('rowToSubject degrades an unparseable timestamp to 0 instead of NaN', () => {
  const subject = rowToSubject({
    id: 's', learner_id: 'L', slug: 's', name: 'S', goal: '', status: 'in_progress',
    source_classroom_id: null, source: 'manual', degraded: false,
    created_at: 'not-a-date', updated_at: 'not-a-date',
  });
  assert.equal(subject.createdAt, 0);
});

test('rowToEdge maps snake_case columns', () => {
  const edge = rowToEdge({
    id: 'e1',
    subject_id: 's',
    from_node_id: 'n1',
    to_node_id: 'n2',
    reason: 'because',
  });
  assert.equal(edge.fromNodeId, 'n1');
  assert.equal(edge.toNodeId, 'n2');
});

// ============================================================
// edgeKeyMap
// ============================================================

test('edgeKeyMap converts persisted edges back into a keyed graph', () => {
  const keyByNodeId = new Map([['n1', 'a'], ['n2', 'b']]);
  const keyed = edgeKeyMap(
    [{ id: 'e1', subjectId: 's', fromNodeId: 'n1', toNodeId: 'n2', reason: 'because' }],
    keyByNodeId,
  );
  assert.deepEqual(keyed, [{ fromKey: 'a', toKey: 'b', reason: 'because' }]);
});

test('edgeKeyMap silently skips edges whose node keys cannot be resolved', () => {
  const keyed = edgeKeyMap(
    [{ id: 'e1', subjectId: 's', fromNodeId: 'n1', toNodeId: 'unknown', reason: 'because' }],
    new Map([['n1', 'a']]),
  );
  assert.deepEqual(keyed, []);
});

test('edgeKeyMap round-trips through materializeCurriculum', () => {
  const draft = {
    nodes: [node('a', 0), node('b', 1)],
    edges: [{ fromKey: 'a', toKey: 'b', reason: 'a reason long enough' }],
  };
  const { nodes, edges } = materializeCurriculum(SUBJECT, draft);
  const keyed = edgeKeyMap(edges, new Map(nodes.map((n) => [n.id, n.nodeKey])));

  assert.deepEqual(keyed, draft.edges);
  assert.equal(validateCurriculum(nodes, keyed).ok, true);
});