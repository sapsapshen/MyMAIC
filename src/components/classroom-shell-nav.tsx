import { SiteLogo } from '@/components/site-logo';
import type { SupportEvent, SupportSnapshot, SupportTurnSummary } from '@/components/classroom-shell-types';
import type { GeneratedScene } from '@/lib/types';
import { HelpCircle, GraduationCap } from '@/components/ui/icons';

interface ClassroomShellNavProps {
  ui: Record<string, string>;
  language: 'zh-CN' | 'en-US' | 'es-ES';
  scenes: GeneratedScene[];
  activeSceneIndex: number;
  isSceneListCollapsed: boolean;
  sceneProgressText: string;
  sceneTransitionHint: string | null;
  supportSnapshot: SupportSnapshot;
  supportTurnSummary: SupportTurnSummary;
  supportTimeline: SupportEvent[];
  generatedVideoUrl?: string;
  canDownloadGeneratedVideo?: boolean;
  generatedVideoStatus?: string;
  formatEventTime: (timestamp: number) => string;
  onToggleSceneList: () => void;
  onSceneSelect: (index: number) => void;
  onOpenVideo: () => void;
  onOpenQuiz?: () => void;
  onOpenPbl?: () => void;
}

export function ClassroomShellNav({
  ui,
  language,
  scenes,
  activeSceneIndex,
  isSceneListCollapsed,
  sceneProgressText,
  sceneTransitionHint,
  supportSnapshot,
  supportTurnSummary,
  supportTimeline,
  generatedVideoUrl,
  canDownloadGeneratedVideo,
  generatedVideoStatus,
  formatEventTime,
  onToggleSceneList,
  onSceneSelect,
  onOpenVideo,
  onOpenQuiz,
  onOpenPbl,
}: ClassroomShellNavProps) {
  const recentTimeline = supportTimeline.slice(-2).reverse();

  return (
    <nav className="cr-nav" aria-label={ui.scenes}>
      <div className="cr-nav__header">
        <SiteLogo variant="auto" className="cr-nav__logo" />
      </div>
      {(onOpenQuiz || onOpenPbl) ? (
        <div className="cr-nav__special-modes">
          {onOpenQuiz ? (
            <button
              type="button"
              className="cr-nav__mode-btn cr-nav__mode-btn--quiz"
              onClick={onOpenQuiz}
              title={ui.quiz ?? (language === 'zh-CN' ? '发起测验' : language === 'es-ES' ? 'Iniciar prueba' : 'Start Quiz')}
            >
              <HelpCircle size={15} />
              <span>{ui.quiz ?? (language === 'zh-CN' ? '发起测验' : language === 'es-ES' ? 'Prueba' : 'Quiz')}</span>
            </button>
          ) : null}
          {onOpenPbl ? (
            <button
              type="button"
              className="cr-nav__mode-btn cr-nav__mode-btn--pbl"
              onClick={onOpenPbl}
                title={ui.pbl ?? (language === 'zh-CN' ? 'PBL 项目式学习' : language === 'es-ES' ? 'Aprendizaje basado en proyectos' : 'PBL')}
            >
              <GraduationCap size={15} />
                <span>{ui.pbl ?? (language === 'zh-CN' ? 'PBL 项目' : language === 'es-ES' ? 'Proyecto PBL' : 'PBL')}</span>
            </button>
          ) : null}
        </div>
      ) : null}
      <button type="button" className="cr-nav__toggle" onClick={onToggleSceneList}>
        <span className="cr-nav__toggle-label">{ui.scenes}</span>
        <span className="cr-nav__progress">{sceneProgressText}</span>
      </button>
      <div className={`cr-nav__list${isSceneListCollapsed ? ' cr-nav__list--collapsed' : ''}`}>
        {scenes.map((scene, index) => (
          <button
            type="button"
            key={scene.id}
            className={index === activeSceneIndex ? 'cr-scene-pill cr-scene-pill--active' : 'cr-scene-pill'}
            onClick={() => onSceneSelect(index)}
            aria-label={`${ui.currentScene} ${index + 1}`}
            aria-current={index === activeSceneIndex ? 'true' : undefined}
          >
            <span className="cr-scene-pill__num">{String(index + 1).padStart(2, '0')}</span>
            <span className="cr-scene-pill__title">{scene.title}</span>
          </button>
        ))}
      </div>
      {sceneTransitionHint ? (
        <p className="cr-transition-hint" role="status" aria-live="polite">{sceneTransitionHint}</p>
      ) : null}
      <div className="cr-nav__lower">
        <div className="cr-snapshot">
          <div className="cr-snapshot__header">
            <span className="cr-eyebrow">{ui.supportSnapshot}</span>
          </div>
          <div className="cr-snapshot__stats">
            <div className="cr-snapshot-stat">
              <strong>{supportSnapshot.questionsAsked}</strong>
              <span>{ui.snapshotQuestions}</span>
            </div>
            <div className="cr-snapshot-stat">
              <strong>{supportSnapshot.supportSignals}</strong>
              <span>{ui.snapshotSignals}</span>
            </div>
            <div className="cr-snapshot-stat">
              <strong>{supportSnapshot.latestNeed}</strong>
              <span>{ui.snapshotLatest}</span>
            </div>
          </div>
          <div className="cr-snapshot__summary">
            <span className="cr-eyebrow">{ui.snapshotSummary}</span>
            <strong>{supportTurnSummary.title}</strong>
            <p>{supportTurnSummary.description}</p>
          </div>
          <div className="cr-snapshot__timeline">
            <span className="cr-eyebrow">{ui.snapshotTimeline}</span>
            {recentTimeline.length > 0 ? (
              <ul>
                {recentTimeline.map((event) => (
                  <li key={event.id}>
                    <span className="cr-event-time">{formatEventTime(event.createdAt)}</span>
                    <span>{event.label}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="cr-timeline-empty">{ui.timelineEmpty}</p>
            )}
          </div>
        </div>
        <div className="cr-video-panel">
          <div className="cr-video-panel__header">
            <span className="cr-eyebrow">{ui.generatedVideo}</span>
          </div>
          {generatedVideoUrl ? (
            <div className="cr-video-panel__content">
              <video src={generatedVideoUrl} controls preload="metadata" className="cr-video-thumb" />
              <div className="cr-video-panel__actions">
                <button type="button" className="cr-btn cr-btn--ghost" onClick={onOpenVideo}>
                  {ui.openVideo}
                </button>
                {canDownloadGeneratedVideo ? (
                  <a className="cr-btn" href={`${generatedVideoUrl}${generatedVideoUrl.includes('?') ? '&' : '?'}download=1`} download>
                    {ui.downloadVideo}
                  </a>
                ) : null}
              </div>
            </div>
          ) : (
            <p className="cr-video-panel__pending">{generatedVideoStatus ? ui.generatedVideoPending : ui.generatedVideoHint}</p>
          )}
        </div>
      </div>
    </nav>
  );
}
