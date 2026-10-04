/**
 * Learning Path — roadmap layout (Phase 3)
 *
 * Layer assignment and edge geometry for the prerequisite DAG.
 *
 * ---------------------------------------------------------------------------
 * Why not a graph library
 * ---------------------------------------------------------------------------
 * Study-Mate's draft web port used `cytoscape` (~300 KB) with its own styling
 * model, which would fight the design system the rest of the product uses.
 *
 * The graph here is laid out by *layer*, and layer assignment is a pure function
 * of the edge set — the same layered, dependency-ordered presentation as
 * Study-Mate's `subject-index.html`. No physics simulation is needed, so a CSS
 * grid for the nodes plus SVG paths for the edges is sufficient.
 *
 * This lives in the domain layer rather than next to the component because it is
 * pure, has the cycle-guard behaviour that must not regress, and is therefore
 * worth testing without a DOM.
 */

import type { CurriculumEdge, CurriculumNodeWithProgress } from './schema.ts';

// ============================================================
// Measured geometry
//
// Structurally minimal rather than `DOMRect`, so the functions are testable with
// plain objects and do not require a DOM.
// ============================================================

export interface MeasuredBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface RoadmapNodeLayout {
  node: CurriculumNodeWithProgress;
  layer: number;
  /** Index within the layer. */
  slot: number;
  /** How many nodes share this layer. */
  layerSize: number;
}

export interface EdgeGeometry {
  id: string;
  d: string;
  /** True when the target node's prerequisites have been met. */
  satisfied: boolean;
}

export const COLUMN_GAP = 28;
export const NODE_WIDTH = 200;

// ============================================================
// assignLayers
// ============================================================

/**
 * Assign each node to its prerequisite depth.
 *
 * Layer 0 is a node with no prerequisites; a node's layer is one past its
 * *deepest* prerequisite. Iterative longest-path rather than BFS-shortest-path,
 * because the deepest prerequisite determines when a node is genuinely ready — a
 * node with edges from layers 0 and 3 cannot be attempted until layer 3 is done.
 * Shortest-path layering would place it at 1 and let the roadmap recommend
 * starting something whose real prerequisites are unmet.
 *
 * Guarded against cycles: any node left holding indegree after the queue drains
 * is inside a cycle and is parked one layer past everything that resolved, so it
 * stays visible instead of silently disappearing or looping forever.
 */
export function assignLayers(
  nodes: readonly CurriculumNodeWithProgress[],
  edges: readonly CurriculumEdge[],
): RoadmapNodeLayout[] {
  const indegree = new Map<string, number>();
  const dependents = new Map<string, string[]>();

  for (const node of nodes) {
    indegree.set(node.id, 0);
    dependents.set(node.id, []);
  }

  for (const edge of edges) {
    if (!indegree.has(edge.fromNodeId) || !indegree.has(edge.toNodeId)) continue;
    dependents.get(edge.fromNodeId)!.push(edge.toNodeId);
    indegree.set(edge.toNodeId, (indegree.get(edge.toNodeId) ?? 0) + 1);
  }

  const layerOf = new Map<string, number>();
  const remaining = new Map(indegree);

  // Seed in declared order so the layout is deterministic for a given input.
  let queue = nodes.filter((n) => (remaining.get(n.id) ?? 0) === 0).map((n) => n.id);

  while (queue.length > 0) {
    const next: string[] = [];
    for (const id of queue) {
      const sourceLayer = layerOf.get(id) ?? 0;
      layerOf.set(id, sourceLayer);
      for (const dependent of dependents.get(id) ?? []) {
        layerOf.set(dependent, Math.max(layerOf.get(dependent) ?? 0, sourceLayer + 1));
        const left = (remaining.get(dependent) ?? 0) - 1;
        remaining.set(dependent, left);
        if (left === 0) next.push(dependent);
      }
    }
    queue = next;
  }

  let maxResolvedLayer = 0;
  for (const node of nodes) {
    maxResolvedLayer = Math.max(maxResolvedLayer, layerOf.get(node.id) ?? 0);
  }
  for (const node of nodes) {
    if (!layerOf.has(node.id)) layerOf.set(node.id, maxResolvedLayer + 1);
  }

  const perLayer = new Map<number, number>();
  const ordered = nodes
    .map((node) => {
      const layer = layerOf.get(node.id) ?? 0;
      const slot = perLayer.get(layer) ?? 0;
      perLayer.set(layer, slot + 1);
      return { node, layer, slot, layerSize: 0 };
    })
    .sort((a, b) => a.layer - b.layer || a.node.ordinal - b.node.ordinal);

  return ordered.map((layout) => ({
    ...layout,
    layerSize: perLayer.get(layout.layer) ?? 1,
  }));
}

// ============================================================
// Geometry
// ============================================================

/**
 * Build an SVG path per edge from measured boxes.
 *
 * Each path leaves the source horizontally and enters the target horizontally,
 * via a cubic bezier. That reads as a dependency arrow rather than a tangle when
 * many edges converge on one node — which is exactly the case a layered
 * prerequisite graph produces.
 */
export function buildEdgeGeometry(
  edges: readonly CurriculumEdge[],
  boxes: ReadonlyMap<string, MeasuredBox>,
  unlocked: ReadonlySet<string>,
): EdgeGeometry[] {
  const geometry: EdgeGeometry[] = [];

  for (const edge of edges) {
    const from = boxes.get(edge.fromNodeId);
    const to = boxes.get(edge.toNodeId);
    if (!from || !to) continue;

    const x1 = from.right;
    const y1 = from.top + from.height / 2;
    const x2 = to.left;
    const y2 = to.top + to.height / 2;
    const dx = Math.max(24, Math.abs(x2 - x1) / 2);

    geometry.push({
      id: edge.id,
      d: `M ${round(x1)} ${round(y1)} C ${round(x1 + dx)} ${round(y1)}, ${round(x2 - dx)} ${round(y2)}, ${round(x2)} ${round(y2)}`,
      satisfied: unlocked.has(edge.toNodeId),
    });
  }

  return geometry;
}

/** Bounding box covering every node, padded so arrowheads are not clipped. */
export function graphBounds(boxes: Iterable<MeasuredBox>): { width: number; height: number } {
  let maxRight = 0;
  let maxBottom = 0;
  for (const box of boxes) {
    maxRight = Math.max(maxRight, box.right);
    maxBottom = Math.max(maxBottom, box.bottom);
  }
  return {
    width: Math.ceil(maxRight + COLUMN_GAP),
    height: Math.ceil(maxBottom + COLUMN_GAP),
  };
}

/** Convert a DOMRect into the structural shape these functions consume. */
export function toMeasuredBox(rect: {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}): MeasuredBox {
  return {
    left: rect.left,
    top: rect.top,
    right: rect.right,
    bottom: rect.bottom,
    width: rect.width,
    height: rect.height,
  };
}

/** Sub-pixel coordinates add bytes to every path string for no visible gain. */
function round(value: number): number {
  return Math.round(value * 10) / 10;
}