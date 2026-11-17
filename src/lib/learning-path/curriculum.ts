/**
 * Learning Path — curriculum assembly (Phase 0)
 *
 * Bridges the validated draft shape (`DraftCurriculum`, keyed by `nodeKey`) to
 * the persisted entities (`CurriculumNode` / `CurriculumEdge`, keyed by
 * database id). Splitting these is what lets `validate.ts` operate on untrusted
 * LLM output before any row exists.
 */

import {
  type CurriculumEdge,
  type CurriculumNode,
  type DraftCurriculum,
  type DraftCurriculumEdge,
  type DraftCurriculumNode,
  type LearningSubject,
  type SubjectStatus,
  type SubjectSource,
} from './schema.ts';
import { SLUG_PATTERN } from './schema.ts';

/** Deterministic node id, so re-bootstrapping the same classroom is idempotent. */
export function nodeId(subjectId: string, nodeKey: string): string {
  return `node_${subjectId}_${nodeKey}`.slice(0, 180);
}

/** Deterministic edge id, derived from the unordered pair plus direction. */
export function edgeId(subjectId: string, fromKey: string, toKey: string): string {
  return `edge_${subjectId}_${fromKey}__${toKey}`.slice(0, 200);
}

export function subjectId(learnerId: string, slug: string): string {
  return `subj_${learnerId}_${slug}`.slice(0, 180);
}

export function isValidSlug(value: string): boolean {
  return SLUG_PATTERN.test(value);
}

/**
 * Materialize a draft as persisted entities under `subject`.
 *
 * Ids are derived rather than generated so that rebuilding a curriculum from the
 * same source produces the same ids — which is what makes the bootstrap
 * backfill in migration 002 safe to run repeatedly.
 */
export function materializeCurriculum(
  subject: Pick<LearningSubject, 'id'>,
  draft: DraftCurriculum,
): { nodes: CurriculumNode[]; edges: CurriculumEdge[] } {
  const nodes: CurriculumNode[] = draft.nodes.map((node, index) => ({
    id: nodeId(subject.id, node.nodeKey),
    subjectId: subject.id,
    ordinal: Number.isInteger(node.ordinal) ? node.ordinal : index,
    nodeKey: node.nodeKey,
    title: node.title,
    kind: node.kind,
    objective: node.objective,
    problem: node.problem,
    concepts: [...node.concepts],
    practice: node.practice,
    pitfalls: [...node.pitfalls],
    realWorld: node.realWorld,
    resources: node.resources.map((r) => ({ ...r })),
    sceneId: node.sceneId,
  }));

  const known = new Set(nodes.map((n) => n.nodeKey));
  const edges: CurriculumEdge[] = [];
  const seen = new Set<string>();

  for (const edge of draft.edges) {
    if (!known.has(edge.fromKey) || !known.has(edge.toKey)) continue;
    if (edge.fromKey === edge.toKey) continue;

    const fromNodeId = nodeId(subject.id, edge.fromKey);
    const toNodeId = nodeId(subject.id, edge.toKey);
    if (seen.has(`${fromNodeId}->${toNodeId}`)) continue;
    seen.add(`${fromNodeId}->${toNodeId}`);

    edges.push({
      id: edgeId(subject.id, edge.fromKey, edge.toKey),
      subjectId: subject.id,
      fromNodeId,
      toNodeId,
      reason: edge.reason,
    });
  }

  return { nodes, edges };
}

/** Row shape returned by the `learning_subjects` query. */
export interface SubjectRow {
  id: string;
  learner_id: string;
  slug: string;
  name: string;
  goal: string;
  status: SubjectStatus;
  source_classroom_id: string | null;
  source: SubjectSource;
  degraded: boolean;
  created_at: Date | string;
  updated_at: Date | string;
}

function toMillis(value: Date | string): number {
  if (value instanceof Date) return value.getTime();
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function rowToSubject(row: SubjectRow): LearningSubject {
  return {
    id: row.id,
    learnerId: row.learner_id,
    slug: row.slug,
    name: row.name,
    goal: row.goal,
    status: row.status,
    sourceClassroomId: row.source_classroom_id,
    source: row.source,
    degraded: row.degraded,
    createdAt: toMillis(row.created_at),
    updatedAt: toMillis(row.updated_at),
  };
}

/** Edge row joined back to node keys, so the UI never deals in opaque ids. */
export interface EdgeRow {
  id: string;
  subject_id: string;
  from_node_id: string;
  to_node_id: string;
  reason: string;
  from_node_key?: string;
  to_node_key?: string;
}

export function rowToEdge(row: EdgeRow): CurriculumEdge {
  return {
    id: row.id,
    subjectId: row.subject_id,
    fromNodeId: row.from_node_id,
    toNodeId: row.to_node_id,
    reason: row.reason,
  };
}

/** Build the node-key space of a subject from its persisted edges. */
export function edgeKeyMap(
  edges: readonly CurriculumEdge[],
  keyByNodeId: ReadonlyMap<string, string>,
): DraftCurriculumEdge[] {
  return edges.flatMap((edge) => {
    const fromKey = keyByNodeId.get(edge.fromNodeId);
    const toKey = keyByNodeId.get(edge.toNodeId);
    if (!fromKey || !toKey) return [];
    return [{ fromKey, toKey, reason: edge.reason }];
  });
}

export type { DraftCurriculumEdge, DraftCurriculumNode };