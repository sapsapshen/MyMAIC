'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { Presentation } from 'lucide-react';
import { IslandTask } from '@/components/island/island-task';
import { getIslandCopy } from '@/components/island/island-copy';
import { islandLightAccent } from '@/components/island/island-palette';
import { hasPaidTeacherAccess, type AuthSessionView } from '@/lib/account';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';
import { SubscribeFooter } from '@/components/subscribe-footer';
import { buildPptPreviewDocument } from '@/lib/ppt-preview';
import { loadGenerationSession, saveGenerationSession } from '@/lib/storage';
import type { GenerationSession, PptGenerationTask } from '@/lib/types';
import { SlideVisualPanel } from '@/components/slide-visual-panel';

interface PptGenerateSubmitResponse {
  task: PptGenerationTask;
  error?: string;
}

interface PptTaskQueryResponse {
  task: PptGenerationTask;
  error?: string;
}

interface PptSubmitLockState {
  fingerprint: string;
  startedAt: number;
  taskId?: string;
  requestKey?: string;
}

const PPT_SUBMIT_LOCK_KEY = 'mymaic:ppt-submit-lock';
const PPT_SUBMIT_LOCK_TTL_MS = 8_000;

interface PptSubmissionDescriptor {
  fingerprint: string;
  requestKey: string;
  classroomTitle: string;
  draft: GenerationSession['draft'];
  providerSettings: GenerationSession['providerSettings'];
}

interface PptSubmitAttemptResult {
  task?: PptGenerationTask;
  error?: string;
}

const pptSubmitAttemptStore = new Map<string, Promise<PptSubmitAttemptResult>>();

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }

  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, entryValue]) => entryValue !== undefined)
      .sort(([left], [right]) => left.localeCompare(right));
    return `{${entries.map(([key, entryValue]) => `${JSON.stringify(key)}:${stableStringify(entryValue)}`).join(',')}}`;
  }

  return JSON.stringify(value);
}

function loadPptSubmitLock(): PptSubmitLockState | null {
  if (typeof window === 'undefined') return null;

  const raw = window.sessionStorage.getItem(PPT_SUBMIT_LOCK_KEY);
  if (!raw) return null;

  try {
    return JSON.parse(raw) as PptSubmitLockState;
  } catch {
    return null;
  }
}

function savePptSubmitLock(state: PptSubmitLockState) {
  if (typeof window === 'undefined') return;
  window.sessionStorage.setItem(PPT_SUBMIT_LOCK_KEY, JSON.stringify(state));
}

function clearPptSubmitLock(expectedFingerprint?: string) {
  if (typeof window === 'undefined') return;
  const current = loadPptSubmitLock();
  if (expectedFingerprint && current?.fingerprint !== expectedFingerprint) {
    return;
  }
  window.sessionStorage.removeItem(PPT_SUBMIT_LOCK_KEY);
}

function getOrCreatePptSubmitAttempt(descriptor: PptSubmissionDescriptor) {
  const existing = pptSubmitAttemptStore.get(descriptor.requestKey);
  if (existing) {
    return existing;
  }

  const attemptPromise = (async (): Promise<PptSubmitAttemptResult> => {
    const response = await fetch('/api/video-generation/ppt/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        draft: descriptor.draft,
        classroomTitle: descriptor.classroomTitle,
        providerSettings: descriptor.providerSettings,
        requestKey: descriptor.requestKey,
      }),
    });

    const payload = (await response.json().catch(() => ({}))) as Partial<PptGenerateSubmitResponse>;
    if (!response.ok || !payload.task) {
      return {
        error: payload.error || 'PPTX generation failed.',
      };
    }

    return {
      task: payload.task,
    };
  })();

  pptSubmitAttemptStore.set(descriptor.requestKey, attemptPromise);
  return attemptPromise;
}

function getStoredLanguage(): 'zh-CN' | 'en-US' | 'es-ES' {
  if (typeof window === 'undefined') return 'en-US';
  const stored = window.localStorage.getItem('mymaic:ui-language');
  if (stored === 'zh-CN' || stored === 'en-US' || stored === 'es-ES') return stored;
  return 'en-US';
}

function PptxLoadingFallback() {
  const lang = getStoredLanguage();
  const label = lang === 'zh-CN' ? '加载中…' : lang === 'es-ES' ? 'Cargando…' : 'Loading…';
  return <div className="pptx-preview-loading">{label}</div>;
}

export default function PptxPreviewPage() {
  return (
    <Suspense fallback={<PptxLoadingFallback />}>
      <PptxPreviewContent />
    </Suspense>
  );
}

function PptxPreviewContent() {
  const router = useRouter();
  const { isReady, language } = useUiPreferences();
  const searchParams = useSearchParams();
  const [authSession, setAuthSession] = useState<AuthSessionView | null>(null);
  const [session, setSession] = useState<GenerationSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [task, setTask] = useState<PptGenerationTask | null>(null);
  const [taskId, setTaskId] = useState<string | null>(null);
  const [pollAttemptKey, setPollAttemptKey] = useState(0);
  const [selectedSlideIndex, setSelectedSlideIndex] = useState(0);
  const submitFingerprintRef = useRef<string | null>(null);
  const submitStartedRef = useRef<string | null>(null);
  const latestSessionRef = useRef<GenerationSession | null>(null);
  const autoStart = searchParams.get('autostart') === '1';
  const requestedNextPath = searchParams.get('next') || '';
  const nextPath = requestedNextPath.startsWith('/generation-preview')
    ? requestedNextPath
    : '/generation-preview';
  const sessionId = session?.id ?? null;
  const sessionClassroomId = session?.classroomId ?? null;
  const sessionClassroomTitle = session?.classroomTitle ?? null;
  const sessionDraft = session?.draft;
  const sessionProviderSettings = session?.providerSettings;
  const sessionTaskId = session?.pptGenerationTaskId ?? null;
  const hasPptDeckOutput = Boolean(session?.pptDeck?.outputUrl);
  const canDownloadGeneratedPpt = hasPaidTeacherAccess(authSession?.user);

  latestSessionRef.current = session;

  useEffect(() => {
    let active = true;

    async function loadAuthSession() {
      try {
        const response = await fetch('/api/auth/session', { cache: 'no-store' });
        const payload = await response.json().catch(() => null) as { session?: AuthSessionView } | null;
        if (active) {
          setAuthSession(payload?.session ?? null);
        }
      } catch {
        if (active) {
          setAuthSession(null);
        }
      }
    }

    void loadAuthSession();
    return () => {
      active = false;
    };
  }, []);

  const submissionDescriptor = useMemo<PptSubmissionDescriptor | null>(() => {
    if (!sessionId || !sessionClassroomId || !sessionClassroomTitle || !sessionDraft || hasPptDeckOutput) {
      return null;
    }

    return {
      fingerprint: stableStringify({
        classroomId: sessionClassroomId,
        classroomTitle: sessionClassroomTitle,
        draft: sessionDraft,
        providerSettings: sessionProviderSettings,
      }),
      requestKey: `ppt-preview:${sessionId}`,
      classroomTitle: sessionClassroomTitle,
      draft: sessionDraft,
      providerSettings: sessionProviderSettings,
    };
  }, [
    hasPptDeckOutput,
    sessionClassroomId,
    sessionClassroomTitle,
    sessionDraft,
    sessionId,
    sessionProviderSettings,
  ]);

  const applyTaskResult = (currentSession: GenerationSession, completedTask: PptGenerationTask) => {
    if (!completedTask.result) return;
    clearPptSubmitLock();
    const nextSession: GenerationSession = {
      ...currentSession,
      pptDeck: completedTask.result.ppt,
      pptPreview: completedTask.result.preview ?? null,
      videoGenerationTaskId: completedTask.result.videoTaskId || currentSession.videoGenerationTaskId,
      pptGenerationTaskId: undefined,
    };
    saveGenerationSession(nextSession);
    setSession(nextSession);
    setTaskId(null);
    setTask(completedTask);
    setIsLoading(false);
    setError(null);
  };

  useEffect(() => {
    const loaded = loadGenerationSession();
    const submitLock = loadPptSubmitLock();
    const recoveredTaskId = loaded?.pptGenerationTaskId || submitLock?.taskId || null;
    setSession(loaded);
    setTaskId(recoveredTaskId);

    if (loaded && recoveredTaskId && loaded.pptGenerationTaskId !== recoveredTaskId) {
      const recoveredSession: GenerationSession = {
        ...loaded,
        pptGenerationTaskId: recoveredTaskId,
      };
      saveGenerationSession(recoveredSession);
      setSession(recoveredSession);
    }
  }, []);

  useEffect(() => {
    if (!sessionId) {
      submitFingerprintRef.current = null;
      submitStartedRef.current = null;
      setIsLoading(false);
      return;
    }

    if (hasPptDeckOutput) {
      submitFingerprintRef.current = null;
      submitStartedRef.current = null;
      setIsLoading(false);
      setTaskId(null);
      return;
    }

    const activeTaskId = taskId || sessionTaskId || null;

    if (activeTaskId) {
      if (taskId !== activeTaskId) {
        setTaskId(activeTaskId);
      }
      setIsLoading(true);
      return;
    }

    if (!submissionDescriptor) {
      return;
    }

    const { fingerprint: submissionFingerprint, requestKey } = submissionDescriptor;

    if (submitStartedRef.current === requestKey) {
      setIsLoading(true);
      return;
    }

    const existingSubmitLock = loadPptSubmitLock();
    if (
      existingSubmitLock?.fingerprint === submissionFingerprint
      && existingSubmitLock.requestKey === requestKey
      && Date.now() - existingSubmitLock.startedAt < PPT_SUBMIT_LOCK_TTL_MS
    ) {
      if (existingSubmitLock.taskId && existingSubmitLock.taskId !== activeTaskId) {
        setTaskId(existingSubmitLock.taskId);
      }
      setIsLoading(true);
      return;
    }

    if (submitFingerprintRef.current === submissionFingerprint) {
      setIsLoading(true);
      return;
    }

    submitFingerprintRef.current = submissionFingerprint;
    submitStartedRef.current = requestKey;
    savePptSubmitLock({
      fingerprint: submissionFingerprint,
      startedAt: Date.now(),
      taskId: taskId || undefined,
      requestKey,
    });

    const submitTask = async () => {
      try {
        setIsLoading(true);
        setError(null);
        const attemptResult = await getOrCreatePptSubmitAttempt(submissionDescriptor);
        if (!attemptResult.task) {
          throw new Error(attemptResult.error || text.generationFailed);
        }

        const submittedTask = attemptResult.task;

        savePptSubmitLock({
          fingerprint: submissionFingerprint,
          startedAt: Date.now(),
          taskId: submittedTask.id,
          requestKey,
        });

        if (submitFingerprintRef.current !== submissionFingerprint) {
          return;
        }

        setTask(submittedTask);
        setTaskId(submittedTask.id);

        const currentSession = latestSessionRef.current;
        if (!currentSession) {
          return;
        }

        const nextSession: GenerationSession = {
          ...currentSession,
          pptGenerationTaskId: submittedTask.id,
        };
        saveGenerationSession(nextSession);
        setSession(nextSession);

        if (submittedTask.status === 'completed' && submittedTask.result) {
          applyTaskResult(nextSession, submittedTask);
        }
      } catch (generationError) {
        if (submitFingerprintRef.current !== submissionFingerprint) {
          return;
        }
        // Clear the cached attempt so the next retry makes a fresh API call.
        pptSubmitAttemptStore.delete(requestKey);
        submitFingerprintRef.current = null;
        submitStartedRef.current = null;
        clearPptSubmitLock(submissionFingerprint);
        setError(generationError instanceof Error ? generationError.message : text.generationFailed);
        setIsLoading(false);
      }
    };

    void submitTask();
  }, [hasPptDeckOutput, pollAttemptKey, sessionId, sessionTaskId, submissionDescriptor, taskId]);

  useEffect(() => {
    if (!sessionId || !taskId || hasPptDeckOutput) {
      return;
    }

    let cancelled = false;
    const startedAt = Date.now();

    const clearPollingState = (message: string) => {
      clearPptSubmitLock();
      setError(message);
      setIsLoading(false);
    };

    const pollTask = async () => {
      if (cancelled) return;

      try {
        const response = await fetch(`/api/video-generation/ppt/task/${taskId}`, {
          cache: 'no-store',
        });
        const payload = (await response.json().catch(() => ({}))) as Partial<PptTaskQueryResponse>;

        if (!response.ok || !payload.task) {
          throw new Error(payload.error || text.fetchTaskFailed);
        }

        if (cancelled) return;
        const nextTask = payload.task;
        setTask(nextTask);

        if (nextTask.status === 'completed' && nextTask.result) {
          cancelled = true;
          const currentSession = latestSessionRef.current;
          if (!currentSession) {
            // Session was lost (e.g. storage cleared); surface an error instead of freezing.
            setIsLoading(false);
            setError(text.sessionExpired);
            return;
          }
          applyTaskResult(currentSession, nextTask);
          return;
        }

        if (nextTask.status === 'failed') {
          cancelled = true;
          const message = nextTask.error || text.generationFailed;
          clearPollingState(message);
          return;
        }

        if (Date.now() - startedAt > 300000) {
          cancelled = true;
          throw new Error(text.pollingTimeout);
        }
      } catch (pollError) {
        if (cancelled) return;
        cancelled = true;
        clearPptSubmitLock();
        setError(
          pollError instanceof Error ? pollError.message : text.fetchTaskFailed,
        );
        setIsLoading(false);
      }
    };

    const timer = window.setInterval(() => {
      void pollTask();
    }, 1200);

    void pollTask();

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [hasPptDeckOutput, pollAttemptKey, sessionId, taskId]);

  useEffect(() => {
    if (!autoStart) return;
    if (!session?.pptDeck?.outputUrl) return;
    if (isLoading || error) return;

    const timer = window.setTimeout(() => {
      router.replace(nextPath);
    }, 250);

    return () => window.clearTimeout(timer);
  }, [autoStart, error, isLoading, nextPath, router, session?.pptDeck?.outputUrl]);

  const phaseIndex = useMemo(() => {
    switch (task?.stage) {
      case 'llm':
        return 1;
      case 'pptx':
        return 2;
      case 'preview':
        return 3;
      case 'done':
        return 4;
      case 'init':
      default:
        return 0;
    }
  }, [task?.stage]);

  const text = language === 'zh-CN'
    ? {
        missingEyebrow: '会话缺失',
        missingTitle: '未找到可预览的 PPTX 会话',
        missingDesc: '请先回首页填写需求，再点“预览 PPTX”。',
        backHome: '返回首页',
        goGeneration: '进入生成页',
        missingHint: '先在这里确认幻灯片结构与讲解旁白，再进入课堂生成。',
        back: '返回',
        eyebrow: 'PPTX 预览',
        title: '先看 PPTX，再决定是否生成课堂',
        desc: autoStart
          ? '系统正在生成并校验 PPTX，完成后会继续。'
          : '',
        loading: '正在生成 PPTX 预览...',
        processTitle: 'PPTX 生成过程',
        processHint: autoStart
          ? '由“生成课堂”自动触发，完成后继续。'
          : '这里只生成预览，不会继续生成课堂或视频。',
        processSteps: ['初始化请求', '解析课程草稿', '构建幻灯片结构', '写入 PPTX 文件', '预览已就绪'],
        download: '下载 PPTX',
        generateClassroom: '生成课堂',
        pagePreview: '页面预览',
        thumbnails: '缩略图',
        chapter: '章节',
        uploadedSource: '当前使用上传的 PPT 源文件。',
        generatedSource: '当前使用平台生成的 PPTX。',
        noSlidePreview: '上传文件暂不支持页内预览，请下载查看。',
        extractedPreview: '以下为上传 PPTX 的文本预览。',
        narration: '讲解旁白',
        bulletFallback: '本页暂无要点',
        generationFailed: 'PPTX 生成失败。',
        fetchTaskFailed: '获取 PPT 生成任务失败。',
        sessionExpired: '会话已过期，请刷新页面后重试。',
        pollingTimeout: 'PPTX 生成状态轮询超时，请重试。',
      }
    : language === 'es-ES'
      ? {
          missingEyebrow: 'Sesion no encontrada',
          missingTitle: 'No se encontro una sesion para vista previa PPTX',
          missingDesc: 'Vuelve al inicio, completa el objetivo y pulsa "Vista previa PPTX".',
          backHome: 'Volver al inicio',
          goGeneration: 'Ir a generacion',
          missingHint: 'Confirma aqui la estructura de las diapositivas y la narracion antes de generar el aula.',
          back: 'Volver',
          eyebrow: 'Vista previa PPTX',
          title: 'Revisa el PPTX antes de generar',
          desc: autoStart
            ? 'El sistema esta generando y validando el PPTX. Luego continuara.'
            : '',
          loading: 'Generando vista previa PPTX...',
          processTitle: 'Proceso de generacion PPTX',
          processHint: autoStart
            ? 'La ejecucion viene de Generar Aula y seguira cuando el PPTX este listo.'
            : 'Aqui solo se genera la vista previa.',
          processSteps: ['Inicializar solicitud', 'Analizar borrador', 'Construir estructura de diapositivas', 'Escribir archivo PPTX', 'Vista previa lista'],
          download: 'Descargar PPTX',
          generateClassroom: 'Generar aula',
          pagePreview: 'Vista de pagina',
          thumbnails: 'Miniaturas',
          chapter: 'Capitulo',
          uploadedSource: 'Esta sesion usa un PPT subido por el usuario.',
          generatedSource: 'Esta sesion usa un PPTX generado por la plataforma.',
          noSlidePreview: 'El archivo subido no tiene vista previa integrada. Descargalo para revisarlo.',
          extractedPreview: 'Vista previa de texto del PPTX subido.',
          narration: 'Narracion',
          bulletFallback: 'No hay puntos clave en esta diapositiva',
          generationFailed: 'Fallo la generacion del PPTX.',
          fetchTaskFailed: 'No se pudo obtener la tarea de generacion de PPT.',
          sessionExpired: 'La sesion expiro. Recarga la pagina e intenta de nuevo.',
          pollingTimeout: 'El seguimiento del estado de generacion PPTX expiro. Intenta de nuevo.',
        }
    : {
        missingEyebrow: 'Session missing',
        missingTitle: 'No PPTX preview session found',
        missingDesc: 'Go home, add the requirement, then click “Preview PPTX”.',
        backHome: 'Back home',
        goGeneration: 'Open generation view',
        missingHint: 'Confirm the slide structure and narration here before generating the classroom.',
        back: 'Back',
        eyebrow: 'PPTX Preview',
        title: 'Review the PPTX before generating',
        desc: autoStart
          ? 'The system is generating and validating the PPTX, then it will continue.'
          : '',
        loading: 'Generating PPTX preview...',
        processTitle: 'PPTX Generation Process',
        processHint: autoStart
          ? 'Triggered by Generate Classroom. It continues when the PPTX is ready.'
          : 'This only creates the preview.',
        processSteps: ['Initialize request', 'Parse draft', 'Build slide structure', 'Write PPTX file', 'Preview is ready'],
        download: 'Download PPTX',
        generateClassroom: 'Generate Classroom',
        pagePreview: 'Page Preview',
        thumbnails: 'Thumbnails',
        chapter: 'Chapter',
        uploadedSource: 'This session uses an uploaded PPT file.',
        generatedSource: 'This session uses a platform-generated PPTX.',
        noSlidePreview: 'Inline preview is unavailable for the uploaded file. Download it to inspect.',
        extractedPreview: 'Text-only preview from the uploaded PPTX.',
        narration: 'Narration',
        bulletFallback: 'No bullet points on this slide',
        generationFailed: 'PPTX generation failed.',
        fetchTaskFailed: 'Failed to fetch PPT generation task.',
        sessionExpired: 'Session expired. Please reload the page and try again.',
        pollingTimeout: 'PPTX generation status polling timed out. Please retry.',
      };

  const stageMessage = useMemo(() => {
    if (!task) return text.loading;

    const zhMap: Record<string, string> = {
      init: '正在排队生成任务...',
      llm: '正在生成结构化幻灯片内容...',
      pptx: '正在写入 PPTX 文件...',
      preview: '正在准备预览幻灯片...',
      done: task.status === 'failed' ? '生成失败。' : '预览已就绪。',
    };

    const enMap: Record<string, string> = {
      init: 'Queueing generation task...',
      llm: 'Generating structured slide content...',
      pptx: 'Writing PPTX file...',
      preview: 'Preparing preview slides...',
      done: task.status === 'failed' ? 'Generation failed.' : 'Preview ready.',
    };

    const esMap: Record<string, string> = {
      init: 'Encolando tarea de generacion...',
      llm: 'Generando contenido estructurado de diapositivas...',
      pptx: 'Escribiendo archivo PPTX...',
      preview: 'Preparando diapositivas de vista previa...',
      done: task.status === 'failed' ? 'La generacion fallo.' : 'Vista previa lista.',
    };

    const map = language === 'zh-CN' ? zhMap : language === 'es-ES' ? esMap : enMap;
    return map[task.stage] || task.message || text.loading;
  }, [language, task, text.loading]);

  const previewDocument = useMemo(() => {
    if (!session) return null;
    if (session.pptPreview) return session.pptPreview;
    if (session.pptDeck?.source === 'uploaded') return null;
    return buildPptPreviewDocument(session.draft, session.classroomTitle);
  }, [session]);

  useEffect(() => {
    if (!previewDocument?.slides?.length) {
      setSelectedSlideIndex(0);
      return;
    }

    setSelectedSlideIndex((current) => Math.min(current, previewDocument.slides.length - 1));
  }, [previewDocument]);

  const downloadFileName = useMemo(() => {
    if (!session?.pptDeck) return 'classroom-deck.pptx';
    
    // 优先使用 sourceName 作为下载文件名
    const sourceName = session.pptDeck.sourceName?.trim();
    if (sourceName) {
      if (/\.(ppt|pptx)$/i.test(sourceName)) {
        return sourceName;
      }
      return `${sourceName}.pptx`;
    }
    
    // 回退到课程标题
    const stem = (session.classroomTitle || 'classroom-deck')
      .replace(/[\\/:*?"<>|]+/g, '-')
      .replace(/[\s]+/g, '_')
      .replace(/-+/g, '-')
      .trim();
    return `${stem || 'classroom-deck'}.pptx`;
  }, [session]);

  const selectedSlide = previewDocument?.slides?.[selectedSlideIndex] || null;
  const pptProgressValue = task?.progress ?? Math.min(100, Math.round(((phaseIndex + 1) / text.processSteps.length) * 100));

  // 灵动岛镜像：课件任务的状态与进度直接读自轮询已有的 task，不额外发起任何请求。
  const islandCopy = getIslandCopy(language);
  const pptTaskStatus = task?.status;
  const pptIsRunning = pptTaskStatus === 'queued' || pptTaskStatus === 'running';

  if (!isReady) {
    return (
      <>
        <main className="uds-page-skeleton" aria-busy="true" aria-label="Loading" />
        <SubscribeFooter locale={language} />
      </>
    );
  }

  if (!session) {
    return (
      <><main className="preview-page">
        <div className="preview-card preview-card--empty">
          <p className="eyebrow">{text.missingEyebrow}</p>
          <h1>{text.missingTitle}</h1>
          <p>{text.missingDesc}</p>
          <p className="composer-hint">{text.missingHint}</p>
          <div className="composer-actions__buttons">
            <button type="button" className="roundtable-button" onClick={() => router.push('/generation-preview')}>
              {text.goGeneration}
            </button>
            <button type="button" className="primary-action" onClick={() => router.push('/')}>
              {text.backHome}
            </button>
          </div>
        </div>
      </main>
      <SubscribeFooter locale={language} /></>
    );
  }

  return (
    <>
    <IslandTask
      id="mymaic-ppt"
      icon={Presentation}
      accent={islandLightAccent.orange}
      title={islandCopy.pptTitle}
      pill={`${Math.round(pptProgressValue)}%`}
      detail={stageMessage}
      settledDetail={session.classroomTitle}
      errorDetail={error ?? task?.error}
      value={pptProgressValue / 100}
      active={pptIsRunning}
      outcome={pptTaskStatus === 'failed' || error ? 'error' : 'ok'}
      doneLabel={islandCopy.pptDone}
      errorLabel={islandCopy.pptFailed}
    />
    <main className="preview-page pptx-preview-page pptx-preview-page--minimal">

      <section className="pptx-preview-card pptx-preview-card--minimal transition-page-frame">
        <header className="pptx-preview-header pptx-minimal-header">
          <div className="page-topbar">
            <button type="button" className="back-button back-button--inline" onClick={() => router.push('/')}>
              {text.back}
            </button>
            <div className="page-topbar__title">
              <p className="eyebrow">{text.eyebrow}</p>
              <h1>{text.title}</h1>
            </div>
          </div>
        </header>

        <div className="pptx-preview-toolbar pptx-minimal-toolbar">
          <div className="composer-actions__buttons">
            {session.pptDeck?.outputUrl && canDownloadGeneratedPpt ? (
              <>
                <a
                  className="roundtable-button"
                  href={`${session.pptDeck.outputUrl}?download=1`}
                  download={downloadFileName}
                >
                  {text.download}
                </a>
              </>
            ) : null}
            <button type="button" className="primary-action" onClick={() => router.push('/generation-preview')}>
              {text.generateClassroom}
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="pptx-preview-state pptx-process-state pptx-generation-focus">
            <div className="pptx-process-state__header">
              <p className="eyebrow">{text.processTitle}</p>
              <h3>{stageMessage}</h3>
            </div>
            <div className="pptx-generation-focus__summary">
              <span>{text.processTitle}</span>
              <strong>{pptProgressValue}%</strong>
            </div>
            <div className="pptx-generation-focus__track" aria-label={`${text.processTitle} ${pptProgressValue}%`}>
              <motion.div
                className="pptx-generation-focus__fill"
                animate={{ width: `${Math.max(0, Math.min(100, pptProgressValue))}%` }}
                transition={{ duration: 0.35, ease: 'easeOut' }}
              />
            </div>
            <ol className="pptx-process-list">
              {text.processSteps.map((step, index) => (
                <motion.li
                  key={step}
                  className={index <= phaseIndex ? 'is-active' : ''}
                  initial={{ opacity: 1 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.25, delay: index * 0.08 }}
                >
                  <span>{String(index + 1).padStart(2, '0')}</span>
                  <strong>{step}</strong>
                </motion.li>
              ))}
            </ol>
          </div>
        ) : error ? (
          <div className="pptx-preview-state pptx-state-line">
            <p>{error}</p>
            {taskId ? (
              <button
                type="button"
                className="topbar-chip"
                style={{ marginTop: '12px' }}
                onClick={() => {
                  // Clear any stale cached attempt so we re-call the API.
                  if (submissionDescriptor?.requestKey) {
                    pptSubmitAttemptStore.delete(submissionDescriptor.requestKey);
                  }
                  submitStartedRef.current = null;
                  submitFingerprintRef.current = null;
                  setError(null);
                  setIsLoading(true);
                  setPollAttemptKey((current) => current + 1);
                }}
              >
                {language === 'es-ES' ? 'Reintentar sondeo' : language === 'en-US' ? 'Retry polling' : '重试轮询'}
              </button>
            ) : null}
          </div>
        ) : !previewDocument?.slides?.length ? (
          <div className="pptx-preview-state pptx-state-line">
            <p>{text.noSlidePreview}</p>
          </div>
        ) : (
          <div className="pptx-slide-wrap">
            {session.pptDeck?.source === 'uploaded' ? (
              <p className="composer-hint" style={{ marginBottom: '12px' }}>
                {text.extractedPreview}
              </p>
            ) : null}
            <div className="pptx-page-preview">
              <div className="pptx-page-stage">
                <article className="pptx-page-slide">
                  <header>
                    <p className="eyebrow">{text.pagePreview}</p>
                    {selectedSlide?.chapterTitle ? <p className="eyebrow">{text.chapter}: {selectedSlide.chapterTitle}</p> : null}
                    <h3>{selectedSlide?.title || text.bulletFallback}</h3>
                  </header>
                  <ul>
                    {((selectedSlide?.bullets?.length || 0) > 0
                      ? selectedSlide?.bullets
                      : [text.bulletFallback]
                    )?.map((bullet, bulletIndex) => (
                      <li key={`selected-bullet-${bulletIndex}`}>{bullet}</li>
                    ))}
                  </ul>
                  <SlideVisualPanel
                    visual={selectedSlide?.visual}
                    language={language}
                  />
                  <footer>
                    <span className="eyebrow">{text.narration}</span>
                    <p>{selectedSlide?.narration || ''}</p>
                  </footer>
                </article>
              </div>

              <aside className="pptx-thumbnail-strip" aria-label={text.thumbnails}>
                {previewDocument?.slides.map((slide, index) => {
                  const active = index === selectedSlideIndex;
                  return (
                    <button
                      key={`${slide.title}-${index}`}
                      type="button"
                      className={`pptx-thumbnail ${active ? 'is-active' : ''}`}
                      onClick={() => setSelectedSlideIndex(index)}
                    >
                      <div className="pptx-thumbnail__index">{String(index + 1).padStart(2, '0')}</div>
                      {slide.chapterTitle ? <span className="pptx-thumbnail__chapter">{slide.chapterTitle}</span> : null}
                      <h4>{slide.title}</h4>
                      <p>{slide.bullets[0] || text.bulletFallback}</p>
                    </button>
                  );
                })}
              </aside>
            </div>
          </div>
        )}
      </section>
    </main>
    <SubscribeFooter locale={language} />
    </>
  );
}
