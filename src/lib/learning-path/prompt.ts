/**
 * Learning Path — prompt context (Phase 4)
 *
 * Ported from Study-Mate's `.learning/MEMORY.md` (MIT, (c) Cattofu).
 *
 * Upstream, MEMORY.md was read by the agent at the top of every session and was
 * explicitly stated to take precedence over generic guidance: the learner's
 * established level, which teaching style works, and their recurring sticking
 * points were already known, so re-asking for them was a bug.
 *
 * That statement had no enforcement behind it — it was a convention in a prompt
 * file. Here it is a function that assembles the block, is injected where it
 * matters, and is testable.
 *
 * Three sources are merged, in decreasing precedence:
 *   1. teaching preferences   — structured, cross-subject, explicitly authoritative
 *   2. misconception ledger   — specific wrong ideas, with corrections
 *   3. curriculum position    — where the learner is, and what is next
 */

import { formatTeachingPrefs } from './mastery.ts';
import { formatLedgerForPrompt } from './ledger.ts';
import { nodeStatusLabel } from './labels.ts';
import type {
  CurriculumGraph,
  LearnerTeachingPrefs,
  Misconception,
  NodeStatus,
} from './schema.ts';
import type { UiLanguage } from '../i18n/index.ts';

export interface LearnerContextInput {
  prefs?: LearnerTeachingPrefs | null;
  misconceptions?: readonly Misconception[];
  graph?: CurriculumGraph | null;
  language: UiLanguage;
}

export interface LearnerContext {
  /** The full prompt block, or an empty string when nothing is known. */
  block: string;
  /** Which sources contributed. Useful for logging and for tests. */
  sources: Array<'prefs' | 'ledger' | 'position'>;
}

// ============================================================
// buildLearnerContext
// ============================================================

export function buildLearnerContext(input: LearnerContextInput): LearnerContext {
  const sections: string[] = [];
  const sources: LearnerContext['sources'] = [];

  const prefs = input.prefs ? formatTeachingPrefs(input.prefs) : '';
  if (prefs) {
    sections.push(prefs);
    sources.push('prefs');
  }

  const ledger = formatLedgerForPrompt(input.misconceptions ?? []);
  if (ledger) {
    sections.push(ledger);
    sources.push('ledger');
  }

  const position = formatPosition(input.graph, input.language);
  if (position) {
    sections.push(position);
    sources.push('position');
  }

  if (sections.length === 0) {
    return { block: '', sources };
  }

  return {
    block: [
      '## What is already established with this learner',
      'This was recorded from previous sessions. Treat it as fact:',
      '- Do not re-explain what is recorded as already understood.',
      '- Do not re-ask for information the learner has already given.',
      '- Where a recorded preference conflicts with your default approach, the',
      '  preference wins.',
      '',
      ...sections,
    ].join('\n'),
    sources,
  };
}

// ============================================================
// Curriculum position
// ============================================================

/**
 * Describe where the learner is in the curriculum.
 *
 * Three things, because those are the three questions a tutor prompt actually
 * needs answered:
 *   - what is in progress (so effort continues rather than restarting)
 *   - what is unlocked next (so the suggestion is actionable)
 *   - what is decaying (so it gets revisited)
 */
function formatPosition(graph: CurriculumGraph | null | undefined, language: UiLanguage): string {
  if (!graph || graph.nodes.length === 0) return '';

  const byStatus = new Map<NodeStatus, typeof graph.nodes>();
  for (const node of graph.nodes) {
    const list = byStatus.get(node.effectiveStatus) ?? [];
    list.push(node);
    byStatus.set(node.effectiveStatus, list);
  }

  const title = (status: NodeStatus, limit = 4) =>
    (byStatus.get(status) ?? []).slice(0, limit).map((n) => n.title);

  const lines: string[] = [
    `Subject: ${graph.subject.name}`,
  ];

  const inProgress = [...title('learning'), ...title('initial_understanding')];
  if (inProgress.length > 0) {
    lines.push(`Currently working on: ${inProgress.join('; ')}`);
  }

  const next = (byStatus.get('not_started') ?? []).filter((n) =>
    graph.unlocked.includes(n.id),
  );
  if (next.length > 0) {
    lines.push(`Available next: ${next.slice(0, 4).map((n) => n.title).join('; ')}`);
  }

  const mastered = [...title('can_apply_independently'), ...title('project_verified')];
  if (mastered.length > 0) {
    lines.push(`Already secure: ${mastered.join('; ')}`);
  }

  const review = byStatus.get('needs_review') ?? [];
  if (review.length > 0) {
    lines.push(`Needs revisiting: ${review.slice(0, 4).map((n) => n.title).join('; ')}`);
  }

  const locked = (byStatus.get('not_started') ?? []).filter(
    (n) => !graph.unlocked.includes(n.id),
  );
  if (locked.length > 0) {
    const reasons = locked.slice(0, 3).map((n) => {
      const blockers = graph.blockedBy[n.id] ?? [];
      const names = blockers
        .map((id) => graph.nodes.find((node) => node.id === id)?.title ?? id)
        .filter(Boolean);
      return names.length > 0 ? `${n.title} (needs ${names.join(', ')})` : n.title;
    });
    lines.push(`Not yet available: ${reasons.join('; ')}`);
  }

  const verified = byStatus.get('project_verified') ?? [];
  if (verified.length > 0) {
    lines.push(
      `Verified by the learner's own work: ${verified
        .map((n) => `${n.title} (${nodeStatusLabel(language, 'project_verified')})`)
        .join('; ')}`,
    );
  }

  // Below ~8 nodes there is enough signal to be worth the tokens; above that it
  // crowds out the actual question.
  if (graph.nodes.length > 8) {
    return [lines[0], `Progress: ${graph.nodes.length} knowledge points in this subject.`].join('\n');
  }

  return lines.join('\n');
}

// ============================================================
// Injection
// ============================================================

/**
 * Append learner context to a system prompt's parts array.
 *
 * Returns a new array with the block last, so it sits after the role and task
 * description — recency matters, and this is the part the model should weigh
 * most when deciding *how* to explain something.
 */
export function injectLearnerContext(parts: readonly string[], context: LearnerContext): string[] {
  const base = parts.filter(Boolean);
  return context.block ? [...base, context.block] : base;
}