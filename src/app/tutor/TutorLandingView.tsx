import { DISPLAY_SERIF_STYLE } from './tutor-config';
import styles from './tutor.module.css';

type SelectedCapabilityMeta = {
  eyebrow: string;
  summary: string;
  detail: string;
  accent: string;
  outline: string;
  surface: string;
  wash: string;
  heroTitle: string;
  heroDetail: string;
  promptPlaceholder: string;
};

export function TutorLandingView({
  copy,
  selectedCapabilityMeta,
  selectedCapabilityLabel,
  linkedClassroomId,
  resolvedLearnerId,
  isBusy,
  pendingAction,
  error,
  selectedAtlasCardNote,
  onCreateSession,
  onGenerateQuiz,
  hasDeskTarget,
}: {
  copy: {
    kicker: string;
    title: string;
    body: string;
    workspaceLabel: string;
    selectedLaneLabel: string;
    createSession: string;
    creatingSession: string;
    quickQuiz: string;
    generatingQuiz: string;
    promptCueLabel: string;
    promptCueTitle: string;
    readyStateLabel: string;
    readyForLearner: (learnerId: string) => string;
    readyPending: string;
    readyBody: string;
    modeReadingLabel: string;
    workflowLabel: string;
    workflowSteps: readonly string[];
    linkedWorkspace: (classroomId: string) => string;
    standaloneWorkspace: string;
  };
  selectedCapabilityMeta: SelectedCapabilityMeta;
  selectedCapabilityLabel: string;
  linkedClassroomId: string;
  resolvedLearnerId: string;
  isBusy: boolean;
  pendingAction: 'bootstrap' | 'create' | 'send' | 'quiz' | null;
  error: string | null;
  selectedAtlasCardNote?: string;
  onCreateSession: () => void;
  onGenerateQuiz: () => void;
  hasDeskTarget: boolean;
}) {
  const joinTooltip = (...parts: Array<string | undefined>) => parts.filter(Boolean).join('\n');
  const selectedCapabilityTooltip = joinTooltip(selectedCapabilityMeta.heroTitle, selectedCapabilityMeta.heroDetail);
  const selectedLaneTooltip = joinTooltip(selectedCapabilityMeta.summary, selectedCapabilityMeta.detail);
  const promptTooltip = joinTooltip(copy.promptCueTitle, selectedCapabilityMeta.promptPlaceholder);
  const readyTooltip = joinTooltip(
    resolvedLearnerId ? copy.readyForLearner(resolvedLearnerId) : copy.readyPending,
    copy.readyBody,
  );
  const modeReadingTooltip = joinTooltip(selectedCapabilityMeta.detail, selectedAtlasCardNote);
  const workflowTooltip = copy.workflowSteps.join('\n');

  return (
    <section
      className={styles.landingHero}
      style={{
        borderColor: selectedCapabilityMeta.outline,
        backgroundImage: selectedCapabilityMeta.wash,
        ['--tutor-outline' as string]: selectedCapabilityMeta.outline,
        ['--tutor-accent' as string]: selectedCapabilityMeta.accent,
        ['--tutor-surface' as string]: selectedCapabilityMeta.surface,
      }}
    >
      <div className={styles.landingLead}>
        <p className={styles.landingKicker}>{copy.kicker}</p>
        <h1 className={styles.landingTitle} style={DISPLAY_SERIF_STYLE}>
          {copy.title}
        </h1>
        <p className={styles.landingBody}>{copy.body}</p>
      </div>

      <div className={styles.workspaceGrid}>
        <section className={styles.workspaceCard}>
          <div className={styles.workspaceHeader}>
            <div
              className={`${styles.workspaceHeaderText} ${styles.hoverHint}`}
              aria-label={selectedCapabilityTooltip}
              data-tooltip={selectedCapabilityTooltip}
            >
              <p className={styles.sectionKicker}>{copy.workspaceLabel}</p>
              <h2 className={styles.workspaceTitle} style={DISPLAY_SERIF_STYLE}>{selectedCapabilityLabel}</h2>
              <p className={styles.routeDetail}>{selectedCapabilityMeta.heroDetail}</p>
            </div>
            <div className={styles.workspaceBadge}>
              {linkedClassroomId ? copy.linkedWorkspace(linkedClassroomId) : copy.standaloneWorkspace}
            </div>
          </div>

          <div className={styles.workspaceFormGrid}>
            <div
              className={`${styles.laneCard} ${styles.hoverHint}`}
              aria-label={selectedLaneTooltip}
              data-tooltip={selectedLaneTooltip}
            >
              <p className={styles.sectionKicker}>{copy.selectedLaneLabel}</p>
              <p className={styles.laneTitle}>{selectedCapabilityLabel}</p>
              <p className={styles.laneBody}>{selectedCapabilityMeta.summary}</p>
            </div>

            <div
              className={`${styles.laneCard} ${styles.hoverHint}`}
              aria-label={readyTooltip}
              data-tooltip={readyTooltip}
            >
              <p className={styles.sectionKicker}>{copy.readyStateLabel}</p>
              <p className={styles.laneTitle}>{resolvedLearnerId ? copy.readyForLearner(resolvedLearnerId) : copy.readyPending}</p>
              <p className={styles.laneBody}>{copy.readyBody}</p>
            </div>
          </div>

          <div className={styles.actionRow}>
            <button
              type="button"
              onClick={onCreateSession}
              disabled={!hasDeskTarget || isBusy}
              className={styles.primaryButton}
            >
              {pendingAction === 'create' ? copy.creatingSession : copy.createSession}
            </button>
            <button
              type="button"
              onClick={onGenerateQuiz}
              disabled={!hasDeskTarget || isBusy}
              className={styles.secondaryButton}
            >
              {pendingAction === 'quiz' ? copy.generatingQuiz : copy.quickQuiz}
            </button>
          </div>

          <div className={styles.promptGrid}>
            <div
              className={`${styles.promptCard} ${styles.hoverHint}`}
              aria-label={promptTooltip}
              data-tooltip={promptTooltip}
            >
              <p className={styles.sectionKicker}>{copy.promptCueLabel}</p>
              <p className={styles.promptTitle} style={DISPLAY_SERIF_STYLE}>{selectedCapabilityMeta.eyebrow}</p>
              <p className={styles.asideBody}>{copy.promptCueTitle}</p>
            </div>

            <div
              className={`${styles.promptCardMuted} ${styles.hoverHint}`}
              aria-label={readyTooltip}
              data-tooltip={readyTooltip}
            >
              <p className={styles.sectionKicker}>{copy.readyStateLabel}</p>
              <p className={styles.laneTitle}>{resolvedLearnerId ? copy.readyForLearner(resolvedLearnerId) : copy.readyPending}</p>
              <p className={styles.asideBody}>{copy.readyBody}</p>
            </div>
          </div>
        </section>

        <aside className={styles.landingAside}>
          <div
            className={`${styles.asideCard} ${styles.hoverHint}`}
            aria-label={modeReadingTooltip}
            data-tooltip={modeReadingTooltip}
          >
            <p className={styles.sectionKicker}>{copy.modeReadingLabel}</p>
            <p className={styles.asideHeading} style={DISPLAY_SERIF_STYLE}>{selectedCapabilityLabel}</p>
          </div>

          <div
            className={`${styles.asideCard} ${styles.hoverHint}`}
            aria-label={workflowTooltip}
            data-tooltip={workflowTooltip}
          >
            <p className={styles.sectionKicker}>{copy.workflowLabel}</p>
            <p className={styles.asideHeading} style={DISPLAY_SERIF_STYLE}>{selectedCapabilityMeta.eyebrow}</p>
            <div className={styles.pillRow}>
              {copy.workflowSteps.map((step, index) => (
                <span key={step} className={styles.pill}>{String(index + 1).padStart(2, '0')}</span>
              ))}
            </div>
          </div>

          {error ? (
            <div role="alert" aria-live="assertive" className={styles.alertCard}>{error}</div>
          ) : null}
        </aside>
      </div>
    </section>
  );
}
