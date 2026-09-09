import { useRef, type RefObject } from 'react';

import { DISPLAY_SERIF_STYLE } from './tutor-config';
import styles from './tutor.module.css';

type TutorSession = {
  sessionId: string;
  learnerId: string;
  linkedClassroomId?: string;
  createdAt: number;
  updatedAt: number;
  messages: Array<{
    id: string;
    role: 'user' | 'tutor' | 'system' | 'teacher' | 'assistant' | 'student';
    text: string;
    timestamp: number;
    metadata?: Record<string, unknown>;
  }>;
  activeCapabilities: string[];
};

type SelectedCapabilityMeta = {
  accent: string;
  outline: string;
  surface: string;
  wash: string;
  heroTitle: string;
  heroDetail: string;
  promptPlaceholder: string;
};

export function TutorSessionView({
  copy,
  session,
  linkedClassroomId,
  selectedCapabilityMeta,
  input,
  hasDeskTarget,
  isBusy,
  pendingAction,
  error,
  resolvedLearnerId,
  emptyStateText,
  messagesEndRef,
  onInputChange,
  onSendMessage,
}: {
  copy: {
    traceLabel: string;
    learnerMeta: (learnerId: string) => string;
    classroomBadge: (classroomId: string) => string;
    standaloneBadge: string;
    learnerRole: string;
    systemRole: string;
    tutorRole: string;
    teacherRole: string;
    assistantRole: string;
    studentRole: string;
    pendingReply: string;
    send: string;
    sending: string;
  };
  session: TutorSession | null;
  linkedClassroomId: string;
  selectedCapabilityMeta: SelectedCapabilityMeta;
  input: string;
  hasDeskTarget: boolean;
  isBusy: boolean;
  pendingAction:
    | 'bootstrap'
    | 'create'
    | 'send'
    | 'learning-insights'
    | 'quiz'
    | 'quiz-score'
    | 'diagnosis-start'
    | 'diagnosis-submit'
    | 'knowledge-ask'
    | 'navigator-ask'
    | 'navigator-generate'
    | 'cowriter-generate'
    | 'cowriter-polish'
    | null;
  error: string | null;
  resolvedLearnerId: string;
  emptyStateText: string;
  messagesEndRef: RefObject<HTMLDivElement | null>;
  onInputChange: (value: string) => void;
  onSendMessage: () => void;
}) {
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const activeMessages = session?.messages ?? [];
  const effectiveClassroomId = session?.linkedClassroomId || linkedClassroomId;
  const rawLearnerId = session?.learnerId || resolvedLearnerId;
  const standaloneSession = Boolean(rawLearnerId && rawLearnerId.startsWith('standalone-') && !effectiveClassroomId);
  const effectiveLearnerId = standaloneSession ? '' : rawLearnerId;
  const currentTargetLabel = effectiveClassroomId
    ? copy.classroomBadge(effectiveClassroomId)
    : effectiveLearnerId
      ? copy.learnerMeta(effectiveLearnerId)
      : copy.standaloneBadge;

  return (
    <section
      className={styles.transcriptCard}
      style={{
        ['--tutor-outline' as string]: selectedCapabilityMeta.outline,
        ['--tutor-accent' as string]: selectedCapabilityMeta.accent,
        ['--tutor-surface' as string]: selectedCapabilityMeta.surface,
        borderColor: selectedCapabilityMeta.outline,
      }}
    >
      {error ? (
        <div role="alert" aria-live="assertive" className={styles.alertCard}>{error}</div>
      ) : null}

      <div className={styles.transcriptHeader}>
        <div className={styles.compactHeaderLead}>
          <p className={styles.sectionKicker}>{copy.traceLabel}</p>
          <h2 className={styles.sessionTitle} style={DISPLAY_SERIF_STYLE}>{currentTargetLabel}</h2>
        </div>
        <div className={styles.pillRow}>
          {effectiveLearnerId ? <span className={styles.pill}>{copy.learnerMeta(effectiveLearnerId)}</span> : null}
          {effectiveClassroomId ? <span className={styles.pill}>{copy.classroomBadge(effectiveClassroomId)}</span> : null}
          {!hasDeskTarget ? <span className={styles.pill}>{copy.standaloneBadge}</span> : null}
        </div>
      </div>

      <div
        className={styles.transcriptLog}
        role="log"
        aria-live="polite"
        aria-relevant="additions text"
        aria-busy={pendingAction === 'send'}
      >
        <div className={styles.transcriptInner}>
          {activeMessages.length === 0 ? (
            <>
              <div className={styles.emptyState}>
                {emptyStateText}
              </div>
            </>
          ) : null}

          {activeMessages.map((msg) => {
            const isUser = msg.role === 'user';
            const isSystem = msg.role === 'system';
            const speaker = typeof msg.metadata?.speaker === 'string' ? msg.metadata.speaker : '';
            const roleLabel = msg.role === 'user'
              ? copy.learnerRole
              : msg.role === 'system'
                ? copy.systemRole
                : msg.role === 'teacher'
                  ? copy.teacherRole
                  : msg.role === 'assistant'
                    ? copy.assistantRole
                    : msg.role === 'student'
                      ? copy.studentRole
                      : copy.tutorRole;

            return (
              <div key={msg.id} className={`${styles.bubbleRow} ${isUser ? styles.bubbleOutgoing : styles.bubbleIncoming}`}>
                <div
                  className={`${styles.bubble} ${
                    isUser
                      ? styles.bubbleUser
                      : isSystem
                        ? styles.bubbleSystem
                        : styles.bubbleTutor
                  }`}
                >
                  <div className={styles.bubbleLabel}>
                    {speaker ? `${speaker} · ${roleLabel}` : roleLabel}
                  </div>
                  <div>{msg.text}</div>
                </div>
              </div>
            );
          })}

          {pendingAction === 'send' ? (
            <div className={`${styles.bubbleRow} ${styles.bubbleIncoming}`}>
              <div className={styles.pendingBubble}>
                {copy.pendingReply}
              </div>
            </div>
          ) : null}

          <div ref={messagesEndRef} />
        </div>
      </div>

      <div className={styles.composerFooter}>
        <div className={styles.composerBar}>
          <textarea
            ref={composerRef}
            id="tutor-message-input"
            data-guide-focus="tutor-message-input"
            value={input}
            onChange={(e) => onInputChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) {
                return;
              }

              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                onSendMessage();
              }
            }}
            placeholder={selectedCapabilityMeta.promptPlaceholder}
            disabled={isBusy || !hasDeskTarget}
            rows={2}
            className={styles.composerInput}
          />
          <button
            type="button"
            onClick={onSendMessage}
            disabled={!input.trim() || isBusy || !hasDeskTarget}
            className={styles.cornerActionButton}
            style={{
              borderColor: selectedCapabilityMeta.accent,
              background: selectedCapabilityMeta.accent,
            }}
          >
            {pendingAction === 'send' ? copy.sending : copy.send}
          </button>
        </div>
      </div>
    </section>
  );
}
