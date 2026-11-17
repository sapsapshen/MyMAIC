/**
 * Learning Path — mastery state machine (Phase 0)
 *
 * Ported from Study-Mate's `progress.yaml` status enum + `assessment.schema.json`
 * grading rules (MIT, (c) Cattofu — https://github.com/Miaotofu01/Study-Mate).
 *
 * Everything here is pure and side-effect free. These are the functions that,
 * if wrong, corrupt every downstream number, so they carry the heaviest unit
 * test coverage in the repo (see `./mastery.test.mjs`).
 */

import {
  type CurriculumEdge,
  type LearnerTeachingPrefs,
  type NodeKind,
  type NodeProgress,
  type NodeStatus,
  type PracticeAttempt,
  type PracticeKind,
  type PracticeTier,
  type PracticeVerdict,
  EMPTY_TEACHING_PREFS,
} from './schema.ts';

// ============================================================
// Tier ceiling by node kind
// ============================================================

/**
 * Study-Mate's `layered-practice` rubric caps concept-only nodes at L3:
 * a node with no hands-on component has nothing to hold an L4 exercise against.
 * `practice` and `lab` nodes can reach L4 because they carry runnable evidence.
 */
export const MAX_TIER_BY_KIND: Record<NodeKind, PracticeTier> = {
  concept: 'L3',
  practice: 'L4',
  lab: 'L4',
};

export function maxTierForKind(kind: NodeKind): PracticeTier {
  return MAX_TIER_BY_KIND[kind];
}

export const TIER_ORDER: readonly PracticeTier[] = ['L1', 'L2', 'L3', 'L4'];

export function tierRank(tier: PracticeTier): number {
  return TIER_ORDER.indexOf(tier);
}

export function compareTiers(a: PracticeTier, b: PracticeTier): number {
  return tierRank(a) - tierRank(b);
}

// ============================================================
// Mastery deltas
// ============================================================

/**
 * Base credit per tier. Higher tiers are worth more because they are harder to
 * reach, but the curve is deliberately shallow: a learner grinding L1 should
 * still make visible progress rather than stall at 0.1 forever.
 */
export const BASE_MASTERY_DELTA: Record<PracticeTier, number> = {
  L1: 0.06,
  L2: 0.09,
  L3: 0.13,
  L4: 0.18,
};

/**
 * Fraction of the base credit actually awarded. `fail` earns nothing — you do
 * not get partial mastery for a failed attempt, you get a `needs_review` flag.
 * `partial_pass` earns a little so a near-miss is not identical to a zero.
 */
export const VERDICT_MULTIPLIER: Record<PracticeVerdict, number> = {
  pass: 1,
  partial_pass: 0.4,
  fail: 0,
};

/**
 * Tiers below the node's current level are worth a third — a learner who has
 * already reached L3 and drops back to review L1 should barely move the needle.
 */
const REVIEW_MULTIPLIER = 1 / 3;

export function clampMastery(value: number): number {
  // NaN must not propagate: a NaN mastery would make every comparison below
  // false and silently pin the node at not_started forever.
  if (Number.isNaN(value)) return 0;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

/**
 * Mastery credit for one graded attempt.
 *
 * @param currentMastery  existing mastery, 0..1
 * @param tier            the tier that was attempted
 * @param verdict         the 3-level grading outcome
 * @param highestTierPassed the highest tier the learner has passed on this node
 */
export function masteryDeltaForAttempt(
  tier: PracticeTier,
  verdict: PracticeVerdict,
  highestTierPassed: PracticeTier | null,
): number {
  const base = BASE_MASTERY_DELTA[tier] * VERDICT_MULTIPLIER[verdict];
  if (base === 0) return 0;

  const isReview = highestTierPassed !== null && tierRank(highestTierPassed) > tierRank(tier);
  return isReview ? base * REVIEW_MULTIPLIER : base;
}

export function advanceMastery(
  currentMastery: number,
  delta: number,
): number {
  return clampMastery(currentMastery + delta);
}

// ============================================================
// Status derivation
// ============================================================

export interface StatusInput {
  mastery: number;
  /** Highest tier the learner has ever passed on this node, if any. */
  highestTierPassed: PracticeTier | null;
  /** A runnable artifact was verified (lab/practice node with real evidence). */
  hasVerifiedEvidence: boolean;
  /** Mastery regressed below the floor after having been mastered. */
  regressed?: boolean;
}

/** Mastery thresholds for the monotone part of the ladder. */
export const MASTERY_FLOOR = {
  initial: 0.4,
  independent: 0.7,
  projectVerified: 0.85,
} as const;

/**
 * Derive the 6-level status.
 *
 * Precedence matters, and it is not the order the enum is declared in.
 * `needs_review` wins outright: a regression is actionable information the
 * learner needs to act on, and letting a stale `project_verified` badge outrank
 * it would hide real decay. The project evidence is not lost — it stays in the
 * attempt history; only the surfaced status changes.
 *
 * Order: needs_review > project_verified > can_apply_independently >
 *        initial_understanding > learning > not_started
 */
export function deriveNodeStatus(input: StatusInput): NodeStatus {
  const { mastery, highestTierPassed, hasVerifiedEvidence, regressed } = input;

  if (regressed) {
    return 'needs_review';
  }

  if (hasVerifiedEvidence && mastery >= MASTERY_FLOOR.projectVerified) {
    return 'project_verified';
  }

  if (
    mastery >= MASTERY_FLOOR.independent &&
    highestTierPassed !== null &&
    tierRank(highestTierPassed) >= tierRank('L2')
  ) {
    return 'can_apply_independently';
  }

  if (mastery >= MASTERY_FLOOR.initial) {
    return 'initial_understanding';
  }

  if (mastery > 0) {
    return 'learning';
  }

  return 'not_started';
}

/** Mastery below which a previously-mastered node is flagged for review. */
export const REGRESSION_FLOOR = 0.35;

export function detectRegression(previousMastery: number, nextMastery: number): boolean {
  return previousMastery >= MASTERY_FLOOR.independent && nextMastery < REGRESSION_FLOOR;
}

/**
 * Track progress across a graded attempt: returns the next `NodeProgress` row
 * without touching the database.
 *
 * Mastery is monotonically non-decreasing through `advanceMastery`, but a
 * regression can still be *recorded* — that is how `needs_review` ever becomes
 * reachable without a manual flag.
 */
export function applyAttemptToProgress(
  progress: NodeProgress | null,
  attempt: { tier: PracticeTier; verdict: PracticeVerdict; evidenceVerified: boolean },
  now: number,
): NodeProgress {
  const currentMastery = progress?.mastery ?? 0;
  const currentStatus = progress?.status ?? 'not_started';

  // A node regresses when a `fail` at or above the tier the learner previously
  // passed drags mastery under the floor.
  const attemptedRank = tierRank(attempt.tier);
  const failedAtPassedLevel =
    attempt.verdict === 'fail' &&
    currentStatus !== 'not_started' &&
    currentStatus !== 'needs_review' &&
    attemptedRank >= tierRank('L1');

  const regressionCap = failedAtPassedLevel ? REGRESSION_FLOOR : 1;
  const delta = masteryDeltaForAttempt(
    attempt.tier,
    attempt.verdict,
    highestTierPassedFor(progress),
  );
  let nextMastery = advanceMastery(currentMastery, delta);
  if (failedAtPassedLevel && nextMastery > regressionCap) {
    nextMastery = regressionCap;
  }

  const hasVerifiedEvidence =
    Boolean(progress && currentStatus === 'project_verified') || attempt.evidenceVerified;

  const highestTierPassed = highestTierPassedAfter(progress, attempt.tier, attempt.verdict);

  const status = deriveNodeStatus({
    mastery: nextMastery,
    highestTierPassed,
    hasVerifiedEvidence,
    regressed: failedAtPassedLevel,
  });

  return {
    id: progress?.id ?? '',
    learnerId: progress?.learnerId ?? '',
    subjectId: progress?.subjectId ?? '',
    nodeId: progress?.nodeId ?? '',
    status,
    mastery: nextMastery,
    notes: progress?.notes ?? '',
    lastPracticedAt: now,
  };
}

/**
 * We deliberately do not persist `highestTierPassed` — it is recomputed from
 * `practice_attempts`. So it is derived from the node status instead, which is
 * the coarsest signal we have without a join. `initial_understanding` implies
 * L1, `can_apply_independently` and above imply L2.
 */
function highestTierPassedFor(progress: NodeProgress | null): PracticeTier | null {
  if (!progress) return null;
  switch (progress.status) {
    case 'not_started':
      return null;
    case 'learning':
      return null;
    case 'initial_understanding':
      return 'L1';
    case 'can_apply_independently':
    case 'needs_review':
      return 'L2';
    case 'project_verified':
      return 'L4';
    default:
      return null;
  }
}

function highestTierPassedAfter(
  progress: NodeProgress | null,
  tier: PracticeTier,
  verdict: PracticeVerdict,
): PracticeTier | null {
  const current = highestTierPassedFor(progress);
  if (verdict !== 'pass') return current;
  if (current === null || tierRank(tier) > tierRank(current)) return tier;
  return current;
}

/**
 * Highest tier in a list of passing tiers, or null when there are none.
 *
 * Used by the repository, which recomputes status from attempt history rather
 * than trusting the denormalised `node_progress.status` column — that column can
 * drift, and a drifted status silently misreports mastery everywhere.
 */
export function highestTierPassedFromAttempts(
  passingTiers: readonly (PracticeTier | null | undefined)[],
): PracticeTier | null {
  let best: PracticeTier | null = null;
  for (const tier of passingTiers) {
    if (!tier) continue;
    if (best === null || tierRank(tier) > tierRank(best)) best = tier;
  }
  return best;
}

// ============================================================
// Prerequisite gating
// ============================================================

/**
 * A status at or above this level satisfies a prerequisite edge.
 *
 * Study-Mate does not gate the roadmap this hard — it exposes status colour and
 * lets the learner wander. We gate, because MyMAIC's learner-facing promise is
 * a structured path, and because "available now" is the single most useful bit
 * of information the dashboard can show.
 */
export const PREREQUISITE_SATISFYING_STATUSES: readonly NodeStatus[] = [
  'initial_understanding',
  'can_apply_independently',
  'project_verified',
];

export function satisfiesPrerequisite(status: NodeStatus): boolean {
  return PREREQUISITE_SATISFYING_STATUSES.includes(status);
}

export interface UnlockedNodeResult {
  unlocked: string[];
  /** Node id -> the prerequisites that are not yet satisfied. */
  blockedBy: Record<string, string[]>;
}

/**
 * Which nodes a learner may start now.
 *
 * Nodes with no prerequisites are always unlocked. A node is unlocked when every
 * incoming edge's source node satisfies `PREREQUISITE_SATISFYING_STATUSES`.
 */
export function computeUnlockedNodes(
  nodeIds: readonly string[],
  edges: readonly CurriculumEdge[],
  statusByNodeId: ReadonlyMap<string, NodeStatus>,
): UnlockedNodeResult {
  const known = new Set(nodeIds);
  const blockedBy: Record<string, string[]> = {};
  const unlocked: string[] = [];

  const incoming = new Map<string, string[]>();
  for (const edge of edges) {
    // Ignore dangling edges rather than throwing — the caller already validated.
    if (!known.has(edge.fromNodeId) || !known.has(edge.toNodeId)) continue;
    const list = incoming.get(edge.toNodeId);
    if (list) list.push(edge.fromNodeId);
    else incoming.set(edge.toNodeId, [edge.fromNodeId]);
  }

  for (const nodeId of nodeIds) {
    const prereqs = incoming.get(nodeId) ?? [];
    if (prereqs.length === 0) {
      unlocked.push(nodeId);
      continue;
    }

    const unmet = prereqs.filter((from) => {
      const status = statusByNodeId.get(from);
      return status === undefined || !satisfiesPrerequisite(status);
    });

    if (unmet.length === 0) unlocked.push(nodeId);
    else blockedBy[nodeId] = unmet;
  }

  return { unlocked, blockedBy };
}

// ============================================================
// Tier unlock rules
// ============================================================

/**
 * Whether the learner has earned the right to attempt `tier` on this node.
 *
 * Study-Mate's rubric is sequential — you do not jump to L3 before passing L2 —
 * with one exception: a `fail` never re-locks a tier, because re-reading the
 * material is legitimate remediation.
 */
export function isTierUnlocked(
  kind: NodeKind,
  tier: PracticeTier,
  highestTierPassed: PracticeTier | null,
): { allowed: boolean; reason?: string } {
  const ceiling = maxTierForKind(kind);
  if (tierRank(tier) > tierRank(ceiling)) {
    return {
      allowed: false,
      reason: `tier ${tier} exceeds the ${ceiling} ceiling for ${kind} nodes`,
    };
  }

  if (highestTierPassed === null) {
    return tier === 'L1'
      ? { allowed: true }
      : { allowed: false, reason: `tier ${tier} requires passing L1 first` };
  }

  if (tierRank(tier) > tierRank(highestTierPassed) + 1) {
    return {
      allowed: false,
      reason: `tier ${tier} requires passing ${TIER_ORDER[tierRank(highestTierPassed) + 1]} first`,
    };
  }

  return { allowed: true };
}

/** The next tier the learner should attempt, or null when the node is done. */
export function nextTierFor(kind: NodeKind, highestTierPassed: PracticeTier | null): PracticeTier | null {
  const ceiling = maxTierForKind(kind);
  const current = highestTierPassed === null ? -1 : tierRank(highestTierPassed);
  const next = current + 1;
  if (next > tierRank(ceiling)) return null;
  return TIER_ORDER[next];
}

/**
 * Which practice kinds make sense at this tier.
 *
 * Evidence checking only becomes available at L3+, matching Study-Mate's
 * `evidence-check` protocol being a higher-order skill than recall.
 */
export function practiceKindsForTier(tier: PracticeTier): PracticeKind[] {
  if (tierRank(tier) >= tierRank('L3')) return ['concept', 'hands_on', 'evidence_check'];
  if (tierRank(tier) === tierRank('L2')) return ['concept', 'hands_on'];
  return ['concept'];
}

/**
 * A zeroed progress row for a node the learner has not touched.
 *
 * `id` is left empty because the row does not exist yet — the repository assigns
 * the real id on insert. Returning a shaped object rather than `null` keeps
 * `applyAttemptToProgress` free of null-handling at every call site.
 */
export function emptyProgress(identity: {
  learnerId: string;
  subjectId: string;
  nodeId: string;
}): NodeProgress {
  return {
    id: '',
    learnerId: identity.learnerId,
    subjectId: identity.subjectId,
    nodeId: identity.nodeId,
    status: 'not_started',
    mastery: 0,
    notes: '',
    lastPracticedAt: null,
  };
}

// ============================================================
// Practice attempt construction
// ============================================================

export class PracticeAttemptError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'PracticeAttemptError';
    this.code = code;
  }
}

/**
 * Build a graded attempt, enforcing the mandatory-note rule.
 *
 * Mirrors the Postgres trigger in 002_learning_paths.sql. Validating here as
 * well means the caller gets a typed error code it can turn into a 422, rather
 * than an opaque 23514 from the driver.
 */
export function buildPracticeAttempt(input: {
  id: string;
  learnerId: string;
  subjectId: string;
  nodeId: string;
  tier: PracticeTier;
  kind: PracticeKind;
  verdict: PracticeVerdict;
  results: PracticeAttempt['results'];
  questions: unknown[];
  feedback?: string;
  evidence?: string;
  evidenceVerified?: boolean;
  nextStep?: string;
  note?: string;
  masteryDelta: number;
  createdAt: number;
}): PracticeAttempt {
  const note = (input.note ?? '').trim();

  if (input.verdict !== 'pass' && note.length === 0) {
    throw new PracticeAttemptError(
      'NOTE_REQUIRED',
      `a ${input.verdict} verdict requires a written note explaining what to fix`,
    );
  }

  if (input.verdict === 'pass' && input.masteryDelta <= 0) {
    throw new PracticeAttemptError(
      'ZERO_DELTA_ON_PASS',
      'a passing attempt must award positive mastery',
    );
  }

  return {
    id: input.id,
    learnerId: input.learnerId,
    subjectId: input.subjectId,
    nodeId: input.nodeId,
    tier: input.tier,
    kind: input.kind,
    verdict: input.verdict,
    masteryDelta: input.masteryDelta,
    questions: input.questions,
    results: input.results,
    feedback: input.feedback ?? '',
    evidence: input.evidence ?? '',
    evidenceVerified: Boolean(input.evidenceVerified),
    nextStep: input.nextStep ?? '',
    note,
    createdAt: input.createdAt,
  };
}

// ============================================================
// Teaching preference formatting
// ============================================================

/**
 * Render `LearnerTeachingPrefs` for prompt injection.
 *
 * Study-Mate states that MEMORY.md takes precedence over any generic guidance.
 * The output is therefore wrapped in an explicit instruction, and empty sections
 * are omitted entirely rather than emitted as empty headings — an empty
 * "Available time:" line reads as a fact and biases the model.
 */
export function formatTeachingPrefs(
  prefs: LearnerTeachingPrefs | null,
): string {
  const merged = { ...EMPTY_TEACHING_PREFS, ...(prefs ?? {}) };
  const sections: string[] = [];

  if (merged.identitySummary || merged.existingSkills.length > 0) {
    const lines = [merged.identitySummary];
    if (merged.existingSkills.length > 0) {
      lines.push(`Existing skills: ${merged.existingSkills.join(', ')}`);
    }
    const domains = Object.entries(merged.domainLevels);
    if (domains.length > 0) {
      lines.push(
        `Level by domain: ${domains.map(([d, l]) => `${d} = ${l}`).join(', ')}`,
      );
    }
    sections.push(`Who the learner is\n${lines.filter(Boolean).join('\n')}`);
  }

  if (
    merged.teachingStyle ||
    merged.effectiveMethods.length > 0 ||
    merged.ineffectiveMethods.length > 0 ||
    merged.examplePreference
  ) {
    const lines: string[] = [];
    if (merged.teachingStyle) lines.push(`Preferred teaching style: ${merged.teachingStyle}`);
    if (merged.effectiveMethods.length > 0) {
      lines.push(`What works: ${merged.effectiveMethods.join('; ')}`);
    }
    if (merged.ineffectiveMethods.length > 0) {
      lines.push(`What does not work: ${merged.ineffectiveMethods.join('; ')}`);
    }
    if (merged.examplePreference) lines.push(`Example preference: ${merged.examplePreference}`);
    sections.push(`Teaching preferences\n${lines.join('\n')}`);
  }

  if (
    merged.availableHoursPerWeek > 0 ||
    merged.pace ||
    merged.commonStickingPoints.length > 0
  ) {
    const lines: string[] = [];
    if (merged.availableHoursPerWeek > 0) {
      lines.push(`Available time: ${merged.availableHoursPerWeek} hours per week`);
    }
    if (merged.pace) lines.push(`Pace: ${merged.pace}`);
    if (merged.commonStickingPoints.length > 0) {
      lines.push(`Recurring sticking points: ${merged.commonStickingPoints.join('; ')}`);
    }
    sections.push(`Study habits\n${lines.join('\n')}`);
  }

  if (merged.crossSubjectObservations) {
    sections.push(`Cross-subject observations\n${merged.crossSubjectObservations}`);
  }

  if (sections.length === 0) return '';

  return [
    '## Learner memory (recorded from previous sessions)',
    'This reflects what has already been established with this learner.',
    'It takes precedence over your default teaching approach. Do not re-explain',
    'what is recorded here, and do not re-ask for information already given.',
    '',
    ...sections,
  ].join('\n');
}