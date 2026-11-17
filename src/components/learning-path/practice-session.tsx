'use client';

/**
 * Learning Path — practice session runner (Phase 1)
 *
 * Renders one layered-practice bank and submits the learner's answers.
 *
 * ---------------------------------------------------------------------------
 * Why this is not `QuizScene`
 * ---------------------------------------------------------------------------
 * `QuizScene` grades answers itself, with stricter rules than ours: exact string
 * equality for single-choice, and case-sensitive comparison for short answer.
 * Reusing it would mean the interface showed "incorrect" while the server — the
 * only thing that can move a mastery value — recorded a pass. Two graders
 * disagreeing about the same answer is not a cosmetic bug; it teaches the learner
 * that the feedback is unreliable.
 *
 * So this component grades with `gradeQuestion`, the same function the server
 * uses, and reuses the `quiz-*` class names so it looks native without a
 * stylesheet fork.
 */

import { useMemo, useState } from 'react';
import { gradeBank, type GradableQuestion } from '@/lib/learning-path/grading';
import { gradeQuestion } from '@/lib/learning-path/grading';
import {
  nodeKindLabel,
  practiceKindLabel,
  practiceTierLabel,
  practiceVerdictLabel,
} from '@/lib/learning-path/labels';
import type { GuidedLearningCopy } from '@/lib/learning-path/copy';
import type { PracticeKind, PracticeTier, PracticeVerdict } from '@/lib/learning-path/schema';
import type { UiLanguage } from '@/lib/i18n';
import styles from './learning-path.module.css';

// ============================================================
// Types
// ============================================================

export interface BankQuestion {
  id: string;
  type: 'single-choice' | 'multiple-choice' | 'short-answer';
  question: string;
  options?: string[];
  correctAnswer: string | string[];
  explanation: string;
  points: number;
}

export interface PracticeSessionState {
  nodeId: string;
  nodeKey: string;
  nodeTitle: string;
  nodeKind: 'concept' | 'practice' | 'lab';
  tier: PracticeTier;
  kind: PracticeKind;
  questions: BankQuestion[];
  degraded: boolean;
}

export interface GradedSession {
  verdict: PracticeVerdict;
  masteryDelta: number;
  note: string;
  nextStep: string;
  progress: {
    status: string;
    mastery: number;
    lastPracticedAt: number | null;
  };
  results: Array<{
    questionId: string;
    correct: boolean;
    verdict: PracticeVerdict;
    explanation: string;
    answer: string;
  }>;
  misconceptions: Array<{
    id: string;
    topic: string;
    misunderstanding: string;
    answerSummary: string;
    importance: string;
    occurrenceCount: number;
    resolved: boolean;
  }>;
  extractionDegraded: boolean;
}

interface PracticeSessionProps {
  session: PracticeSessionState;
  language: UiLanguage;
  copy: GuidedLearningCopy;
  submitting: boolean;
  onSubmit: (answers: Array<{ questionId: string; answer: string | string[] }>) => void;
  onExit: () => void;
  graded: GradedSession | null;
}

// ============================================================
// Component
// ============================================================

export function PracticeSession({
  session,
  language,
  copy,
  submitting,
  onSubmit,
  onExit,
  graded,
}: PracticeSessionProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string | string[]>>({});

  // Graded locally with the *same* function the server uses, so the per-question
  // verdict shown here cannot disagree with the recorded one.
  const localResults = useMemo(() => {
    if (!graded) return null;
    const gradable: GradableQuestion[] = session.questions.map((q) => ({
      id: q.id,
      type: q.type,
      question: q.question,
      correctAnswer: q.correctAnswer,
      explanation: q.explanation,
      points: q.points,
    }));
    return gradeBank(gradable, Object.entries(answers).map(([questionId, answer]) => ({ questionId, answer })));
  }, [graded, session.questions, answers]);

  const current = session.questions[currentIndex];
  const answeredCount = Object.keys(answers).length;
  const allAnswered = answeredCount >= session.questions.length;

  if (!current) {
    return (
      <section className={styles.card} aria-live="polite">
        <p className={styles.helperText}>{copy.emptyBody}</p>
        <button type="button" className={styles.primaryAction} onClick={onExit}>
          {copy.exitPractice}
        </button>
      </section>
    );
  }

  const answer = answers[current.id];

  return (
    <section className={styles.card} aria-label={copy.panelTitle}>
      <header className={styles.sessionHeader}>
        <div>
          <p className={styles.kicker}>{session.nodeTitle}</p>
          <h4 className={styles.sessionTitle}>
            {practiceTierLabel(language, session.tier)} · {practiceKindLabel(language, session.kind)} ·{' '}
            {nodeKindLabel(language, session.nodeKind)}
          </h4>
        </div>
        <button type="button" className={styles.quietAction} onClick={onExit}>
          {copy.exitPractice}
        </button>
      </header>

      {session.degraded ? (
        <p className={styles.notice} role="status">
          {copy.fallbackNotice}
        </p>
      ) : null}

      <ol className={styles.questionList} start={currentIndex + 1}>
        {session.questions.map((question, index) => {
          const result = localResults?.find((r) => r.questionId === question.id);
          return (
            <li
              key={question.id}
              className={styles.questionItem}
              aria-current={index === currentIndex ? 'step' : undefined}
            >
              <button
                type="button"
                className={`${styles.questionJump}${
                  index === currentIndex ? ` ${styles.questionJumpActive}` : ''
                }${
                  result
                    ? result.isCorrect
                      ? ` ${styles.questionJumpCorrect}`
                      : ` ${styles.questionJumpWrong}`
                    : answers[question.id] !== undefined
                      ? ` ${styles.questionJumpAnswered}`
                      : ''
                }`}
                onClick={() => setCurrentIndex(index)}
                aria-label={`${copy.questionProgress} ${index + 1}`}
              >
                {index + 1}
              </button>
            </li>
          );
        })}
      </ol>

      <div className={styles.questionBody}>
        <p className={styles.questionText}>{current.question}</p>

        {current.type === 'short-answer' ? (
          /*
            The free-text answer had no accessible name: the question text sat
            in a sibling <p>, so a screen reader announced a bare text field with
            no indication of what to type. `questionProgress` is already the
            localized "Question" string used by the jump buttons above.
          */
          <input
            type="text"
            className={styles.shortInput}
            aria-label={`${copy.questionProgress} ${currentIndex + 1}`}
            value={typeof answer === 'string' ? answer : ''}
            onChange={(event) =>
              setAnswers((prev) => ({ ...prev, [current.id]: event.target.value }))
            }
            readOnly={Boolean(graded)}
          />
        ) : (
          <ul className={styles.optionList}>
            {(current.options ?? []).map((option) => {
              const selected = Array.isArray(answer)
                ? answer.includes(option)
                : answer === option;

              return (
                <li key={option}>
                  <label className={styles.optionRow}>
                    <input
                      type={current.type === 'multiple-choice' ? 'checkbox' : 'radio'}
                      name={`q-${current.id}`}
                      value={option}
                      checked={selected}
                      disabled={Boolean(graded)}
                      onChange={(event) => {
                        setAnswers((prev) => {
                          if (current.type === 'multiple-choice') {
                            const existing = Array.isArray(prev[current.id])
                              ? (prev[current.id] as string[])
                              : [];
                            return {
                              ...prev,
                              [current.id]: event.target.checked
                                ? [...existing, option]
                                : existing.filter((v) => v !== option),
                            };
                          }
                          return { ...prev, [current.id]: option };
                        });
                      }}
                    />
                    <span>{option}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}

        {graded ? (
          <div
            className={`${styles.feedbackBox} ${
              localResults?.find((r) => r.questionId === current.id)?.isCorrect
                ? styles.feedbackCorrect
                : styles.feedbackWrong
            }`}
          >
            <strong>
              {localResults?.find((r) => r.questionId === current.id)?.isCorrect
                ? practiceVerdictLabel(language, 'pass')
                : practiceVerdictLabel(language, 'partial_pass')}
            </strong>
            {current.explanation ? <p>{current.explanation}</p> : null}
          </div>
        ) : null}
      </div>

      <footer className={styles.sessionFooter}>
        <div className={styles.pagerRow}>
          {/*
            Bare arrow glyphs: a screen reader announced "left arrow" with no
            destination, so the label states which question the control lands
            on. Disabled ends keep the same name so the reason for the disabled
            state is the visible position, not a silently absent control.
          */}
          <button
            type="button"
            className={styles.quietAction}
            aria-label={`${copy.questionProgress} ${currentIndex}`}
            onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
            disabled={currentIndex === 0}
          >
            &larr;
          </button>
          <button
            type="button"
            className={styles.quietAction}
            aria-label={`${copy.questionProgress} ${currentIndex + 2}`}
            onClick={() =>
              setCurrentIndex((i) => Math.min(session.questions.length - 1, i + 1))
            }
            disabled={currentIndex >= session.questions.length - 1}
          >
            &rarr;
          </button>
        </div>

        {graded ? null : (
          <div className={styles.submitRow}>
            {!allAnswered ? <p className={styles.helperText}>{copy.unansweredWarning}</p> : null}
            <button
              type="button"
              className={styles.primaryAction}
              onClick={() =>
                onSubmit(
                  session.questions.map((question) => ({
                    questionId: question.id,
                    answer: answers[question.id] ?? '',
                  })),
                )
              }
              disabled={submitting}
            >
              {submitting ? copy.submitting : copy.submitAnswers}
            </button>
          </div>
        )}
      </footer>

      {graded ? (
        <div className={styles.resultBox} aria-live="polite">
          <p className={styles.kicker}>{copy.verdictLabel}</p>
          <p className={styles.resultVerdict} data-verdict={graded.verdict}>
            {practiceVerdictLabel(language, graded.verdict)}
          </p>
          <dl className={styles.resultList}>
            <div>
              <dt>{copy.masteryDeltaLabel}</dt>
              <dd>{graded.masteryDelta > 0 ? `+${graded.masteryDelta.toFixed(2)}` : graded.masteryDelta.toFixed(2)}</dd>
            </div>
            <div>
              <dt>{copy.noteLabel}</dt>
              <dd>{graded.note}</dd>
            </div>
            <div>
              <dt>{copy.nextStepLabel}</dt>
              <dd>{graded.nextStep}</dd>
            </div>
          </dl>
          {graded.misconceptions.length > 0 ? (
            <p className={styles.helperText}>{copy.ledgerLabel}: {graded.misconceptions.length}</p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

/** Exported for the panel, which needs the same grading rule for tier hints. */
export { gradeQuestion };