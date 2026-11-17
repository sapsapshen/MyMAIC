'use client';

/**
 * Learning Path — guided learning workspace (Phase 1)
 *
 * Study-Mate integration. Replaces the stub that used to sit behind the
 * `guided-learning` workspace view in `/mentor` (which offered four buttons and no
 * path to act on them).
 *
 * Renders three things Study-Mate's subject page had:
 *   1. the prerequisite roadmap, colour-coded by the 6-level mastery status
 *   2. per-node layered practice at the tier the learner has actually earned
 *   3. the misconception ledger, with the reason each entry exists
 *
 * Study-Mate's static HTML templates were not ported: this reuses MyMAIC's
 * existing design system and the canonical English enums, translated through
 * `labels.ts`.
 */

import { useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  nodeKindLabel,
  nodeStatusLabel,
  practiceTierLabel,
} from '@/lib/learning-path/labels';
import { nodeStatusToneClass } from './tones';
import { guidedLearningCopy } from '@/lib/learning-path/copy';
import { isTierUnlocked, maxTierForKind, nextTierFor } from '@/lib/learning-path/mastery';
import type {
  CurriculumNodeWithProgress,
  NodeStatus,
  PracticeKind,
  PracticeTier,
} from '@/lib/learning-path/schema';
import { useLearningPath } from '@/lib/hooks/use-learning-path';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';
import {
  PracticeSession,
  type GradedSession,
  type PracticeSessionState,
} from './practice-session';
import { EvidenceForm } from './evidence-form';
import styles from './learning-path.module.css';

const MASTERY_PERCENT = 100;

// ============================================================
// Component
// ============================================================

export function GuidedLearningPanel() {
  const { language } = useUiPreferences();
  const copy = guidedLearningCopy(language);

  const {
    state,
    subjects,
    activeSubjectId,
    graph,
    ledger,
    refresh,
    selectSubject,
    resolveMisconception,
  } = useLearningPath();

  const [session, setSession] = useState<PracticeSessionState | null>(null);
  const [graded, setGraded] = useState<GradedSession | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [pendingNodeId, setPendingNodeId] = useState<string | null>(null);
  const [busyNodeId, setBusyNodeId] = useState<string | null>(null);
  const [showEvidenceFor, setShowEvidenceFor] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const orderedNodes = useMemo(() => {
    if (!graph) return [];
    const byId = new Map(graph.nodes.map((n) => [n.id, n]));
    return graph.order.flatMap((id) => {
      const node = byId.get(id);
      return node ? [node] : [];
    });
  }, [graph]);

  const blockedNames = useMemo(() => {
    if (!graph) return new Map<string, string[]>();
    const titleById = new Map(graph.nodes.map((n) => [n.id, n.title]));
    const map = new Map<string, string[]>();
    for (const [nodeId, blockers] of Object.entries(graph.blockedBy)) {
      map.set(nodeId, blockers.map((b) => titleById.get(b) ?? b));
    }
    return map;
  }, [graph]);

  const titleById = useMemo(() => {
    return new Map((graph?.nodes ?? []).map((n) => [n.id, n.title]));
  }, [graph]);

  const prerequisitesOf = useCallback(
    (nodeId: string): string[] => {
      if (!graph) return [];
      return graph.edges
        .filter((edge) => edge.toNodeId === nodeId)
        .map((edge) => titleById.get(edge.fromNodeId) ?? '')
        .filter(Boolean);
    },
    [graph, titleById],
  );

  // ============================================================
  // Practice lifecycle
  // ============================================================

  const startPractice = useCallback(
    async (node: CurriculumNodeWithProgress) => {
      if (!activeSubjectId) return;
      setBusyNodeId(node.id);
      setNotice(null);
      setGraded(null);

      try {
        const response = await fetch(
          `/api/learning-paths/${encodeURIComponent(activeSubjectId)}/practice`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'start',
              nodeId: node.id,
              uiLanguage: language,
            }),
          },
        );

        const payload = (await response.json().catch(() => ({}))) as {
          node?: { id: string; nodeKey: string; title: string; kind: CurriculumNodeWithProgress['kind'] };
          tier?: PracticeTier;
          kind?: PracticeKind;
          bank?: { questions: PracticeSessionState['questions']; degraded: boolean };
          error?: string;
          code?: string;
        };

        if (!response.ok || !payload.bank) {
          setNotice(payload.error ?? copy.loadError);
          return;
        }

        setSession({
          nodeId: payload.node?.id ?? node.id,
          nodeKey: payload.node?.nodeKey ?? node.nodeKey,
          nodeTitle: payload.node?.title ?? node.title,
          nodeKind: payload.node?.kind ?? node.kind,
          tier: payload.tier ?? 'L1',
          kind: payload.kind ?? 'concept',
          questions: payload.bank.questions,
          degraded: payload.bank.degraded,
        });
        setPendingNodeId(node.id);
      } catch {
        setNotice(copy.loadError);
      } finally {
        setBusyNodeId(null);
      }
    },
    [activeSubjectId, copy, language],
  );

  const submitPractice = useCallback(
    async (answers: Array<{ questionId: string; answer: string | string[] }>) => {
      if (!activeSubjectId || !session) return;
      setSubmitting(true);

      try {
        const response = await fetch(
          `/api/learning-paths/${encodeURIComponent(activeSubjectId)}/practice`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'submit',
              nodeId: session.nodeId,
              tier: session.tier,
              kind: session.kind,
              questions: session.questions,
              answers,
              uiLanguage: language,
            }),
          },
        );

        const payload = (await response.json().catch(() => ({}))) as GradedSession & {
          error?: string;
        };

        if (!response.ok) {
          setNotice(payload.error ?? copy.loadError);
          return;
        }

        setGraded(payload);
        // Re-read the graph so the node's status and the ledger reflect the
        // attempt. Refreshing only after grading (rather than optimistically)
        // keeps the roadmap honest.
        refresh();
      } catch {
        setNotice(copy.loadError);
      } finally {
        setSubmitting(false);
      }
    },
    [activeSubjectId, copy, language, refresh, session],
  );

  const exitPractice = useCallback(() => {
    setSession(null);
    setGraded(null);
    setPendingNodeId(null);
  }, []);

  const onEvidenceGraded = useCallback(() => {
    setShowEvidenceFor(null);
    refresh();
  }, [refresh]);

  // ============================================================
  // Render
  // ============================================================

  if (state === 'loading' || state === 'idle') {
    return (
      <section className={styles.card} aria-busy="true">
        <p className={styles.helperText}>{copy.loading}</p>
      </section>
    );
  }

  if (state === 'error') {
    return (
      <section className={styles.card}>
        <p className={styles.notice} role="alert">
          {copy.loadError}
        </p>
        <button type="button" className={styles.primaryAction} onClick={refresh}>
          {copy.retry}
        </button>
      </section>
    );
  }

  if (subjects.length === 0) {
    return (
      <section className={styles.card}>
        <h3 className={styles.sectionTitle}>{copy.emptyTitle}</h3>
        <p className={styles.helperText}>{copy.emptyBody}</p>
        <Link href="/practice" className={styles.primaryAction}>
          {copy.emptyAction}
        </Link>
      </section>
    );
  }

  return (
    <div className={styles.stack}>
      <section className={styles.card}>
        <header className={styles.cardHeader}>
          <div>
            <p className={styles.kicker}>{copy.panelTitle}</p>
            <h3 className={styles.sectionTitle}>{graph?.subject.name ?? copy.panelTitle}</h3>
          </div>
          {subjects.length > 1 ? (
            <label className={styles.subjectPicker}>
              <span className={styles.helperText}>{copy.subjectLabel}</span>
              <select
                value={activeSubjectId ?? ''}
                onChange={(event) => {
                  selectSubject(event.target.value || null);
                  setSession(null);
                  setGraded(null);
                }}
              >
                {subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </header>

        <p className={styles.helperText}>{copy.panelBody}</p>

        {graph ? (
          <dl className={styles.metaList}>
            <div>
              <dt>{copy.roadmapLabel}</dt>
              <dd>{orderedNodes.length}</dd>
            </div>
            <div>
              <dt>{copy.depthLabel}</dt>
              <dd>{copy.depthValue(orderedNodes.length, graph.depth)}</dd>
            </div>
            <div>
              <dt>{copy.completedCount}</dt>
              <dd>
                {graph.nodes.filter((n) => n.effectiveStatus === 'project_verified').length}
              </dd>
            </div>
          </dl>
        ) : null}

        {graph?.subject.degraded ? (
          <p className={styles.notice} role="status">
            <strong>{copy.degradedBadge}.</strong> {copy.degradedBody}
          </p>
        ) : null}

        {graph?.orderIsDegraded ? (
          <p className={styles.notice} role="alert">
            {copy.orderDegraded}
          </p>
        ) : null}

        {notice ? (
          <p className={styles.notice} role="alert">
            {notice}
          </p>
        ) : null}
      </section>

      {session ? (
        <PracticeSession
          session={session}
          language={language}
          copy={copy}
          submitting={submitting}
          onSubmit={submitPractice}
          onExit={exitPractice}
          graded={graded}
        />
      ) : null}

      {graph && !session ? (
        <section className={styles.card}>
          <p className={styles.kicker}>{copy.roadmapLabel}</p>
          <ol className={styles.roadmap}>
            {orderedNodes.map((node, index) => (
              <RoadmapNode
                key={node.id}
                node={node}
                index={index}
                language={language}
                copy={copy}
                unlocked={graph.unlocked.includes(node.id)}
                blockedNames={blockedNames.get(node.id) ?? []}
                prerequisites={prerequisitesOf(node.id)}
                busy={busyNodeId === node.id}
                evidenceOpen={showEvidenceFor === node.id}
                onPractise={() => void startPractice(node)}
                onToggleEvidence={() =>
                  setShowEvidenceFor((current) => (current === node.id ? null : node.id))
                }
              />
            ))}
          </ol>
        </section>
      ) : null}

      <section className={styles.card}>
        <p className={styles.kicker}>{copy.ledgerLabel}</p>
        {ledger.insights.length > 0 ? (
          <ul className={styles.insightList}>
            {ledger.insights.map((insight) => (
              <li key={`${insight.kind}-${insight.misconceptionIds.join(',')}`} className={styles.insight}>
                {insight.message}
              </li>
            ))}
          </ul>
        ) : null}

        {ledger.misconceptions.length === 0 ? (
          <p className={styles.helperText}>{copy.ledgerEmpty}</p>
        ) : (
          <ul className={styles.ledgerList}>
            {ledger.misconceptions.map((entry) => (
              <li key={entry.id} className={`${styles.ledgerItem} ${entry.resolved ? styles.ledgerItemResolved : ''}`}>
                <div className={styles.ledgerHeader}>
                  <strong>{entry.topic}</strong>
                  <span className={styles.badge}>
                    {entry.occurrenceCount} {copy.occurrenceLabel}
                  </span>
                  <button
                    type="button"
                    className={styles.quietAction}
                    onClick={() => void resolveMisconception(entry.id, !entry.resolved)}
                  >
                    {entry.resolved ? copy.reopenAction : copy.resolveAction}
                  </button>
                </div>
                <p className={styles.ledgerLine}>{entry.misunderstanding}</p>
                {entry.answerSummary ? (
                  <p className={styles.helperText}>
                    <strong>{copy.answerLabel}:</strong> {entry.answerSummary}
                  </p>
                ) : null}
                {entry.followUp ? (
                  <p className={styles.helperText}>
                    <strong>{copy.followUpLabel}:</strong> {entry.followUp}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      {showEvidenceFor && graph ? (
        <EvidenceForm
          subjectId={graph.subject.id}
          node={graph.nodes.find((n) => n.id === showEvidenceFor) ?? null}
          language={language}
          copy={copy}
          onGraded={onEvidenceGraded}
          onCancel={() => setShowEvidenceFor(null)}
        />
      ) : null}

      {pendingNodeId && !session ? (
        <p className={styles.helperText} aria-live="polite">
          {copy.openPractice}
        </p>
      ) : null}
    </div>
  );
}

// ============================================================
// Roadmap node
// ============================================================

interface RoadmapNodeProps {
  node: CurriculumNodeWithProgress;
  index: number;
  language: ReturnType<typeof useUiPreferences>['language'];
  copy: ReturnType<typeof guidedLearningCopy>;
  unlocked: boolean;
  blockedNames: string[];
  prerequisites: string[];
  busy: boolean;
  evidenceOpen: boolean;
  onPractise: () => void;
  onToggleEvidence: () => void;
}

function RoadmapNode({
  node,
  index,
  language,
  copy,
  unlocked,
  blockedNames,
  prerequisites,
  busy,
  evidenceOpen,
  onPractise,
  onToggleEvidence,
}: RoadmapNodeProps) {
  // The tier the learner may attempt right now. Computed from the node kind's
  // ceiling, so a concept node never offers L4.
  const nextTier: PracticeTier | null = nextTierFor(node.kind, null);
  const ceiling = maxTierForKind(node.kind);
  const tierGate = nextTier ? isTierUnlocked(node.kind, nextTier, null) : null;
  const canPractise = unlocked && tierGate?.allowed === true;

  const percent = Math.round(node.effectiveMastery * MASTERY_PERCENT);

  return (
    <li className={styles.node} data-status={node.effectiveStatus}>
      <div className={styles.nodeHeader}>
        <span className={styles.nodeIndex}>{index + 1}</span>
        <div className={styles.nodeTitleGroup}>
          <h4 className={styles.nodeTitle}>{node.title}</h4>
          <p className={styles.nodeMeta}>
            <span className={`${styles.statusBadge} ${nodeStatusToneClass(node.effectiveStatus)}`}>
              {nodeStatusLabel(language, node.effectiveStatus)}
            </span>
            <span className={styles.nodeKind}>{nodeKindLabel(language, node.kind)}</span>
            {unlocked ? <span className={styles.badge}>{copy.unlockedBadge}</span> : null}
          </p>
        </div>
      </div>

      {node.objective ? (
        <p className={styles.nodeObjective}>
          <strong>{copy.objectiveLabel}:</strong> {node.objective}
        </p>
      ) : null}

      {prerequisites.length > 0 ? (
        <p className={styles.helperText}>
          <strong>{copy.prerequisites}:</strong> {prerequisites.join(', ')}
        </p>
      ) : null}

      {!unlocked && blockedNames.length > 0 ? (
        <p className={styles.helperText}>
          <strong>{copy.blockedBy}:</strong> {blockedNames.join(', ')}
        </p>
      ) : null}

      <div className={styles.masteryRow}>
        <span className={styles.helperText}>{copy.masteryLabel}</span>
        <div
          className={styles.masteryTrack}
          role="progressbar"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`${copy.masteryLabel} ${percent}%`}
        >
          <div className={styles.masteryFill} style={{ width: `${percent}%` }} />
        </div>
        <span className={styles.masteryValue}>{percent}%</span>
      </div>

      <div className={styles.nodeActions}>
        <span className={styles.helperText}>
          {nextTier ? (
            <>
              {copy.nextTierLabel}: {practiceTierLabel(language, nextTier)}
            </>
          ) : (
            copy.tierCeilingNote
          )}
        </span>
        <button
          type="button"
          className={styles.primaryAction}
          onClick={onPractise}
          disabled={!canPractise || busy}
        >
          {busy ? copy.starting : copy.startPractice}
        </button>
        {nextTier ? (
          <button
            type="button"
            className={evidenceOpen ? styles.primaryAction : styles.quietAction}
            onClick={onToggleEvidence}
          >
            {copy.evidenceTitle}
          </button>
        ) : null}
      </div>

      {evidenceOpen ? (
        <p className={styles.helperText}>{copy.evidenceBody}</p>
      ) : null}

      {!canPractise && !unlocked ? <p className={styles.helperText}>{copy.tierLockedNote}</p> : null}
      {!canPractise && unlocked && nextTier && ceiling === nextTier && !tierGate?.allowed ? (
        <p className={styles.helperText}>{copy.tierCeilingNote}</p>
      ) : null}
    </li>
  );
}

export type { NodeStatus };