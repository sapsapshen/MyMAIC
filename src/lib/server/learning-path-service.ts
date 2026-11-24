/**
 * Learning Path — student practice service (Phase 1)
 *
 * Orchestrates the Study-Mate student loop:
 *
 *   pick node -> check tier is unlocked -> generate L1..L4 bank -> learner answers
 *   -> grade -> record attempt + advance mastery -> extract misconceptions -> ledger
 *
 * This is the piece Study-Mate spread across five protocol skills and a set of
 * hand-run Python scripts. Concentrating it here is what makes the loop testable
 * and keeps the state machine as the single source of truth for mastery.
 *
 * Every state-changing step goes through `mastery.ts`; this module makes no
 * mastery decisions of its own.
 */

import {
  applyAttemptToProgress,
  buildPracticeAttempt,
  emptyProgress,
  isTierUnlocked,
  masteryDeltaForAttempt,
  nextTierFor,
  PracticeAttemptError,
  practiceKindsForTier,
} from '@/lib/learning-path/mastery';
import {
  type CurriculumNode,
  type LearnerTeachingPrefs,
  type Misconception,
  type NodeProgress,
  type PracticeKind,
  type PracticeTier,
  type PracticeVerdict,
} from '@/lib/learning-path';
import {
  aggregateVerdict,
  buildAttemptNote,
  buildFeedback,
  buildNextStep,
  gradeBank,
} from '@/lib/learning-path/grading';
import {
  generateLayeredPractice,
  type LayeredPracticeResult,
} from '@/lib/server/tutor/layered-practice-capability';
import {
  checkEvidence,
  EvidenceCheckError,
} from '@/lib/server/tutor/evidence-check-capability';
import { extractMisconceptions } from '@/lib/server/tutor/misconception-ledger-capability';
import { invalidateLearnerProfileSafely } from '@/lib/server/learner-profile';
import {
  getCurriculumGraph,
  getHighestTierPassed,
  getNodeProgress,
  getSubject,
  listMisconceptions,
  recordAttempt,
  recordMisconceptions,
  getTeachingPrefs,
} from '@/lib/server/learning-paths-repo';
import type { UiLanguage } from '@/lib/i18n';

export class LearningPathError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 400) {
    super(message);
    this.name = 'LearningPathError';
    this.code = code;
    this.status = status;
  }
}

// ============================================================
// Practice start
// ============================================================

export interface StartPracticeInput {
  learnerId: string;
  subjectId: string;
  nodeId: string;
  /** Omit to use the next tier the learner has earned. */
  tier?: PracticeTier;
  kind?: PracticeKind;
  uiLanguage: UiLanguage;
}

export interface PracticeSessionView {
  node: CurriculumNode;
  tier: PracticeTier;
  kind: PracticeKind;
  availableKinds: PracticeKind[];
  nextTier: PracticeTier | null;
  highestTierPassed: PracticeTier | null;
  bank: LayeredPracticeResult;
}

/**
 * Resolve what the learner should attempt next on a node, and generate the bank.
 *
 * Tier selection is server-side on purpose: the client must not be able to
 * request L4 on a concept node, because the tier ceiling is a property of the
 * rubric, not a UI affordance.
 */
export async function startPractice(
  input: StartPracticeInput,
): Promise<PracticeSessionView> {
  const graph = await getCurriculumGraph(input.subjectId, input.learnerId);
  if (!graph) {
    throw new LearningPathError('SUBJECT_NOT_FOUND', 'Subject not found', 404);
  }

  const node = graph.nodes.find((n) => n.id === input.nodeId);
  if (!node) {
    throw new LearningPathError('NODE_NOT_FOUND', 'Node not found in this subject', 404);
  }

  const highestTierPassed = await getHighestTierPassed(input.learnerId, node.id);
  const availableKinds = practiceKindsForTier(input.tier ?? 'L1');

  const tier = input.tier ?? nextTierFor(node.kind, highestTierPassed);
  if (!tier) {
    throw new LearningPathError(
      'NO_TIER_AVAILABLE',
      `"${node.title}" is already at the highest tier its kind allows (${node.kind})`,
      409,
    );
  }

  const gate = isTierUnlocked(node.kind, tier, highestTierPassed);
  if (!gate.allowed) {
    throw new LearningPathError('TIER_LOCKED', gate.reason ?? 'tier is not unlocked', 409);
  }

  const kind = input.kind ?? availableKinds[0];
  if (!availableKinds.includes(kind)) {
    throw new LearningPathError(
      'KIND_UNAVAILABLE_AT_TIER',
      `${kind} questions are not offered at tier ${tier}; available: ${availableKinds.join(', ')}`,
      409,
    );
  }

  const misconceptions = await listMisconceptions(input.learnerId, {
    subjectId: input.subjectId,
  }).catch(() => [] as Misconception[]);

  const nodeMisconceptions = misconceptions.filter((m) => m.nodeId === node.id || m.nodeId === null);

  const result = await generateLayeredPractice({
    learnerId: input.learnerId,
    node,
    tier,
    kind,
    uiLanguage: input.uiLanguage,
    misconceptions: nodeMisconceptions,
    highestTierPassed,
  });

  return {
    node,
    tier,
    kind,
    availableKinds,
    nextTier: nextTierFor(node.kind, highestTierPassed),
    highestTierPassed,
    bank: result,
  };
}

// ============================================================
// Grading
// ============================================================

export interface GradePracticeInput {
  learnerId: string;
  subjectId: string;
  nodeId: string;
  tier: PracticeTier;
  kind: PracticeKind;
  /** The generated bank, echoed back by the client. */
  questions: Array<{
    id: string;
    type: string;
    question: string;
    options?: string[];
    correctAnswer: string | string[];
    explanation?: string;
    points?: number;
  }>;
  answers: Array<{ questionId: string; answer: string | string[] }>;
  uiLanguage: UiLanguage;
}

export interface GradedPractice {
  verdict: PracticeVerdict;
  masteryDelta: number;
  progress: NodeProgress;
  note: string;
  nextStep: string;
  results: Array<{ questionId: string; correct: boolean; verdict: PracticeVerdict; explanation: string; answer: string }>;
  misconceptions: Misconception[];
  extractionDegraded: boolean;
  /** Set when the mandatory-note rule or another invariant was violated. */
  warning?: string;
}

/**
 * Grade a completed bank and advance the learner.
 *
 * Grading is local and deterministic (see `gradeQuestion`) — no model call. The
 * model is only used afterwards, to name the misconception behind whatever was
 * missed. That ordering matters: the verdict must not depend on a model being
 * available.
 */
export async function gradePractice(
  input: GradePracticeInput,
): Promise<GradedPractice> {
  const subject = await getSubject(input.subjectId, input.learnerId);
  if (!subject) {
    throw new LearningPathError('SUBJECT_NOT_FOUND', 'Subject not found', 404);
  }

  const graph = await getCurriculumGraph(input.subjectId, input.learnerId);
  const node = graph?.nodes.find((n) => n.id === input.nodeId);
  if (!node) {
    throw new LearningPathError('NODE_NOT_FOUND', 'Node not found in this subject', 404);
  }

  const normalizedQuestions = input.questions.map((q) => ({
    id: q.id,
    type: q.type as 'single-choice' | 'multiple-choice' | 'short-answer',
    question: q.question,
    options: q.options,
    correctAnswer: q.correctAnswer,
    explanation: q.explanation ?? '',
    points: q.points ?? 1,
  }));

  const results = gradeBank(normalizedQuestions, input.answers);
  const verdict = aggregateVerdict(results) as PracticeVerdict;

  const existing = await getNodeProgress(input.nodeId, input.learnerId);
  const highestTierPassed = await getHighestTierPassed(input.learnerId, input.nodeId);

  const base = emptyProgress({
    learnerId: input.learnerId,
    subjectId: input.subjectId,
    nodeId: input.nodeId,
  });

  const nextProgress = applyAttemptToProgress(
    existing ?? base,
    { tier: input.tier, verdict, evidenceVerified: false },
    Date.now(),
  );

  const masteryDelta = masteryDeltaForAttempt(input.tier, verdict, highestTierPassed);

  const note = buildAttemptNote(verdict, results, input.tier);

  let attempt;
  try {
    attempt = buildPracticeAttempt({
      id: `pa_${crypto.randomUUID()}`,
      learnerId: input.learnerId,
      subjectId: input.subjectId,
      nodeId: input.nodeId,
      tier: input.tier,
      kind: input.kind,
      verdict,
      results: results.map(({ questionId, verdict: v, answer, note: n }) => ({
        questionId,
        verdict: v,
        answer,
        note: n,
      })),
      questions: normalizedQuestions,
      feedback: buildFeedback(verdict, results),
      nextStep: buildNextStep(verdict, input.tier),
      note,
      masteryDelta,
      createdAt: Date.now(),
    });
  } catch (error) {
    // The DB trigger would reject this too; failing here gives a typed 422
    // instead of an opaque driver error.
    if (error instanceof PracticeAttemptError) {
      throw new LearningPathError(error.code, error.message, 422);
    }
    throw error;
  }

  await recordAttempt({ attempt, nextProgress });

  const extraction = await extractMisconceptions({
    learnerId: input.learnerId,
    subjectId: input.subjectId,
    node,
    tier: input.tier,
    kind: input.kind,
    verdict,
    questions: normalizedQuestions,
    results: results.map(({ questionId, verdict: v, answer, note: n }) => ({
      questionId,
      verdict: v,
      answer,
      note: n,
    })),
    uiLanguage: input.uiLanguage,
  });

  const saved = await recordMisconceptions(input.learnerId, input.subjectId, extraction.entries);

  // 练习与误区都已写入 → 画像失效，避免生成点继续用旧画像。
  // 走 Safely：写入已经成功，失效失败只损失一个 TTL 的新鲜度，不能反过来让调用方失败；
  // 但也绝不静默——告警在封装里（P1-2：四处入口共用同一个安全封装）。
  await invalidateLearnerProfileSafely(input.learnerId);

  return {
    verdict,
    masteryDelta,
    progress: nextProgress,
    note,
    nextStep: attempt.nextStep,
    results: results.map(({ questionId, verdict: v, answer, note: n }) => ({
      questionId,
      correct: v === 'pass',
      verdict: v,
      explanation: n,
      answer,
    })),
    misconceptions: saved,
    extractionDegraded: extraction.degraded,
  };
}

// ============================================================
// Evidence submission
// ============================================================

export interface SubmitEvidenceInput {
  learnerId: string;
  subjectId: string;
  nodeId: string;
  tier: PracticeTier;
  kind: PracticeKind;
  claim: string;
  evidence: string;
  uiLanguage: UiLanguage;
}

export interface EvidenceSubmission {
  verdict: PracticeVerdict;
  evidenceVerified: boolean;
  rationale: string;
  nextStep: string;
  progress: NodeProgress;
  misconceptions: Misconception[];
  degraded: boolean;
}

/**
 * Submit runnable evidence for a node.
 *
 * Only available at L3+ for this reason: below L3 the learner has not yet been
 * asked to produce anything, so there is nothing to submit evidence *for*.
 */
export async function submitEvidence(
  input: SubmitEvidenceInput,
): Promise<EvidenceSubmission> {
  const graph = await getCurriculumGraph(input.subjectId, input.learnerId);
  const node = graph?.nodes.find((n) => n.id === input.nodeId);
  if (!node) {
    throw new LearningPathError('NODE_NOT_FOUND', 'Node not found in this subject', 404);
  }

  if (input.tier !== 'L3' && input.tier !== 'L4') {
    throw new LearningPathError(
      'EVIDENCE_TOO_EARLY',
      'evidence can only be submitted for L3 or L4 attempts',
      409,
    );
  }

  const prefs = await getTeachingPrefs(input.learnerId).catch(
    () => null as LearnerTeachingPrefs | null,
  );

  let result;
  try {
    result = await checkEvidence({
      learnerId: input.learnerId,
      node,
      claim: input.claim,
      evidence: input.evidence,
      uiLanguage: input.uiLanguage,
      prefs,
    });
  } catch (error) {
    if (error instanceof EvidenceCheckError) {
      throw new LearningPathError(error.code, error.message, 422);
    }
    throw error;
  }

  const existing = await getNodeProgress(input.nodeId, input.learnerId);
  const highestTierPassed = await getHighestTierPassed(input.learnerId, input.nodeId);
  const base = emptyProgress({
    learnerId: input.learnerId,
    subjectId: input.subjectId,
    nodeId: input.nodeId,
  });

  const nextProgress = applyAttemptToProgress(
    existing ?? base,
    { tier: input.tier, verdict: result.verdict, evidenceVerified: result.evidenceVerified },
    Date.now(),
  );

  const masteryDelta = masteryDeltaForAttempt(input.tier, result.verdict, highestTierPassed);

  const attempt = buildPracticeAttempt({
    id: `pa_${crypto.randomUUID()}`,
    learnerId: input.learnerId,
    subjectId: input.subjectId,
    nodeId: input.nodeId,
    tier: input.tier,
    kind: 'evidence_check',
    verdict: result.verdict,
    results: [],
    questions: [],
    feedback: result.rationale,
    evidence: input.evidence,
    evidenceVerified: result.evidenceVerified,
    nextStep: result.nextStep,
    note: result.nextStep,
    masteryDelta,
    createdAt: Date.now(),
  });

  await recordAttempt({ attempt, nextProgress });

  const saved = await recordMisconceptions(
    input.learnerId,
    input.subjectId,
    result.misconceptions.map((m) => ({ ...m, nodeId: input.nodeId })),
  );

  // 练习结果与误区都落库了 → 画像已过时，丢掉缓存，下一个生成点重新聚合。
  // 同样走 Safely：不静默、也不让失效失败连累这次提交（P1-2 四处入口统一）。
  await invalidateLearnerProfileSafely(input.learnerId);

  return {
    verdict: result.verdict,
    evidenceVerified: result.evidenceVerified,
    rationale: result.rationale,
    nextStep: result.nextStep,
    progress: nextProgress,
    misconceptions: saved,
    degraded: result.degraded,
  };
}

