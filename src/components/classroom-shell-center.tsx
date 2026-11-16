import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import Image from 'next/image';
import type { ChatLine, LessonVisualFrame, ScenePlaybackAction } from '@/components/classroom-shell-types';
import type { GeneratedScene, PptPreviewSnapshot } from '@/lib/types';
import { ChevronLeft, ChevronRight, Play } from '@/components/ui/icons';
import { useOverlayDialog } from '@/lib/hooks/use-overlay-dialog';
import { TeacherAvatarSlideOverlay } from '@/components/teacher-avatar-overlay';
import { SlideVisualPanel } from '@/components/slide-visual-panel';

type PptSlide = PptPreviewSnapshot['slides'][number];

interface ClassroomShellCenterProps {
  ui: Record<string, string>;
  language: 'zh-CN' | 'en-US' | 'es-ES';
  classroomTitle: string;
  classroomSubject: string;
  currentScene?: GeneratedScene;
  exploreFingerprint?: {
    scenarioTopic: string;
    blindspots: string[];
    mentorPrompt: string;
    classroomStatus?: {
      stage: 'entered' | 'engaged' | 'validated';
      sceneTitle: string;
      questionCount: number;
      supportSignalCount: number;
      updatedAt: number;
    } | null;
    healingStatus?: {
      verdict: 'pending' | 'progress' | 'corrected' | 'followup';
      recommendationKey: 'enter-classroom' | 'ask-for-evidence' | 'consolidate-with-mentor' | 'slow-down-and-support';
      updatedAt: number;
    } | null;
  } | null;
  activeSceneIndex: number;
  totalScenes: number;
  activePlaybackAction: ScenePlaybackAction | null;
  supportMode: boolean;
  focusMode: boolean;
  isScenePlaying: boolean;
  activeActionIndex: number;
  currentSceneActionsLength: number;
  playbackStatusText: string;
  activePptSlide: PptSlide | null;
  /** True when the stage is showing scene-derived slides because no PPTX deck is attached. */
  pptPreviewDerived: boolean;
  lightboxPptSlide: PptSlide | null;
  lessonVisualFrames: LessonVisualFrame[];
  isPptPreviewLightboxOpen: boolean;
  effectiveDraggable: boolean;
  chatPanelRef: RefObject<HTMLElement | null>;
  chatPanelPosition: { x: number; y: number };
  chatLines: ChatLine[];
  onOpenPptPreview: () => void;
  onClosePptPreview: () => void;
  onPptPreviewPrev: () => void;
  onPptPreviewNext: () => void;
  onTogglePptPreviewAutoplay: () => void;
  isPptPreviewAutoplaying: boolean;
  isLeftPanelVisible: boolean;
  isRightPanelVisible: boolean;
  onToggleLeftPanel: () => void;
  onToggleRightPanel: () => void;
  onChatDragStart: (event: PointerEvent<HTMLButtonElement>) => void;
  onChatDragMove: (event: PointerEvent<HTMLButtonElement>) => void;
  onChatDragEnd: () => void;
  formatChatTime: (timestamp: number) => string;
  onChatBubbleClick?: (lineId: string) => void;
  onSlidePrev?: () => void;
  onSlideNext?: () => void;
  onPlayVideo?: () => void;
  hasGeneratedVideo?: boolean;
  canSlideNav?: boolean;
  teacherName?: string;
  teacherAccentColor?: string;
  teacherIsSpeaking?: boolean;
  teacherSpeechBoundary?: number;
  teacherAudioElement?: HTMLAudioElement | null;
}

export function ClassroomShellCenter({
  ui,
  language,
  classroomTitle,
  classroomSubject,
  currentScene,
  exploreFingerprint,
  supportMode,
  focusMode,
  isScenePlaying,
  activeActionIndex,
  currentSceneActionsLength,
  playbackStatusText,
  activePptSlide,
  pptPreviewDerived,
  lightboxPptSlide,
  lessonVisualFrames,
  isPptPreviewLightboxOpen,
  effectiveDraggable,
  chatPanelRef,
  chatPanelPosition,
  chatLines,
  onOpenPptPreview,
  onClosePptPreview,
  onPptPreviewPrev,
  onPptPreviewNext,
  onTogglePptPreviewAutoplay,
  isPptPreviewAutoplaying,
  isLeftPanelVisible,
  isRightPanelVisible,
  onToggleLeftPanel,
  onToggleRightPanel,
  onChatDragStart,
  onChatDragMove,
  onChatDragEnd,
  formatChatTime,
  onChatBubbleClick,
  onSlidePrev,
  onSlideNext,
  onPlayVideo,
  hasGeneratedVideo,
  canSlideNav,
  teacherName,
  teacherAccentColor,
  teacherIsSpeaking = false,
  teacherSpeechBoundary = 0,
  teacherAudioElement = null,
}: ClassroomShellCenterProps) {
  // Playback controls stay on the stage even when the classroom has no rendered video yet; a
  // button that vanishes with the data leaves the user with no way to learn why. Clicking it in
  // that state explains the situation instead of doing nothing.
  const [videoHintVisible, setVideoHintVisible] = useState(false);
  useEffect(() => {
    if (!videoHintVisible) return;
    const timer = window.setTimeout(() => setVideoHintVisible(false), 4000);
    return () => window.clearTimeout(timer);
  }, [videoHintVisible]);

  const fingerprintCopy = language === 'zh-CN'
    ? {
        title: '来自 Explore 的认知画像',
        scenario: '冲突议题',
        blindspots: '当前盲区',
        hint: '这节课堂正在验证你刚才在 Explore 中暴露出的判断偏差。',
        entered: '已进入课堂',
        engaged: '正在参与验证',
        validated: '已完成课堂验证',
        healingTitle: '修正状态',
        pending: '尚未完成验证',
        progress: '正在形成反证',
        corrected: '已接近修正',
        followup: '需要更多支持',
        recommendation: {
          'enter-classroom': '继续在课堂里完成第一轮验证。',
          'ask-for-evidence': '优先追问证据与直觉冲突点。',
          'consolidate-with-mentor': '课后交给 Mentor Pal 总结成规则。',
          'slow-down-and-support': '建议切回支持模式并缩小任务颗粒度。',
        },
      }
    : language === 'es-ES'
      ? {
          title: 'Huella cognitiva desde Explore',
          scenario: 'Escenario de conflicto',
          blindspots: 'Sesgos actuales',
          hint: 'Esta clase valida el sesgo de juicio que acabas de exponer en Explore.',
          entered: 'Aula iniciada',
          engaged: 'Participacion activa',
          validated: 'Sesgo validado en clase',
          healingTitle: 'Estado de correccion',
          pending: 'Aun sin validar',
          progress: 'Formando contraevidencia',
          corrected: 'Casi corregido',
          followup: 'Necesita mas apoyo',
          recommendation: {
            'enter-classroom': 'Continua en clase para completar la primera validacion.',
            'ask-for-evidence': 'Pregunta primero por el conflicto entre evidencia e intuicion.',
            'consolidate-with-mentor': 'Despues pide a Mentor Pal que lo convierta en una regla.',
            'slow-down-and-support': 'Conviene volver al modo de apoyo y reducir el reto.',
          },
        }
      : {
          title: 'Cognitive fingerprint from Explore',
          scenario: 'Conflict scenario',
          blindspots: 'Current blindspots',
          hint: 'This classroom now validates the judgment bias exposed in Explore.',
          entered: 'Entered classroom',
          engaged: 'Actively engaging',
          validated: 'Bias validated in class',
          healingTitle: 'Healing status',
          pending: 'Not validated yet',
          progress: 'Building counter-evidence',
          corrected: 'Nearly corrected',
          followup: 'Needs more support',
          recommendation: {
            'enter-classroom': 'Continue class validation before branching out.',
            'ask-for-evidence': 'Probe the conflict between intuition and evidence first.',
            'consolidate-with-mentor': 'Use Mentor Pal after class to turn it into a reusable rule.',
            'slow-down-and-support': 'Switch back to support mode and reduce task size.',
          },
        };
  return (
    <main className="cr-center">
      {exploreFingerprint ? (
        <section className="cr-explore-fingerprint" aria-label={fingerprintCopy.title}>
          <div className="cr-explore-fingerprint__head">
            <span className="cr-eyebrow">{fingerprintCopy.title}</span>
            <p>{fingerprintCopy.hint}</p>
          </div>
          <div className="cr-explore-fingerprint__meta">
            <div className="cr-explore-fingerprint__row">
              <strong>{fingerprintCopy.scenario}</strong>
              <span>{exploreFingerprint.scenarioTopic}</span>
            </div>
            <div className="cr-explore-fingerprint__row">
              <strong>{fingerprintCopy.blindspots}</strong>
              <div className="cr-explore-fingerprint__chips">
                {exploreFingerprint.blindspots.map((blindspot) => (
                  <span key={blindspot}>{blindspot}</span>
                ))}
              </div>
            </div>
            {exploreFingerprint.classroomStatus ? (
              <div className="cr-explore-fingerprint__row">
                <strong>
                  {exploreFingerprint.classroomStatus.stage === 'validated'
                    ? fingerprintCopy.validated
                    : exploreFingerprint.classroomStatus.stage === 'engaged'
                      ? fingerprintCopy.engaged
                      : fingerprintCopy.entered}
                </strong>
                <span>{exploreFingerprint.classroomStatus.sceneTitle}</span>
              </div>
            ) : null}
            {exploreFingerprint.healingStatus ? (
              <div className="cr-explore-fingerprint__row">
                <strong>{fingerprintCopy.healingTitle}</strong>
                <span>
                  {exploreFingerprint.healingStatus.verdict === 'corrected'
                    ? fingerprintCopy.corrected
                    : exploreFingerprint.healingStatus.verdict === 'progress'
                      ? fingerprintCopy.progress
                      : exploreFingerprint.healingStatus.verdict === 'followup'
                        ? fingerprintCopy.followup
                        : fingerprintCopy.pending}
                  {' · '}
                  {fingerprintCopy.recommendation[exploreFingerprint.healingStatus.recommendationKey]}
                </span>
              </div>
            ) : null}
          </div>
        </section>
      ) : null}
      {focusMode ? (
        <p className="cr-focus-note" role="status" aria-live="polite">{ui.focusModeHint}</p>
      ) : null}
      <div className="cr-canvas__stage">
          <div className="cr-canvas__slide-head">
            <span className="cr-eyebrow">
              {ui.slidePreview}
              {pptPreviewDerived ? ` · ${ui.slidePreviewDerived}` : ''}
            </span>
            <div className="cr-playback-status">
              <span className={isScenePlaying ? 'cr-playback-dot cr-playback-dot--playing' : 'cr-playback-dot'} />
              <span>{playbackStatusText}</span>
              <span className="cr-playback-counter">{`${Math.min(activeActionIndex + 1, Math.max(currentSceneActionsLength, 1))} / ${Math.max(currentSceneActionsLength, 1)}`}</span>
            </div>
          </div>
          {activePptSlide ? (
            <article className={`cr-ppt-slide ${activePptSlide.visual && activePptSlide.visual.type !== 'none' ? 'cr-ppt-slide--has-visual' : ''}`.trim()} aria-label={ui.slidePreview}>
              <header className="cr-ppt-slide__header">
                {activePptSlide.chapterTitle ? <p className="eyebrow">{activePptSlide.chapterTitle}</p> : null}
                <h3>{activePptSlide.title}</h3>
              </header>
              <div className="cr-ppt-slide__content">
                <ul className="cr-ppt-slide__bullets">
                  {((activePptSlide.bullets?.length || 0) > 0
                    ? activePptSlide.bullets
                    : [ui.slideBulletFallback]
                  ).map((bullet, bulletIndex) => (
                    <li key={`classroom-slide-bullet-${bulletIndex}`}>{bullet}</li>
                  ))}
                </ul>
                <SlideVisualPanel
                  visual={activePptSlide.visual}
                  language={language}
                  className="cr-ppt-slide__visual"
                />
              </div>
              {activePptSlide.narration ? (
                <footer className="cr-ppt-slide__footer">
                  <span className="eyebrow">{ui.slideNarration}</span>
                  <p>{activePptSlide.narration}</p>
                </footer>
              ) : null}
            </article>
          ) : (
            <p className="cr-canvas__summary">{ui.slidePreviewUnavailable}</p>
          )}
          {canSlideNav && onSlidePrev ? (
            <button
              type="button"
              className="cr-slide-nav cr-slide-nav--prev"
              onClick={onSlidePrev}
              aria-label={language === 'zh-CN' ? '上一张幻灯片' : language === 'es-ES' ? 'Diapositiva anterior' : 'Previous slide'}
            >
              <ChevronLeft size={22} />
            </button>
          ) : null}
          {canSlideNav && onSlideNext ? (
            <button
              type="button"
              className="cr-slide-nav cr-slide-nav--next"
              onClick={onSlideNext}
              aria-label={language === 'zh-CN' ? '下一张幻灯片' : language === 'es-ES' ? 'Siguiente diapositiva' : 'Next slide'}
            >
              <ChevronRight size={22} />
            </button>
          ) : null}
          {onPlayVideo ? (
            <button
              type="button"
              className={`cr-slide-play${hasGeneratedVideo ? '' : ' cr-slide-play--no-video'}`}
              onClick={() => {
                if (hasGeneratedVideo) onPlayVideo();
                else setVideoHintVisible(true);
              }}
              aria-label={hasGeneratedVideo
                ? (language === 'zh-CN' ? '从当前位置播放视频' : language === 'es-ES' ? 'Reproducir video desde aquí' : 'Play video from here')
                : ui.generatedVideoPending}
              title={hasGeneratedVideo ? undefined : ui.generatedVideoPending}
            >
              <Play size={24} />
            </button>
          ) : null}
          {videoHintVisible ? (
            <p className="cr-slide-hint" role="status">{ui.generatedVideoPending}</p>
          ) : null}
          {teacherName && teacherAccentColor ? (
            <TeacherAvatarSlideOverlay
              name={teacherName}
              accentColor={teacherAccentColor}
              isSpeaking={teacherIsSpeaking}
              speechBoundary={teacherSpeechBoundary}
              audioElement={teacherAudioElement}
            />
          ) : null}
          <section
            className="cr-lesson-visuals"
            aria-label={language === 'zh-CN' ? '课堂视觉提示' : language === 'es-ES' ? 'Pistas visuales de la clase' : 'Lesson visual cues'}
          >
            {lessonVisualFrames.map((frame) => (
              <article key={frame.src} className="cr-lesson-visual-card">
                <div className="cr-lesson-visual-card__media">
                  <button
                    type="button"
                    className="cr-lesson-visual-card__trigger"
                    onClick={onOpenPptPreview}
                    aria-label={`${ui.openPptPreviewCue} ${frame.label}`}
                  >
                    <Image src={frame.src} alt={frame.alt} fill sizes="(max-width: 900px) 100vw, 220px" />
                    <span className="cr-lesson-visual-card__text">
                      <strong className="cr-lesson-visual-card__title">{frame.label}</strong>
                      <span className="cr-lesson-visual-card__action">{ui.openPptPreviewHint}</span>
                    </span>
                    <span className="cr-lesson-visual-card__hover-hint">{ui.openPptPreviewHint}</span>
                  </button>
                </div>
              </article>
            ))}
          </section>
      </div>
      {isPptPreviewLightboxOpen ? (
        <PptPreviewLightboxDialog
          ui={ui}
          language={language}
          lightboxPptSlide={lightboxPptSlide}
          isPptPreviewAutoplaying={isPptPreviewAutoplaying}
          onClosePptPreview={onClosePptPreview}
          onPptPreviewPrev={onPptPreviewPrev}
          onPptPreviewNext={onPptPreviewNext}
          onTogglePptPreviewAutoplay={onTogglePptPreviewAutoplay}
        />
      ) : null}
      <style jsx>{`
        .cr-topbar__subtitle {
          margin: 0;
          font-size: 12px;
          color: var(--text-secondary);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .cr-explore-fingerprint {
          display: grid;
          gap: 12px;
          margin-bottom: 12px;
          padding: 14px 16px;
          border: 1px solid var(--line);
          border-radius: 18px;
          background: color-mix(in srgb, var(--surface) 88%, var(--brand-soft) 12%);
        }

        .cr-explore-fingerprint__head {
          display: grid;
          gap: 4px;
        }

        .cr-explore-fingerprint__head p,
        .cr-explore-fingerprint__row strong {
          margin: 0;
          color: var(--text-secondary);
        }

        .cr-explore-fingerprint__meta,
        .cr-explore-fingerprint__row {
          display: grid;
          gap: 8px;
        }

        .cr-explore-fingerprint__row span {
          color: var(--text);
        }

        .cr-explore-fingerprint__chips {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
        }

        .cr-explore-fingerprint__chips span {
          display: inline-flex;
          align-items: center;
          min-height: 28px;
          padding: 0 10px;
          border-radius: 999px;
          border: 1px solid var(--line);
          background: color-mix(in srgb, var(--surface) 82%, var(--bg) 18%);
          font-size: 12px;
          font-weight: 600;
        }

        @media (max-width: 900px) {
          .cr-topbar__subtitle {
            white-space: normal;
          }
        }
      `}</style>
    </main>
  );
}

interface PptPreviewLightboxDialogProps {
  ui: Record<string, string>;
  language: 'zh-CN' | 'en-US' | 'es-ES';
  lightboxPptSlide: PptSlide | null;
  isPptPreviewAutoplaying: boolean;
  onClosePptPreview: () => void;
  onPptPreviewPrev: () => void;
  onPptPreviewNext: () => void;
  onTogglePptPreviewAutoplay: () => void;
}

function PptPreviewLightboxDialog({
  ui,
  language,
  lightboxPptSlide,
  isPptPreviewAutoplaying,
  onClosePptPreview,
  onPptPreviewPrev,
  onPptPreviewNext,
  onTogglePptPreviewAutoplay,
}: PptPreviewLightboxDialogProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useOverlayDialog({
    open: true,
    containerRef: dialogRef,
    initialFocusRef: closeButtonRef,
    onClose: onClosePptPreview,
  });

  return (
    <div className="cr-visual-lightbox" role="dialog" aria-modal="true" aria-label={ui.pptPreviewZoomTitle} onClick={onClosePptPreview}>
      <div
        ref={dialogRef}
        className="cr-visual-lightbox__dialog"
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
      >
        {lightboxPptSlide ? (
          <article className={`cr-ppt-slide cr-ppt-slide--zoom ${lightboxPptSlide.visual && lightboxPptSlide.visual.type !== 'none' ? 'cr-ppt-slide--has-visual' : ''}`.trim()} aria-label={ui.slidePreview}>
            <header className="cr-ppt-slide__header">
              {lightboxPptSlide.chapterTitle ? <p className="eyebrow">{lightboxPptSlide.chapterTitle}</p> : null}
              <h3>{lightboxPptSlide.title}</h3>
            </header>
            <div className="cr-ppt-slide__content">
              <ul className="cr-ppt-slide__bullets">
                {((lightboxPptSlide.bullets?.length || 0) > 0
                  ? lightboxPptSlide.bullets
                  : [ui.slideBulletFallback]
                ).map((bullet, bulletIndex) => (
                  <li key={`classroom-zoom-slide-bullet-${bulletIndex}`}>{bullet}</li>
                ))}
              </ul>
              <SlideVisualPanel
                visual={lightboxPptSlide.visual}
                language={language}
                className="cr-ppt-slide__visual"
              />
            </div>
            {lightboxPptSlide.narration ? (
              <footer className="cr-ppt-slide__footer">
                <span className="eyebrow">{ui.slideNarration}</span>
                <p>{lightboxPptSlide.narration}</p>
              </footer>
            ) : null}
          </article>
        ) : (
          <p className="cr-canvas__summary">{ui.slidePreviewUnavailable}</p>
        )}

        {lightboxPptSlide ? (
          <div className="cr-ppt-lightbox-controls">
            <button
              ref={closeButtonRef}
              type="button"
              className="cr-ppt-lightbox-btn"
              onClick={onClosePptPreview}
              aria-label={ui.closePptPreviewCue}
            >
              {ui.closePptPreviewCue}
            </button>
            <button
              type="button"
              className="cr-ppt-lightbox-btn"
              onClick={onPptPreviewPrev}
              aria-label={ui.previousPptPreviewCue}
            >
              {ui.previousPptPreviewCue}
            </button>
            <button
              type="button"
              className="cr-ppt-lightbox-btn cr-ppt-lightbox-btn--center"
              onClick={onTogglePptPreviewAutoplay}
              aria-label={isPptPreviewAutoplaying ? ui.pausePptPreviewCue : ui.autoPlayPptPreviewCue}
            >
              {isPptPreviewAutoplaying ? ui.pausePptPreviewCue : ui.autoPlayPptPreviewCue}
            </button>
            <button
              type="button"
              className="cr-ppt-lightbox-btn"
              onClick={onPptPreviewNext}
              aria-label={ui.nextPptPreviewCue}
            >
              {ui.nextPptPreviewCue}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
