/**
 * Learning Path — misconception ledger analytics (Phase 1)
 *
 * Ported from Study-Mate's `progress.yaml misconceptions[]`
 * (MIT, (c) Cattofu — https://github.com/Miaotofu01/Study-Mate).
 *
 * Upstream stored `weakConcepts` as a flat string list inside progress.yaml. Two
 * things were missing for a hosted product:
 *
 * 1. Nothing could be *resolved*, so a fixed misconception looked identical to a
 *    live one forever, and the list only ever grew.
 * 2. It was lossy. Knowing a learner struggles with "eigenvalues" is not enough
 *    to teach them differently — you need the specific wrong idea and the
 *    question that exposed it.
 *
 * The structured record and its `resolved` / `occurrence_count` state live in the
 * schema and the database. This module owns the *interpretation*: which entries
 * deserve attention now, and how to compact them back into prompt context.
 */

import type { Misconception, MisconceptionImportance } from './schema.ts';

/** Importance ranking, used for nudge ordering and prompt priority. */
export const IMPORTANCE_RANK: Record<MisconceptionImportance, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

// ============================================================
// Insights
// ============================================================

export type LedgerInsightKind = 'repeat_offender' | 'stale' | 'blocking_next' | 'clean';

export interface LedgerInsight {
  kind: LedgerInsightKind;
  message: string;
  misconceptionIds: string[];
}

/** How many observations before we conclude the teaching approach is failing. */
export const REPEAT_OFFENDER_THRESHOLD = 3;

/** Days without a re-observation before an entry is considered stale. */
export const STALE_AFTER_DAYS = 14;

const DAY_MS = 86_400_000;

/**
 * Derive actionable nudges from the ledger.
 *
 * Pure, so the same logic serves both the guided-learning sidebar and the
 * dashboard without either having to own the rules.
 */
export function deriveLedgerInsights(
  misconceptions: readonly Misconception[],
  options: { now?: number; nextNodeTitles?: readonly string[] } = {},
): LedgerInsight[] {
  const now = options.now ?? Date.now();
  const open = misconceptions.filter((m) => !m.resolved);
  const insights: LedgerInsight[] = [];

  if (open.length === 0) {
    return [
      {
        kind: 'clean',
        message: 'No open misconceptions recorded.',
        misconceptionIds: [],
      },
    ];
  }

  const repeat = open.filter((m) => m.occurrenceCount >= REPEAT_OFFENDER_THRESHOLD);
  if (repeat.length > 0) {
    insights.push({
      kind: 'repeat_offender',
      message:
        `${repeat.length} misconception${repeat.length === 1 ? ' has' : 's have'} recurred ` +
        `${REPEAT_OFFENDER_THRESHOLD} or more times. Re-explaining the same way is not ` +
        'working — change the route in.',
      misconceptionIds: repeat.map((m) => m.id),
    });
  }

  const stale = open.filter((m) => now - m.lastSeenAt > STALE_AFTER_DAYS * DAY_MS);
  if (stale.length > 0) {
    insights.push({
      kind: 'stale',
      message:
        `${stale.length} misconception${stale.length === 1 ? '' : 's'} untouched for over ` +
        `${STALE_AFTER_DAYS} days.`,
      misconceptionIds: stale.map((m) => m.id),
    });
  }

  const nextTitles = options.nextNodeTitles;
  if (nextTitles && nextTitles.length > 0) {
    const blocked = open.filter((m) => topicsOverlap(m.topic, nextTitles));
    if (blocked.length > 0) {
      insights.push({
        kind: 'blocking_next',
        message: 'An open misconception overlaps a node you can attempt next.',
        misconceptionIds: blocked.map((m) => m.id),
      });
    }
  }

  return insights;
}

/**
 * Substring overlap in either direction.
 *
 * Loose on purpose: topic strings are LLM-written free text, so they will not
 * match exactly. A false positive costs an unnecessary nudge; a false negative
 * loses the warning entirely, so the bias is toward over-reporting.
 */
export function topicsOverlap(topic: string, others: readonly string[]): boolean {
  const needle = topic.trim().toLowerCase();
  if (needle.length === 0) return false;
  return others.some((other) => {
    const haystack = other.trim().toLowerCase();
    if (haystack.length === 0) return false;
    return haystack.includes(needle) || needle.includes(haystack);
  });
}

// ============================================================
// Prompt rendering
// ============================================================

/**
 * Compact ledger rendering for prompt context.
 *
 * Truncated hard on purpose: this text is prepended to tutor prompts, and an
 * unbounded ledger would crowd out the actual question.
 */
export function formatLedgerForPrompt(
  misconceptions: readonly Misconception[],
  limit = 5,
): string {
  const open = misconceptions
    .filter((m) => !m.resolved)
    .sort((a, b) => IMPORTANCE_RANK[a.importance] - IMPORTANCE_RANK[b.importance]);

  if (open.length === 0) return '';

  const lines = open.slice(0, limit).map(
    (m) => `- ${m.topic}: ${m.misunderstanding} (fix: ${m.answerSummary || m.followUp || 'revisit'})`,
  );

  return [
    'Known misconceptions for this learner. Do not re-explain these as if new,',
    'and address them directly when the topic comes up.',
    ...lines,
  ].join('\n');
}

/** Entries a learner should be nudged about, most urgent first. */
export function prioritizeMisconceptions(
  misconceptions: readonly Misconception[],
  limit = 5,
): Misconception[] {
  return misconceptions
    .filter((m) => !m.resolved)
    .sort((a, b) => {
      const byImportance = IMPORTANCE_RANK[a.importance] - IMPORTANCE_RANK[b.importance];
      if (byImportance !== 0) return byImportance;
      if (b.occurrenceCount !== a.occurrenceCount) return b.occurrenceCount - a.occurrenceCount;
      return b.lastSeenAt - a.lastSeenAt;
    })
    .slice(0, limit);
}