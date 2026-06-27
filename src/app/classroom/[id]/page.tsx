'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams } from 'next/navigation';
import { ClassroomShell } from '@/components/classroom-shell';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';
import { buildAgentsFromDraft, buildScenesFromDraft } from '@/lib/mock';
import {
  loadClassroomPptPreview,
  loadClassroomSnapshot,
  loadGeneratedClassroomVideos,
  loadGenerationSession,
  loadRecentClassrooms,
  saveGeneratedClassroomVideo,
} from '@/lib/storage';
import { useClassroomStore } from '@/lib/store/classroom';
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

      if (currentClassroom?.id === params.id) {
        if (sessionForVoice?.classroomId === params.id) {
          setVoiceEnabled(sessionForVoice.draft.includeVoice);
          setPptPreview(sessionForVoice.pptPreview ?? persistedPptPreview);
        } else {
          setPptPreview(persistedPptPreview);
        }
        syncInitialScene(currentClassroom);
        setClassroom(currentClassroom);
        setLoading(false);
        return;
      }

      const local = loadClassroomSnapshot(params.id);
      if (local) {
        if (sessionForVoice?.classroomId === params.id) {
          setVoiceEnabled(sessionForVoice.draft.includeVoice);
          setPptPreview(sessionForVoice.pptPreview ?? persistedPptPreview);
        } else {
          setPptPreview(persistedPptPreview);
        }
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
          setPptPreview(sessionForVoice.pptPreview ?? persistedPptPreview);
        } else {
          setPptPreview(persistedPptPreview);
        }
        useClassroomStore.getState().setClassroom(payload.classroom);
        setClassroom(payload.classroom);
        syncInitialScene(payload.classroom);
      } catch {
        const session = loadGenerationSession();
        const recent = loadRecentClassrooms();
        const recovered = recent.find((item) => item.id === params.id);
        if (session?.classroomId === params.id) {
          setVoiceEnabled(session.draft.includeVoice);
          setPptPreview(session.pptPreview ?? persistedPptPreview);
          const sessionClassroom: ClassroomPayload = {
            id: params.id,
            title: session.classroomTitle,
            subject: language === 'zh-CN' ? 'AI 课堂' : language === 'es-ES' ? 'Clase de IA' : 'AI Lesson',
            updatedAt: Date.now(),
            sceneCount: session.scenes?.length ?? 4,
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

    const cached = loadGeneratedClassroomVideos()[params.id];
    if (cached?.outputUrl) {
      setGeneratedVideoUrl(cached.outputUrl);
      setVideoStatusText(text.videoReady);
    }

    const session = loadGenerationSession();
    if (session?.classroomId !== params.id || !session.videoGenerationTaskId) {
      return;
    }

    let stopped = false;
    let attempts = 0;
    const maxAttempts = 40;

    const poll = async () => {
      if (stopped || generatedVideoUrl) return;
      attempts += 1;

      try {
        const response = await fetch(`/api/video-generation/task/${session.videoGenerationTaskId}`);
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
            classroomId: session.classroomId,
            classroomTitle: session.classroomTitle,
            outputUrl: task.outputUrl,
            mode: task.mode,
            renderEngine: task.renderEngine,
            taskId: task.id,
            updatedAt: Date.now(),
          });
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

    void poll();

    return () => {
      stopped = true;
    };
  }, [generatedVideoUrl, params.id, text.videoFailed, text.videoGenerating, text.videoPollingFailed, text.videoReady]);

  if (!isReady) {
    return <main className="classroom-page classroom-page--runtime" />;
  }

  return (
    <main className="classroom-page classroom-page--runtime">
      {loading ? (
        <section className="preview-card preview-card--empty">
          <p className="eyebrow">{text.loadingEyebrow}</p>
          <h1>{text.loadingTitle}</h1>
          <p>{text.loadingDesc}</p>
        </section>
      ) : classroom ? (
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
        />
      ) : (
        <section className="preview-card preview-card--empty">
          <p className="eyebrow">{text.unavailableEyebrow}</p>
          <h1>{text.unavailableTitle}</h1>
          <p>{text.unavailableDesc}</p>
        </section>
      )}
    </main>
  );
}
