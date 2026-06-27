import Image from 'next/image';

import { DISPLAY_SERIF_STYLE } from './tutor-config';
import styles from './tutor.module.css';

type SessionItem = {
  sessionId: string;
  linkedClassroomId?: string;
  createdAt: number;
  updatedAt: number;
  messages: Array<{
    text: string;
  }>;
};

type QuizPreview = {
  concept: string;
  questions: Array<{
    id: string;
    question: string;
  }>;
};

export function TutorContinuityPanel({
  copy,
  platformSurfaces,
}: {
  copy: {
    continuityLabel: string;
    continuityTitle: string;
    continuityBadge: string;
    continuityBody: string;
  };
  platformSurfaces: ReadonlyArray<{
    title: string;
    body: string;
  }>;
}) {
  return (
    <section className={styles.continuityCard}>
      <div className={styles.continuityHeader}>
        <div>
          <p className={styles.sectionKicker}>{copy.continuityLabel}</p>
          <h2 className={styles.continuityTitle} style={DISPLAY_SERIF_STYLE}>{copy.continuityTitle}</h2>
        </div>
        <span className={styles.continuityBadge}>{copy.continuityBadge}</span>
      </div>
      <p className={styles.continuityBody}>{copy.continuityBody}</p>
      <div className={styles.continuityGrid}>
        {platformSurfaces.map((surface) => (
          <div key={surface.title} className={styles.continuityItem}>
            <div className={styles.continuityItemTitle}>{surface.title}</div>
            <p className={styles.continuityItemBody}>{surface.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

export function TutorQuizPreviewPanel({
  quizPreview,
  copy,
}: {
  quizPreview: QuizPreview | null;
  copy: {
    quizReady: string;
    quizCount: (count: number) => string;
    quizHint: (count: number) => string;
  };
}) {
  if (!quizPreview) return null;

  return (
    <section className={styles.quizCard}>
      <div className={styles.quizHeader}>
        <h3 className={styles.asideHeading}>{copy.quizReady}</h3>
        <span className={styles.quizCount}>{copy.quizCount(quizPreview.questions.length)}</span>
      </div>
      <p className={styles.quizConcept}>{quizPreview.concept}</p>
      <ul className={styles.quizList}>
        {quizPreview.questions.slice(0, 3).map((question, index) => (
          <li key={question.id}>{index + 1}. {question.question}</li>
        ))}
      </ul>
      {quizPreview.questions.length > 3 ? (
        <p className={styles.quizHint}>{copy.quizHint(quizPreview.questions.length - 3)}</p>
      ) : null}
    </section>
  );
}

export function TutorBootstrapStatus({
  pendingAction,
  copy,
}: {
  pendingAction: string | null;
  copy: string;
}) {
  if (pendingAction !== 'bootstrap') return null;

  return (
    <div className={styles.statusCard} role="status" aria-live="polite">
      {copy}
    </div>
  );
}

export function TutorSessionsPanel({
  sessions,
  resolvedLearnerId,
  isBusy,
  onOpenSession,
  formatSessionTime,
  currentSessionId,
  copy,
  hideHeader = false,
  collapsible = false,
  collapsed = false,
  onToggleCollapse,
  searchValue = '',
  onSearchChange,
  searchPlaceholder,
  maxCollapsedCount = 7,
}: {
  sessions: SessionItem[];
  resolvedLearnerId: string;
  isBusy: boolean;
  onOpenSession: (sessionId: string) => void;
  formatSessionTime: (timestamp?: number) => string;
  currentSessionId?: string;
  copy: {
    recentSessions: string;
    noSavedSessions: string;
    setLearnerHint: string;
    recentMessageFallback: string;
  };
  hideHeader?: boolean;
  collapsible?: boolean;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  maxCollapsedCount?: number;
}) {
  const displayedSessions = collapsible && collapsed ? sessions.slice(0, maxCollapsedCount) : sessions;

  return (
    <section className={styles.sessionsCard}>
      <div className={styles.sessionsPanelInner}>
        {!hideHeader && !collapsible ? (
          <div className={styles.sessionsHeader}>
            <h3 className={styles.asideHeading}>{copy.recentSessions}</h3>
            <span className={styles.sessionsCount}>{sessions.length}</span>
          </div>
        ) : null}

        {collapsible ? (
          <div className={styles.panelHeaderRow}>
            <div className={styles.panelHeaderLead}>
              <h3 className={styles.asideHeading}>{copy.recentSessions}</h3>
              <span className={styles.sessionsCount}>{sessions.length}</span>
            </div>
            {onToggleCollapse ? (
              <button
                type="button"
                className={styles.headerActionButton}
                onClick={onToggleCollapse}
              >
                {collapsed ? '展开' : '折叠'}
              </button>
            ) : null}
          </div>
        ) : null}

        {collapsible && onSearchChange ? (
          <input
            type="search"
            className={styles.panelSearchInput}
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
          />
        ) : null}

        <div className={styles.sessionList}>
          {displayedSessions.length > 0 ? (
            displayedSessions.map((item) => (
              <button
                key={item.sessionId}
                type="button"
                disabled={isBusy}
                onClick={() => onOpenSession(item.sessionId)}
                aria-pressed={item.sessionId === currentSessionId}
                className={`${styles.sessionButton} ${item.sessionId === currentSessionId ? styles.sessionButtonActive : ''}`}
                data-testid={`mentor-session-button-${item.sessionId}`}
              >
                <div className={styles.sessionMetaRow}>
                  <div className={styles.sessionTextBlock}>
                    <div className={styles.sessionName} title={item.linkedClassroomId || item.sessionId}>{item.linkedClassroomId || item.sessionId}</div>
                    <div className={styles.sessionSnippet} title={item.messages[item.messages.length - 1]?.text || copy.recentMessageFallback}>{item.messages[item.messages.length - 1]?.text || copy.recentMessageFallback}</div>
                  </div>
                  <span className={styles.sessionTime}>{formatSessionTime(item.updatedAt || item.createdAt)}</span>
                </div>
              </button>
            ))
          ) : resolvedLearnerId ? (
            <div className={styles.emptyCard}>{copy.noSavedSessions}</div>
          ) : (
            <div className={styles.emptyCard}>{copy.setLearnerHint}</div>
          )}
        </div>
      </div>
    </section>
  );
}

export function TutorVisualCuesPanel({
  copy,
  showcaseLibrary,
}: {
  copy: {
    visualCues: string;
    visualIntro: string;
  };
  showcaseLibrary: ReadonlyArray<{
    key: string;
    title: string;
    note: string;
    src: string;
    alt: string;
  }>;
}) {
  return (
    <section className={styles.visualCard}>
      <div className={styles.sessionsHeader}>
        <h3 className={styles.asideHeading}>{copy.visualCues}</h3>
        <span className={styles.sessionsCount}>{showcaseLibrary.length}</span>
      </div>
      <p className={styles.visualIntro}>{copy.visualIntro}</p>
      <div className={styles.visualGrid}>
        {showcaseLibrary.map((item) => (
          <div key={item.key} className={styles.visualItem}>
            <div className={styles.visualThumb}>
              <Image
                src={item.src}
                alt={item.alt}
                fill
                className={styles.visualImage}
                sizes="56px"
              />
            </div>
            <div className={styles.visualMeta}>
              <div className={styles.visualTitle}>{item.title}</div>
              <p className={styles.visualNote}>{item.note}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}