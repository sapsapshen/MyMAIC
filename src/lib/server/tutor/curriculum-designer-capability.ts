/**
 * Curriculum Designer — Study-Mate `curriculum-designer` skill, ported (Phase 2)
 *
 * Upstream (MIT, (c) Cattofu) this was a role prompt read by a sub-agent inside
 * DeepSeek Harness, which produced `curriculum.yaml`: a knowledge-point DAG where
 * every prerequisite edge carries a one-sentence `reason`.
 *
 * Ported, it is a Tool plus a Capability, and the interesting engineering is not
 * the prompt — it is what happens when the model returns something invalid.
 *
 * Validation strategy, in order:
 *   1. Zod-parse the response (structure, enum membership, list caps).
 *   2. `validateCurriculum()` the parsed draft (DAG, orphans, edge reasons).
 *   3. On failure, retry **once** with the concrete validation issues attached.
 *      The issues carry `repair` hints written for exactly this purpose.
 *   4. On a second failure, `degradeToLinearChain()` and mark the subject
 *      `degraded`, so the learner gets a working sequential path plus an honest
 *      badge rather than an error page or a silently broken graph.
 *
 * Steps 3 and 4 are the reason this is worth porting carefully: an LLM asked to
 * emit a dependency DAG will occasionally invent a cycle, and the product has to
 * behave sensibly when it does.
 */

import { callDeepSeekJson } from '@/lib/server/deepseek-client';
import {
  degradeToLinearChain,
  validateCurriculum,
  verifyTierReachability,
  type ValidationIssue,
} from '@/lib/learning-path/validate';
import {
  generatedCurriculumSchema,
  type DraftCurriculum,
  type DraftCurriculumEdge,
  type DraftCurriculumNode,
  type GeneratedCurriculum,
  type LearnerTeachingPrefs,
  type NodeKind,
  type ResourceType,
} from '@/lib/learning-path/schema';
import { formatTeachingPrefs } from '@/lib/learning-path/mastery';
import type { ClassroomPayload } from '@/lib/types';
import type { UiLanguage } from '@/lib/i18n';

export interface CurriculumDesignRequest {
  learnerId: string;
  subjectName: string;
  goal: string;
  uiLanguage: UiLanguage;
  /** Existing classroom content to anchor the curriculum on, when available. */
  classroom?: ClassroomPayload | null;
  prefs?: LearnerTeachingPrefs | null;
  /** Explicit node count from the caller. Clamped to the schema's range. */
  nodeCount?: number;
}

export interface CurriculumDesignResult {
  curriculum: DraftCurriculum;
  order: string[];
  depth: number;
  /** How many model attempts were needed: 1 = clean, 2 = needed a repair pass. */
  attempts: number;
  degraded: boolean;
  /** Present when degraded or when validation issues were repaired. */
  notes: string[];
  /** Populated when the model returned nodes whose tiers cannot be reached. */
  unreachableTiers: Array<{ nodeKey: string; tier: string; reason: string }>;
}

export class CurriculumDesignError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'CurriculumDesignError';
    this.code = code;
  }
}

const MIN_NODES = 3;
const MAX_NODES = 14;

// ============================================================
// designCurriculum
// ============================================================

export async function designCurriculum(
  request: CurriculumDesignRequest,
): Promise<CurriculumDesignResult> {
  const targetNodes = clamp(request.nodeCount ?? defaultNodeCount(request), MIN_NODES, MAX_NODES);
  const notes: string[] = [];

  // ---- Attempt 1 -------------------------------------------------------
  const first = await generateDraft(request, targetNodes, null);
  if (!first) {
    // The model produced nothing usable. A sequential path from classroom order
    // is still a real curriculum, so fall through to that rather than erroring.
    const bootstrap = classroomFallback(request, targetNodes);
    return {
      curriculum: bootstrap.curriculum,
      order: bootstrap.order,
      depth: bootstrap.depth,
      attempts: 1,
      degraded: true,
      notes: [
        'The curriculum assistant was unavailable, so the path was derived from classroom order instead.',
      ],
      unreachableTiers: [],
    };
  }

  const parsed = generatedCurriculumSchema.safeParse(first);
  if (!parsed.success) {
    // The response did not match the contract at all, so there is no draft to
    // degrade — retry once with the Zod issues, then fall back entirely.
    notes.push('The first response did not match the curriculum contract.');

    const retry = await generateDraft(request, targetNodes, parsed.error.issues.map(toValidationIssue));
    if (retry) {
      const reparsed = generatedCurriculumSchema.safeParse(retry);
      if (reparsed.success) {
        const draft = toDraft(reparsed.data, targetNodes);
        const validation = validateCurriculum(draft.nodes, draft.edges);
        if (validation.ok) {
          notes.push('The curriculum contract violation was corrected on a second pass.');
          return {
            curriculum: draft,
            order: validation.order,
            depth: validation.depth,
            attempts: 2,
            degraded: false,
            notes,
            unreachableTiers: verifyTierReachability(draft.nodes),
          };
        }
        return degrade(request, draft, validation.issues, notes, 2);
      }
    }

    const fallback = classroomFallback(request, targetNodes);
    return {
      curriculum: fallback.curriculum,
      order: fallback.order,
      depth: fallback.depth,
      attempts: 2,
      degraded: true,
      notes: [
        ...notes,
        'The curriculum assistant did not return a usable curriculum, so the path was derived from classroom order.',
      ],
      unreachableTiers: [],
    };
  }

  const draft = toDraft(parsed.data, targetNodes);
  const validation = validateCurriculum(draft.nodes, draft.edges);

  if (validation.ok) {
    return {
      curriculum: draft,
      order: validation.order,
      depth: validation.depth,
      attempts: 1,
      degraded: false,
      notes,
      unreachableTiers: verifyTierReachability(draft.nodes),
    };
  }

  // ---- Attempt 2: repair with the issues attached ----------------------
  const repaired = await generateDraft(request, targetNodes, validation.issues);
  if (!repaired) {
    return degrade(request, draft, validation.issues, notes, 1);
  }

  const reparsed = generatedCurriculumSchema.safeParse(repaired);
  if (!reparsed.success) {
    return degrade(request, draft, validation.issues, notes, 2);
  }

  const repairedDraft = toDraft(reparsed.data, targetNodes);
  const repairedValidation = validateCurriculum(repairedDraft.nodes, repairedDraft.edges);

  if (repairedValidation.ok) {
    notes.push(
      `The first curriculum was rejected (${summarizeIssues(validation.issues)}) and repaired on a second pass.`,
    );
    return {
      curriculum: repairedDraft,
      order: repairedValidation.order,
      depth: repairedValidation.depth,
      attempts: 2,
      degraded: false,
      notes,
      unreachableTiers: verifyTierReachability(repairedDraft.nodes),
    };
  }

  return degrade(request, repairedDraft, repairedValidation.issues, notes, 2);
}

// ============================================================
// Degradation
// ============================================================

function degrade(
  request: CurriculumDesignRequest,
  draft: DraftCurriculum,
  issues: ValidationIssue[],
  notes: string[],
  attempts: number,
): CurriculumDesignResult {
  const linear = degradeToLinearChain(draft.nodes, summarizeIssues(issues));

  notes.push(
    `The generated curriculum could not be validated (${summarizeIssues(issues)}). ` +
      'It was reduced to a simple teaching order so the path still works.',
  );

  return {
    curriculum: { nodes: linear.nodes, edges: linear.edges },
    order: linear.order,
    depth: linear.depth,
    attempts,
    degraded: true,
    notes,
    unreachableTiers: [],
  };
}

/**
 * Build a curriculum from classroom order when the model is unavailable.
 *
 * Reuses the same deterministic bootstrap the student loop relies on, so the
 * degraded path and the cold-start path produce identical structure. One code
 * path for "we had to guess" is easier to reason about than two.
 */
function classroomFallback(
  request: CurriculumDesignRequest,
  targetNodes: number,
): { curriculum: DraftCurriculum; order: string[]; depth: number } {
  if (!request.classroom || request.classroom.scenes.length === 0) {
    // No classroom and no model: synthesise a minimal but valid path so the
    // subject is still usable. Three nodes is the smallest acyclic curriculum.
    const nodes: DraftCurriculumNode[] = Array.from({ length: Math.max(MIN_NODES, targetNodes) }, (_, i) => ({
      nodeKey: `topic-${i + 1}`,
      ordinal: i,
      title: `${request.subjectName} — part ${i + 1}`,
      kind: 'concept',
      objective: `Understand a core idea of ${request.subjectName}.`,
      problem: '',
      concepts: [],
      practice: '',
      pitfalls: [],
      realWorld: '',
      resources: [],
      sceneId: null,
    }));
    const edges: DraftCurriculumEdge[] = nodes.slice(0, -1).map((node, i) => ({
      fromKey: node.nodeKey,
      toKey: nodes[i + 1].nodeKey,
      reason: `"${node.title}" is covered before "${nodes[i + 1].title}" in this teaching order.`,
    }));
    return { curriculum: { nodes, edges }, order: nodes.map((n) => n.nodeKey), depth: nodes.length };
  }

  const scenes = request.classroom.scenes.slice(0, targetNodes);
  const nodes: DraftCurriculumNode[] = scenes.map((scene, index) => ({
    nodeKey: `scene-${index + 1}`,
    ordinal: index,
    title: scene.title || `Part ${index + 1}`,
    kind: 'concept',
    objective: scene.summary || `Understand ${scene.title}.`,
    problem: '',
    concepts: [],
    practice: '',
    pitfalls: [],
    realWorld: '',
    resources: [],
    sceneId: scene.id ?? null,
  }));
  const edges: DraftCurriculumEdge[] = nodes.slice(0, -1).map((node, i) => ({
    fromKey: node.nodeKey,
    toKey: nodes[i + 1].nodeKey,
    reason: `"${node.title}" is taught before "${nodes[i + 1].title}" in this classroom.`,
  }));

  return { curriculum: { nodes, edges }, order: nodes.map((n) => n.nodeKey), depth: nodes.length };
}

// ============================================================
// Model calls
// ============================================================

/**
 * One model attempt. Returns null when the provider is unavailable, which the
 * caller treats as "fall back", never as "throw".
 */
async function generateDraft(
  request: CurriculumDesignRequest,
  targetNodes: number,
  issues: ValidationIssue[] | null,
): Promise<unknown | null> {
  try {
    return await callDeepSeekJson<GeneratedCurriculum>(
      [
        { role: 'system', content: buildSystemPrompt(request.uiLanguage) },
        { role: 'user', content: buildUserPrompt(request, targetNodes, issues) },
      ],
      { temperature: issues ? 0.3 : 0.5, maxTokens: 3000 },
    );
  } catch {
    return null;
  }
}

function buildSystemPrompt(uiLanguage: UiLanguage): string {
  return [
    'You design a prerequisite curriculum for a subject, as a directed acyclic graph of knowledge points.',
    '',
    'The single most important rule: **every prerequisite edge must be justified in one sentence.**',
    'An edge whose `reason` you cannot state is not a prerequisite — remove it. A learner who',
    'cannot see why B needs A will not follow the ordering.',
    '',
    'Other rules:',
    '- The graph must be acyclic. A node may not depend, directly or transitively, on itself.',
    '- Every node must connect to at least one other node. No isolated islands.',
    '- Nodes must be in genuine teaching order: foundations before what builds on them.',
    '- `kind` is one of:',
    '    concept  — something to understand',
    '    practice — something to apply immediately',
    '    lab      — something to build or run, producing checkable evidence',
    '- A `lab` node MUST have a non-empty `practice` describing what to run or build.',
    '- `key` must be lowercase kebab-case ASCII; it becomes a URL fragment.',
    '- Start from what the learner already knows. Do not assume prerequisites they have not met.',
    '- Set `mastery`-free fields only; mastery is tracked separately.',
    `- Write all prose in ${uiLanguage}. Return strict JSON only.`,
    '',
    'Return strict JSON:',
    '{ "nodes": [ { "key", "title", "kind", "objective", "problem", "concepts",',
    '                "practice", "pitfalls", "realWorld", "resources" } ],',
    '  "edges": [ { "from", "to", "reason" } ] }',
    '`resources` items are { "title", "url", "type" } where type is one of',
    'official_doc, book, article, video. Omit resources you are not confident exist.',
  ].join('\n');
}

function buildUserPrompt(
  request: CurriculumDesignRequest,
  targetNodes: number,
  issues: ValidationIssue[] | null,
): string {
  const sections: string[] = [
    `Subject: ${request.subjectName}`,
    request.goal ? `Learner's goal: ${request.goal}` : '',
    `Design about ${targetNodes} knowledge points.`,
  ];

  if (request.classroom && request.classroom.scenes.length > 0) {
    const scenes = request.classroom.scenes
      .slice(0, targetNodes)
      .map((scene, i) => `${i + 1}. ${scene.title}${scene.summary ? ` — ${scene.summary}` : ''}`)
      .join('\n');
    sections.push(
      `An existing classroom already covers this material. Anchor the curriculum on it rather\n` +
        `than inventing different content:\n${scenes}`,
    );
  }

  if (issues && issues.length > 0) {
    sections.push(
      'Your previous curriculum was rejected by the validator. Fix exactly these problems:',
      ...issues.slice(0, 8).map((issue) => `- ${issue.message}${issue.repair ? ` ${issue.repair}` : ''}`),
      'Return the complete corrected curriculum, not a patch.',
    );
  }

  const prefs = formatTeachingPrefs(request.prefs ?? null);
  if (prefs) sections.push(prefs);

  return sections.filter(Boolean).join('\n\n');
}

// ============================================================
// Mapping
// ============================================================

/**
 * Convert the model's keyed output into the internal draft shape.
 *
 * Ordinals come from the model's own order, which is the teaching order. That is
 * what makes `degradeToLinearChain` a sensible fallback: it sorts by ordinal, so
 * if the DAG is wrong the sequence the model intended is what survives.
 */
function toDraft(generated: GeneratedCurriculum, targetNodes: number): DraftCurriculum {
  const nodes: DraftCurriculumNode[] = generated.nodes.slice(0, targetNodes).map((node, index) => ({
    nodeKey: node.key,
    ordinal: index,
    title: node.title,
    kind: node.kind as NodeKind,
    objective: node.objective,
    problem: node.problem ?? '',
    concepts: node.concepts ?? [],
    practice: node.practice ?? '',
    pitfalls: node.pitfalls ?? [],
    realWorld: node.realWorld ?? '',
    resources: (node.resources ?? []).map((r) => ({
      title: r.title,
      url: r.url,
      type: r.type as ResourceType,
    })),
    sceneId: node.sceneId ?? null,
  }));

  const edges: DraftCurriculumEdge[] = (generated.edges ?? []).map((edge) => ({
    fromKey: edge.from,
    toKey: edge.to,
    reason: edge.reason,
  }));

  return { nodes, edges };
}

function toValidationIssue(issue: { path?: unknown[]; message: string }): ValidationIssue {
  const path = Array.isArray(issue.path) ? issue.path.join('.') : '';
  return {
    code: 'missing_required_field',
    message: path ? `${path}: ${issue.message}` : issue.message,
  };
}

function summarizeIssues(issues: readonly ValidationIssue[]): string {
  const counts = new Map<string, number>();
  for (const issue of issues) {
    counts.set(issue.code, (counts.get(issue.code) ?? 0) + 1);
  }
  return [...counts.entries()].map(([code, count]) => `${code}×${count}`).join(', ');
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

/**
 * Node count heuristic.
 *
 * Anchors to the classroom when there is one, so a 3-scene classroom does not
 * get a 12-node curriculum bolted on top of it. Without a classroom, aims for a
 * handful of nodes — enough to be a path, few enough to stay teachable.
 */
function defaultNodeCount(request: CurriculumDesignRequest): number {
  const sceneCount = request.classroom?.scenes.length ?? 0;
  if (sceneCount > 0) return sceneCount;
  return 6;
}