'use client';

/**
 * Learning Path — evidence submission form (Phase 1)
 *
 * Study-Mate `evidence-check`, ported. Collects the learner's claim plus the
 * artifact they produced, and submits it for verification.
 *
 * Shown only once a node has an attempt at L3 or L4, because below that tier the
 * learner has not been asked to produce anything — accepting evidence there would
 * let a node be verified against work that was never requested.
 */

import { useState } from 'react';
import { practiceVerdictLabel } from '@/lib/learning-path/labels';
import { EVIDENCE_MIN_TIER, MIN_EVIDENCE_LENGTH, isEvidenceTier } from '@/lib/learning-path/evidence';
import { practiceTierLabel } from '@/lib/learning-path/labels';
import {
  PRACTICE_VERDICTS,
  type CurriculumNodeWithProgress,
  type PracticeTier,
  type PracticeVerdict,
} from '@/lib/learning-path/schema';
import type { GuidedLearningCopy } from '@/lib/learning-path/copy';
import type { UiLanguage } from '@/lib/i18n';
import styles from './learning-path.module.css';

interface EvidenceFormProps {
  subjectId: string;
  node: CurriculumNodeWithProgress | null;
  language: UiLanguage;
  copy: GuidedLearningCopy;
  onGraded: () => void;
  onCancel: () => void;
}

interface EvidenceResult {
  verdict: string;
  evidenceVerified: boolean;
  rationale: string;
  nextStep: string;
  degraded: boolean;
}

function narrowVerdict(value: string): PracticeVerdict {
  return (PRACTICE_VERDICTS as readonly string[]).includes(value)
    ? (value as PracticeVerdict)
    : 'partial_pass';
}

export function EvidenceForm({
  subjectId,
  node,
  language,
  copy,
  onGraded,
  onCancel,
}: EvidenceFormProps) {
  const [tier, setTier] = useState<PracticeTier>(EVIDENCE_MIN_TIER);
  const [claim, setClaim] = useState('');
  const [evidence, setEvidence] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<EvidenceResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!node) {
    return (
      <section className={styles.card}>
        <p className={styles.helperText}>{copy.loadError}</p>
        <button type="button" className={styles.quietAction} onClick={onCancel}>
          {copy.retry}
        </button>
      </section>
    );
  }

  const minimum = MIN_EVIDENCE_LENGTH[node.kind];
  const longEnough = evidence.trim().length >= minimum;

  const submit = async () => {
    setBusy(true);
    setError(null);

    try {
      const response = await fetch(
        `/api/learning-paths/${encodeURIComponent(subjectId)}/practice`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'evidence',
            nodeId: node.id,
            tier,
            kind: 'evidence_check',
            claim,
            evidence,
            uiLanguage: language,
          }),
        },
      );

      const payload = (await response.json().catch(() => ({}))) as EvidenceResult & {
        error?: string;
      };

      if (!response.ok) {
        setError(payload.error ?? copy.loadError);
        return;
      }

      setResult(payload);
    } catch {
      setError(copy.loadError);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={styles.card} aria-label={copy.evidenceTitle}>
      <p className={styles.kicker}>{copy.evidenceTitle}</p>
      <h3 className={styles.sectionTitle}>{node.title}</h3>
      <p className={styles.helperText}>{copy.evidenceBody}</p>

      {!isEvidenceTier(tier) ? (
        <p className={styles.notice} role="status">
          {copy.evidenceTooEarly}
        </p>
      ) : null}

      <label className={styles.field}>
        <span className={styles.fieldLabel}>{copy.evidenceTitle}</span>
        {/*
          The tier is the learner's choice, not the server's: L3 and L4 carry
          different mastery weight, and the learner is attesting to work done at
          a specific level. Offering only the minimum would silently under-record
          a L4 build as an L3 analysis.
        */}
        <select
          className={styles.shortInput}
          value={tier}
          disabled={Boolean(result)}
          onChange={(event) => setTier(event.target.value as PracticeTier)}
        >
          <option value={EVIDENCE_MIN_TIER}>{practiceTierLabel(language, 'L3')}</option>
          <option value="L4">{practiceTierLabel(language, 'L4')}</option>
        </select>
      </label>

      <label className={styles.field}>
        <span className={styles.fieldLabel}>
          {copy.evidenceClaimLabel}
        </span>
        <textarea
          className={styles.textarea}
          rows={3}
          value={claim}
          placeholder={copy.evidenceClaimPlaceholder}
          onChange={(event) => setClaim(event.target.value)}
          disabled={Boolean(result)}
        />
      </label>

      <label className={styles.field}>
        <span className={styles.fieldLabel}>
          {copy.evidenceBodyLabel}
          <span className={styles.helperText}>
            {' '}
            ({evidence.trim().length}/{minimum})
          </span>
        </span>
        <textarea
          className={styles.textarea}
          rows={8}
          value={evidence}
          placeholder={copy.evidenceBodyPlaceholder}
          onChange={(event) => setEvidence(event.target.value)}
          disabled={Boolean(result)}
        />
      </label>

      <div className={styles.nodeActions}>
        <button
          type="button"
          className={styles.primaryAction}
          onClick={() => void submit()}
          disabled={busy || Boolean(result) || claim.trim().length === 0 || !longEnough}
        >
          {busy ? copy.evidenceVerifying : copy.evidenceSubmit}
        </button>
        {result ? (
          <button type="button" className={styles.quietAction} onClick={onGraded}>
            {copy.roadmapLabel}
          </button>
        ) : (
          <button type="button" className={styles.quietAction} onClick={onCancel}>
            {copy.exitPractice}
          </button>
        )}
      </div>

      {error ? (
        <p className={styles.notice} role="alert">
          {error}
        </p>
      ) : null}

      {result ? (
        <div className={styles.resultBox} aria-live="polite">
          <p className={styles.kicker}>{copy.verdictLabel}</p>
          <p className={styles.resultVerdict} data-verdict={result.verdict}>
            {practiceVerdictLabel(language, narrowVerdict(result.verdict))}
            {result.evidenceVerified ? ` · ${copy.evidenceVerified}` : ''}
          </p>
          <p className={styles.ledgerLine}>
            <strong>{copy.evidenceNote}:</strong> {result.rationale}
          </p>
          <p className={styles.helperText}>
            <strong>{copy.nextStepLabel}:</strong> {result.nextStep}
          </p>
        </div>
      ) : null}
    </section>
  );
}