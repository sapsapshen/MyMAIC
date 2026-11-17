/**
 * Learning Path — status-tone class seam
 *
 * `labels.ts` maps the canonical `NodeStatus` enum to plain strings like
 * `lp-tone-learning`, and both consumers used to splice that string straight
 * into `className`. That cannot work: the rules live in a `*.module.css`, so
 * the build emits them hashed (`.learning-path_lp-tone-learning__FfR_6`) while
 * the DOM carried the raw name. No rule matched, and all six rungs of the
 * mastery ladder rendered in inherited ink — the colour coding was invisible,
 * and a painted-colour count could not see it because the ink it fell back to
 * was already in the page's palette.
 *
 * `labels.ts` stays a pure data module (no CSS import, no DOM concerns), and
 * this file is the single seam that binds its vocabulary to real class names.
 * Because the names come off the imported styles object, the hashed name and
 * the applied name are the same string by construction — the mismatch is now
 * unrepresentable rather than merely absent today.
 *
 * `:global()` is not an alternative: a rule with no local class fails the CSS
 * Modules purity check, and a tone has to apply to two different modules'
 * elements anyway.
 */

import styles from './learning-path.module.css';
import { NODE_STATUS_TONE } from '@/lib/learning-path/labels';
import type { NodeStatus } from '@/lib/learning-path/schema';

/** CSS-module class for each rung of the mastery ladder, keyed by enum. */
const TONE_CLASS: Record<NodeStatus, string> = {
  not_started: styles.lpToneTodo,
  learning: styles.lpToneLearning,
  initial_understanding: styles.lpToneUnderstanding,
  can_apply_independently: styles.lpToneDone,
  needs_review: styles.lpToneReview,
  project_verified: styles.lpToneVerified,
};

/**
 * The class to apply for a node's mastery rung. Returns an empty string for an
 * unknown status rather than a class that matches nothing — the badge then
 * inherits ink, which is the honest rendering of an unknown state.
 */
export function nodeStatusToneClass(status: NodeStatus): string {
  return TONE_CLASS[status] ?? '';
}

/**
 * Exported for the guard test: the vocabulary in `labels.ts` must stay in
 * step with the stylesheet. If someone adds an enum member and a class but
 * forgets the mapping, this reports it.
 */
export function assertTonesInSync(): string[] {
  const problems: string[] = [];
  const mapped = new Set(Object.values(TONE_CLASS));

  for (const [status, legacyName] of Object.entries(NODE_STATUS_TONE)) {
    if (!mapped.has(TONE_CLASS[status as NodeStatus])) {
      problems.push(`NodeStatus "${status}" has no tone class (labels.ts calls it "${legacyName}")`);
    }
  }

  for (const cls of mapped) {
    if (!cls) problems.push('a tone class resolved to an empty string — check the CSS module');
  }

  return problems;
}
