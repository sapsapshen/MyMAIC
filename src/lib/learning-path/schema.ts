/**
 * Learning Path — domain contract layer (Phase 0)
 *
 * Ported pedagogical contracts from Study-Mate
 * (MIT, (c) Cattofu — https://github.com/Miaotofu01/Study-Mate).
 *
 * ---------------------------------------------------------------------------
 * PORTING RULE — do not regress this
 * ---------------------------------------------------------------------------
 * Study-Mate hardcodes Chinese enum values in every one of its JSON schemas:
 *
 *   status   未开始 / 学习中 / 初步理解 / 能独立应用 / 需要复习 / 已通过项目验证
 *   kind     概念 / 实操 / 实验
 *   verdict  通过 / 部分通过 / 不通过
 *
 * MyMAIC ships zh-CN / en-US / es-ES, so those literals cannot be the canonical
 * representation. **Every enum here is English and ASCII-only.** Human-readable
 * Chinese/Spanish text belongs in `./labels.ts`, keyed by the English enum, and
 * is resolved at render time only. Never store a non-ASCII enum value in
 * Postgres, never pass one through an API boundary, and never accept one from
 * an LLM.
 *
 * The upstream file/folder layout is deliberately NOT reproduced. Study-Mate
 * keeps state in `~/StudyMate/.learning/**` YAML; MyMAIC keeps it in Postgres
 * (`db/migrations/002_learning_paths.sql`). The entities are the same, the
 * storage is not.
 */

import { z } from 'zod';

// ============================================================
// Enums — canonical, English, ASCII-only
// ============================================================

/** Study-Mate `curriculum.yaml nodes[].kind`. Maps to MyMAIC surfaces. */
export const NODE_KINDS = ['concept', 'practice', 'lab'] as const;
export type NodeKind = (typeof NODE_KINDS)[number];

/**
 * Study-Mate `progress.yaml nodes{}.status` — the 6-level mastery state machine.
 * Ordered from least to most advanced; `NEEDS_REVIEW` deliberately breaks the
 * monotone ordering because it is a regression state, not a stage.
 */
export const NODE_STATUSES = [
  'not_started',
  'learning',
  'initial_understanding',
  'can_apply_independently',
  'needs_review',
  'project_verified',
] as const;
export type NodeStatus = (typeof NODE_STATUSES)[number];

/** Study-Mate `assessment.schema.json layer`. */
export const PRACTICE_TIERS = ['L1', 'L2', 'L3', 'L4'] as const;
export type PracticeTier = (typeof PRACTICE_TIERS)[number];

/** Study-Mate `assessment.schema.json questions[].kind`. */
export const PRACTICE_KINDS = ['concept', 'hands_on', 'evidence_check'] as const;
export type PracticeKind = (typeof PRACTICE_KINDS)[number];

/** Study-Mate `assessment.schema.json verdict` — 3-level, no partial credit. */
export const PRACTICE_VERDICTS = ['pass', 'partial_pass', 'fail'] as const;
export type PracticeVerdict = (typeof PRACTICE_VERDICTS)[number];

export const MISCONCEPTION_IMPORTANCE = ['low', 'medium', 'high'] as const;
export type MisconceptionImportance = (typeof MISCONCEPTION_IMPORTANCE)[number];

export const SUBJECT_STATUSES = ['in_progress', 'paused', 'completed'] as const;
export type SubjectStatus = (typeof SUBJECT_STATUSES)[number];

export const SUBJECT_SOURCES = [
  'manual',
  'classroom_bootstrap',
  'llm_generated',
] as const;
export type SubjectSource = (typeof SUBJECT_SOURCES)[number];

/** Study-Mate `subject.yaml status`. */
export const RESOURCE_TYPES = ['official_doc', 'book', 'article', 'video'] as const;
export type ResourceType = (typeof RESOURCE_TYPES)[number];

// ============================================================
// Entities
// ============================================================

export interface LearningSubject {
  id: string;
  learnerId: string;
  slug: string;
  name: string;
  goal: string;
  status: SubjectStatus;
  sourceClassroomId: string | null;
  source: SubjectSource;
  degraded: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface CurriculumResource {
  title: string;
  url: string;
  type: ResourceType;
}

/** Study-Mate `curriculum.yaml nodes[]`. */
export interface CurriculumNode {
  id: string;
  subjectId: string;
  ordinal: number;
  nodeKey: string;
  title: string;
  kind: NodeKind;
  objective: string;
  problem: string;
  concepts: string[];
  practice: string;
  pitfalls: string[];
  realWorld: string;
  resources: CurriculumResource[];
  sceneId: string | null;
}

/**
 * Study-Mate `curriculum.yaml edges[]`.
 *
 * `reason` is the whole point of the edge. A prerequisite link that cannot be
 * justified in one sentence is not a prerequisite, and `validateCurriculum()`
 * rejects it. This is the single highest-value contract carried over.
 */
export interface CurriculumEdge {
  id: string;
  subjectId: string;
  fromNodeId: string;
  toNodeId: string;
  reason: string;
}

/** Study-Mate `progress.yaml nodes{}` — per learner, per node. */
export interface NodeProgress {
  id: string;
  learnerId: string;
  subjectId: string;
  nodeId: string;
  status: NodeStatus;
  mastery: number;
  notes: string;
  lastPracticedAt: number | null;
}

export interface PracticeQuestionResult {
  questionId: string;
  verdict: PracticeVerdict;
  answer: string;
  note: string;
}

/**
 * Study-Mate `assessment.schema.json`.
 *
 * `note` is mandatory whenever `verdict` is not `pass`; the same rule is
 * enforced by a Postgres trigger (see 002_learning_paths.sql) and by
 * `buildPracticeAttempt()`.
 */
export interface PracticeAttempt {
  id: string;
  learnerId: string;
  subjectId: string;
  nodeId: string;
  tier: PracticeTier;
  kind: PracticeKind;
  verdict: PracticeVerdict;
  masteryDelta: number;
  questions: unknown[];
  results: PracticeQuestionResult[];
  feedback: string;
  evidence: string;
  evidenceVerified: boolean;
  nextStep: string;
  note: string;
  createdAt: number;
}

/** Study-Mate `progress.yaml misconceptions[]`, promoted from a flat string[]. */
export interface Misconception {
  id: string;
  learnerId: string;
  subjectId: string;
  nodeId: string | null;
  topic: string;
  question: string;
  misunderstanding: string;
  answerSummary: string;
  followUp: string;
  importance: MisconceptionImportance;
  resolved: boolean;
  occurrenceCount: number;
  firstSeenAt: number;
  lastSeenAt: number;
  resolvedAt: number | null;
}

/**
 * Study-Mate `.learning/MEMORY.md` — cross-subject shared memory.
 *
 * Four fixed sections, all optional. This layer takes precedence over generic
 * teaching guidance when injected into a prompt (see `formatTeachingPrefs()`).
 */
export interface LearnerTeachingPrefs {
  learnerId: string;
  identitySummary: string;
  existingSkills: string[];
  domainLevels: Record<string, string>;
  teachingStyle: string;
  effectiveMethods: string[];
  ineffectiveMethods: string[];
  examplePreference: string;
  availableHoursPerWeek: number;
  pace: string;
  commonStickingPoints: string[];
  crossSubjectObservations: string;
}

export const EMPTY_TEACHING_PREFS: Omit<LearnerTeachingPrefs, 'learnerId'> = {
  identitySummary: '',
  existingSkills: [],
  domainLevels: {},
  teachingStyle: '',
  effectiveMethods: [],
  ineffectiveMethods: [],
  examplePreference: '',
  availableHoursPerWeek: 0,
  pace: '',
  commonStickingPoints: [],
  crossSubjectObservations: '',
};

// ============================================================
// Composite view types
// ============================================================

/** A node joined with the current learner's progress. */
export interface CurriculumNodeWithProgress extends CurriculumNode {
  progress: NodeProgress | null;
  /** Mastery used for rendering; 0 when no progress row exists. */
  effectiveMastery: number;
  effectiveStatus: NodeStatus;
}

export interface CurriculumGraph {
  subject: LearningSubject;
  nodes: CurriculumNodeWithProgress[];
  edges: CurriculumEdge[];
  /** Node ids in topological order. Empty when the graph has a cycle. */
  order: string[];
  /** Longest prerequisite chain length; 1 for a single node, 0 when empty. */
  depth: number;
  /**
   * Node ids the learner may start now, given prerequisite satisfaction.
   * Computed server-side so the client never re-derives the gating rules.
   */
  unlocked: string[];
  /** Node id -> the prerequisite node ids that are not yet satisfied. */
  blockedBy: Record<string, string[]>;
  /**
   * TRUE when the persisted graph contains a cycle that could not be ordered.
   *
   * Should be impossible — `validateCurriculum()` rejects cycles before a write,
   * and `saveCurriculum` only accepts validated drafts — but this is surfaced
   * rather than swallowed, because a cycle in the database would make the
   * roadmap render as an unreachable blank space with no explanation.
   */
  orderIsDegraded: boolean;
}

export interface SubjectSummary {
  subject: LearningSubject;
  nodeCount: number;
  masteredCount: number;
  inProgressCount: number;
  needsReviewCount: number;
  averageMastery: number;
}

// ============================================================
// Draft shapes — pre-persistence
//
// Validation runs *before* rows exist, so it must work on nodes keyed by
// `nodeKey` rather than by database id. These are the shapes the LLM produces
// and `validateCurriculum()` consumes; `./curriculum.ts` maps them to the
// persisted entities once validation passes.
// ============================================================

/** A node's stable intra-curriculum identifier. Not a database id. */
export type NodeKey = string;

export interface DraftCurriculumNode {
  nodeKey: NodeKey;
  ordinal: number;
  title: string;
  kind: NodeKind;
  objective: string;
  problem: string;
  concepts: string[];
  practice: string;
  pitfalls: string[];
  realWorld: string;
  resources: CurriculumResource[];
  sceneId: string | null;
}

export interface DraftCurriculumEdge {
  fromKey: NodeKey;
  toKey: NodeKey;
  reason: string;
}

export interface DraftCurriculum {
  nodes: DraftCurriculumNode[];
  edges: DraftCurriculumEdge[];
}

// ============================================================
// Zod schemas — used to validate LLM output at the boundary
//
// These mirror the JSON Schema ported from Study-Mate, but with English enums
// and Zod instead of draft-07 + jsonschema. Kept strict on the structural
// fields and permissive on prose, because LLM prose is the noisiest input.
// ============================================================

export const nodeStatusSchema = z.enum(NODE_STATUSES);
export const nodeKindSchema = z.enum(NODE_KINDS);
export const practiceTierSchema = z.enum(PRACTICE_TIERS);
export const practiceKindSchema = z.enum(PRACTICE_KINDS);
export const practiceVerdictSchema = z.enum(PRACTICE_VERDICTS);

/**
 * Study-Mate enforced `^[a-z0-9]+([.-][a-z0-9]+)*$` on node ids and
 * `^[a-z0-9]+(-[a-z0-9]+)*$` on subject slugs. Both are kept: the ids become
 * URL fragments and DOM node ids in the roadmap, so they must be safe to embed
 * without escaping.
 */
export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const NODE_KEY_PATTERN = /^[a-z0-9]+([.-][a-z0-9]+)*$/;

export const curriculumResourceSchema = z.object({
  title: z.string().min(1),
  url: z.string().min(1),
  type: z.enum(RESOURCE_TYPES),
});

/** LLM-facing curriculum node — no ids yet, those are assigned server-side. */
export const generatedNodeSchema = z.object({
  key: z.string().trim().toLowerCase().regex(NODE_KEY_PATTERN, 'key must be kebab/dotted lowercase ascii'),
  title: z.string().trim().min(2),
  kind: nodeKindSchema,
  objective: z.string().trim().min(4),
  problem: z.string().trim().default(''),
  concepts: z.array(z.string().trim().min(1)).max(12).default([]),
  practice: z.string().trim().default(''),
  pitfalls: z.array(z.string().trim().min(1)).max(8).default([]),
  realWorld: z.string().trim().default(''),
  resources: z.array(curriculumResourceSchema).max(10).default([]),
  sceneId: z.string().trim().optional(),
});

export const generatedEdgeSchema = z.object({
  from: z.string().trim().toLowerCase().regex(NODE_KEY_PATTERN),
  to: z.string().trim().toLowerCase().regex(NODE_KEY_PATTERN),
  reason: z.string().trim().min(8, 'a prerequisite edge must be justified in one sentence'),
});

export const generatedCurriculumSchema = z.object({
  nodes: z.array(generatedNodeSchema).min(2).max(60),
  edges: z.array(generatedEdgeSchema).max(200).default([]),
});

/** LLM-facing layered practice question bank for one node at one tier. */
export const generatedPracticeQuestionSchema = z.object({
  id: z.string().trim().min(1),
  type: z.enum(['single-choice', 'multiple-choice', 'short-answer']),
  question: z.string().trim().min(4),
  options: z.array(z.string().trim().min(1)).max(8).optional(),
  correctAnswer: z.union([z.string(), z.array(z.string())]),
  explanation: z.string().trim().default(''),
  points: z.number().int().min(1).max(20).default(1),
});

export const generatedPracticeBankSchema = z.object({
  tier: practiceTierSchema,
  kind: practiceKindSchema,
  questions: z.array(generatedPracticeQuestionSchema).min(1).max(12),
});

/** LLM-facing misconception extraction from a graded attempt. */
export const generatedMisconceptionSchema = z.object({
  topic: z.string().trim().min(2),
  question: z.string().trim().min(4),
  misunderstanding: z.string().trim().min(4),
  answerSummary: z.string().trim().default(''),
  followUp: z.string().trim().default(''),
  importance: z.enum(MISCONCEPTION_IMPORTANCE).default('medium'),
});

export const generatedMisconceptionsSchema = z.object({
  misconceptions: z.array(generatedMisconceptionSchema).max(8),
});

export type GeneratedCurriculum = z.infer<typeof generatedCurriculumSchema>;
export type GeneratedCurriculumNode = z.infer<typeof generatedNodeSchema>;
export type GeneratedCurriculumEdge = z.infer<typeof generatedEdgeSchema>;
export type GeneratedPracticeBank = z.infer<typeof generatedPracticeBankSchema>;
export type GeneratedPracticeQuestion = z.infer<typeof generatedPracticeQuestionSchema>;
export type GeneratedMisconceptions = z.infer<typeof generatedMisconceptionsSchema>;