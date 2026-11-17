/**
 * Learning Path — classroom bootstrap (Phase 0)
 *
 * Derives a validated prerequisite DAG from content MyMAIC already has: an
 * existing `ClassroomPayload` scene sequence stored in `classrooms.payload`.
 *
 * ---------------------------------------------------------------------------
 * Why this exists
 * ---------------------------------------------------------------------------
 * The agreed integration order is *student-first*, but the student learning loop
 * needs a curriculum to walk. The LLM curriculum designer is a teacher-side
 * feature and lands later (Phase 2). Rather than make the student loop depend on
 * it, we bootstrap deterministically from generated scenes.
 *
 * This is not a stopgap — a classroom scene sequence genuinely *is* a
 * prerequisite ordering, because scenes are generated in teaching order. So the
 * cold-start curriculum is honest, not a placeholder. The LLM designer later
 * upgrades it (source flips `classroom_bootstrap` -> `llm_generated`).
 *
 * Being deterministic matters for two reasons beyond avoiding a model call:
 * it is fully unit-testable, and re-running it on the same classroom produces
 * the same curriculum (idempotent backfills do not churn rows).
 */

import type { ClassroomPayload, GeneratedScene } from '@/lib/types';
import {
  type DraftCurriculum,
  type DraftCurriculumEdge,
  type DraftCurriculumNode,
  type NodeKind,
  type ResourceType,
} from './schema.ts';

// ============================================================
// Slug + text helpers
// ============================================================

/**
 * Slugify a scene title into a node key matching `NODE_KEY_PATTERN`.
 *
 * MyMAIC is trilingual, so this must survive CJK titles: Chinese scene titles
 * contain no ASCII word characters at all, and a naive `[a-z0-9]` strip would
 * collapse the whole title to an empty key. When there is no ASCII content left
 * we fall back to the scene's own id, which is always present and unique.
 */
export function slugifyNodeKey(raw: string, fallback: string): string {
  const ascii = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');

  if (ascii.length > 0) return ascii.slice(0, 80);

  const digits = fallback.replace(/[^0-9]/g, '');
  return digits.length > 0 ? `scene-${digits}` : `scene-${stableHash(raw)}`;
}

export function slugifySubjectSlug(raw: string, fallback: string): string {
  const ascii = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');

  if (ascii.length > 0) return ascii.slice(0, 80);

  const digits = fallback.replace(/[^0-9]/g, '');
  return digits.length > 0 ? `subject-${digits}` : `subject-${stableHash(raw)}`;
}

/** FNV-1a, used only for collision-resistant fallback slugs. */
export function stableHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36);
}

// ============================================================
// Concept extraction
// ============================================================

/**
 * Words that carry no pedagogical signal. Deliberately small — over-filtering
 * hurts here, because a missed concept term just means one fewer inferred
 * prerequisite edge, while an included stopword creates a spurious one.
 */
const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'how', 'why',
  'what', 'when', 'which', 'your', 'you', 'are', 'was', 'were', 'has', 'have',
  'can', 'will', 'not', 'but', 'its', 'their', 'these', 'those', 'using',
  'use', 'used', 'via', 'per', 'our', 'its', 'about', 'over', 'under',
  '一个', '一种', '这个', '那个', '我们', '他们', '可以', '通过', '进行',
  '什么', '如何', '为什么', '以及', '并且', '但是', '如果', '因为', '所以',
]);

const CJK_RUN = /[\u3400-\u9fff\uf900-\ufaff]+/g;

/**
 * Extract candidate concept terms from free text.
 *
 * Handles both scripts deliberately:
 * - Latin/digit runs are split on non-word characters and filtered by length
 *   and stopword membership. Single characters and bare numbers are dropped.
 * - CJK runs have no word delimiters, so we take fixed 2-4 character windows,
 *   which is a crude but stable approximation and far better than dropping the
 *   entire CJK title.
 *
 * The result feeds *inferred* prerequisite edges only. A wrong term costs a
 * redundant edge; it never blocks the learner, because edges are advisory and
 * the degradation path exists.
 */
export function extractConcepts(text: string, limit = 5): string[] {
  const found: string[] = [];
  const seen = new Set<string>();
  const push = (term: string) => {
    const normalized = term.trim();
    if (normalized.length === 0) return;
    const key = normalized.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    found.push(normalized);
  };

  const cjkMatches = text.match(CJK_RUN);
  if (cjkMatches) {
    for (const run of cjkMatches) {
      for (let i = 0; i + 2 <= run.length && found.length < limit; i += 1) {
        const window = run.slice(i, Math.min(i + 3, run.length));
        if (window.length < 2) break;
        if (STOPWORDS.has(window)) continue;
        push(window);
      }
    }
  }

  const latin = text.replace(CJK_RUN, ' ');
  for (const token of latin.split(/[^A-Za-z0-9+#.-]+/)) {
    if (found.length >= limit) break;
    const cleaned = token.replace(/^[.-]+|[.-]+$/g, '');
    if (cleaned.length < 3) continue;
    if (STOPWORDS.has(cleaned.toLowerCase())) continue;
    if (/^\d+$/.test(cleaned)) continue;
    push(cleaned);
  }

  return found.slice(0, limit);
}

/** Case-insensitive containment test used for co-reference detection. */
function mentions(haystack: string, term: string): boolean {
  if (term.length === 0) return false;
  return haystack.toLowerCase().includes(term.toLowerCase());
}

/**
 * Whether two extracted terms denote the same concept.
 *
 * Exact equality alone is too strict and silently loses real prerequisites:
 * scene 1 yields "eigenvalues" (from a title) while scene 3 yields "eigenvalue"
 * (from a sentence), and those are the same concept. So a containment match is
 * accepted — but only for terms long enough that containment is meaningful.
 *
 * The length floor is what keeps this safe. "vector" and "matrix" never match,
 * and a 3-letter Latin term would not be allowed to match by containment at all.
 * CJK terms are typically 2-3 characters, so they require exact equality; that is
 * why the document-frequency filter matters more for Chinese.
 */
function sameConcept(a: string, b: string): boolean {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  if (x === y) return true;
  if (Math.min(x.length, y.length) < 4) return false;
  return x.includes(y) || y.includes(x);
}

/**
 * How many nodes list `term` among their concepts.
 *
 * A term carried by a single node is not shared vocabulary, so it cannot
 * justify a cross-scene prerequisite. Counted with `sameConcept` so that
 * "eigenvalues" and "eigenvalue" are recognised as one term.
 */
function documentFrequency(nodes: readonly DraftCurriculumNode[], term: string): number {
  return nodes.reduce(
    (count, node) => (node.concepts.some((c) => sameConcept(c, term)) ? count + 1 : count),
    0,
  );
}

// ============================================================
// Node kind inference
// ============================================================

const LAB_HINTS = [
  'lab', 'project', 'build', 'implement', 'implement', 'hands-on', 'exercise',
  '实验', '项目', '实践', '动手', '实战', '构建', '实现',
];

const PRACTICE_HINTS = [
  'practice', 'apply', 'example', 'scenario', 'case', 'explore', 'try',
  '练习', '应用', '案例', '举例', '场景', '尝试', '演练', '实战',
];

/**
 * Infer a node kind from scene content.
 *
 * Order is significant: `lab` wins over `practice`, and `practice` wins over
 * `concept`, because a scene that mentions building something is a lab even if
 * it also asks the learner to try an example.
 */
export function inferNodeKind(scene: GeneratedScene): NodeKind {
  const haystack = [scene.title, scene.summary, ...(scene.beats ?? [])].join(' ').toLowerCase();

  if (LAB_HINTS.some((hint) => haystack.includes(hint))) return 'lab';
  if (PRACTICE_HINTS.some((hint) => haystack.includes(hint))) return 'practice';

  // An `explore` visual pack means scenario-driven teaching, which is applied
  // work rather than exposition.
  if (scene.visual?.mode === 'explore') return 'practice';

  return 'concept';
}

/**
 * Choose the practice kinds this node should carry.
 *
 * A lab node must have a practice step — `validateCurriculum()` rejects a
 * `lab_without_practice` issue, so we synthesize the step from the scene beats
 * rather than leaving it empty and failing validation on our own bootstrap path.
 */
function derivePractice(scene: GeneratedScene, kind: NodeKind): string {
  if (kind === 'concept') return '';
  const beats = (scene.beats ?? []).filter((b) => b.trim().length > 0);
  if (beats.length > 0) {
    return `Work through: ${beats.slice(0, 3).join(' / ')}`;
  }
  return `Apply "${scene.title}" to a problem of your own and record what you ran.`;
}

function deriveObjective(scene: GeneratedScene): string {
  const summary = scene.summary?.trim();
  if (summary && summary.length > 0) return summary;
  const firstBeat = (scene.beats ?? []).find((b) => b.trim().length > 0);
  if (firstBeat) return firstBeat.trim();
  return `Understand ${scene.title}.`;
}

function truncate(text: string, max = 280): string {
  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1).trimEnd()}…`;
}

/** Map a research source into a curriculum resource where the kind matches. */
function toResource(
  source: { title: string; url: string; kind: 'web' | 'video' },
): { title: string; url: string; type: ResourceType } | null {
  const type: ResourceType = source.kind === 'video' ? 'video' : 'article';
  if (!source.title?.trim() || !source.url?.trim()) return null;
  return { title: source.title.trim(), url: source.url.trim(), type };
}

// ============================================================
// curriculumFromClassroom
// ============================================================

export interface BootstrapResult {
  curriculum: DraftCurriculum;
  /** Node keys in topological order. */
  order: string[];
  depth: number;
  /** TRUE when the classroom had too little structure to build a real graph. */
  degraded: boolean;
  /** Human-readable notes explaining any degradation. Empty on the happy path. */
  notes: string[];
}

/**
 * Build a prerequisite DAG from a generated classroom.
 *
 * Two edge sources, in priority order:
 *
 * 1. **Sequential** — every scene is a prerequisite of the next one. This is
 *    sound because classroom scenes are generated in teaching order, and it
 *    guarantees the graph is connected (no orphans).
 * 2. **Co-reference** — when scene N's text mentions a concept term introduced
 *    by scene M (M < N, M more than one step back), add a second edge M -> N.
 *    This is where the real pedagogical structure comes from: it encodes "you
 *    need the idea from three scenes ago", which a chain cannot express.
 *
 * Never throws. A classroom with zero or one scene yields `degraded: true` with
 * an explanatory note, and the caller records that on the subject.
 */
export function curriculumFromClassroom(payload: ClassroomPayload): BootstrapResult {
  const scenes = Array.isArray(payload.scenes) ? payload.scenes : [];
  const notes: string[] = [];

  if (scenes.length === 0) {
    return {
      curriculum: { nodes: [], edges: [] },
      order: [],
      depth: 0,
      degraded: true,
      notes: ['The classroom has no scenes, so no curriculum could be derived.'],
    };
  }

  const resources = (payload.sources ?? [])
    .map(toResource)
    .filter((r): r is { title: string; url: string; type: ResourceType } => r !== null)
    .slice(0, 5);

  const nodes: DraftCurriculumNode[] = scenes.map((scene, index) => {
    const kind = inferNodeKind(scene);
    const concepts = extractConcepts([scene.title, scene.summary].filter(Boolean).join(' '));

    return {
      nodeKey: slugifyNodeKey(scene.title || scene.id, scene.id),
      ordinal: index,
      title: scene.title?.trim() || `Scene ${index + 1}`,
      kind,
      objective: truncate(deriveObjective(scene)),
      problem:
        kind !== 'concept' && scene.visual?.exploreQuestions?.length
          ? truncate(scene.visual.exploreQuestions[0])
          : '',
      concepts,
      practice: derivePractice(scene, kind),
      pitfalls: [],
      realWorld: '',
      resources,
      sceneId: scene.id ?? null,
    };
  });

  // Disambiguate keys that collided after slugification (e.g. two CJK titles
  // both falling back to the same digit-only slug).
  const usedKeys = new Set<string>();
  for (const node of nodes) {
    if (!usedKeys.has(node.nodeKey)) {
      usedKeys.add(node.nodeKey);
      continue;
    }
    let suffix = 2;
    while (usedKeys.has(`${node.nodeKey}-${suffix}`)) suffix += 1;
    node.nodeKey = `${node.nodeKey}-${suffix}`;
    usedKeys.add(node.nodeKey);
  }

  const edges: DraftCurriculumEdge[] = [];
  const edgePairs = new Set<string>();
  const addEdge = (fromKey: string, toKey: string, reason: string) => {
    if (fromKey === toKey) return;
    const pair = `${fromKey}->${toKey}`;
    if (edgePairs.has(pair)) return;
    edgePairs.add(pair);
    edges.push({ fromKey, toKey, reason });
  };

  // (1) Sequential backbone — guarantees connectivity.
  for (let i = 0; i < nodes.length - 1; i += 1) {
    addEdge(
      nodes[i].nodeKey,
      nodes[i + 1].nodeKey,
      `"${truncate(nodes[i].title, 60)}" is taught before "${truncate(nodes[i + 1].title, 60)}" in this classroom sequence.`,
    );
  }

  if (nodes.length === 1) {
    return {
      curriculum: { nodes, edges },
      order: [nodes[0].nodeKey],
      depth: 1,
      degraded: true,
      notes: [
        'The classroom has a single scene, so the curriculum is one node with no prerequisites.',
      ],
    };
  }

  // (2) Co-reference edges — the pedagogical structure a chain cannot express.
  //
  // Only terms that appear in TWO OR MORE scenes are eligible. A term unique to
  // one scene is either a fragment of that scene's own title or a passing word,
  // and a prerequisite justified by one is not a real prerequisite — it is noise.
  // This matters most for Chinese, where concept extraction works on fixed-width
  // character windows and therefore yields fragments such as "文本任" from
  // "文本任务" unless they are filtered by real reuse.
  let coReferenceCount = 0;
  for (let i = 0; i < nodes.length; i += 1) {
    const sceneText = [scenes[i]?.summary, scenes[i]?.title, ...(scenes[i]?.beats ?? [])]
      .filter(Boolean)
      .join(' ');
    if (!sceneText) continue;

    for (const term of nodes[i].concepts) {
      if (documentFrequency(nodes, term) < 2) continue;

      for (let j = 0; j < i - 1; j += 1) {
        if (!mentions(sceneText, term)) continue;
        if (nodes[j].concepts.some((c) => sameConcept(c, term))) {
          addEdge(
            nodes[j].nodeKey,
            nodes[i].nodeKey,
            `"${truncate(nodes[i].title, 60)}" relies on "${term}", introduced earlier in "${truncate(nodes[j].title, 60)}".`,
          );
          coReferenceCount += 1;
        }
      }
    }
  }

  if (coReferenceCount === 0) {
    notes.push(
      'No shared concept terms were detected between scenes, so the prerequisite graph is a linear sequence derived from classroom order.',
    );
  }

  const order = nodes.map((n) => n.nodeKey);

  return {
    curriculum: { nodes, edges },
    order,
    depth: longestChain(nodes, edges),
    degraded: false,
    notes,
  };
}

/**
 * Longest prerequisite chain length, computed independently of `validate.ts`
 * so the bootstrap does not create an import cycle with its own validator.
 *
 * Walks `nodes` in reverse ordinal order, because a node's depth depends on the
 * nodes that depend on it — which always come later.
 */
function longestChain(
  nodes: readonly DraftCurriculumNode[],
  edges: readonly DraftCurriculumEdge[],
): number {
  const sorted = [...nodes].sort((a, b) => a.ordinal - b.ordinal);
  const byKey = new Map(sorted.map((n) => [n.nodeKey, 1]));

  const adjacency = new Map<string, string[]>();
  for (const node of sorted) adjacency.set(node.nodeKey, []);
  for (const edge of edges) adjacency.get(edge.fromKey)?.push(edge.toKey);

  let longest = 0;
  for (let i = sorted.length - 1; i >= 0; i -= 1) {
    const key = sorted[i].nodeKey;
    let best = 0;
    for (const next of adjacency.get(key) ?? []) {
      best = Math.max(best, byKey.get(next) ?? 1);
    }
    byKey.set(key, best + 1);
    longest = Math.max(longest, best + 1);
  }
  return longest;
}

// ============================================================
// Subject derivation
// ============================================================

export interface SubjectDraft {
  slug: string;
  name: string;
  goal: string;
  sourceClassroomId: string;
}

/**
 * Derive the subject record from a classroom.
 *
 * `goal` follows Study-Mate's MISSION.md intent — it states *why* the subject
 * exists and what mastery looks like, which is what an LLM needs as context
 * when later upgrading the curriculum.
 */
export function subjectFromClassroom(payload: ClassroomPayload): SubjectDraft {
  const name = payload.subject?.trim() || payload.title?.trim() || 'Untitled subject';
  return {
    slug: slugifySubjectSlug(name, payload.id),
    name,
    goal: `Master the concepts taught in the classroom "${payload.title?.trim() || name}", and be able to apply each of them independently.`,
    sourceClassroomId: payload.id,
  };
}