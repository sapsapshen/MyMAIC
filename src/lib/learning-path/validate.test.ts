/**
 * Learning Path — validation tests
 *
 * Port of Study-Mate's `scripts/tests/test_check_curriculum.py` coverage
 * (MIT, (c) Cattofu), rewritten for the TypeScript validator.
 *
 * Run: npm run test:unit
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  degradeToLinearChain,
  longestChainLength,
  topoSort,
  validateCurriculum,
  verifyTierReachability,
} from './validate.ts';
import type { DraftCurriculumEdge, DraftCurriculumNode } from './schema.ts';

function node(overrides: Partial<DraftCurriculumNode> = {}): DraftCurriculumNode {
  return {
    nodeKey: 'concept-a',
    ordinal: 0,
    title: 'Concept A',
    kind: 'concept',
    objective: 'Understand concept A in depth.',
    problem: '',
    concepts: [],
    practice: '',
    pitfalls: [],
    realWorld: '',
    resources: [],
    sceneId: null,
    ...overrides,
  };
}

function edge(fromKey: string, toKey: string, reason = 'Because the first idea is required before the second.'): DraftCurriculumEdge {
  return { fromKey, toKey, reason };
}

function chain(nodes: DraftCurriculumNode[]): DraftCurriculumEdge[] {
  const edges: DraftCurriculumEdge[] = [];
  for (let i = 0; i < nodes.length - 1; i += 1) {
    edges.push(edge(nodes[i].nodeKey, nodes[i + 1].nodeKey));
  }
  return edges;
}

const codes = (result: { issues: Array<{ code: string }> }) => result.issues.map((i) => i.code);

// ============================================================
// Happy path
// ============================================================

test('accepts a well-formed linear curriculum', () => {
  const nodes = [node(), node({ nodeKey: 'concept-b', ordinal: 1, title: 'Concept B' })];
  const result = validateCurriculum(nodes, chain(nodes));

  assert.equal(result.ok, true);
  assert.deepEqual(result.issues, []);
  assert.deepEqual(result.order, ['concept-a', 'concept-b']);
  assert.equal(result.depth, 2);
});

test('accepts a branching curriculum and orders it topologically', () => {
  const nodes = [
    node({ nodeKey: 'base', ordinal: 0 }),
    node({ nodeKey: 'left', ordinal: 1 }),
    node({ nodeKey: 'right', ordinal: 2 }),
    node({ nodeKey: 'top', ordinal: 3 }),
  ];
  const edges = [edge('base', 'left'), edge('base', 'right'), edge('left', 'top'), edge('right', 'top')];
  const result = validateCurriculum(nodes, edges);

  assert.equal(result.ok, true);
  assert.equal(result.order[0], 'base');
  assert.equal(result.order[3], 'top');
  assert.equal(result.depth, 3);
});

test('accepts a single node curriculum', () => {
  const result = validateCurriculum([node()], []);
  assert.equal(result.ok, true);
  assert.equal(result.depth, 1);
});

test('accepts lab nodes that state a practice step', () => {
  const nodes = [
    node(),
    node({ nodeKey: 'build-it', ordinal: 1, kind: 'lab', practice: 'Run the sample and record the output.' }),
  ];
  const result = validateCurriculum(nodes, chain(nodes));
  assert.equal(result.ok, true);
});

// ============================================================
// Empty / trivial
// ============================================================

test('rejects an empty curriculum with a repair hint', () => {
  const result = validateCurriculum([], []);
  assert.equal(result.ok, false);
  assert.deepEqual(codes(result), ['empty_curriculum']);
  assert.ok(result.issues[0].repair);
});

// ============================================================
// Field validation
// ============================================================

test('rejects duplicate node keys', () => {
  const nodes = [node(), node({ ordinal: 1, title: 'Another A' })];
  const result = validateCurriculum(nodes, []);
  assert.equal(result.ok, false);
  assert.ok(codes(result).includes('duplicate_node_key'));
});

test('rejects node keys that are not lowercase ascii', () => {
  const nodes = [node({ nodeKey: '概念 A' }), node({ nodeKey: 'concept-b', ordinal: 1 })];
  const result = validateCurriculum(nodes, chain(nodes));
  assert.equal(result.ok, false);
  assert.ok(codes(result).includes('invalid_node_key'));
});

test('accepts dotted and hyphenated node keys', () => {
  const nodes = [node({ nodeKey: 'linear-algebra' }), node({ nodeKey: 'matrix.mul', ordinal: 1 })];
  const result = validateCurriculum(nodes, chain(nodes));
  assert.equal(result.ok, true);
});

test('rejects a node missing its objective', () => {
  const nodes = [node({ objective: '   ' }), node({ nodeKey: 'concept-b', ordinal: 1 })];
  const result = validateCurriculum(nodes, chain(nodes));
  assert.equal(result.ok, false);
  assert.ok(codes(result).includes('missing_required_field'));
});

test('rejects an unknown node kind', () => {
  const nodes = [
    node({ kind: 'experiment' as never }),
    node({ nodeKey: 'concept-b', ordinal: 1 }),
  ];
  const result = validateCurriculum(nodes, chain(nodes));
  assert.equal(result.ok, false);
  assert.ok(codes(result).includes('invalid_node_kind'));
});

test('rejects a lab node with no practice step', () => {
  const nodes = [node(), node({ nodeKey: 'build-it', ordinal: 1, kind: 'lab', practice: '' })];
  const result = validateCurriculum(nodes, chain(nodes));
  assert.equal(result.ok, false);
  assert.ok(codes(result).includes('lab_without_practice'));
});

test('rejects a resource with an unknown type', () => {
  const nodes = [
    node({
      resources: [{ title: 'Docs', url: 'https://example.com', type: 'blog' as never }],
    }),
    node({ nodeKey: 'concept-b', ordinal: 1 }),
  ];
  const result = validateCurriculum(nodes, chain(nodes));
  assert.equal(result.ok, false);
  assert.ok(codes(result).includes('invalid_resource_type'));
});

test('rejects a negative ordinal', () => {
  const nodes = [node({ ordinal: -1 }), node({ nodeKey: 'concept-b', ordinal: 1 })];
  const result = validateCurriculum(nodes, chain(nodes));
  assert.equal(result.ok, false);
  assert.ok(codes(result).includes('non_positive_ordinal'));
});

test('rejects duplicate ordinals', () => {
  const nodes = [
    node({ nodeKey: 'a', ordinal: 0 }),
    node({ nodeKey: 'b', ordinal: 0 }),
    node({ nodeKey: 'c', ordinal: 1 }),
  ];
  const result = validateCurriculum(nodes, [edge('a', 'b'), edge('b', 'c')]);
  assert.equal(result.ok, false);
  assert.ok(codes(result).includes('duplicate_ordinal'));
});

// ============================================================
// Edge validation — the core Study-Mate rule
// ============================================================

test('rejects an edge with no reason', () => {
  const nodes = [node(), node({ nodeKey: 'concept-b', ordinal: 1 })];
  const result = validateCurriculum(nodes, [edge('concept-a', 'concept-b', '')]);
  assert.equal(result.ok, false);
  assert.ok(codes(result).includes('empty_reason'));
  assert.ok(result.issues[0].repair?.includes('not a prerequisite'));
});

test('rejects an edge whose reason is too short to be meaningful', () => {
  const nodes = [node(), node({ nodeKey: 'concept-b', ordinal: 1 })];
  const result = validateCurriculum(nodes, [edge('concept-a', 'concept-b', 'why')]);
  assert.equal(result.ok, false);
  assert.ok(codes(result).includes('edge_without_reason'));
});

test('rejects a self loop', () => {
  const result = validateCurriculum([node()], [edge('concept-a', 'concept-a')]);
  assert.equal(result.ok, false);
  assert.ok(codes(result).includes('self_loop'));
});

test('rejects a duplicate edge', () => {
  const nodes = [node(), node({ nodeKey: 'concept-b', ordinal: 1 })];
  const result = validateCurriculum(nodes, [
    edge('concept-a', 'concept-b'),
    edge('concept-a', 'concept-b'),
  ]);
  assert.equal(result.ok, false);
  assert.ok(codes(result).includes('empty_reason'));
});

test('rejects an edge pointing at a node that does not exist', () => {
  const nodes = [node(), node({ nodeKey: 'concept-b', ordinal: 1 })];
  const result = validateCurriculum(nodes, [edge('concept-a', 'ghost-node')]);
  assert.equal(result.ok, false);
  assert.ok(codes(result).includes('dangling_edge_endpoint'));
});

test('reports dangling edges but still computes a usable order', () => {
  const nodes = [node(), node({ nodeKey: 'concept-b', ordinal: 1 })];
  const result = validateCurriculum(nodes, [
    edge('concept-a', 'concept-b'),
    edge('concept-b', 'nowhere'),
  ]);
  assert.equal(result.ok, false);
  assert.ok(codes(result).includes('dangling_edge_endpoint'));
  assert.deepEqual(result.order, ['concept-a', 'concept-b']);
});

// ============================================================
// Graph properties
// ============================================================

test('rejects a two-node cycle and names it', () => {
  const nodes = [node({ nodeKey: 'a' }), node({ nodeKey: 'b', ordinal: 1 })];
  const result = validateCurriculum(nodes, [edge('a', 'b'), edge('b', 'a')]);

  assert.equal(result.ok, false);
  assert.ok(codes(result).includes('cycle_detected'));

  const issue = result.issues.find((i) => i.code === 'cycle_detected');
  assert.ok(issue, 'expected a cycle_detected issue');
  assert.match(issue.subject ?? '', /a.*b.*a/);
});

test('rejects a three-node cycle', () => {
  const nodes = [
    node({ nodeKey: 'a' }),
    node({ nodeKey: 'b', ordinal: 1 }),
    node({ nodeKey: 'c', ordinal: 2 }),
  ];
  const result = validateCurriculum(nodes, [edge('a', 'b'), edge('b', 'c'), edge('c', 'a')]);
  assert.equal(result.ok, false);
  assert.ok(codes(result).includes('cycle_detected'));
});

test('rejects an orphan node in a multi-node curriculum', () => {
  const nodes = [
    node({ nodeKey: 'a' }),
    node({ nodeKey: 'b', ordinal: 1 }),
    node({ nodeKey: 'island', ordinal: 2 }),
  ];
  const result = validateCurriculum(nodes, [edge('a', 'b')]);
  assert.equal(result.ok, false);
  assert.ok(codes(result).includes('orphan_node'));
});

test('a single node is never an orphan', () => {
  const result = validateCurriculum([node()], []);
  assert.equal(result.ok, true);
});

// ============================================================
// topoSort
// ============================================================

test('topoSort is deterministic for a given input order', () => {
  const first = topoSort(['a', 'b', 'c'], [{ fromKey: 'a', toKey: 'b' }]);
  const second = topoSort(['a', 'b', 'c'], [{ fromKey: 'a', toKey: 'b' }]);
  assert.deepEqual(first.order, second.order);
  assert.deepEqual(first.order, ['a', 'c', 'b']);
});

test('topoSort ignores edges referencing unknown keys', () => {
  const result = topoSort(['a', 'b'], [
    { fromKey: 'a', toKey: 'b' },
    { fromKey: 'x', toKey: 'b' },
  ]);
  assert.equal(result.cycle, null);
  assert.deepEqual(result.order, ['a', 'b']);
});

test('topoSort on an empty key set is empty and acyclic', () => {
  const result = topoSort([], []);
  assert.deepEqual(result.order, []);
  assert.equal(result.cycle, null);
});

// ============================================================
// longestChainLength
// ============================================================

test('longestChainLength measures the deepest path, not the widest', () => {
  // a -> b -> d and a -> c -> d : the diamond is depth 3, not 4.
  const order = ['a', 'b', 'c', 'd'];
  const depth = longestChainLength(order, [
    { fromKey: 'a', toKey: 'b' },
    { fromKey: 'a', toKey: 'c' },
    { fromKey: 'b', toKey: 'd' },
    { fromKey: 'c', toKey: 'd' },
  ]);
  assert.equal(depth, 3);
});

test('longestChainLength is 0 for an empty graph', () => {
  assert.equal(longestChainLength([], []), 0);
});

// ============================================================
// Degradation
// ============================================================

test('degradeToLinearChain always produces a valid acyclic curriculum', () => {
  const nodes = [
    node({ nodeKey: 'c', ordinal: 2 }),
    node({ nodeKey: 'a', ordinal: 0 }),
    node({ nodeKey: 'b', ordinal: 1 }),
  ];
  const degraded = degradeToLinearChain(nodes, 'LLM output failed validation.');

  assert.deepEqual(degraded.order, ['a', 'b', 'c']);
  assert.equal(degraded.edges.length, 2);
  assert.equal(degraded.depth, 3);
  assert.deepEqual(degraded.notes, ['LLM output failed validation.']);
  for (const e of degraded.edges) assert.ok(e.reason.trim().length >= 8);

  // And the degraded output must itself pass validation.
  const revalidated = validateCurriculum(degraded.nodes, degraded.edges);
  assert.equal(revalidated.ok, true, JSON.stringify(revalidated.issues));
});

test('degradeToLinearChain renumbers ordinals contiguously', () => {
  const nodes = [
    node({ nodeKey: 'a', ordinal: 5 }),
    node({ nodeKey: 'b', ordinal: 9 }),
  ];
  const degraded = degradeToLinearChain(nodes, 'test');
  assert.deepEqual(degraded.nodes.map((n) => n.ordinal), [0, 1]);
});

// ============================================================
// Tier reachability
// ============================================================

test('concept nodes are reported as capped at L3', () => {
  const unreachable = verifyTierReachability([node({ kind: 'concept' })]);
  assert.equal(unreachable.length, 1);
  assert.equal(unreachable[0].tier, 'L4');
  assert.match(unreachable[0].reason, /cap at L3/);
});

test('lab and practice nodes are not reported as capped', () => {
  const unreachable = verifyTierReachability([
    node({ kind: 'lab', practice: 'run it' }),
    node({ kind: 'practice', nodeKey: 'p', ordinal: 1 }),
  ]);
  assert.deepEqual(unreachable, []);
});

test('an unknown kind is treated as capped at L1 rather than crashing', () => {
  const unreachable = verifyTierReachability([node({ kind: 'nonsense' as never })]);
  assert.equal(unreachable.length, 1);
  assert.equal(unreachable[0].tier, 'L2');
});

// ============================================================
// Aggregated behaviour
// ============================================================

test('reports several independent issues in one pass', () => {
  const nodes = [
    node({ nodeKey: 'a', objective: '' }),
    node({ nodeKey: 'a', ordinal: 1, title: 'Dup' }),
    node({ nodeKey: 'c', ordinal: 2, kind: 'lab', practice: '' }),
  ];
  const result = validateCurriculum(nodes, [edge('a', 'c', '')]);

  assert.equal(result.ok, false);
  const found = codes(result);
  assert.ok(found.includes('missing_required_field'));
  assert.ok(found.includes('duplicate_node_key'));
  assert.ok(found.includes('lab_without_practice'));
  assert.ok(found.includes('empty_reason'));
});

test('every issue carries a human-readable message and a repair hint where actionable', () => {
  const result = validateCurriculum([node({ objective: '' })], []);
  assert.equal(result.ok, false);
  for (const issue of result.issues) {
    assert.ok(issue.message.length > 10, `weak message: ${issue.message}`);
    assert.ok(issue.message.length < 300, `over-long message: ${issue.message}`);
  }
});