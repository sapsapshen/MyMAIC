/**
 * Learning Path — Postgres repository (Phase 1)
 *
 * All SQL for the Study-Mate contract layer lives here. Mirrors the plain
 * `classroom-repo.ts` style: inline SQL, typed row interfaces, no ORM.
 *
 * Two conventions worth knowing before reading:
 *
 * 1. **Ownership is always scoped.** Every read filters on `learner_id`, not
 *    just on an id. A subject id is derivable (`subj_<learner>_<slug>`), so
 *    passing one is not proof of authorisation.
 *
 * 2. **Missing database is a degraded state, not an error.** `isDatabaseConfigured()`
 *    is false in local development without Postgres, and several UI surfaces
 *    (notably /dashboard) render fine with no data. So read paths return null /
 *    empty arrays; only writes throw.
 */

import { firstRow, isDatabaseConfigured, query, withTransaction } from '@/modules/kernel';
import { curriculumFromClassroom, subjectFromClassroom } from '@/lib/learning-path/bootstrap';
import {
  edgeKeyMap,
  materializeCurriculum,
  rowToEdge,
  rowToSubject,
  subjectId as deriveSubjectId,
  type EdgeRow,
  type SubjectRow,
} from '@/lib/learning-path/curriculum';
import {
  computeUnlockedNodes,
  deriveNodeStatus,
  highestTierPassedFromAttempts,
  REGRESSION_FLOOR,
} from '@/lib/learning-path/mastery';
import { topoSort } from '@/lib/learning-path/validate';
import type {
  CurriculumGraph,
  CurriculumNode,
  CurriculumNodeWithProgress,
  DraftCurriculum,
  LearnerTeachingPrefs,
  LearningSubject,
  Misconception,
  NodeProgress,
  NodeStatus,
  PracticeAttempt,
  PracticeKind,
  PracticeQuestionResult,
  PracticeTier,
  PracticeVerdict,
  SubjectStatus,
  SubjectSummary,
} from '@/lib/learning-path/schema';
import { EMPTY_TEACHING_PREFS, SUBJECT_STATUSES } from '@/lib/learning-path/schema';
import type { ClassroomPayload } from '@/lib/types';

// ============================================================
// Row shapes
// ============================================================

interface NodeRow {
  id: string;
  subject_id: string;
  ordinal: number;
  node_key: string;
  title: string;
  kind: CurriculumNode['kind'];
  objective: string;
  problem: string;
  concepts: string[];
  practice: string;
  pitfalls: string[];
  real_world: string;
  resources: CurriculumNode['resources'];
  scene_id: string | null;
}

interface ProgressRow {
  id: string;
  learner_id: string;
  subject_id: string;
  node_id: string;
  status: NodeStatus;
  mastery: string | number;
  notes: string;
  last_practiced_at: string | Date | null;
}

interface AttemptRow {
  id: string;
  learner_id: string;
  subject_id: string;
  node_id: string;
  tier: PracticeTier;
  kind: PracticeKind;
  verdict: PracticeVerdict;
  mastery_delta: string | number;
  questions: unknown[];
  results: PracticeQuestionResult[];
  feedback: string;
  evidence: string;
  evidence_verified: boolean;
  next_step: string;
  note: string;
  created_at: string | Date;
}

interface MisconceptionRow {
  id: string;
  learner_id: string;
  subject_id: string;
  node_id: string | null;
  topic: string;
  question: string;
  misunderstanding: string;
  answer_summary: string;
  follow_up: string;
  importance: Misconception['importance'];
  resolved: boolean;
  occurrence_count: number;
  first_seen_at: string | Date;
  last_seen_at: string | Date;
  resolved_at: string | Date | null;
}

interface PrefsRow {
  learner_id: string;
  identity_summary: string;
  existing_skills: string[];
  domain_levels: Record<string, string>;
  teaching_style: string;
  effective_methods: string[];
  ineffective_methods: string[];
  example_preference: string;
  available_hours_per_week: string | number;
  pace: string;
  common_sticking_points: string[];
  cross_subject_observations: string;
}

// ============================================================
// Row mappers
// ============================================================

function toMillis(value: string | Date | null): number | null {
  if (value === null) return null;
  const date = value instanceof Date ? value : new Date(value);
  const ms = date.getTime();
  return Number.isFinite(ms) ? ms : null;
}

function toMillisRequired(value: string | Date): number {
  return toMillis(value) ?? 0;
}

function toNumber(value: string | number | null): number {
  if (value === null) return 0;
  const n = typeof value === 'number' ? value : Number.parseFloat(value);
  return Number.isFinite(n) ? n : 0;
}

function rowToNode(row: NodeRow): CurriculumNode {
  return {
    id: row.id,
    subjectId: row.subject_id,
    ordinal: toNumber(row.ordinal),
    nodeKey: row.node_key,
    title: row.title,
    kind: row.kind,
    objective: row.objective,
    problem: row.problem,
    concepts: Array.isArray(row.concepts) ? row.concepts : [],
    practice: row.practice,
    pitfalls: Array.isArray(row.pitfalls) ? row.pitfalls : [],
    realWorld: row.real_world,
    resources: Array.isArray(row.resources) ? row.resources : [],
    sceneId: row.scene_id,
  };
}

function rowToProgress(row: ProgressRow): NodeProgress {
  return {
    id: row.id,
    learnerId: row.learner_id,
    subjectId: row.subject_id,
    nodeId: row.node_id,
    status: row.status,
    mastery: toNumber(row.mastery),
    notes: row.notes,
    lastPracticedAt: toMillis(row.last_practiced_at),
  };
}

function rowToAttempt(row: AttemptRow): PracticeAttempt {
  return {
    id: row.id,
    learnerId: row.learner_id,
    subjectId: row.subject_id,
    nodeId: row.node_id,
    tier: row.tier,
    kind: row.kind,
    verdict: row.verdict,
    masteryDelta: toNumber(row.mastery_delta),
    questions: Array.isArray(row.questions) ? row.questions : [],
    results: Array.isArray(row.results) ? row.results : [],
    feedback: row.feedback,
    evidence: row.evidence,
    evidenceVerified: row.evidence_verified,
    nextStep: row.next_step,
    note: row.note,
    createdAt: toMillisRequired(row.created_at),
  };
}

function rowToMisconception(row: MisconceptionRow): Misconception {
  return {
    id: row.id,
    learnerId: row.learner_id,
    subjectId: row.subject_id,
    nodeId: row.node_id,
    topic: row.topic,
    question: row.question,
    misunderstanding: row.misunderstanding,
    answerSummary: row.answer_summary,
    followUp: row.follow_up,
    importance: row.importance,
    resolved: row.resolved,
    occurrenceCount: toNumber(row.occurrence_count),
    firstSeenAt: toMillisRequired(row.first_seen_at),
    lastSeenAt: toMillisRequired(row.last_seen_at),
    resolvedAt: toMillis(row.resolved_at),
  };
}

function rowToPrefs(row: PrefsRow): LearnerTeachingPrefs {
  return {
    learnerId: row.learner_id,
    identitySummary: row.identity_summary,
    existingSkills: Array.isArray(row.existing_skills) ? row.existing_skills : [],
    domainLevels: row.domain_levels && typeof row.domain_levels === 'object' ? row.domain_levels : {},
    teachingStyle: row.teaching_style,
    effectiveMethods: Array.isArray(row.effective_methods) ? row.effective_methods : [],
    ineffectiveMethods: Array.isArray(row.ineffective_methods) ? row.ineffective_methods : [],
    examplePreference: row.example_preference,
    availableHoursPerWeek: toNumber(row.available_hours_per_week),
    pace: row.pace,
    commonStickingPoints: Array.isArray(row.common_sticking_points) ? row.common_sticking_points : [],
    crossSubjectObservations: row.cross_subject_observations,
  };
}

// ============================================================
// Subjects
// ============================================================

export async function listSubjects(learnerId: string): Promise<LearningSubject[]> {
  if (!isDatabaseConfigured()) return [];

  const result = await query<SubjectRow>(
    `SELECT * FROM learning_subjects WHERE learner_id = $1 ORDER BY updated_at DESC`,
    [learnerId],
  );
  return result.rows.map(rowToSubject);
}

export async function getSubject(subjectId: string, learnerId: string): Promise<LearningSubject | null> {
  if (!isDatabaseConfigured()) return null;

  const result = await query<SubjectRow>(
    `SELECT * FROM learning_subjects WHERE id = $1 AND learner_id = $2 LIMIT 1`,
    [subjectId, learnerId],
  );
  const row = firstRow(result);
  return row ? rowToSubject(row) : null;
}

/**
 * Resolve a subject by slug, or create it.
 *
 * Slug rather than id so callers can say "the linear-algebra subject" without
 * first having to read the id back.
 */
export async function ensureSubject(input: {
  learnerId: string;
  slug: string;
  name: string;
  goal?: string;
  source?: LearningSubject['source'];
  sourceClassroomId?: string | null;
}): Promise<LearningSubject | null> {
  if (!isDatabaseConfigured()) return null;

  const result = await query<SubjectRow>(
    `
      INSERT INTO learning_subjects (id, learner_id, slug, name, goal, source, source_classroom_id)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      ON CONFLICT (learner_id, slug) DO UPDATE
      SET name = EXCLUDED.name, updated_at = NOW()
      RETURNING *
    `,
    [
      deriveSubjectId(input.learnerId, input.slug).slice(0, 180),
      input.learnerId,
      input.slug,
      input.name,
      input.goal ?? '',
      input.source ?? 'manual',
      input.sourceClassroomId ?? null,
    ],
  );

  const row = firstRow(result);
  if (row) await invalidateAfterWrite(input.learnerId);
  return row ? rowToSubject(row) : null;
}

export async function updateSubjectStatus(
  subjectId: string,
  learnerId: string,
  status: SubjectStatus,
): Promise<LearningSubject | null> {
  if (!isDatabaseConfigured()) return null;
  if (!SUBJECT_STATUSES.includes(status)) {
    throw new Error(`invalid subject status: ${status}`);
  }

  const result = await query<SubjectRow>(
    `
      UPDATE learning_subjects SET status = $3, updated_at = NOW()
      WHERE id = $1 AND learner_id = $2
      RETURNING *
    `,
    [subjectId, learnerId, status],
  );
  const row = firstRow(result);
  if (row) await invalidateAfterWrite(learnerId);
  return row ? rowToSubject(row) : null;
}

/**
 * Create (or refresh) the subject derived from a generated classroom, together
 * with its bootstrapped curriculum.
 *
 * Idempotent by construction: subject and node ids are derived, and every write
 * is an upsert, so calling this again after a classroom regenerates updates the
 * curriculum in place instead of duplicating it.
 *
 * Existing learner progress is preserved: nodes are upserted by id and progress
 * rows are keyed on (learner_id, node_id), neither of which changes when only
 * prose fields are refreshed.
 */
export async function bootstrapSubjectFromClassroom(
  learnerId: string,
  payload: ClassroomPayload,
): Promise<{ subject: LearningSubject; degraded: boolean; notes: string[] } | null> {
  if (!isDatabaseConfigured()) return null;

  const draft = subjectFromClassroom(payload);
  const bootstrap = curriculumFromClassroom(payload);

  const subject = await ensureSubject({
    learnerId,
    slug: draft.slug,
    name: draft.name,
    goal: draft.goal,
    source: 'classroom_bootstrap',
    sourceClassroomId: draft.sourceClassroomId,
  });

  if (!subject) return null;

  if (bootstrap.curriculum.nodes.length > 0) {
    await saveCurriculum(subject.id, learnerId, bootstrap.curriculum, bootstrap.degraded);
  }

  return { subject, degraded: bootstrap.degraded, notes: bootstrap.notes };
}

// ============================================================
// Curriculum
// ============================================================

/**
 * Persist a validated curriculum, replacing the previous node/edge set.
 *
 * Replace-not-merge is deliberate. A curriculum is one author's coherent
 * statement about prerequisite order; merging would leave orphaned edges behind
 * whenever the LLM removes a concept. Progress rows for surviving nodes are
 * untouched because their ids are derived from the node keys.
 */
export async function saveCurriculum(
  subjectId: string,
  learnerId: string,
  draft: DraftCurriculum,
  degraded = false,
): Promise<void> {
  if (!isDatabaseConfigured()) return;

  const subject = await getSubject(subjectId, learnerId);
  if (!subject) {
    throw new Error('subject not found for learner');
  }

  const { nodes, edges } = materializeCurriculum(subject, draft);

  await withTransaction(async (client) => {
    await client.query(`UPDATE learning_subjects SET degraded = $2, updated_at = NOW() WHERE id = $1`, [
      subjectId,
      degraded,
    ]);

    if (nodes.length === 0) {
      await client.query(`DELETE FROM curriculum_edges WHERE subject_id = $1`, [subjectId]);
      await client.query(`DELETE FROM curriculum_nodes WHERE subject_id = $1`, [subjectId]);
      return;
    }

    const nodeIds = nodes.map((n) => n.id);
    await client.query(`DELETE FROM curriculum_nodes WHERE subject_id = $1 AND NOT (id = ANY($2::text[]))`, [
      subjectId,
      nodeIds,
    ]);

    for (const node of nodes) {
      await client.query(
        `
          INSERT INTO curriculum_nodes
            (id, subject_id, ordinal, node_key, title, kind, objective, problem,
             concepts, practice, pitfalls, real_world, resources, scene_id)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::text[],$10,$11::text[],$12,$13::jsonb,$14)
          ON CONFLICT (id) DO UPDATE SET
            ordinal = EXCLUDED.ordinal,
            title = EXCLUDED.title,
            kind = EXCLUDED.kind,
            objective = EXCLUDED.objective,
            problem = EXCLUDED.problem,
            concepts = EXCLUDED.concepts,
            practice = EXCLUDED.practice,
            pitfalls = EXCLUDED.pitfalls,
            real_world = EXCLUDED.real_world,
            resources = EXCLUDED.resources,
            scene_id = EXCLUDED.scene_id,
            updated_at = NOW()
        `,
        [
          node.id, node.subjectId, node.ordinal, node.nodeKey, node.title, node.kind,
          node.objective, node.problem, node.concepts, node.practice, node.pitfalls,
          node.realWorld, JSON.stringify(node.resources), node.sceneId,
        ],
      );
    }

    const edgeIds = edges.map((e) => e.id);
    if (edgeIds.length > 0) {
      await client.query(
        `DELETE FROM curriculum_edges WHERE subject_id = $1 AND NOT (id = ANY($2::text[]))`,
        [subjectId, edgeIds],
      );
    } else {
      await client.query(`DELETE FROM curriculum_edges WHERE subject_id = $1`, [subjectId]);
    }

    for (const edge of edges) {
      await client.query(
        `
          INSERT INTO curriculum_edges (id, subject_id, from_node_id, to_node_id, reason)
          VALUES ($1,$2,$3,$4,$5)
          ON CONFLICT (id) DO UPDATE SET reason = EXCLUDED.reason
        `,
        [edge.id, edge.subjectId, edge.fromNodeId, edge.toNodeId, edge.reason],
      );
    }
  });

  await invalidateAfterWrite(learnerId);
}

/**
 * Load the full graph for a subject, joined with this learner's progress.
 *
 * Returns null when the subject does not exist *or* belongs to another learner —
 * the two cases are deliberately indistinguishable to the caller.
 */
export async function getCurriculumGraph(
  subjectId: string,
  learnerId: string,
): Promise<CurriculumGraph | null> {
  if (!isDatabaseConfigured()) return null;

  const subject = await getSubject(subjectId, learnerId);
  if (!subject) return null;

  const nodesResult = await query<NodeRow>(
    `SELECT * FROM curriculum_nodes WHERE subject_id = $1 ORDER BY ordinal ASC`,
    [subjectId],
  );
  const edgesResult = await query<EdgeRow>(
    `SELECT * FROM curriculum_edges WHERE subject_id = $1 ORDER BY id ASC`,
    [subjectId],
  );
  const progressResult = await query<ProgressRow>(
    `SELECT * FROM node_progress WHERE subject_id = $1 AND learner_id = $2`,
    [subjectId, learnerId],
  );
  const attemptsResult = await query<Pick<AttemptRow, 'node_id' | 'tier' | 'verdict' | 'evidence_verified'>>(
    `SELECT node_id, tier, verdict, evidence_verified
     FROM practice_attempts
     WHERE subject_id = $1 AND learner_id = $2 AND verdict = 'pass'`,
    [subjectId, learnerId],
  );

  const nodes = nodesResult.rows.map(rowToNode);
  const edges = edgesResult.rows.map(rowToEdge);
  const progressByNode = new Map(progressResult.rows.map(rowToProgress).map((p) => [p.nodeId, p]));

  // Recompute status from attempt history rather than trusting the stored
  // column: `node_progress.status` is denormalised and can drift, and a drifted
  // status misreports mastery on every surface at once.
  const tiersByNode = new Map<string, PracticeTier[]>();
  const verifiedNodes = new Set<string>();
  for (const row of attemptsResult.rows) {
    const list = tiersByNode.get(row.node_id) ?? [];
    list.push(row.tier);
    tiersByNode.set(row.node_id, list);
    if (row.evidence_verified && (row.tier === 'L3' || row.tier === 'L4')) {
      verifiedNodes.add(row.node_id);
    }
  }

  const enriched: CurriculumNodeWithProgress[] = nodes.map((node) => {
    const progress = progressByNode.get(node.id) ?? null;
    const status = deriveNodeStatus({
      mastery: progress?.mastery ?? 0,
      highestTierPassed: highestTierPassedFromAttempts(tiersByNode.get(node.id) ?? []),
      hasVerifiedEvidence: verifiedNodes.has(node.id),
      regressed: progress?.status === 'needs_review' && (progress.mastery ?? 0) < REGRESSION_FLOOR,
    });

    return {
      ...node,
      progress,
      effectiveMastery: progress?.mastery ?? 0,
      effectiveStatus: status,
    };
  });

  const keyByNodeId = new Map(nodes.map((n) => [n.id, n.nodeKey]));
  const keyedEdges = edgeKeyMap(edges, keyByNodeId);
  const { order: keyOrder, cycle } = topoSort(
    nodes.map((n) => n.nodeKey),
    keyedEdges,
  );
  const idByKey = new Map(nodes.map((n) => [n.nodeKey, n.id]));
  const order = keyOrder.flatMap((key) => {
    const id = idByKey.get(key);
    return id ? [id] : [];
  });

  const statusByNodeId = new Map(enriched.map((n) => [n.id, n.effectiveStatus]));
  const { unlocked, blockedBy } = computeUnlockedNodes(
    nodes.map((n) => n.id),
    edges,
    statusByNodeId,
  );

  // Depth is measured over the persisted graph so a curriculum that was written
  // directly (or by an older code path) still reports an honest roadmap depth.
  const depth = order.length > 0
    ? longestPersistedChain(nodes.map((n) => n.nodeKey), keyedEdges, nodes)
    : 0;

  return {
    subject,
    nodes: enriched,
    edges,
    order,
    depth,
    unlocked,
    blockedBy,
    orderIsDegraded: cycle !== null,
  };
}

/**
 * Longest prerequisite chain over persisted nodes.
 *
 * Counts node ids rather than keys because a cycle (should one ever reach the
 * database) would make a key-based topological walk non-terminating, whereas the
 * id-based walk below is bounded by the node count either way.
 */
function longestPersistedChain(
  keys: readonly string[],
  keyedEdges: readonly { fromKey: string; toKey: string }[],
  nodes: readonly CurriculumNode[],
): number {
  if (nodes.length === 0) return 0;

  const idByKey = new Map(nodes.map((n) => [n.nodeKey, n.id]));
  const idEdges = keyedEdges.flatMap((edge) => {
    const from = idByKey.get(edge.fromKey);
    const to = idByKey.get(edge.toKey);
    return from && to ? [{ fromNodeId: from, toNodeId: to }] : [];
  });

  const depthById = new Map(nodes.map((n) => [n.id, 1]));
  const adjacency = new Map<string, string[]>();
  for (const node of nodes) adjacency.set(node.id, []);
  for (const edge of idEdges) adjacency.get(edge.fromNodeId)?.push(edge.toNodeId);

  let longest = 0;
  for (const node of nodes) {
    let best = 0;
    for (const next of adjacency.get(node.id) ?? []) {
      best = Math.max(best, depthById.get(next) ?? 1);
    }
    depthById.set(node.id, best + 1);
    longest = Math.max(longest, best + 1);
  }

  return longest;
}

// ============================================================
// Progress
// ============================================================

export async function getNodeProgress(nodeId: string, learnerId: string): Promise<NodeProgress | null> {
  if (!isDatabaseConfigured()) return null;

  const result = await query<ProgressRow>(
    `SELECT * FROM node_progress WHERE node_id = $1 AND learner_id = $2 LIMIT 1`,
    [nodeId, learnerId],
  );
  const row = firstRow(result);
  return row ? rowToProgress(row) : null;
}

export async function upsertNodeProgress(progress: NodeProgress): Promise<NodeProgress> {
  if (!isDatabaseConfigured()) {
    return progress;
  }

  const result = await query<ProgressRow>(
    `
      INSERT INTO node_progress (id, learner_id, subject_id, node_id, status, mastery, notes, last_practiced_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
      ON CONFLICT (learner_id, node_id) DO UPDATE SET
        status = EXCLUDED.status,
        mastery = EXCLUDED.mastery,
        notes = EXCLUDED.notes,
        last_practiced_at = EXCLUDED.last_practiced_at,
        updated_at = NOW()
      RETURNING *
    `,
    [
      progress.id || `prog_${crypto.randomUUID()}`,
      progress.learnerId,
      progress.subjectId,
      progress.nodeId,
      progress.status,
      progress.mastery,
      progress.notes,
      progress.lastPracticedAt === null ? null : new Date(progress.lastPracticedAt),
    ],
  );

  const row = firstRow(result);
  await invalidateAfterWrite(progress.learnerId);
  return row ? rowToProgress(row) : progress;
}

export async function listSubjectProgress(subjectId: string, learnerId: string): Promise<NodeProgress[]> {
  if (!isDatabaseConfigured()) return [];

  const result = await query<ProgressRow>(
    `SELECT * FROM node_progress WHERE subject_id = $1 AND learner_id = $2`,
    [subjectId, learnerId],
  );
  return result.rows.map(rowToProgress);
}

// ============================================================
// Attempts
// ============================================================

/**
 * Persist a graded attempt and advance the learner's progress in one
 * transaction, so a crash can never record an attempt without its mastery
 * effect.
 */
export async function recordAttempt(input: {
  attempt: PracticeAttempt;
  nextProgress: NodeProgress;
}): Promise<void> {
  if (!isDatabaseConfigured()) return;

  const { attempt, nextProgress } = input;

  await withTransaction(async (client) => {
    await client.query(
      `
        INSERT INTO practice_attempts
          (id, learner_id, subject_id, node_id, tier, kind, verdict, mastery_delta,
           questions, results, feedback, evidence, evidence_verified, next_step, note)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11,$12,$13,$14,$15)
        ON CONFLICT (id) DO NOTHING
      `,
      [
        attempt.id, attempt.learnerId, attempt.subjectId, attempt.nodeId,
        attempt.tier, attempt.kind, attempt.verdict, attempt.masteryDelta,
        JSON.stringify(attempt.questions), JSON.stringify(attempt.results),
        attempt.feedback, attempt.evidence, attempt.evidenceVerified,
        attempt.nextStep, attempt.note,
      ],
    );

    await client.query(
      `
        INSERT INTO node_progress
          (id, learner_id, subject_id, node_id, status, mastery, notes, last_practiced_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
        ON CONFLICT (learner_id, node_id) DO UPDATE SET
          status = EXCLUDED.status,
          mastery = EXCLUDED.mastery,
          last_practiced_at = EXCLUDED.last_practiced_at,
          updated_at = NOW()
      `,
      [
        nextProgress.id || `prog_${crypto.randomUUID()}`,
        nextProgress.learnerId, nextProgress.subjectId, nextProgress.nodeId,
        nextProgress.status, nextProgress.mastery, nextProgress.notes,
        nextProgress.lastPracticedAt === null ? null : new Date(nextProgress.lastPracticedAt),
      ],
    );
  });

  // 学习行为改变了画像的 graph 源：让画像缓存失效（内存 + DB 快照）。
  // 用动态 import 避免与 learner-profile.ts 的静态循环依赖；失效失败不影响写入主流程，
  // 但必须留痕（P1-2：静默吞错会让「练习存了、建议没变」在线上无从查起）。
  await invalidateAfterWrite(attempt.learnerId);
}

export async function listAttempts(
  learnerId: string,
  options: { subjectId?: string; nodeId?: string; limit?: number } = {},
): Promise<PracticeAttempt[]> {
  if (!isDatabaseConfigured()) return [];

  const conditions = ['learner_id = $1'];
  const params: unknown[] = [learnerId];
  if (options.subjectId) {
    params.push(options.subjectId);
    conditions.push(`subject_id = $${params.length}`);
  }
  if (options.nodeId) {
    params.push(options.nodeId);
    conditions.push(`node_id = $${params.length}`);
  }
  params.push(Math.min(options.limit ?? 50, 200));

  const result = await query<AttemptRow>(
    `SELECT * FROM practice_attempts
     WHERE ${conditions.join(' AND ')}
     ORDER BY created_at DESC
     LIMIT $${params.length}`,
    params,
  );
  return result.rows.map(rowToAttempt);
}

export async function getHighestTierPassed(
  learnerId: string,
  nodeId: string,
): Promise<PracticeTier | null> {
  if (!isDatabaseConfigured()) return null;

  const result = await query<{ tier: PracticeTier }>(
    `
      SELECT tier FROM practice_attempts
      WHERE learner_id = $1 AND node_id = $2 AND verdict = 'pass'
      ORDER BY tier DESC
      LIMIT 1
    `,
    [learnerId, nodeId],
  );
  return firstRow(result)?.tier ?? null;
}

/**
 * Rolling practice activity for the dashboard, bucketed by UTC day.
 *
 * Deliberately reports attempt counts, not fabricated "hours". Study-Mate had no
 * notion of study duration either, and the previous dashboard invented a weekly
 * hour total; counting real graded attempts is both honest and more useful.
 */
export async function getRecentActivity(
  learnerId: string,
  days = 7,
): Promise<Array<{ day: string; attempts: number; nodesTouched: number; passed: number }>> {
  if (!isDatabaseConfigured()) return [];

  const result = await query<{
    day: string;
    attempts: string;
    nodes_touched: string;
    passed: string;
  }>(
    `
      SELECT to_char(date_trunc('day', created_at), 'YYYY-MM-DD') AS day,
             COUNT(*)::text AS attempts,
             COUNT(DISTINCT node_id)::text AS nodes_touched,
             COUNT(*) FILTER (WHERE verdict = 'pass')::text AS passed
      FROM practice_attempts
      WHERE learner_id = $1 AND created_at >= (NOW() - ($2 || ' days')::interval)
      GROUP BY 1
      ORDER BY 1 ASC
    `,
    [learnerId, String(days)],
  );

  return result.rows.map((row) => ({
    day: row.day,
    attempts: toNumber(row.attempts),
    nodesTouched: toNumber(row.nodes_touched),
    passed: toNumber(row.passed),
  }));
}

// ============================================================
// Misconceptions
// ============================================================

export async function listMisconceptions(
  learnerId: string,
  options: { subjectId?: string; includeResolved?: boolean; limit?: number } = {},
): Promise<Misconception[]> {
  if (!isDatabaseConfigured()) return [];

  const conditions = ['learner_id = $1'];
  const params: unknown[] = [learnerId];
  if (options.subjectId) {
    params.push(options.subjectId);
    conditions.push(`subject_id = $${params.length}`);
  }
  if (!options.includeResolved) {
    conditions.push('resolved = FALSE');
  }
  params.push(Math.min(options.limit ?? 50, 200));

  const result = await query<MisconceptionRow>(
    `SELECT * FROM misconceptions
     WHERE ${conditions.join(' AND ')}
     ORDER BY
       CASE importance WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END,
       last_seen_at DESC
     LIMIT $${params.length}`,
    params,
  );
  return result.rows.map(rowToMisconception);
}

/**
 * Record misconceptions, collapsing re-observations.
 *
 * A repeat observation of the same (learner, subject, node-or-subject, topic)
 * bumps `occurrence_count` and `last_seen_at` and reopens the row instead of
 * inserting a second one — otherwise re-diagnosing the same gap would inflate
 * the ledger and bury the genuinely new entries.
 *
 * Relies on the generated `dedupe_key` column + unique constraint from
 * migration 002. Doing it as a single upsert rather than select-then-write
 * matters: two concurrent diagnoses of the same gap would otherwise both miss
 * and both insert.
 */
export async function recordMisconceptions(
  learnerId: string,
  subjectId: string,
  entries: Array<{
    nodeId?: string | null;
    topic: string;
    question: string;
    misunderstanding: string;
    answerSummary?: string;
    followUp?: string;
    importance?: Misconception['importance'];
  }>,
): Promise<Misconception[]> {
  if (!isDatabaseConfigured() || entries.length === 0) return [];

  const saved: Misconception[] = [];

  for (const entry of entries) {
    const result = await query<MisconceptionRow>(
      `
        INSERT INTO misconceptions
          (id, learner_id, subject_id, node_id, topic, question, misunderstanding,
           answer_summary, follow_up, importance)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
        ON CONFLICT (learner_id, subject_id, dedupe_key) DO UPDATE SET
          occurrence_count = misconceptions.occurrence_count + 1,
          last_seen_at = NOW(),
          resolved = FALSE,
          resolved_at = NULL,
          question = EXCLUDED.question,
          misunderstanding = EXCLUDED.misunderstanding,
          answer_summary = CASE
            WHEN EXCLUDED.answer_summary <> '' THEN EXCLUDED.answer_summary
            ELSE misconceptions.answer_summary
          END,
          follow_up = CASE
            WHEN EXCLUDED.follow_up <> '' THEN EXCLUDED.follow_up
            ELSE misconceptions.follow_up
          END
        RETURNING *
      `,
      [
        `misc_${crypto.randomUUID()}`,
        learnerId,
        subjectId,
        entry.nodeId ?? null,
        entry.topic,
        entry.question,
        entry.misunderstanding,
        entry.answerSummary ?? '',
        entry.followUp ?? '',
        entry.importance ?? 'medium',
      ],
    );

    const row = firstRow(result);
    if (row) saved.push(rowToMisconception(row));
  }

  // 误区账本改变画像的 ledger 源：失效缓存。失败不影响主流程，但要留痕（P1-2）。
  await invalidateAfterWrite(learnerId);

  return saved;
}

export async function resolveMisconception(
  id: string,
  learnerId: string,
  resolved = true,
): Promise<Misconception | null> {
  if (!isDatabaseConfigured()) return null;

  const result = await query<MisconceptionRow>(
    `
      UPDATE misconceptions
      SET resolved = $3, resolved_at = CASE WHEN $3 THEN NOW() ELSE NULL END
      WHERE id = $1 AND learner_id = $2
      RETURNING *
    `,
    [id, learnerId, resolved],
  );
  const row = firstRow(result);
  if (row) await invalidateAfterWrite(learnerId);
  return row ? rowToMisconception(row) : null;
}

// ============================================================
// Teaching preferences (MEMORY.md)
// ============================================================

export async function getTeachingPrefs(learnerId: string): Promise<LearnerTeachingPrefs> {
  if (!isDatabaseConfigured()) {
    return { ...EMPTY_TEACHING_PREFS, learnerId };
  }

  const result = await query<PrefsRow>(
    `SELECT * FROM learner_teaching_prefs WHERE learner_id = $1 LIMIT 1`,
    [learnerId],
  );
  const row = firstRow(result);
  return row ? rowToPrefs(row) : { ...EMPTY_TEACHING_PREFS, learnerId };
}

export async function saveTeachingPrefs(prefs: LearnerTeachingPrefs): Promise<LearnerTeachingPrefs> {
  if (!isDatabaseConfigured()) return prefs;

  const result = await query<PrefsRow>(
    `
      INSERT INTO learner_teaching_prefs
        (learner_id, identity_summary, existing_skills, domain_levels, teaching_style,
         effective_methods, ineffective_methods, example_preference,
         available_hours_per_week, pace, common_sticking_points, cross_subject_observations)
      VALUES ($1,$2,$3::text[],$4::jsonb,$5,$6::text[],$7::text[],$8,$9,$10,$11::text[],$12)
      ON CONFLICT (learner_id) DO UPDATE SET
        identity_summary = EXCLUDED.identity_summary,
        existing_skills = EXCLUDED.existing_skills,
        domain_levels = EXCLUDED.domain_levels,
        teaching_style = EXCLUDED.teaching_style,
        effective_methods = EXCLUDED.effective_methods,
        ineffective_methods = EXCLUDED.ineffective_methods,
        example_preference = EXCLUDED.example_preference,
        available_hours_per_week = EXCLUDED.available_hours_per_week,
        pace = EXCLUDED.pace,
        common_sticking_points = EXCLUDED.common_sticking_points,
        cross_subject_observations = EXCLUDED.cross_subject_observations,
        updated_at = NOW()
      RETURNING *
    `,
    [
      prefs.learnerId,
      prefs.identitySummary,
      prefs.existingSkills,
      JSON.stringify(prefs.domainLevels),
      prefs.teachingStyle,
      prefs.effectiveMethods,
      prefs.ineffectiveMethods,
      prefs.examplePreference,
      prefs.availableHoursPerWeek,
      prefs.pace,
      prefs.commonStickingPoints,
      prefs.crossSubjectObservations,
    ],
  );

  const row = firstRow(result);
  await invalidateAfterWrite(prefs.learnerId);
  return row ? rowToPrefs(row) : prefs;
}

// ============================================================
// Summaries (dashboard)
// ============================================================

export async function summarizeSubjects(learnerId: string): Promise<SubjectSummary[]> {
  const subjects = await listSubjects(learnerId);
  if (subjects.length === 0) return [];

  const nodeCounts = await query<{ subject_id: string; total: string; mastered: string; in_progress: string; review: string; avg: string }>(
    `
      SELECT n.subject_id,
             COUNT(*)::text AS total,
             COUNT(*) FILTER (WHERE p.status IN ('can_apply_independently','project_verified'))::text AS mastered,
             COUNT(*) FILTER (WHERE p.status IN ('learning','initial_understanding'))::text AS in_progress,
             COUNT(*) FILTER (WHERE p.status = 'needs_review')::text AS review,
             COALESCE(AVG(p.mastery), 0)::text AS avg
      FROM curriculum_nodes n
      LEFT JOIN node_progress p ON p.node_id = n.id AND p.learner_id = $1
      GROUP BY n.subject_id
    `,
    [learnerId],
  );

  const bySubject = new Map(nodeCounts.rows.map((row) => [row.subject_id, row]));

  return subjects.map((subject) => {
    // A subject with no node rows yet (bootstrap recorded the subject but the
    // classroom had no scenes) must read as all-zero, not as NaN.
    const row = bySubject.get(subject.id);
    return {
      subject,
      nodeCount: toNumber(row?.total ?? 0),
      masteredCount: toNumber(row?.mastered ?? 0),
      inProgressCount: toNumber(row?.in_progress ?? 0),
      needsReviewCount: toNumber(row?.review ?? 0),
      averageMastery: toNumber(row?.avg ?? 0),
    };
  });
}

/** Total practice attempts for the learner, for the dashboard headline. */
export async function countAttempts(learnerId: string): Promise<number> {
  if (!isDatabaseConfigured()) return 0;

  const result = await query<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM practice_attempts WHERE learner_id = $1`,
    [learnerId],
  );
  return toNumber(result.rows[0]?.total);
}

/**
 * Distinct days with at least one attempt, most recent first.
 *
 * This is the honest version of the "day streak" the dashboard used to hardcode.
 * It is a real streak count, not a decorated number.
 */
export async function getPracticeStreak(learnerId: string): Promise<number> {
  if (!isDatabaseConfigured()) return 0;

  const result = await query<{ day: string }>(
    `
      SELECT DISTINCT to_char(date_trunc('day', created_at), 'YYYY-MM-DD') AS day
      FROM practice_attempts
      WHERE learner_id = $1
      ORDER BY day DESC
      LIMIT 400
    `,
    [learnerId],
  );

  const days = result.rows.map((r) => r.day);
  if (days.length === 0) return 0;

  const today = new Date();
  const todayKey = toDayKey(today);
  const yesterdayKey = toDayKey(new Date(today.getTime() - 86_400_000));

  // A streak is alive if the learner practised today or yesterday. Allowing
  // yesterday keeps the streak from breaking at midnight before the learner has
  // had a chance to practise at all.
  if (days[0] !== todayKey && days[0] !== yesterdayKey) return 0;

  let streak = 0;
  let cursor = new Date(today);
  if (days[0] === yesterdayKey) {
    cursor = new Date(today.getTime() - 86_400_000);
  }

  const daySet = new Set(days);
  while (daySet.has(toDayKey(cursor))) {
    streak += 1;
    cursor = new Date(cursor.getTime() - 86_400_000);
  }

  return streak;
}

function toDayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

// ============================================================
// Profile invalidation after writes (K-12)
// ============================================================

/**
 * 写行为改变了画像来源之后失效缓存。
 *
 * 动态 import 避免与 learner-profile.ts 的静态循环依赖；失效失败不影响写入主流程，
 * 但必须留痕（P1-2 / K-12：静默吞错会让「存了但建议没变」在线上无从查起）。
 */
async function invalidateAfterWrite(learnerId: string): Promise<void> {
  await import('./learner-profile')
    .then((m) => m.invalidateLearnerProfileSafely(learnerId))
    .catch((err: unknown) => {
      console.warn('[learner-profile] invalidate failed', err instanceof Error ? err.message : err);
    });
}