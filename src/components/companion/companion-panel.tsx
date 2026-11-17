'use client';

/**
 * CompanionPanel — 学习伴侣展开后的抽屉内容。
 *
 * 四块：当前状态 / 建议动作 / 运行日志（含进化阶段）/ 自进化版本信息。
 * 这是 Study-Mate 从"单页面"搬进常驻角色后的承载面：导学能力仍然可达，
 * 但入口变成"右下角角色展开"，而不是"去某个页面"。
 *
 * 后两块（自进化 + 运行日志）是**教师侧**的内部观测面：版本号、最佳分、
 * 评估轮次、逐条 tick 日志只对拥有教师权限的账号渲染，学生账号整块看不到。
 * 服务端同样不会把这些数据发给无权限账号（见 api/companion/log 与 stream），
 * 这里只是让界面不留下空洞的区块标题。
 */

import type { CompanionEvent, LearningState } from '@/lib/companion/types';
import type { CompanionCopy } from '@/lib/companion/copy';
import { formatLogTime, summarizeCompanionEvent } from '@/lib/companion/log-summary';
import type { UiLanguage } from '@/lib/i18n';
import type { CompanionEvolutionInfo } from '@/lib/hooks/use-companion';
import styles from './companion.module.css';

export interface CompanionPanelProps {
  copy: CompanionCopy;
  /** 当前页面语言。日志摘要据此判断一条文案能否直接显示（见 log-summary.ts）。 */
  language: UiLanguage;
  state: LearningState | null;
  logs: CompanionEvent[];
  evolution: CompanionEvolutionInfo | null;
  connected: boolean;
  authenticated: boolean;
  /** 教师权限才可见「自进化 / 运行日志」两块；默认 false，未确认前不渲染。 */
  canViewDiagnostics: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onRefreshLogs: () => void;
  onRequestNudge: () => void;
  onOpenGuide: () => void;
  onClose: () => void;
  onAction: (kind: LearningState['suggestedAction']['kind']) => void;
}

export function CompanionPanel({
  copy,
  language,
  state,
  logs,
  evolution,
  connected,
  authenticated,
  canViewDiagnostics,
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

      {/*
        自进化 + 运行日志：教师专属。无权限账号既拿不到这些数据（服务端不下发），
        也不该看到空壳区块，所以整块不渲染。
      */}
      {canViewDiagnostics ? (
        <>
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
                <button
                  type="button"
                  className={styles.iconButton}
                  onClick={onRefreshLogs}
                  title={copy.logRefresh}
                >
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
                      <span className={styles.logTime}>{formatLogTime(event.at)}</span>
                      <span className={styles.logKind}>{event.kind}</span>
                      {isEvolution && phase ? (
                        <span className={styles.phaseBadge} data-phase={phase}>
                          {copy.evolutionPhase[phase] ?? phase}
                        </span>
                      ) : (
                        <span className={styles.sourceBadge}>
                          {copy.sourceLabel[event.source] ?? event.source}
                        </span>
                      )}
                      <span className={styles.logSummary}>
                        {summarizeCompanionEvent(event, { language, copy })}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
