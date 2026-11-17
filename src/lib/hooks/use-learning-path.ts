'use client';

/**
 * Learning Path — client data hook (Phase 1)
 *
 * Study-Mate integration. Fetches the learner's subjects, the selected subject's
 * prerequisite graph, and the misconception ledger.
 *
 * Deliberately session-scoped: the learner id is never sent from the client. The
 * API derives it from the session cookie, so there is nothing for a caller to
 * spoof.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CurriculumGraph,
  LearningSubject,
  Misconception,
} from '@/lib/learning-path/schema';
import type { LedgerInsight } from '@/lib/learning-path/ledger';
import { deriveLedgerInsights, prioritizeMisconceptions } from '@/lib/learning-path/ledger';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';
import type { UiLanguage } from '@/lib/i18n';

// ============================================================
// Types
// ============================================================

export interface MisconceptionLedger {
  misconceptions: Misconception[];
  prioritized: Misconception[];
  insights: LedgerInsight[];
}

export type LearningPathState = 'idle' | 'loading' | 'ready' | 'error';

interface ApiEnvelope {
  requestId?: string;
  error?: string;
  code?: string;
  subjects?: LearningSubject[];
  graph?: CurriculumGraph;
  misconceptions?: Misconception[];
  prioritized?: Misconception[];
  insights?: LedgerInsight[];
}

export interface UseLearningPathResult {
  state: LearningPathState;
  error: string | null;
  subjects: LearningSubject[];
  activeSubjectId: string | null;
  graph: CurriculumGraph | null;
  ledger: MisconceptionLedger;
  refreshing: boolean;
  selectSubject: (subjectId: string | null) => void;
  refresh: () => void;
  resolveMisconception: (id: string, resolved?: boolean) => Promise<void>;
}

// ============================================================
// Hook
// ============================================================

export function useLearningPath(): UseLearningPathResult {
  // The page language lives in the browser, and course/node names are user
  // content the server now translates per language — so the language has to
  // travel with every read, and a language switch has to refetch.
  const { language } = useUiPreferences();
  const [state, setState] = useState<LearningPathState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [subjects, setSubjects] = useState<LearningSubject[]>([]);
  const [activeSubjectId, setActiveSubjectId] = useState<string | null>(null);
  const [graph, setGraph] = useState<CurriculumGraph | null>(null);
  const [ledger, setLedger] = useState<MisconceptionLedger>({
    misconceptions: [],
    prioritized: [],
    insights: [],
  });
  const [refreshing, setRefreshing] = useState(false);

  // Guards against a slow response for a previously selected subject landing
  // after the learner has already switched. Without this, switching subjects
  // quickly shows the previous subject's roadmap under the new subject's header.
  const requestSeq = useRef(0);

  const loadLedger = useCallback(async (subjectId: string | null, language: UiLanguage) => {
    const path = subjectId
      ? `/api/learning-paths/${encodeURIComponent(subjectId)}/misconceptions?language=${encodeURIComponent(language)}`
      : null;

    if (!path) {
      setLedger({ misconceptions: [], prioritized: [], insights: [] });
      return;
    }

    const response = await fetch(path, { cache: 'no-store' });
    const payload = (await response.json().catch(() => ({}))) as ApiEnvelope;

    const misconceptions = payload.misconceptions ?? [];
    setLedger({
      misconceptions,
      prioritized: payload.prioritized ?? prioritizeMisconceptions(misconceptions),
      insights: payload.insights ?? deriveLedgerInsights(misconceptions),
    });
  }, []);

  const loadSubjects = useCallback(async () => {
    const seq = ++requestSeq.current;
    setState((current) => (current === 'ready' ? current : 'loading'));
    setRefreshing(true);

    try {
      const response = await fetch(
        `/api/learning-paths?language=${encodeURIComponent(language)}`,
        { cache: 'no-store' },
      );
      const payload = (await response.json().catch(() => ({}))) as ApiEnvelope;

      if (seq !== requestSeq.current) return;

      const nextSubjects = payload.subjects ?? [];
      setSubjects(nextSubjects);

      if (nextSubjects.length === 0) {
        setActiveSubjectId(null);
        setGraph(null);
        setLedger({ misconceptions: [], prioritized: [], insights: [] });
        setState('ready');
        return;
      }

      // Keep the current selection if it survived the refresh, otherwise fall
      // back to the newest subject, which is what the learner most likely wants.
      setActiveSubjectId((currentId) =>
        currentId && nextSubjects.some((s) => s.id === currentId) ? currentId : nextSubjects[0].id,
      );
      setState('ready');
      setError(null);
    } catch (cause) {
      if (seq !== requestSeq.current) return;
      setError(cause instanceof Error ? cause.message : 'request_failed');
      setState('error');
    } finally {
      if (seq === requestSeq.current) setRefreshing(false);
    }
  }, [language]);

const loadGraph = useCallback(
    async (subjectId: string, language: UiLanguage) => {
      const seq = requestSeq.current;
      try {
        const response = await fetch(
          `/api/learning-paths/${encodeURIComponent(subjectId)}?language=${encodeURIComponent(language)}`,
          { cache: 'no-store' },
        );
        const payload = (await response.json().catch(() => ({}))) as ApiEnvelope;

        if (seq !== requestSeq.current) return;

        if (!payload.graph) {
          setGraph(null);
          setError(payload.error ?? 'subject_not_found');
          return;
        }

        setGraph(payload.graph);
        setError(null);
        await loadLedger(subjectId, language);
      } catch (cause) {
        if (seq !== requestSeq.current) return;
        setError(cause instanceof Error ? cause.message : 'request_failed');
        setGraph(null);
      }
    },
    [loadLedger],
  );

  // Load the subject list once on mount.
  useEffect(() => {
    void loadSubjects();
  }, [loadSubjects]);

  // Load the graph whenever the selection changes. `loadGraph` bumps nothing, so
  // its `seq` guard compares against the value captured at call time; switching
  // subjects mid-flight invalidates the older response.
  //
  // `language` IS a dependency: enums are still resolved client-side, but the
  // node titles and the subject name are user content translated server-side,
  // so switching language must refetch or the roadmap keeps the old language.
  useEffect(() => {
    if (!activeSubjectId) return;
    requestSeq.current += 1;
    void loadGraph(activeSubjectId, language);
  }, [activeSubjectId, loadGraph, language]);

  const selectSubject = useCallback((subjectId: string | null) => {
    setActiveSubjectId(subjectId);
    if (!subjectId) {
      setGraph(null);
      setLedger({ misconceptions: [], prioritized: [], insights: [] });
    }
  }, []);

  const refresh = useCallback(() => {
    requestSeq.current += 1;
    void loadSubjects();
  }, [loadSubjects]);

  const resolveMisconception = useCallback(
    async (id: string, resolved = true) => {
      if (!activeSubjectId) return;

      // Optimistic: the ledger is a checklist, and waiting a round trip to
      // strike a line through an entry feels broken.
      setLedger((current) => ({
        ...current,
        misconceptions: current.misconceptions.map((m) =>
          m.id === id ? { ...m, resolved, resolvedAt: resolved ? Date.now() : null } : m,
        ),
      }));

      try {
        const response = await fetch(
          `/api/learning-paths/${encodeURIComponent(activeSubjectId)}/misconceptions?language=${encodeURIComponent(language)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'resolve', id, resolved }),
          },
        );
        const payload = (await response.json().catch(() => ({}))) as ApiEnvelope;

        if (payload.misconceptions) {
          const misconceptions = payload.misconceptions;
          setLedger({
            misconceptions,
            prioritized: prioritizeMisconceptions(misconceptions),
            insights: payload.insights ?? deriveLedgerInsights(misconceptions),
          });
        }
      } catch {
        // Roll the optimistic update back by re-reading from the server.
        await loadLedger(activeSubjectId, language);
      }
    },
    [activeSubjectId, loadLedger, language],
  );

  return {
    state,
    error,
    subjects,
    activeSubjectId,
    graph,
    ledger,
    refreshing,
    selectSubject,
    refresh,
    resolveMisconception,
  };
}