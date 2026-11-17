/**
 * Learning Path — evidence thresholds (Phase 1)
 *
 * Ported from Study-Mate's `evidence-check` protocol (MIT, (c) Cattofu).
 *
 * The upstream rule that gives evidence checking teeth: nothing counts as
 * mastered on the strength of an assertion alone. That is a prompt-level rule
 * with no teeth of its own, so this module adds the mechanical part — a minimum
 * amount of evidence per node kind, and a minimum tier before evidence is
 * accepted at all.
 */

import { PRACTICE_TIERS, type NodeKind, type PracticeTier } from './schema.ts';

/**
 * Minimum evidence length per node kind.
 *
 * Not arbitrary. An "evidence" field containing three characters is not evidence,
 * and grading it anyway produces a verified badge with nothing behind it. The
 * thresholds are low enough that a legitimate short transcript still passes, and
 * they rise with the kind because the work rises: a concept node is demonstrated
 * in a sentence, a lab node in a build log.
 */
export const MIN_EVIDENCE_LENGTH: Record<NodeKind, number> = {
  concept: 40,
  practice: 120,
  lab: 200,
};

/**
 * Tiers at which evidence may be submitted.
 *
 * L1 and L2 never ask the learner to produce anything, so there is nothing to
 * submit evidence *for*. Accepting evidence there would let a learner verify a
 * node they were never asked to build.
 */
export const EVIDENCE_MIN_TIER: PracticeTier = 'L3';

export function isEvidenceTier(tier: PracticeTier): boolean {
  return PRACTICE_TIERS.indexOf(tier) >= PRACTICE_TIERS.indexOf(EVIDENCE_MIN_TIER);
}

/** Tiers whose pass can carry a verified-evidence flag. */
export function tierCarriesEvidence(tier: PracticeTier): boolean {
  return tier === 'L3' || tier === 'L4';
}

export interface EvidenceLengthVerdict {
  ok: boolean;
  code?: 'EVIDENCE_REQUIRED' | 'EVIDENCE_TOO_SHORT';
  message?: string;
}

/**
 * Check an evidence submission before spending a model call on it.
 *
 * Returns a typed verdict rather than throwing, so the caller decides whether a
 * rejection is a 422 or a softer nudge.
 */
export function checkEvidenceLength(
  kind: NodeKind,
  evidence: string | null | undefined,
): EvidenceLengthVerdict {
  const text = (evidence ?? '').trim();

  if (text.length === 0) {
    return {
      ok: false,
      code: 'EVIDENCE_REQUIRED',
      message: 'Evidence is required to verify a claim.',
    };
  }

  const minimum = MIN_EVIDENCE_LENGTH[kind];
  if (text.length < minimum) {
    return {
      ok: false,
      code: 'EVIDENCE_TOO_SHORT',
      message:
        `A ${kind} node needs at least ${minimum} characters of evidence; ` +
        `you submitted ${text.length}. Paste the actual output, not a description of it.`,
    };
  }

  return { ok: true };
}