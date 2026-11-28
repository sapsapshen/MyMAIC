'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { BookOpen, Star } from 'lucide-react';
import { ClassroomShell } from '@/components/classroom-shell';
import { SubscribeFooter } from '@/components/subscribe-footer';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';
import { buildAgentsFromDraft, buildScenesFromDraft } from '@/lib/mock';
import {
  loadClassroomPptPreview,
  loadClassroomSnapshot,
  loadGeneratedClassroomVideos,
  loadGenerationSession,
  loadRecentClassrooms,
  saveClassroomPptPreview,
  saveGeneratedClassroomVideo,
} from '@/lib/storage';
import { useClassroomStore } from '@/lib/store/classroom';
import { isFavorite, toggleFavorite } from '@/lib/favorites';
import type { ClassroomPayload, GenerationSession, VideoGenerationTask } from '@/lib/types';

export default function ClassroomPage() {
  const params = useParams<{ id: string }>();
  const { isReady, language } = useUiPreferences();
  const currentClassroom = useClassroomStore((state) => state.classroom);
  const [classroom, setClassroom] = useState<ClassroomPayload | null>(currentClassroom);
  const [pptPreview, setPptPreview] = useState<GenerationSession['pptPreview']>(null);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [loading, setLoading] = useState(!currentClassroom);
  const [generatedVideoUrl, setGeneratedVideoUrl] = useState<string | null>(null);
  const [videoStatusText, setVideoStatusText] = useState<string | null>(null);
  const [favorited, setFavorited] = useState(false);
  const [shareLabel, setShareLabel] = useState('');
  const [activeSceneId, setActiveSceneId] = useState<string | undefined>(currentClassroom?.scenes?.[0]?.id);

  const syncLearningPathScene = useCallback((sceneId: string) => {
    setActiveSceneId(sceneId);
  }, []);

  const syncInitialScene = useCallback((data: ClassroomPayload) => {
    setActiveSceneId(data.scenes?.[0]?.id);
  }, []);
  const text = language === 'zh-CN'
    ? {
        back: '返回',
        loadingEyebrow: '加载课堂中',
        loadingTitle: '正在准备课堂运行界面',
        loadingDesc: '正在恢复场景、资料来源与智能体元数据。',
        unavailableEyebrow: '课堂不可用',
        unavailableTitle: '未找到课堂数据',
        unavailableDesc: '请返回首页重新发起一次生成。',
        videoReady: '已生成视频，可直接播放或反复观看。',
        videoGenerating: '视频仍在生成中，完成后会自动显示。',
        videoFailed: '视频生成失败，可返回重试。',
        videoPollingFailed: '视频状态获取失败，可稍后刷新页面。',
      }
    : language === 'es-ES'
      ? {
          back: 'Volver',
          loadingEyebrow: 'Cargando aula',
          loadingTitle: 'Preparando la interfaz de clase',
          loadingDesc: 'Restaurando escenas, fuentes y metadatos de agentes.',
          unavailableEyebrow: 'Aula no disponible',
          unavailableTitle: 'No se encontraron datos del aula',
          unavailableDesc: 'Vuelve a la página principal e inicia una nueva generación.',
          videoReady: 'El video generado está listo. Puedes reproducirlo cuando quieras.',
          videoGenerating: 'El video aún se está generando y aparecerá automáticamente.',
          videoFailed: 'La generación de video falló. Puedes volver a intentarlo desde el inicio.',
          videoPollingFailed: 'No se pudo actualizar el estado del video. Inténtalo de nuevo más tarde.',
        }
    : {
        back: 'Back',
        loadingEyebrow: 'Loading classroom',
        loadingTitle: 'Preparing runtime shell',
        loadingDesc: 'Rehydrating scenes, sources, and agent metadata.',
        unavailableEyebrow: 'Classroom unavailable',
        unavailableTitle: 'No classroom payload found',
        unavailableDesc: 'Return to the home page and start a new generation run.',
        videoReady: 'Generated video is ready. You can replay it anytime.',
        videoGenerating: 'Video is still rendering and will appear automatically.',
        videoFailed: 'Video generation failed. You can retry from home.',
        videoPollingFailed: 'Unable to refresh video status right now. Try again later.',
      };

  const lastLoadedIdRef = useRef<string | null>(null);
  useEffect(() => {
    document.body.classList.add('mymaic-classroom-active');
    return () => document.body.classList.remove('mymaic-classroom-active');
  }, []);
  useEffect(() => {
    if (!params.id) return;
    if (lastLoadedIdRef.current === params.id) {
      return;
    }
    lastLoadedIdRef.current = params.id;

    let cancelled = false;
    const load = async () => {
      if (currentClassroom?.id !== params.id) {
        setLoading(true);
        setClassroom(null);
        setPptPreview(null);
        setVoiceEnabled(true);
      }

      const sessionForVoice = loadGenerationSession();
      const persistedPptPreview = loadClassroomPptPreview(params.id);
      // Order: this browser's own run, then the copy stored with the classroom, then the local
      // per-classroom cache. The server copy is what makes a classroom playable on another
      // device; a resolved preview is written back so later opens skip the fallback chain.
      const resolvePptPreview = (fromPayload?: GenerationSession['pptPreview']) => {
        const fromSession = sessionForVoice?.classroomId === params.id ? sessionForVoice.pptPreview ?? null : null;
        const resolved = fromSession ?? fromPayload ?? persistedPptPreview ?? null;
        if (resolved) saveClassroomPptPreview(params.id, resolved);
        return resolved;
      };

      if (currentClassroom?.id === params.id) {
        if (sessionForVoice?.classroomId === params.id) {
          setVoiceEnabled(sessionForVoice.draft.includeVoice);
        }
        setPptPreview(resolvePptPreview(currentClassroom.pptPreview ?? null));
        syncInitialScene(currentClassroom);
        setClassroom(currentClassroom);
        setLoading(false);
        return;
      }

      const local = loadClassroomSnapshot(params.id);
      if (local) {
        if (sessionForVoice?.classroomId === params.id) {
          setVoiceEnabled(sessionForVoice.draft.includeVoice);
        }
        setPptPreview(resolvePptPreview());
        useClassroomStore.getState().setClassroom(local);
        setClassroom(local);
        syncInitialScene(local);
        setLoading(false);
        return;
      }

      try {
        const response = await fetch(`/api/classroom/${params.id}`);
        if (!response.ok || cancelled) {
          throw new Error('Classroom not found');
        }

        const payload = (await response.json()) as { classroom: ClassroomPayload };
        if (sessionForVoice?.classroomId === params.id) {
          setVoiceEnabled(sessionForVoice.draft.includeVoice);
        }
        setPptPreview(resolvePptPreview(payload.classroom.pptPreview ?? null));
        useClassroomStore.getState().setClassroom(payload.classroom);
        setClassroom(payload.classroom);
        syncInitialScene(payload.classroom);
      } catch {
        const session = loadGenerationSession();
        const recent = loadRecentClassrooms();
        const recovered = recent.find((item) => item.id === params.id);
        if (session?.classroomId === params.id) {
          setVoiceEnabled(session.draft.includeVoice);
          setPptPreview(resolvePptPreview(session.pptPreview ?? null));
          const sessionClassroom: ClassroomPayload = {
            id: params.id,
            title: session.classroomTitle,
            subject: language === 'zh-CN' ? 'AI 课堂' : language === 'es-ES' ? 'Clase de IA' : 'AI Lesson',
            updatedAt: Date.now(),
            sceneCount: session.scenes?.length ?? 4,
            maxDiscussionRounds: session.draft.agentConfig?.maxDiscussionRounds,
            scenes:
              session.scenes ??
              buildScenesFromDraft({
                requirement: session.classroomTitle,
                language: session.draft.language,
                webSearch: session.draft.webSearch,
                includeVoice: session.draft.includeVoice,
                includeVideoSearch: session.draft.includeVideoSearch,
                includeVideoGeneration: session.draft.includeVideoGeneration,
                agentConfig: session.draft.agentConfig,
              }),
            agents: buildAgentsFromDraft(session.draft),
            sources: [],
          };
          setClassroom(sessionClassroom);
          syncInitialScene(sessionClassroom);
        } else if (recovered) {
          setVoiceEnabled(true);
          setPptPreview(persistedPptPreview);
          const recoveredClassroom: ClassroomPayload = {
            id: recovered.id,
            title: recovered.title,
            subject: recovered.subject,
            updatedAt: recovered.updatedAt,
            sceneCount: recovered.sceneCount,
            scenes: buildScenesFromDraft({
              requirement: recovered.title,
              language,
              webSearch: true,
              includeVoice: true,
              includeVideoSearch: true,
              includeVideoGeneration: false,
            }),
            agents: buildAgentsFromDraft({
              requirement: recovered.title,
              language,
              webSearch: true,
              includeVoice: true,
              includeVideoSearch: true,
              includeVideoGeneration: false,
            }),
            sources: [],
          };
          setClassroom(recoveredClassroom);
          syncInitialScene(recoveredClassroom);
        } else if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1' || window.location.hostname === '::1' || window.location.hostname === '[::1]')) {
          // Dev fallback: seed mock classroom so ClassroomShell renders
          const devSeed: ClassroomPayload = {
            id: params.id,
            title: '强化学习决策模拟课',
            subject: '计算机科学',
            updatedAt: Date.now(),
            sceneCount: 4,
            scenes: buildScenesFromDraft({
              requirement: '强化学习决策模拟',
              language: 'zh-CN',
              webSearch: true,
              includeVoice: true,
              includeVideoSearch: false,
              includeVideoGeneration: false,
            }),
            agents: buildAgentsFromDraft({
              requirement: '强化学习决策模拟',
              language: 'zh-CN',
              webSearch: true,
              includeVoice: true,
              includeVideoSearch: false,
              includeVideoGeneration: false,
            }),
            sources: [],
          };
          setClassroom(devSeed);
          syncInitialScene(devSeed);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [params.id, currentClassroom, language, syncInitialScene]);

  useEffect(() => {
    if (!params.id) return;

    setGeneratedVideoUrl(null);
    setVideoStatusText(null);

    // The classroom record is the cross-device source of truth; the local cache and the live task
    // poll only fill the gap for classrooms generated before the video was persisted.
    const session = loadGenerationSession();
    const sessionMatches = session?.classroomId === params.id;
    let stopped = false;
    let attempts = 0;
    const maxAttempts = 40;
    let pollTaskId: string | undefined;

    const adoptVideo = (url: string, meta?: { mode?: VideoGenerationTask['mode']; renderEngine?: VideoGenerationTask['renderEngine']; taskId?: string } | null) => {
      setGeneratedVideoUrl(url);
      setVideoStatusText(text.videoReady);
      saveGeneratedClassroomVideo({
        classroomId: params.id,
        classroomTitle: classroom?.title ?? (sessionMatches ? session?.classroomTitle : undefined) ?? params.id,
        outputUrl: url,
        mode: meta?.mode,
        renderEngine: meta?.renderEngine,
        taskId: meta?.taskId,
        updatedAt: Date.now(),
      });
    };

    const resolveVideoSource = async () => {
      const cached = loadGeneratedClassroomVideos()[params.id];
      const persisted = classroom?.id === params.id ? classroom.generatedVideo ?? null : null;
      const knownUrl = persisted?.outputUrl ?? cached?.outputUrl ?? null;
      if (knownUrl) {
        adoptVideo(knownUrl, persisted);
        return;
      }

      // A local snapshot may predate the video being written to the record, so ask the record
      // before concluding there is nothing to play.
      const response = await fetch(`/api/classroom/${params.id}`, { cache: 'no-store' }).catch(() => null);
      if (stopped) return;
      if (response?.ok) {
        const json = (await response.json().catch(() => null)) as { classroom?: ClassroomPayload } | null;
        const record = json?.classroom;
        if (record?.generatedVideo?.outputUrl) {
          adoptVideo(record.generatedVideo.outputUrl, record.generatedVideo);
          return;
        }
        if (record?.videoTaskId) pollTaskId = record.videoTaskId;
      }

      if (!pollTaskId) {
        pollTaskId = sessionMatches && session?.videoGenerationTaskId
          ? session.videoGenerationTaskId
          : classroom?.id === params.id
            ? classroom.videoTaskId
            : undefined;
      }
      if (pollTaskId) void poll();
    };

    const poll = async () => {
      if (stopped || generatedVideoUrl) return;
      attempts += 1;

      try {
        if (!pollTaskId) return;
        const response = await fetch(`/api/video-generation/task/${pollTaskId}`);
        if (!response.ok) {
          if (attempts >= maxAttempts) {
            setVideoStatusText(text.videoPollingFailed);
          }
          return;
        }

        const payload = (await response.json()) as {
          task?: Pick<VideoGenerationTask, 'id' | 'status' | 'outputUrl' | 'mode' | 'renderEngine' | 'error'>;
        };
        const task = payload.task;
        if (!task) return;

        if (task.status === 'completed' && task.outputUrl) {
          setGeneratedVideoUrl(task.outputUrl);
          setVideoStatusText(text.videoReady);
          saveGeneratedClassroomVideo({
            classroomId: params.id,
            classroomTitle: sessionMatches ? session.classroomTitle : classroom?.title ?? params.id,
            outputUrl: task.outputUrl,
            mode: task.mode,
            renderEngine: task.renderEngine,
            taskId: task.id,
            updatedAt: Date.now(),
          });
          // Persist it with the classroom so the next device (or a cleared cache) still has a
          // playable video instead of a dimmed control.
          void fetch(`/api/classroom/${params.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              generatedVideo: {
                outputUrl: task.outputUrl,
                taskId: task.id,
                mode: task.mode,
                renderEngine: task.renderEngine,
              },
            }),
          }).catch(() => undefined);
          return;
        }

        if (task.status === 'failed') {
          setVideoStatusText(task.error || text.videoFailed);
          return;
        }

        setVideoStatusText(text.videoGenerating);
      } catch {
        if (attempts >= maxAttempts) {
          setVideoStatusText(text.videoPollingFailed);
        }
      }

      if (attempts < maxAttempts) {
        window.setTimeout(() => {
          void poll();
        }, 5000);
      }
    };

    void resolveVideoSource();

    return () => {
      stopped = true;
    };
  }, [classroom, generatedVideoUrl, params.id, text.videoFailed, text.videoGenerating, text.videoPollingFailed, text.videoReady]);

  if (!isReady) {
    return (
      <>
        <main className="uds-page-skeleton" aria-busy="true" aria-label="Loading" />
        <SubscribeFooter locale={language} />
      </>
    );
  }

  return (
    <>
    <main className="classroom-page classroom-page--runtime plat-page-enter">
      {loading ? (
        <section className="plat-classroom-loading">
          <div className="plat-classroom-loading__content">
            <div className="plat-classroom-loading__spinner">
              <div className="plat-classroom-loading__ring" />
            </div>
            <p className="plat-classroom-loading__eyebrow">{text.loadingEyebrow}</p>
            <h1 className="plat-classroom-loading__title">{text.loadingTitle}</h1>
            <p className="plat-classroom-loading__desc">{text.loadingDesc}</p>
            <div className="plat-classroom-loading__progress">
              <div className="plat-classroom-loading__bar" />
            </div>
          </div>
        </section>
      ) : classroom ? (
        <>
          <div className="plat-classroom-topbar">
            <Link href="/" className="plat-classroom-topbar__back">
              ← {text.back}
            </Link>
            <span className="plat-classroom-topbar__title">{classroom.title}</span>
            <span className="plat-classroom-topbar__scenes">
              {classroom.scenes?.length ?? 0} {language === 'zh-CN' ? '个场景' : language === 'es-ES' ? 'escenas' : 'scenes'}
            </span>
            <button
              type="button"
              className="plat-classroom-topbar__back"
              aria-pressed={favorited}
              title={favorited
                ? (language === 'zh-CN' ? '取消收藏' : language === 'es-ES' ? 'Quitar de favoritos' : 'Remove from favorites')
                : (language === 'zh-CN' ? '收藏这堂课' : language === 'es-ES' ? 'Guardar en favoritos' : 'Save to favorites')}
              onClick={() => {
                const next = toggleFavorite(classroom.id, classroom.title);
                setFavorited(next);
              }}
            >
              <Star size={16} fill={favorited ? 'currentColor' : 'none'} />
              {favorited
                ? (language === 'zh-CN' ? '已收藏' : language === 'es-ES' ? 'Guardado' : 'Saved')
                : (language === 'zh-CN' ? '收藏' : language === 'es-ES' ? 'Guardar' : 'Save')}
            </button>
            <button
              type="button"
              className="plat-classroom-topbar__back"
              onClick={async () => {
                const copy = {
                  zh: { idle: '分享', done: '链接已复制', fail: '分享失败' },
                  es: { idle: 'Compartir', done: 'Enlace copiado', fail: 'No se pudo compartir' },
                  en: { idle: 'Share', done: 'Link copied', fail: 'Share failed' },
                }[language === 'zh-CN' ? 'zh' : language === 'es-ES' ? 'es' : 'en'];
                setShareLabel(copy.idle);
                try {
                  const response = await fetch(`/api/classroom/${encodeURIComponent(classroom.id)}/share`, { method: 'POST' });
                  if (!response.ok) throw new Error('failed');
                  const payload = await response.json();
                  const url = `${window.location.origin}${payload.path}`;
                  if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(url);
                  else window.prompt(copy.idle, url);
                  setShareLabel(copy.done);
                } catch {
                  setShareLabel(copy.fail);
                }
                window.setTimeout(() => setShareLabel(''), 2500);
              }}
            >
              {shareLabel || (language === 'zh-CN' ? '分享' : language === 'es-ES' ? 'Compartir' : 'Share')}
            </button>
          </div>
          <ClassroomShell
            classroomId={classroom.id}
            title={classroom.title}
            subject={classroom.subject}
            scenes={classroom.scenes}
            agents={classroom.agents}
            sources={classroom.sources}
            initialInteraction={classroom.interaction}
            pptPreview={pptPreview}
            voiceEnabled={voiceEnabled}
            language={language}
            activeSceneId={activeSceneId}
            onSceneChange={syncLearningPathScene}
            generatedVideoUrl={generatedVideoUrl || undefined}
            generatedVideoStatus={videoStatusText || undefined}
            maxDiscussionRounds={classroom.maxDiscussionRounds}
          />
        </>
      ) : (
        <section className="plat-classroom-empty">
          <div className="plat-classroom-empty__content">
            <div className="plat-classroom-empty__icon"><BookOpen size={40} strokeWidth={1.5} /></div>
            <p className="plat-classroom-empty__eyebrow">{text.unavailableEyebrow}</p>
            <h1 className="plat-classroom-empty__title">{text.unavailableTitle}</h1>
            <p className="plat-classroom-empty__desc">{text.unavailableDesc}</p>
            <Link href="/" className="plat-classroom-empty__cta">{text.back}</Link>
          </div>
        </section>
      )}
    </main>
    <SubscribeFooter locale={language} />
    </>
  );
}
