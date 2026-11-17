/**
 * Learning Path �?curriculum validation (Phase 0)
 *
 * TypeScript port of Study-Mate's `scripts/check_curriculum.py`
 * (MIT, (c) Cattofu �?https://github.com/Miaotofu01/Study-Mate).
 *
 * Upstream this ran as a gate on a hand-authored YAML file. Here it runs on
 * every LLM-generated curriculum before it is persisted, which is a much harder
 * job: the input is untrusted model output, so the validator must be total �? * every branch returns a structured issue rather than throwing, because the
 * caller needs to distinguish "retry with the issues attached" from "give up".
 */

import {
  type DraftCurriculumEdge,
  type DraftCurriculumNode,
  NODE_KEY_PATTERN,
  RESOURCE_TYPES,
} from './schema.ts';
import { isTierUnlocked, maxTierForKind, tierRank } from './mastery.ts';

export const VALIDATION_CODES = [
  'empty_curriculum',
  'duplicate_node_key',
  'invalid_node_key',
  'missing_required_field',
  'invalid_node_kind',
  'invalid_resource_type',
  'non_positive_ordinal',
  'duplicate_ordinal',
  'dangling_edge_endpoint',
  'self_loop',
  'edge_without_reason',
  'empty_reason',
  'cycle_detected',
  'orphan_node',
  'lab_without_practice',
  'lesson_references_missing_node',
] as const;

export type ValidationCode = (typeof VALIDATION_CODES)[number];

export interface ValidationIssue {
  code: ValidationCode;
  message: string;
  /** Node key, edge index, or resource index the issue points at. */
  subject?: string;
  /** Hint the caller can hand back to the LLM to fix the output. */
  repair?: string;
}

export interface ValidationResult {
  ok: boolean;
  issues: ValidationIssue[];
  /** Topologically sorted node keys; empty when a cycle makes ordering impossible. */
  order: string[];
  /** Longest prerequisite chain in nodes; 0 for an empty curriculum. */
  depth: number;
}

function fail(
  issues: ValidationIssue[],
  order: string[] = [],
  depth = 0,
): ValidationResult {
  return { ok: false, issues, order, depth };
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

// ============================================================
// validateCurriculum
// ============================================================

/**
 * Full structural validation of a curriculum.
 *
 * Order of checks matters for the quality of the returned issue list: cheap
 * field checks first, then referential integrity, then graph properties. That
 * way a single run surfaces several independent problems instead of hiding
 * twenty of them behind one broken edge.
 */
export function validateCurriculum(
  nodes: readonly DraftCurriculumNode[],
  edges: readonly DraftCurriculumEdge[],
): ValidationResult {
  if (nodes.length === 0) {
    return fail([
      {
        code: 'empty_curriculum',
        message: 'a curriculum needs at least one node',
        repair: 'Add at least two nodes: a foundational concept and something that depends on it.',
      },
    ]);
  }

  const issues: ValidationIssue[] = [];
  checkNodeFields(nodes, issues);
  checkResources(nodes, issues);
  checkOrdinals(nodes, issues);
  checkEdges(edges, issues);

  // Referential integrity must hold before graph algorithms are meaningful.
  const knownKeys = new Set(nodes.map((n) => n.nodeKey));
  const validEdges = edges.filter((edge) => {
    const known = knownKeys.has(edge.fromKey) && knownKeys.has(edge.toKey);
    if (!known) {
      issues.push({
        code: 'dangling_edge_endpoint',
        message: `edge ${edge.fromKey} -> ${edge.toKey} references a node that does not exist`,
        subject: `${edge.fromKey}->${edge.toKey}`,
        repair: 'Every edge endpoint must be a node key declared in `nodes`.',
      });
    }
    return known;
  });

  const { order, cycle } = topoSort(nodes.map((n) => n.nodeKey), validEdges);
  if (cycle) {
    issues.push({
      code: 'cycle_detected',
      message: `curriculum contains a dependency cycle: ${cycle.join(' -> ')}`,
      subject: cycle.join('->'),
      repair:
        'Prerequisites must form a DAG. Break the cycle by removing one of these edges.',
    });
  }

  checkOrphans(nodes, validEdges, issues);

  const depth = order.length > 0 ? longestChainLength(order, validEdges) : 0;

  if (issues.length > 0) {
    return fail(issues, order, depth);
  }

  return { ok: true, issues: [], order, depth };
}

// ============================================================
// Field checks
// ============================================================

const VALID_KINDS = new Set(['concept', 'practice', 'lab']);
const VALID_RESOURCE_TYPES = new Set<string>(RESOURCE_TYPES);

function checkNodeFields(nodes: readonly DraftCurriculumNode[], issues: ValidationIssue[]) {
  const seenKeys = new Set<string>();

  for (const node of nodes) {
    const key = node.nodeKey;

    if (!isNonEmptyString(key)) {
      issues.push({
        code: 'missing_required_field',
        message: 'a node is missing its key',
        subject: node.title || '<untitled>',
        repair: 'Every node needs a stable `key`.',
      });
      continue;
    }

    if (seenKeys.has(key)) {
      issues.push({
        code: 'duplicate_node_key',
        message: `duplicate node key "${key}"`,
        subject: key,
        repair: 'Node keys must be unique within a curriculum.',
      });
      continue;
    }
    seenKeys.add(key);

    if (!NODE_KEY_PATTERN.test(key)) {
      issues.push({
        code: 'invalid_node_key',
        message: `node key "${key}" must match ${NODE_KEY_PATTERN.source}`,
        subject: key,
        repair: 'Use lowercase letters, digits, and single `-` or `.` separators.',
      });
    }

    for (const field of ['title', 'objective'] as const) {
      if (!isNonEmptyString(node[field])) {
        issues.push({
          code: 'missing_required_field',
          message: `node "${key}" is missing required field "${field}"`,
          subject: key,
          repair: `Give node "${key}" a ${field}.`,
        });
      }
    }

    if (!VALID_KINDS.has(node.kind)) {
      issues.push({
        code: 'invalid_node_kind',
        message: `node "${key}" has unknown kind "${String(node.kind)}"`,
        subject: key,
        repair: `kind must be one of ${[...VALID_KINDS].join(', ')}.`,
      });
    }

    // A lab node exists to produce runnable evidence. Without a stated practice
    // step there is nothing to run, so the node can never reach L4.
    if (node.kind === 'lab' && !isNonEmptyString(node.practice)) {
      issues.push({
        code: 'lab_without_practice',
        message: `lab node "${key}" has no practice step to produce evidence from`,
        subject: key,
        repair: `Describe what the learner will run or build for "${key}".`,
      });
    }
  }
}

function checkResources(nodes: readonly DraftCurriculumNode[], issues: ValidationIssue[]) {
  for (const node of nodes) {
    const list = Array.isArray(node.resources) ? node.resources : [];
    list.forEach((resource, index) => {
      if (!resource || !isNonEmptyString(resource.title) || !isNonEmptyString(resource.url)) {
        issues.push({
          code: 'missing_required_field',
          message: `node "${node.nodeKey}" has an incomplete resource at index ${index}`,
          subject: `${node.nodeKey}#${index}`,
          repair: 'Each resource needs a title and a url.',
        });
        return;
      }
      if (!VALID_RESOURCE_TYPES.has(resource.type)) {
        issues.push({
          code: 'invalid_resource_type',
          message: `node "${node.nodeKey}" resource ${index} has unknown type "${resource.type}"`,
          subject: `${node.nodeKey}#${index}`,
          repair: `type must be one of ${RESOURCE_TYPES.join(', ')}.`,
        });
      }
    });
  }
}

function checkOrdinals(nodes: readonly DraftCurriculumNode[], issues: ValidationIssue[]) {
  const seen = new Set<number>();
  for (const node of nodes) {
    if (!Number.isInteger(node.ordinal) || node.ordinal < 0) {
      issues.push({
        code: 'non_positive_ordinal',
        message: `node "${node.nodeKey}" has a non-integer or negative ordinal (${node.ordinal})`,
        subject: node.nodeKey,
        repair: 'ordinal must be a non-negative integer.',
      });
      continue;
    }
    if (seen.has(node.ordinal)) {
      issues.push({
        code: 'duplicate_ordinal',
        message: `ordinal ${node.ordinal} is used by more than one node`,
        subject: node.nodeKey,
        repair: 'Ordinals must be unique so lesson numbering stays stable.',
      });
    }
    seen.add(node.ordinal);
  }
}

// ============================================================
// Edge checks
// ============================================================

function checkEdges(edges: readonly DraftCurriculumEdge[], issues: ValidationIssue[]) {
  const seen = new Set<string>();

  for (const edge of edges) {
    if (edge.fromKey === edge.toKey) {
      issues.push({
        code: 'self_loop',
        message: `node "${edge.fromKey}" is marked as its own prerequisite`,
        subject: edge.fromKey,
        repair: 'A node cannot be a prerequisite of itself.',
      });
      continue;
    }

    const pair = `${edge.fromKey}->${edge.toKey}`;
    if (seen.has(pair)) {
      issues.push({
        code: 'empty_reason',
        message: `duplicate edge ${pair}`,
        subject: pair,
        repair: 'Each prerequisite pair should appear at most once.',
      });
      continue;
    }
    seen.add(pair);

    // The core Study-Mate rule: a prerequisite link must be explainable.
    if (!isNonEmptyString(edge.reason)) {
      issues.push({
        code: 'empty_reason',
        message: `edge ${pair} has no reason`,
        subject: pair,
        repair:
          'Every prerequisite edge must state in one sentence why the source node is required first. An unjustified edge is not a prerequisite.',
      });
    } else if (edge.reason.trim().length < 8) {
      issues.push({
        code: 'edge_without_reason',
        message: `edge ${pair} reason is too short to be meaningful: "${edge.reason.trim()}"`,
        subject: pair,
        repair: 'State the dependency in a full sentence.',
      });
    }
  }
}

// ============================================================
// Graph algorithms
// ============================================================

/**
 * Kahn's algorithm. Returns the sorted keys and, on failure, one cycle
 * reconstructed from the residual subgraph so the caller can report it.
 */
export function topoSort(
  keys: readonly string[],
  edges: readonly { fromKey: string; toKey: string }[],
): { order: string[]; cycle: string[] | null } {
  const known = new Set(keys);
  const indegree = new Map<string, number>();
  const adjacency = new Map<string, string[]>();

  for (const key of keys) {
    indegree.set(key, 0);
    adjacency.set(key, []);
  }

  for (const edge of edges) {
    if (!known.has(edge.fromKey) || !known.has(edge.toKey)) continue;
    adjacency.get(edge.fromKey)!.push(edge.toKey);
    indegree.set(edge.toKey, (indegree.get(edge.toKey) ?? 0) + 1);
  }

  // Seed in declared order so the result is deterministic for a given input.
  const queue = keys.filter((k) => (indegree.get(k) ?? 0) === 0);
  const order: string[] = [];

  while (queue.length > 0) {
    const current = queue.shift()!;
    order.push(current);
    for (const next of adjacency.get(current) ?? []) {
      const remaining = (indegree.get(next) ?? 0) - 1;
      indegree.set(next, remaining);
      if (remaining === 0) queue.push(next);
    }
  }

  if (order.length === keys.length) {
    return { order, cycle: null };
  }

  return { order, cycle: findCycle(order, keys, adjacency) };
}

/** Reconstruct one concrete cycle from the nodes Kahn could not reach. */
function findCycle(
  settled: readonly string[],
  allKeys: readonly string[],
  adjacency: ReadonlyMap<string, string[]>,
): string[] {
  const done = new Set(settled);
  const remaining = allKeys.filter((k) => !done.has(k));
  const remainingSet = new Set(remaining);

  const state = new Map<string, 'visiting' | 'done'>();
  const path: string[] = [];

  const visit = (key: string): string[] | null => {
    const current = state.get(key);
    if (current === 'done') return null;
    if (current === 'visiting') {
      const start = path.indexOf(key);
      return start >= 0 ? [...path.slice(start), key] : [key, key];
    }

    state.set(key, 'visiting');
    path.push(key);

    for (const next of adjacency.get(key) ?? []) {
      if (!remainingSet.has(next)) continue;
      const found = visit(next);
      if (found) return found;
    }

    path.pop();
    state.set(key, 'done');
    return null;
  };

  for (const key of remaining) {
    const found = visit(key);
    if (found) return found;
  }

  return remaining;
}

/**
 * Number of node keys on the longest prerequisite chain.
 *
 * `order` must be a topological order, and it must be walked **in reverse**:
 * a node's depth depends on its dependents, which appear later in a
 * topological order. Walking forward reads `depth` values that have not been
 * computed yet and silently returns the width of the graph instead of its
 * depth.
 */
export function longestChainLength(
  order: readonly string[],
  edges: readonly { fromKey: string; toKey: string }[],
): number {
  if (order.length === 0) return 0;

  const depth = new Map<string, number>();
  for (const key of order) depth.set(key, 1);

  const adjacency = new Map<string, string[]>();
  for (const key of order) adjacency.set(key, []);
  for (const edge of edges) {
    adjacency.get(edge.fromKey)?.push(edge.toKey);
  }

  let longest = 0;
  for (let i = order.length - 1; i >= 0; i -= 1) {
    const key = order[i];
    let candidate = 1;
    for (const next of adjacency.get(key) ?? []) {
      candidate = Math.max(candidate, (depth.get(next) ?? 1) + 1);
    }
    depth.set(key, candidate);
    longest = Math.max(longest, candidate);
  }

  return longest;
}

/**
 * A node is an orphan when it has neither prerequisites nor dependents in a
 * curriculum of more than one node �?it is not connected to the subject at all.
 */
function checkOrphans(
  nodes: readonly DraftCurriculumNode[],
  edges: readonly DraftCurriculumEdge[],
  issues: ValidationIssue[],
) {
  if (nodes.length < 2) return;

  const connected = new Set<string>();
  for (const edge of edges) {
    connected.add(edge.fromKey);
    connected.add(edge.toKey);
  }

  for (const node of nodes) {
    if (!connected.has(node.nodeKey)) {
      issues.push({
        code: 'orphan_node',
        message: `node "${node.nodeKey}" is not connected to any other node`,
        subject: node.nodeKey,
        repair: `Either link "${node.nodeKey}" to the rest of the curriculum or remove it.`,
      });
    }
  }
}

// ============================================================
// Degradation
// ============================================================

/**
 * Fall back to a linear chain in declared order.
 *
 * This is what the API layer calls when the LLM emits a curriculum that fails
 * validation after a retry. A linear chain is always valid, always acyclic, and
 * honest about what it is �?`subject.degraded` is set to TRUE so the UI can say
 * so rather than presenting a broken graph as a designed prerequisite map.
 */
export function degradeToLinearChain(
  nodes: readonly DraftCurriculumNode[],
  reason: string,
): {
  nodes: DraftCurriculumNode[];
  edges: DraftCurriculumEdge[];
  order: string[];
  depth: number;
  notes: string[];
} {
  const sorted = [...nodes].sort((a, b) => a.ordinal - b.ordinal);
  const edges: DraftCurriculumEdge[] = [];

  for (let i = 0; i < sorted.length - 1; i += 1) {
    edges.push({
      fromKey: sorted[i].nodeKey,
      toKey: sorted[i + 1].nodeKey,
      reason: `Degraded sequencing: "${sorted[i].title}" is taught before "${sorted[i + 1].title}".`,
    });
  }

  return {
    nodes: sorted.map((node, index) => ({ ...node, ordinal: index })),
    edges,
    order: sorted.map((n) => n.nodeKey),
    depth: sorted.length > 0 ? sorted.length : 0,
    notes: [reason],
  };
}

// ============================================================
// Tier reachability
// ============================================================

export interface UnreachableTier {
  nodeKey: string;
  tier: string;
  reason: string;
}

/**
 * Report tiers a node can never legally attempt, by walking the ladder from L1.
 *
 * A node with kind `concept` can never reach L4 by design, so it is reported at
 * the ceiling rather than treated as a defect. `verifyTierReachability` is used
 * by the curriculum designer to avoid prompting for impossible exercises.
 */
export function verifyTierReachability(
  nodes: readonly DraftCurriculumNode[],
): UnreachableTier[] {
  const unreachable: UnreachableTier[] = [];
  const ceiling = (kind: string) =>
    VALID_KINDS.has(kind) ? maxTierForKind(kind as Parameters<typeof maxTierForKind>[0]) : 'L1';

  for (const node of nodes) {
    const max = ceiling(node.kind);
    for (const tier of ['L1', 'L2', 'L3', 'L4'] as const) {
      if (tierRank(tier) > tierRank(max)) {
        unreachable.push({
          nodeKey: node.nodeKey,
          tier,
          reason: `${node.kind} nodes cap at ${max}`,
        });
        break;
      }
    }
  }

  return unreachable;
}

/** Re-export so callers can validate a tier without importing mastery.ts. */
export { isTierUnlocked };