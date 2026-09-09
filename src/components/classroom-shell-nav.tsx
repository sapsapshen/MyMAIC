import type { GeneratedScene } from '@/lib/types';
import { HelpCircle, GraduationCap, ChevronDown } from '@/components/ui/icons';

interface ClassroomShellNavProps {
  ui: Record<string, string>;
  language: 'zh-CN' | 'en-US' | 'es-ES';
  scenes: GeneratedScene[];
  activeSceneIndex: number;
  isSceneListCollapsed: boolean;
  sceneProgressText: string;
  sceneTransitionHint: string | null;
  onToggleSceneList: () => void;
  onSceneSelect: (index: number) => void;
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
  onToggleSceneList,
  onSceneSelect,
  onOpenQuiz,
  onOpenPbl,
}: ClassroomShellNavProps) {
  return (
    <nav className="cr-nav" aria-label={ui.scenes}>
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
        <ChevronDown size={14} className={`cr-nav__toggle-chevron${isSceneListCollapsed ? '' : ' cr-nav__toggle-chevron--open'}`} />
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
    </nav>
  );
}
