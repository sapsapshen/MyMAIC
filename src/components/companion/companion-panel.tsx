'use client';

/**
 * CompanionPanel — 学习伴侣展开后的抽屉内容。
 *
 * 四块：当前状态 / 建议动作 / 运行日志（含进化阶段）/ 自进化版本信息。
 * 这是 Study-Mate 从"单页面"搬进常驻角色后的承载面：导学能力仍然可达，
 * 但入口变成"右下角角色展开"，而不是"去某个页面"。
 */

import type { CompanionEvent, LearningState } from '@/lib/companion/types';
import type { CompanionCopy } from '@/lib/companion/copy';
import type { CompanionEvolutionInfo } from '@/lib/hooks/use-companion';
import styles from './companion.module.css';

export interface CompanionPanelProps {
  copy: CompanionCopy;
  state: LearningState | null;
  logs: CompanionEvent[];
  evolution: CompanionEvolutionInfo | null;
  connected: boolean;
  authenticated: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onRefreshLogs: () => void;
  onRequestNudge: () => void;
  onOpenGuide: () => void;
  onClose: () => void;
  onAction: (kind: LearningState['suggestedAction']['kind']) => void;
}

function formatTime(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function summarizePayload(event: CompanionEvent): string {
  const p = event.payload as Record<string, unknown>;
  switch (event.kind) {
    case 'runtime.boot':
      return `pid=${p.pid ?? '?'} tick=${Math.round(Number(p.tickMs ?? 0) / 1000)}s`;
    case 'runtime.resume':
      return `downtime=${Math.round(Number(p.downtimeMs ?? 0) / 1000)}s missed=${p.missedTicks ?? 0}`;
    case 'runtime.tick':
      return `#${p.tickIndex ?? '?'} active=${p.activeLearners ?? 0} ${p.durMs ?? 0}ms`;
    case 'presence.enter':
    case 'presence.dwell':
    case 'presence.leave':
      return `${p.route ?? '/'} ${Math.round(Number(p.dwellMs ?? 0) / 1000)}s`;
    case 'state.derived': {
      const nudge = p.nudge as { kind?: string } | null | undefined;
      // The nudge text is generated in the page language, so the language tag
      // is what makes "why is this line English" answerable from the log alone.
      const parts = [p.engagement ?? '', p.language ?? ''].filter(Boolean);
      return `${parts.join(' · ')}${nudge?.kind ? ` · nudge:${nudge.kind}` : ''}`;
    }
    case 'nudge.planned':
      return String(p.text ?? p.kind ?? '');
    case 'evolution.observed':
      return `v${p.fromVersion ?? '?'}→${p.toVersion ?? '?'} ${String(p.summary ?? '')}`.trim();
    case 'evolution.round':
      return `${p.version ?? '?'} mean=${p.mean ?? '?'} runs=${p.runs ?? '?'}`;
    case 'evolution.accepted': {
      // Two producers: a scoreboard accept carries a mean; a snapshot promotion
      // carries only the version it promoted to. Show whichever is present so
      // the log line never reads "mean=?".
      if (p.mean === undefined || p.mean === null) {
        return `v${p.version ?? '?'} ${String(p.reason ?? '')}`.trim();
      }
      return `v${p.version ?? '?'} mean=${p.mean}`;
    }
    case 'evolution.rollback':
      return `cand ${p.candidateVersion ?? '?'} (${p.candidateMean ?? '?'}) ≤ best ${p.bestMean ?? '?'}`;
    case 'evolution.guidance-loaded':
      return `hash=${p.hash ?? '?'} ${p.chars ?? 0} chars`;
    default:
      return Object.keys(p).length > 0 ? JSON.stringify(p).slice(0, 90) : '';
  }
}

export function CompanionPanel({
  copy,
  state,
  logs,
  evolution,
  connected,
  authenticated,
  muted,
  onToggleMute,
  onRefreshLogs,
  onRequestNudge,
  onOpenGuide,
  onClose,
  onAction,
}: CompanionPanelProps) {
  const engagement = state?.engagement ?? 'offline';

  return (
    <div className={styles.drawer} role="dialog" aria-label={copy.name}>
      <header className={styles.drawerHead}>
        <div className={styles.drawerTitleGroup}>
          <strong className={styles.drawerTitle}>{copy.name}</strong>
          <span className={styles.engagementBadge} data-engagement={engagement}>
            {copy.engagement[engagement]}
          </span>
        </div>
        <div className={styles.drawerActions}>
          <button
            type="button"
            className={styles.iconButton}
            onClick={onToggleMute}
            aria-pressed={muted}
            title={muted ? copy.unmute : copy.mute}
          >
            {muted ? '🔕' : '🔔'}
          </button>
          <button
            type="button"
            className={styles.iconButton}
            onClick={onClose}
            title={copy.collapse}
            aria-label={copy.collapse}
          >
            ✕
          </button>
        </div>
      </header>

      {!authenticated ? (
        <p className={styles.notice}>{copy.anonymous}</p>
      ) : null}

      {state?.nudge && !muted ? (
        <p className={styles.nudgeBubble}>{state.nudge.text}</p>
      ) : null}

      {/* ---- 当前状态 ---- */}
      <section className={styles.section}>
        <h4 className={styles.sectionTitle}>{copy.statusTitle}</h4>
        <dl className={styles.statusList}>
          <div>
            <dt>{copy.statusSubject}</dt>
            <dd>{state?.subjectName ?? copy.none}</dd>
          </div>
          <div>
            <dt>{copy.statusNode}</dt>
            <dd>{state?.nodeTitle ?? copy.none}</dd>
          </div>
          <div>
            <dt>{copy.statusWeakest}</dt>
            <dd>{state?.weakestNodeTitle ?? copy.none}</dd>
          </div>
          <div>
            <dt>{copy.statusStreak}</dt>
            <dd>{state ? `${state.streak}` : copy.none}</dd>
          </div>
          <div>
            <dt>{copy.statusMomentum}</dt>
            <dd>{state ? `${state.momentum > 0 ? '+' : ''}${state.momentum}` : copy.none}</dd>
          </div>
          <div>
            <dt>{copy.statusSession}</dt>
            <dd>{state ? `${state.sessionMinutes} min` : copy.none}</dd>
          </div>
        </dl>

        <div className={styles.dueRow}>
          <span className={styles.dueLabel}>{copy.dueReview}</span>
          {state && state.dueReview.length > 0 ? (
            <ul className={styles.dueList}>
              {state.dueReview.map((item) => (
                <li key={item.id} className={styles.dueItem} data-importance={item.importance}>
                  {item.topic}
                </li>
              ))}
            </ul>
          ) : (
            <span className={styles.mutedText}>{copy.none}</span>
          )}
        </div>
      </section>

      {/* ---- 建议动作 ---- */}
      <section className={styles.section}>
        <div className={styles.actionRow}>
          {state ? (
            <button
              type="button"
              className={styles.ctaAction}
              onClick={() => onAction(state.suggestedAction.kind)}
            >
              {state.suggestedAction.kind === 'review'
                ? copy.actionReview
                : state.suggestedAction.kind === 'rest'
                  ? copy.actionRest
                  : state.suggestedAction.kind === 'practice'
                    ? copy.actionPractice
                    : copy.actionExplore}
            </button>
          ) : null}
          <button type="button" className={styles.quietAction} onClick={onRequestNudge}>
            {copy.askNudge}
          </button>
          <button type="button" className={styles.quietAction} onClick={onOpenGuide}>
            {copy.openGuide}
          </button>
        </div>
      </section>

      {/* ---- 自进化 ---- */}
      <section className={styles.section}>
        <h4 className={styles.sectionTitle}>{copy.evolutionTitle}</h4>
        <dl className={styles.evoList}>
          <div>
            <dt>{copy.evolutionVersion}</dt>
            <dd>v{evolution?.version ?? 0}</dd>
          </div>
          <div>
            <dt>{copy.evolutionBest}</dt>
            <dd>{evolution?.bestMean ?? 0}</dd>
          </div>
          <div>
            <dt>{copy.evolutionRounds}</dt>
            <dd>{evolution?.rounds ?? 0}</dd>
          </div>
        </dl>
      </section>

      {/* ---- 运行日志 ---- */}
      <section className={styles.section}>
        <div className={styles.logHeader}>
          <h4 className={styles.sectionTitle}>{copy.logTitle}</h4>
          <div className={styles.logHeaderActions}>
            <span className={styles.liveDot} data-connected={connected} />
            <span className={styles.mutedText}>{connected ? copy.logLive : copy.logDisconnected}</span>
            <button type="button" className={styles.iconButton} onClick={onRefreshLogs} title={copy.logRefresh}>
              ⟳
            </button>
          </div>
        </div>

        {logs.length === 0 ? (
          <p className={styles.mutedText}>{copy.logEmpty}</p>
        ) : (
          <ul className={styles.logList}>
            {logs.map((event) => {
              const isEvolution = event.source === 'evolution';
              const phase = event.phase as keyof CompanionCopy['evolutionPhase'] | null | undefined;
              return (
                <li key={event.id} className={styles.logItem} data-evolution={isEvolution}>
                  <span className={styles.logTime}>{formatTime(event.at)}</span>
                  <span className={styles.logKind}>{event.kind}</span>
                  {isEvolution && phase ? (
                    <span className={styles.phaseBadge} data-phase={phase}>
                      {copy.evolutionPhase[phase] ?? phase}
                    </span>
                  ) : (
                    <span className={styles.sourceBadge}>{copy.sourceLabel[event.source] ?? event.source}</span>
                  )}
                  <span className={styles.logSummary}>{summarizePayload(event)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
