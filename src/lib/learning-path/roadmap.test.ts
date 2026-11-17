/**
 * Learning Path — roadmap layout tests (Phase 3)
 *
 * `assignLayers` is the algorithm that decides what the dashboard's DAG looks
 * like. Its cycle guard is the interesting part: a cycle should never reach the
 * database (the validator rejects it), but if one ever does, the dashboard must
 * still render rather than hang. These tests pin that.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  assignLayers,
  buildEdgeGeometry,
  graphBounds,
  toMeasuredBox,
  COLUMN_GAP,
  type MeasuredBox,
} from './layout.ts';
import type {
  CurriculumEdge,
  CurriculumNodeWithProgress,
  NodeKind,
  NodeStatus,
} from './schema.ts';

function node(id: string, ordinal: number, overrides: Partial<CurriculumNodeWithProgress> = {}) {
  return {
    id,
    subjectId: 'subj_1',
    ordinal,
    nodeKey: id,
    title: `Node ${id}`,
    kind: 'concept' as NodeKind,
    objective: `Understand ${id}.`,
    problem: '',
    concepts: [],
    practice: '',
    pitfalls: [],
    realWorld: '',
    resources: [],
    sceneId: null,
    progress: null,
    effectiveMastery: 0,
    effectiveStatus: 'not_started' as NodeStatus,
    ...overrides,
  };
}

function edge(fromNodeId: string, toNodeId: string): CurriculumEdge {
  return {
    id: `${fromNodeId}->${toNodeId}`,
    subjectId: 'subj_1',
    fromNodeId,
    toNodeId,
    reason: 'a reason that is genuinely long enough to be meaningful',
  };
}

const layerOf = (nodes: CurriculumNodeWithProgress[], edges: CurriculumEdge[]) => {
  const layouts = assignLayers(nodes, edges);
  return new Map(layouts.map((l) => [l.node.id, l.layer]));
};

// ============================================================
// Layering
// ============================================================

test('a node with no prerequisites is layer 0', () => {
  const layers = layerOf([node('a', 0)], []);
  assert.equal(layers.get('a'), 0);
});

test('a dependent node is one layer past its prerequisite', () => {
  const layers = layerOf([node('a', 0), node('b', 1)], [edge('a', 'b')]);
  assert.equal(layers.get('a'), 0);
  assert.equal(layers.get('b'), 1);
});

test('a chain produces increasing layers', () => {
  const nodes = [node('a', 0), node('b', 1), node('c', 2), node('d', 3)];
  const edges = [edge('a', 'b'), edge('b', 'c'), edge('c', 'd')];
  const layers = layerOf(nodes, edges);
  assert.deepEqual([...layers.values()].sort((a, b) => a - b), [0, 1, 2, 3]);
});

test('a diamond puts the merge node past its DEEPEST prerequisite, not its shallowest', () => {
  // a -> b -> d and a -> c -> d. Using shortest-path layering would place d at
  // layer 2, which would claim d is reachable before c is done.
  const nodes = [node('a', 0), node('b', 1), node('c', 2), node('d', 3)];
  const edges = [edge('a', 'b'), edge('b', 'd'), edge('a', 'c'), edge('c', 'd')];
  const layers = layerOf(nodes, edges);

  assert.equal(layers.get('a'), 0);
  assert.equal(layers.get('b'), 1);
  assert.equal(layers.get('c'), 1);
  assert.equal(layers.get('d'), 2);
});

test('a node depending on two layers is placed past the deeper one', () => {
  const nodes = [node('a', 0), node('b', 1), node('c', 2), node('d', 3)];
  const edges = [edge('a', 'b'), edge('b', 'c'), edge('a', 'd'), edge('c', 'd')];
  const layers = layerOf(nodes, edges);
  assert.equal(layers.get('d'), 3);
});

test('unrelated roots all share layer 0', () => {
  const layers = layerOf([node('a', 0), node('b', 1), node('c', 2)], [edge('a', 'c')]);
  assert.equal(layers.get('a'), 0);
  assert.equal(layers.get('b'), 0);
  assert.equal(layers.get('c'), 1);
});

// ============================================================
// Robustness
// ============================================================

test('a two-node cycle does not hang and still assigns every node a layer', () => {
  const nodes = [node('a', 0), node('b', 1)];
  const layers = layerOf(nodes, [edge('a', 'b'), edge('b', 'a')]);
  assert.equal(layers.size, 2);
  for (const layer of layers.values()) {
    assert.ok(Number.isInteger(layer) && layer >= 0);
  }
});

test('a three-node cycle does not hang', () => {
  const nodes = [node('a', 0), node('b', 1), node('c', 2)];
  const layers = layerOf(nodes, [edge('a', 'b'), edge('b', 'c'), edge('c', 'a')]);
  assert.equal(layers.size, 3);
});

test('a cycle is parked after everything that resolved cleanly', () => {
  // x -> y is a clean pair; a <-> b is a cycle. The cycle must not sit at layer 0
  // where it would appear to be a starting point.
  const nodes = [node('a', 0), node('b', 1), node('x', 2), node('y', 3)];
  const edges = [edge('a', 'b'), edge('b', 'a'), edge('x', 'y')];
  const layers = layerOf(nodes, edges);

  assert.equal(layers.get('x'), 0);
  assert.equal(layers.get('y'), 1);
  assert.ok((layers.get('a') ?? 0) > (layers.get('y') ?? 0), 'cycle should be parked last');
  assert.equal(layers.get('b'), layers.get('a'), 'both cycle nodes share a layer');
});

test('dangling edges referencing unknown nodes are ignored', () => {
  const nodes = [node('a', 0), node('b', 1)];
  const layers = layerOf(nodes, [edge('a', 'b'), edge('a', 'ghost'), edge('ghost', 'b')]);
  assert.equal(layers.get('b'), 1);
});

test('an empty graph produces no layouts', () => {
  assert.deepEqual(assignLayers([], []), []);
});

// ============================================================
// Slotting and ordering
// ============================================================

test('nodes within a layer get distinct slots and a correct layerSize', () => {
  const nodes = [node('a', 0), node('b', 1), node('c', 2)];
  const layouts = assignLayers(nodes, [edge('a', 'c'), edge('b', 'c')]);
  const byLayer = new Map<number, number>();
  for (const l of layouts) byLayer.set(l.layer, (byLayer.get(l.layer) ?? 0) + 1);

  assert.equal(byLayer.get(0), 2);
  assert.equal(byLayer.get(1), 1);

  for (const l of layouts) {
    assert.equal(l.layerSize, byLayer.get(l.layer));
  }

  const slots = layouts.filter((l) => l.layer === 0).map((l) => l.slot).sort();
  assert.deepEqual(slots, [0, 1]);
});

test('layout is sorted by layer then ordinal', () => {
  // Declared order deliberately disagrees with ordinal order.
  const nodes = [node('c', 0), node('a', 1), node('b', 2)];
  const layouts = assignLayers(nodes, [edge('a', 'b'), edge('a', 'c')]);
  assert.deepEqual(layouts.map((l) => l.node.id), ['a', 'c', 'b']);
});

test('layout is deterministic for a given input', () => {
  const nodes = [node('a', 0), node('b', 1), node('c', 2), node('d', 3)];
  const edges = [edge('a', 'b'), edge('a', 'c'), edge('b', 'd'), edge('c', 'd')];
  assert.deepEqual(assignLayers(nodes, edges), assignLayers(nodes, edges));
});

test('a self-loop does not hang', () => {
  const layers = layerOf([node('a', 0)], [edge('a', 'a')]);
  assert.equal(layers.size, 1);
});
// ============================================================
// Edge geometry
// ============================================================

function box(left: number, top: number, width = 200, height = 80): MeasuredBox {
  return { left, top, right: left + width, bottom: top + height, width, height };
}

test('an edge is drawn from the source right edge to the target left edge', () => {
  const boxes = new Map([
    ['a', box(0, 0)],
    ['b', box(300, 100)],
  ]);
  const geometry = buildEdgeGeometry([edge('a', 'b')], boxes, new Set());

  assert.equal(geometry.length, 1);
  const path = geometry[0].d;
  // Starts at a's horizontal midpoint on its right edge.
  assert.match(path, /^M 200 40 /);
  // Ends at b's horizontal midpoint on its left edge.
  assert.match(path, /300 140$/);
  assert.ok(path.includes('C'), 'expected a cubic bezier');
});

test('an edge into an unlocked node is marked satisfied', () => {
  const boxes = new Map([
    ['a', box(0, 0)],
    ['b', box(300, 0)],
  ]);
  assert.equal(buildEdgeGeometry([edge('a', 'b')], boxes, new Set(['b']))[0].satisfied, true);
  assert.equal(buildEdgeGeometry([edge('a', 'b')], boxes, new Set())[0].satisfied, false);
});

test('edges whose boxes are not measured yet are skipped rather than drawn wrong', () => {
  const boxes = new Map([['a', box(0, 0)]]);
  assert.deepEqual(buildEdgeGeometry([edge('a', 'b')], boxes, new Set()), []);
  assert.deepEqual(buildEdgeGeometry([edge('a', 'b')], new Map(), new Set()), []);
});

test('a backward-facing edge still produces a valid path', () => {
  // Only reachable with a cycle; the control points must not invert into nonsense.
  const boxes = new Map([
    ['a', box(300, 0)],
    ['b', box(0, 0)],
  ]);
  const path = buildEdgeGeometry([edge('a', 'b')], boxes, new Set())[0].d;
  assert.match(path, /^M /);
  assert.ok(!path.includes('NaN'));
});

test('coordinates are rounded so paths stay compact', () => {
  const boxes = new Map([
    ['a', box(0.04, 0.06)],
    ['b', box(300.333, 100.777)],
  ]);
  const path = buildEdgeGeometry([edge('a', 'b')], boxes, new Set())[0].d;
  assert.ok(!/\.\d{3,}/.test(path), `expected rounded coordinates: ${path}`);
});

test('graphBounds covers every box and adds padding', () => {
  const bounds = graphBounds([box(0, 0), box(300, 200)]);
  assert.ok(bounds.width >= 500 + COLUMN_GAP);
  assert.ok(bounds.height >= 280 + COLUMN_GAP);
});

test('graphBounds of an empty set is just the padding', () => {
  const bounds = graphBounds([]);
  assert.equal(bounds.width, COLUMN_GAP);
  assert.equal(bounds.height, COLUMN_GAP);
});

test('toMeasuredBox preserves the structural fields', () => {
  const rect = toMeasuredBox({ left: 1, top: 2, right: 3, bottom: 4, width: 2, height: 2 });
  assert.deepEqual(rect, { left: 1, top: 2, right: 3, bottom: 4, width: 2, height: 2 });
});
