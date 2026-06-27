'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import { GenerationAgentReveal } from '@/components/generation-agent-reveal';
import { SiteLogo } from '@/components/site-logo';

import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';
import { buildAgentsFromDraft, buildClassroomPayload, buildScenesFromDraft, buildScenesFromPptPreview, generationSteps, getGenerationStepsForDraft } from '@/lib/mock';
import { buildVideoPromptConstraints } from '@/lib/prompt-mapping';
import { buildVideoGenerationRuntimeSettings } from '@/lib/provider-settings';
import { sanitizeForUiLanguage } from '@/lib/ui-text-sanitizer';
import {
  loadGeneratedClassroomVideos,
  loadGenerationSession,
  loadProviderSettings,
  saveGeneratedClassroomVideo,
  saveClassroomSnapshot,
  saveGenerationSession,
  saveRecentClassroom,
} from '@/lib/storage';
import { useClassroomStore } from '@/lib/store/classroom';
import type {
  ClassroomPayload,
  ExternalVideoResult,
  GenerationDoneEvent,
  GenerationErrorEvent,
  GenerationSession,
  GenerationStepEvent,
  InternalVideoChunkResult,
  PdfAnalysisResult,
  ResearchSource,
  SceneActionResult,
  SceneContentResult,
  VideoGenerationTask,
  WebSearchResult,
} from '@/lib/types';

const VIDEO_POLL_INTERVAL_MS = 2500;
const VIDEO_MAX_POLL_ATTEMPTS = 80;
const VIDEO_LOCAL_SLIDESHOW_MIN_POLL_DURATION_MS = 30 * 60_000;
const VIDEO_LOCAL_SLIDESHOW_BASE_POLL_DURATION_MS = 10 * 60_000;
const VIDEO_LOCAL_SLIDESHOW_PER_SLIDE_POLL_DURATION_MS = 150_000;

function getVideoPollMaxAttempts(
  task: Pick<VideoGenerationTask, 'mode'> | null | undefined,
  slideCount = 0,
) {
  if (task?.mode === 'local-ppt-slideshow') {
    const normalizedSlideCount = Math.max(0, slideCount);
    const estimatedDurationMs = Math.max(
      VIDEO_LOCAL_SLIDESHOW_MIN_POLL_DURATION_MS,
      VIDEO_LOCAL_SLIDESHOW_BASE_POLL_DURATION_MS
        + (normalizedSlideCount * VIDEO_LOCAL_SLIDESHOW_PER_SLIDE_POLL_DURATION_MS),
    );
    return Math.ceil(estimatedDurationMs / VIDEO_POLL_INTERVAL_MS);
  }

  return VIDEO_MAX_POLL_ATTEMPTS;
}

function formatVideoTaskMode(
  mode: VideoGenerationTask['mode'] | null | undefined,
  language: 'zh-CN' | 'en-US' | 'es-ES',
) {
  if (mode === 'local-ppt-slideshow') {
    return language === 'zh-CN'
      ? '本地幻灯片视频流水线 (local-ppt-slideshow)'
      : language === 'es-ES'
        ? 'Flujo local de diapositivas a video (local-ppt-slideshow)'
        : 'Local slideshow video pipeline (local-ppt-slideshow)';
  }

  return '--';
}

function formatVideoTaskEngine(
  engine: VideoGenerationTask['activeEngine'] | VideoGenerationTask['renderEngine'] | null | undefined,
  language: 'zh-CN' | 'en-US' | 'es-ES',
) {
  switch (engine) {
    case 'local-workspace':
      return language === 'zh-CN'
        ? '本地预处理工作区 (local-workspace)'
        : language === 'es-ES'
          ? 'Espacio local de preparacion (local-workspace)'
          : 'Local preparation workspace (local-workspace)';
    case 'deck-snapshot':
      return language === 'zh-CN'
        ? 'PPT 页面快照提取 (deck-snapshot)'
        : language === 'es-ES'
          ? 'Extraccion de capturas PPT (deck-snapshot)'
          : 'PPT snapshot extraction (deck-snapshot)';
    case 'local-compositor':
      return language === 'zh-CN'
        ? '本地页面合成器 (local-compositor)'
        : language === 'es-ES'
          ? 'Compositor local de diapositivas (local-compositor)'
          : 'Local slide compositor (local-compositor)';
    case 'edge-tts':
      return language === 'zh-CN'
        ? 'Edge TTS 云端旁白合成 (edge-tts)'
        : language === 'es-ES'
          ? 'Sintesis de narracion Edge TTS en la nube (edge-tts)'
          : 'Edge TTS cloud narration synthesis (edge-tts)';
    case 'remotion':
      return 'Remotion (remotion)';
    default:
      return '--';
  }
}

export default function GenerationPreviewPage() {
  const router = useRouter();
  const { isReady, language: uiLanguage } = useUiPreferences();
  const startedRef = useRef(false);
  const [session, setSession] = useState<GenerationSession | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [statusMessage, setStatusMessage] = useState('Preparing generation pipeline.');
  const [error, setError] = useState<string | null>(null);
  const [sources, setSources] = useState<ResearchSource[]>([]);
  const [, setPdfSummary] = useState<PdfAnalysisResult | null>(null);
  const [firstSceneContent, setFirstSceneContent] = useState<SceneContentResult | null>(null);
  const [firstSceneActions, setFirstSceneActions] = useState<SceneActionResult | null>(null);
  const [externalVideos, setExternalVideos] = useState<ExternalVideoResult[]>([]);
  const [internalVideoChunks, setInternalVideoChunks] = useState<InternalVideoChunkResult[]>([]);
  const [videoTask, setVideoTask] = useState<VideoGenerationTask | null>(null);
  const [agentRevealOpen, setAgentRevealOpen] = useState(false);
  const agentRevealShownRef = useRef(false);
  const runtimeProviderSettings = useMemo(() => loadProviderSettings(), []);
  const language = uiLanguage;
  const sanitizeText = useCallback(
    (value: string | null | undefined, fallback: string) => (
      sanitizeForUiLanguage(value, fallback, language)
    ),
    [language],
  );

  const text = useMemo(
    () =>
      language === 'zh-CN'
        ? {
            preparing: '正在准备生成流程。',
            classroomReady: '课堂已就绪，正在打开运行页。',
            readingPdf: '正在读取已上传 PDF 并提取教学约束。',
            pdfFailed: 'PDF 解析失败。',
            searchingWeb: '正在进行网页检索并收集视频参考。',
            webSearchFailed: '网页检索失败。',
            searchingExternalVideos: '正在检索外部教学视频。',
            externalVideoSearchFailed: '外部视频检索失败。',
            searchingInternalVideos: '正在检索内部课堂视频库。',
            internalVideoSearchFailed: '内部视频检索失败。',
            submittingVideoTask: '正在提交 AI 视频生成任务。',
            videoSubmitFailed: '视频任务提交失败。',
            videoPollingFailed: '视频任务轮询失败。',
            videoDone: 'AI 视频生成完成。',
            videoFailed: 'AI 视频生成失败。',
            videoProgressPrefix: 'AI 视频生成进度 ',
            videoTimeout: '视频任务轮询超时。',
            videoRequiredBeforeClassroom: '视频尚未生成结束，暂不允许进入课堂。请等待视频任务完成。',
            draftingScene: '正在起草首个场景画布。',
            sceneContentFailed: '场景内容生成失败。',
            sequencingActions: '正在编排首个场景的教学动作。',
            sceneActionsFailed: '场景动作生成失败。',
            streamFailed: '无法启动生成流。',
            generationFailed: '生成失败。',
            sessionMissingEyebrow: '会话缺失',
            sessionMissingTitle: '未找到生成会话',
            sessionMissingDesc: '请返回首页先创建课堂请求。',
            backHome: '返回首页',
            openPptPreview: '去看 PPTX 预览',
            sessionMissingHint: '生成页只承接已经确认过的课堂需求与预览结果。',
            back: '返回',
            webSourcesDisabled: '网页来源已关闭',
            voiceEnabled: '语音已开启',
            voiceDisabled: '语音已关闭',
            videoSearchEnabled: '视频检索已开启',
            videoSearchDisabled: '视频检索已关闭',
            sourceCollectedSuffix: '条来源已收集',
            externalVideosSuffix: '个外部视频',
            internalClipsSuffix: '个内部片段',
            videoTaskPrefix: '视频任务 ',
            videoOutputReady: '视频输出已就绪',
            sceneDraftReady: '场景草稿已就绪',
            actionsPlannedSuffix: '个动作已规划',
            generationError: '生成错误',
            liveGuidance: '实时指引',
            guidance1: '若生成较慢，请保持此页面开启直到流程完成。',
            guidance2: '本地视频在最终编码阶段可能会在 95% 附近停留数分钟，页面会持续等待直到任务完成。',
            guidance3: '请在场景草稿与动作都就绪后再进入课堂。',
            stepTitles: {
              'pdf-analysis': '解析来源材料',
              'web-search': '网页检索',
              'agent-generation': '生成课堂角色',
              outline: '规划课程结构',
              'slide-content': '生成场景内容',
              actions: '编排教学动作',
            } as Record<string, string>,
            stepDescriptions: {
              'pdf-analysis': '提取结构、示例与课堂约束。',
              'web-search': '收集事实、案例与参考信息。',
              'agent-generation': '组装教师、助教与学生角色。',
              outline: '按场景构建学习推进与检查点。',
              'slide-content': '生成画布、活动与媒体槽位。',
              actions: '编排讲解、提示、聚焦与讨论轮次。',
            } as Record<string, string>,
          }
        : language === 'es-ES'
          ? {
              preparing: 'Preparando el flujo de generacion.',
              classroomReady: 'Aula lista. Abriendo la vista de ejecucion.',
              readingPdf: 'Leyendo el PDF cargado y extrayendo restricciones didacticas.',
              pdfFailed: 'Fallo el analisis de PDF.',
              searchingWeb: 'Buscando en la web y reuniendo referencias de video.',
              webSearchFailed: 'Fallo la busqueda web.',
              searchingExternalVideos: 'Buscando videos educativos externos.',
              externalVideoSearchFailed: 'Fallo la busqueda de videos externos.',
              searchingInternalVideos: 'Buscando en la biblioteca interna de videos del aula.',
              internalVideoSearchFailed: 'Fallo la busqueda de videos internos.',
              submittingVideoTask: 'Enviando tarea de generacion de video con IA.',
              videoSubmitFailed: 'Fallo el envio de la tarea de video.',
              videoPollingFailed: 'Fallo el seguimiento de la tarea de video.',
              videoDone: 'Generacion de video con IA completada.',
              videoFailed: 'La generacion de video con IA fallo.',
              videoProgressPrefix: 'Generacion de video con IA ',
              videoTimeout: 'Se agoto el tiempo de seguimiento de la tarea de video.',
              videoRequiredBeforeClassroom: 'La generacion de video aun no termina. El acceso al aula se habilita cuando la tarea finalice.',
              draftingScene: 'Redactando el primer lienzo de escena.',
              sceneContentFailed: 'Fallo la generacion de contenido de escena.',
              sequencingActions: 'Secuenciando acciones didacticas para la primera escena.',
              sceneActionsFailed: 'Fallo la generacion de acciones de escena.',
              streamFailed: 'No se pudo iniciar el flujo de generacion.',
              generationFailed: 'La generacion fallo.',
              sessionMissingEyebrow: 'Sesion faltante',
              sessionMissingTitle: 'No se encontro sesion de generacion',
              sessionMissingDesc: 'Vuelve a la pagina de inicio y crea primero una solicitud de aula.',
              backHome: 'Volver al inicio',
              openPptPreview: 'Ir a la vista PPTX',
              sessionMissingHint: 'La vista de generacion solo funciona despues de confirmar el objetivo y la vista previa.',
              back: 'Volver',
              webSourcesDisabled: 'Fuentes web desactivadas',
              voiceEnabled: 'Voz activada',
              voiceDisabled: 'Voz desactivada',
              videoSearchEnabled: 'Busqueda de video activada',
              videoSearchDisabled: 'Busqueda de video desactivada',
              sourceCollectedSuffix: 'fuente(s) recopilada(s)',
              externalVideosSuffix: 'video(s) externo(s)',
              internalClipsSuffix: 'clip(s) interno(s)',
              videoTaskPrefix: 'Tarea de video ',
              videoOutputReady: 'Salida de video lista',
              sceneDraftReady: 'Borrador de escena listo',
              actionsPlannedSuffix: 'acciones planificadas',
              generationError: 'Error de generacion',
              liveGuidance: 'Guia en vivo',
              guidance1: 'Si la generacion es lenta, manten esta pagina abierta hasta completar el flujo.',
              guidance2: 'En el render local, la codificacion final puede quedarse varios minutos cerca del 95%; la pagina seguira esperando mientras la tarea siga activa.',
              guidance3: 'Abre el aula solo cuando el borrador de escena y las acciones esten listos.',
              stepTitles: {
                'pdf-analysis': 'Analizando material fuente',
                'web-search': 'Investigando en la web',
                'agent-generation': 'Creando roles del aula',
                outline: 'Planificando el arco de la leccion',
                'slide-content': 'Redactando escenas visuales',
                actions: 'Orquestando acciones didacticas',
              } as Record<string, string>,
              stepDescriptions: {
                'pdf-analysis': 'Extrayendo estructura, ejemplos y restricciones del aula.',
                'web-search': 'Recopilando hechos, ejemplos y referencias actuales.',
                'agent-generation': 'Ensamblando los perfiles de docente, asistente y estudiante.',
                outline: 'Construyendo el progreso por escenas y puntos de control de aprendizaje.',
                'slide-content': 'Generando lienzos, actividades y espacios de medios referenciados.',
                actions: 'Secuenciando narracion, pistas, foco visual y turnos de discusion.',
              } as Record<string, string>,
            }
          : {
            preparing: 'Preparing generation pipeline.',
            classroomReady: 'Classroom ready. Opening runtime view.',
            readingPdf: 'Reading uploaded PDF and extracting teaching constraints.',
            pdfFailed: 'PDF analysis failed.',
            searchingWeb: 'Searching the web and gathering video references.',
            webSearchFailed: 'Web search failed.',
            searchingExternalVideos: 'Searching external educational videos.',
            externalVideoSearchFailed: 'External video search failed.',
            searchingInternalVideos: 'Searching internal classroom video library.',
            internalVideoSearchFailed: 'Internal video search failed.',
            submittingVideoTask: 'Submitting AI video generation task.',
            videoSubmitFailed: 'Video generation submit failed.',
            videoPollingFailed: 'Video generation polling failed.',
            videoDone: 'AI video generation completed.',
            videoFailed: 'AI video generation failed.',
            videoProgressPrefix: 'AI video generation ',
            videoTimeout: 'Video generation polling timed out.',
            videoRequiredBeforeClassroom: 'Video generation is not finished yet. Entering classroom is blocked until the video task completes.',
            draftingScene: 'Drafting the first scene canvas.',
            sceneContentFailed: 'Scene content generation failed.',
            sequencingActions: 'Sequencing classroom actions for the first scene.',
            sceneActionsFailed: 'Scene action generation failed.',
            streamFailed: 'Generation stream could not be started.',
            generationFailed: 'Generation failed.',
            sessionMissingEyebrow: 'Session missing',
            sessionMissingTitle: 'No generation session found',
            sessionMissingDesc: 'Return to the home page and create a classroom request first.',
            backHome: 'Back to home',
            openPptPreview: 'Open PPTX preview',
            sessionMissingHint: 'This page only continues from a confirmed classroom request and preview step.',
            back: 'Back',
            webSourcesDisabled: 'Web sources disabled',
            voiceEnabled: 'Voice enabled',
            voiceDisabled: 'Voice disabled',
            videoSearchEnabled: 'Video search enabled',
            videoSearchDisabled: 'Video search disabled',
            sourceCollectedSuffix: 'source(s) collected',
            externalVideosSuffix: 'external video(s)',
            internalClipsSuffix: 'internal clip(s)',
            videoTaskPrefix: 'Video task ',
            videoOutputReady: 'Video output ready',
            sceneDraftReady: 'Scene draft ready',
            actionsPlannedSuffix: 'actions planned',
            generationError: 'Generation error',
            liveGuidance: 'Live guidance',
            guidance1: 'If generation is slow, keep this page open until stream completion.',
            guidance2: 'Local slideshow rendering can stay near 95% for several minutes during final encoding; this page will keep waiting while the task is still active.',
            guidance3: 'Open classroom only after scene draft and actions are both ready.',
            stepTitles: {
              'pdf-analysis': 'Parsing source material',
              'web-search': 'Researching the web',
              'agent-generation': 'Creating classroom roles',
              outline: 'Planning the lesson arc',
              'slide-content': 'Drafting visual scenes',
              actions: 'Orchestrating teaching actions',
            } as Record<string, string>,
            stepDescriptions: {
              'pdf-analysis': 'Extracting structure, examples, and classroom constraints.',
              'web-search': 'Collecting supporting facts, examples, and current references.',
              'agent-generation': 'Assembling the teacher, assistant, and student personas.',
              outline: 'Building scene-by-scene progression and learning checkpoints.',
              'slide-content': 'Generating canvases, activities, and referenced media slots.',
              actions: 'Sequencing narration, prompts, spotlighting, and discussion turns.',
            } as Record<string, string>,
          },
    [language],
  );

  const videoConsoleText = useMemo(
    () =>
      language === 'zh-CN'
        ? {
            eyebrow: '视频生成控制台',
            title: '实时渲染监看',
            subtitle: '显示真实进度、当前阶段、执行流程，以及当前执行器和最终渲染器。',
            promptLabel: '完整提示词',
            promptActual: '实际任务提示词',
            promptPreview: '待提交提示词预览',
            promptDisabled: '当前课堂未启用视频生成，因此没有视频提示词。',
            statusLabel: '任务状态',
            stageLabel: '当前阶段',
            modeLabel: '执行流程',
            activeEngineLabel: '当前执行器',
            renderEngineLabel: '最终渲染器',
            updatedAtLabel: '最近更新',
            waitingStage: '等待视频任务启动',
            queued: '排队中',
            running: '生成中',
            completed: '已完成',
            failed: '失败',
          }
        : language === 'es-ES'
          ? {
              eyebrow: 'Consola de video',
              title: 'Monitor de render en vivo',
              subtitle: 'Muestra el progreso real, la etapa activa, el flujo usado y los motores activo y final.',
              promptLabel: 'Prompt completo',
              promptActual: 'Prompt real de la tarea',
              promptPreview: 'Vista previa del prompt',
              promptDisabled: 'La generacion de video no esta activada para esta clase, por lo que no hay prompt de video.',
              statusLabel: 'Estado',
              stageLabel: 'Etapa actual',
              modeLabel: 'Flujo de ejecucion',
              activeEngineLabel: 'Motor activo',
              renderEngineLabel: 'Motor final',
              updatedAtLabel: 'Ultima actualizacion',
              waitingStage: 'Esperando que inicie la tarea de video',
              queued: 'En cola',
              running: 'Renderizando',
              completed: 'Completado',
              failed: 'Fallido',
            }
          : {
              eyebrow: 'Video Console',
              title: 'Live Render Monitor',
              subtitle: 'Shows real progress, the active stage, the execution pipeline, and the active and final engines.',
              promptLabel: 'Full Prompt',
              promptActual: 'Actual task prompt',
              promptPreview: 'Prompt preview',
              promptDisabled: 'Video generation is disabled for this classroom, so no video prompt is available.',
              statusLabel: 'Status',
              stageLabel: 'Current Stage',
              modeLabel: 'Execution Pipeline',
              activeEngineLabel: 'Active Engine',
              renderEngineLabel: 'Final Renderer',
              updatedAtLabel: 'Last Update',
              waitingStage: 'Waiting for the video task to start',
              queued: 'Queued',
              running: 'Rendering',
              completed: 'Completed',
              failed: 'Failed',
            },
    [language],
  );

  const activeSteps = useMemo(
    () => (session ? getGenerationStepsForDraft(session.draft) : generationSteps),
    [session],
  );

  const localizedActiveSteps = useMemo(
    () =>
      activeSteps.map((step) => ({
        ...step,
        title: text.stepTitles[step.id] || step.title,
        description: text.stepDescriptions[step.id] || step.description,
      })),
    [activeSteps, text.stepDescriptions, text.stepTitles],
  );

  const draftedAgents = useMemo(
    () => (session ? buildAgentsFromDraft(session.draft) : []),
    [session],
  );

  const draftedScenes = useMemo(
    () => {
      if (!session) return [];
      if (session.pptPreview?.slides?.length) {
        return buildScenesFromPptPreview(session.pptPreview);
      }
      return buildScenesFromDraft(session.draft);
    },
    [session],
  );

  const pptSlidesPayload = useMemo(() => {
    if (!session) return [] as Array<{ title: string; bullets: string[]; narration: string }>;

    if (draftedScenes.length > 0) {
      return draftedScenes.slice(0, 20).map((scene) => {
        const bullets = [scene.summary, ...scene.beats]
          .map((line) => line.trim())
          .filter(Boolean)
          .slice(0, 6);
        const normalizeNarrationPart = (value: string) => value.trim().replace(/[。.!?]+$/u, '');
        const sentenceSeparator = language === 'zh-CN' ? '。' : '. ';
        return {
          title: scene.title,
          bullets,
          narration: [scene.title, scene.summary, ...scene.beats]
            .filter(Boolean)
            .map(normalizeNarrationPart)
            .filter(Boolean)
            .join(sentenceSeparator),
        };
      });
    }

    const sentenceSeparator = language === 'zh-CN' ? '。' : '. ';
    const normalizeNarrationPart = (value: string) => value.trim().replace(/[。.!?]+$/u, '');
    return localizedActiveSteps.slice(0, 20).map((step) => ({
      title: step.title,
      bullets: [step.description],
      narration: [step.title, step.description]
        .filter(Boolean)
        .map(normalizeNarrationPart)
        .filter(Boolean)
        .join(sentenceSeparator),
    }));
  }, [draftedScenes, language, localizedActiveSteps, session]);

  const estimatedVideoSlideCount = useMemo(() => {
    const previewSlideCount = session?.pptPreview?.slides?.length ?? 0;
    const deckSlideCount = session?.pptDeck?.slideCount ?? 0;
    return Math.max(pptSlidesPayload.length, previewSlideCount, deckSlideCount, 0);
  }, [pptSlidesPayload.length, session]);

  const overallProgress = useMemo(() => {
    if (localizedActiveSteps.length === 0) return 0;
    if (error) return Math.round((activeIndex / localizedActiveSteps.length) * 100);
    return Math.min(100, Math.round(((activeIndex + 1) / localizedActiveSteps.length) * 100));
  }, [activeIndex, error, localizedActiveSteps.length]);

  const activeStep = localizedActiveSteps[activeIndex] ?? localizedActiveSteps[0];

  useEffect(() => {
    setStatusMessage(text.preparing);
  }, [text.preparing]);

  useEffect(() => {
    setSession(loadGenerationSession());
  }, []);

  useEffect(() => {
    if (!session) return;
    if (session.pptDeck?.outputUrl) return;

    router.replace('/pptx-preview?autostart=1&next=/generation-preview');
  }, [router, session]);

  useEffect(() => {
    if (activeStep?.id === 'agent-generation' && draftedAgents.length > 0 && !agentRevealShownRef.current) {
      setAgentRevealOpen(true);
      agentRevealShownRef.current = true;
    }
  }, [activeStep?.id, draftedAgents.length]);

  const finalizeGeneration = useCallback(
    (currentSession: GenerationSession, classroom: ClassroomPayload) => {
      saveClassroomSnapshot(classroom);
      saveRecentClassroom({
        id: classroom.id,
        title: classroom.title,
        subject: classroom.subject,
        updatedAt: classroom.updatedAt,
        sceneCount: classroom.sceneCount,
      });
      saveGenerationSession({
        ...currentSession,
        scenes: classroom.scenes,
      });
      useClassroomStore.getState().setClassroom(classroom);
      setStatusMessage(text.classroomReady);
      window.setTimeout(() => {
        router.push(`/classroom/${classroom.id}`);
      }, 700);
    },
    [router, text.classroomReady],
  );

  const buildLocalClassroomFallback = useCallback(
    (currentSession: GenerationSession) => {
      const pptScenes = currentSession.pptPreview?.slides?.length
        ? buildScenesFromPptPreview(currentSession.pptPreview)
        : currentSession.scenes?.length
          ? currentSession.scenes
          : undefined;

      return buildClassroomPayload(
        currentSession.classroomId,
        currentSession.classroomTitle,
        currentSession.draft,
        {
          scenes: pptScenes,
        },
      );
    },
    [],
  );

  useEffect(() => {
    if (!session || startedRef.current) return;
    if (!session.pptDeck?.outputUrl) return;

    startedRef.current = true;
    const controller = new AbortController();

    const start = async () => {
      try {
        let parsedPdf: PdfAnalysisResult | undefined;
        let research: WebSearchResult | undefined;
        let externalVideoResults: ExternalVideoResult[] = [];
        let internalVideoResults: InternalVideoChunkResult[] = [];
        let submittedVideoTask: VideoGenerationTask | undefined;

        if (session.draft.pdfName) {
          const pdfStepIndex = activeSteps.findIndex((step) => step.id === 'pdf-analysis');
          if (pdfStepIndex >= 0) {
            setActiveIndex(pdfStepIndex);
          }
          setStatusMessage(text.readingPdf);
          const pdfResponse = await fetch('/api/parse-pdf', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ draft: session.draft }),
            signal: controller.signal,
          });

          if (!pdfResponse.ok) {
            throw new Error(text.pdfFailed);
          }

          parsedPdf = (await pdfResponse.json()) as PdfAnalysisResult;
          setPdfSummary(parsedPdf);
        }

        if (session.draft.webSearch) {
          const searchStepIndex = activeSteps.findIndex((step) => step.id === 'web-search');
          if (searchStepIndex >= 0) {
            setActiveIndex(searchStepIndex);
          }
          setStatusMessage(text.searchingWeb);
          const searchResponse = await fetch('/api/web-search', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ draft: session.draft }),
            signal: controller.signal,
          });

          if (!searchResponse.ok) {
            throw new Error(text.webSearchFailed);
          }

          research = (await searchResponse.json()) as WebSearchResult;
          setSources(research.sources);
        }

        if (session.draft.includeVideoSearch) {
          setStatusMessage(text.searchingExternalVideos);
          const externalVideoResponse = await fetch('/api/video-search/external', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ draft: session.draft }),
            signal: controller.signal,
          });

          if (!externalVideoResponse.ok) {
            throw new Error(text.externalVideoSearchFailed);
          }

          const externalVideoPayload = (await externalVideoResponse.json()) as {
            videos: ExternalVideoResult[];
          };
          externalVideoResults = externalVideoPayload.videos;
          setExternalVideos(externalVideoPayload.videos);

          setStatusMessage(text.searchingInternalVideos);
          const internalVideoResponse = await fetch('/api/video-search/internal', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ draft: session.draft }),
            signal: controller.signal,
          });

          if (!internalVideoResponse.ok) {
            throw new Error(text.internalVideoSearchFailed);
          }

          const internalVideoPayload = (await internalVideoResponse.json()) as {
            chunks: InternalVideoChunkResult[];
          };
          internalVideoResults = internalVideoPayload.chunks;
          setInternalVideoChunks(internalVideoPayload.chunks);
        }

        let nextSessionWithTask = session;

        if (session.draft.includeVideoGeneration) {
          let taskIdToPoll = session.videoGenerationTaskId || '';
          let initialTask: VideoGenerationTask | null = null;

          if (taskIdToPoll) {
            const bootstrapResponse = await fetch(`/api/video-generation/task/${taskIdToPoll}`, {
              method: 'GET',
              cache: 'no-store',
              signal: controller.signal,
            });
            if (bootstrapResponse.ok) {
              const bootstrapPayload = (await bootstrapResponse.json()) as { task: VideoGenerationTask };
              const bootstrapTask = bootstrapPayload.task;
              const shouldReuseBootstrapTask = bootstrapTask.status !== 'failed'
                && !(bootstrapTask.status === 'completed' && !bootstrapTask.outputUrl);

              if (shouldReuseBootstrapTask) {
                initialTask = bootstrapTask;
                submittedVideoTask = bootstrapTask;
                setVideoTask(bootstrapTask);
                setStatusMessage(bootstrapTask.stageMessage || bootstrapTask.stage || '');
                nextSessionWithTask = {
                  ...nextSessionWithTask,
                  videoGenerationTaskId: bootstrapTask.id,
                };
                saveGenerationSession(nextSessionWithTask);
              } else {
                taskIdToPoll = '';
                submittedVideoTask = undefined;
                initialTask = null;
                setVideoTask(null);
                nextSessionWithTask = {
                  ...nextSessionWithTask,
                  videoGenerationTaskId: undefined,
                };
                saveGenerationSession(nextSessionWithTask);
              }
            } else {
              // Fallback to normal submit when existing task id is stale.
              taskIdToPoll = '';
            }
          }

          if (!taskIdToPoll) {
            setStatusMessage(text.submittingVideoTask);
            const submitVideoResponse = await fetch('/api/video-generation/submit', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                draft: session.draft,
                stageCount: localizedActiveSteps.length,
                uploadedPpt: session.draft.uploadedPpt,
                ppt: {
                  title: session.classroomTitle,
                  language: session.draft.language,
                  sourceKind: session.pptDeck?.source,
                  sourceUrl: session.pptDeck?.outputUrl,
                  sourceName: session.pptDeck?.sourceName,
                  sourceDeckId: session.pptDeck?.id || undefined,
                  slides: pptSlidesPayload,
                },
                providerSettings: buildVideoGenerationRuntimeSettings(runtimeProviderSettings),
              }),
              signal: controller.signal,
            });

            if (!submitVideoResponse.ok) {
              const submitErrorPayload = (await submitVideoResponse.json().catch(() => ({}))) as {
                error?: string;
                code?: string;
              };
              if (submitErrorPayload.error === '条件（GPU）计算资源不满足使用' || submitErrorPayload.code === 'VIDEO_TTS_GPU_REQUIRED') {
                window.alert('条件（GPU）计算资源不满足使用');
              }
              throw new Error(submitErrorPayload.error || submitErrorPayload.code || text.videoSubmitFailed);
            }

            const submitPayload = (await submitVideoResponse.json()) as {
              task: VideoGenerationTask;
            };
            taskIdToPoll = submitPayload.task.id;
            initialTask = submitPayload.task;
            submittedVideoTask = submitPayload.task;
            setVideoTask(submitPayload.task);
            setStatusMessage(submitPayload.task.stageMessage || submitPayload.task.stage || '');
            nextSessionWithTask = {
              ...nextSessionWithTask,
              videoGenerationTaskId: submitPayload.task.id,
            };
            saveGenerationSession(nextSessionWithTask);
          }

          const maxPollAttempts = getVideoPollMaxAttempts(initialTask, estimatedVideoSlideCount);
          for (let attempt = 0; attempt < maxPollAttempts; attempt += 1) {
            await new Promise((resolve) => window.setTimeout(resolve, VIDEO_POLL_INTERVAL_MS));

            const taskResponse = await fetch(`/api/video-generation/task/${taskIdToPoll}`, {
              method: 'GET',
              cache: 'no-store',
              signal: controller.signal,
            });

            if (!taskResponse.ok) {
              if (attempt === maxPollAttempts - 1) {
                setStatusMessage(text.videoPollingFailed);
              }
              continue;
            }

            const taskPayload = (await taskResponse.json()) as { task: VideoGenerationTask };
            submittedVideoTask = taskPayload.task;
            setVideoTask(taskPayload.task);
            const stageSuffix = taskPayload.task.stageMessage ? ` · ${taskPayload.task.stageMessage}` : '';
            setStatusMessage(
              taskPayload.task.status === 'completed'
                ? text.videoDone
                : taskPayload.task.status === 'failed'
                  ? (taskPayload.task.error || text.videoFailed)
                : `${text.videoProgressPrefix}${taskPayload.task.progress}%${stageSuffix}`,
            );

            if (taskPayload.task.status === 'completed' && taskPayload.task.outputUrl) {
              saveGeneratedClassroomVideo({
                classroomId: session.classroomId,
                classroomTitle: session.classroomTitle,
                outputUrl: taskPayload.task.outputUrl,
                mode: taskPayload.task.mode,
                renderEngine: taskPayload.task.renderEngine,
                taskId: taskPayload.task.id,
                updatedAt: Date.now(),
              });
            }

            if (taskPayload.task.status === 'failed' || taskPayload.task.status === 'completed') {
              break;
            }

            if (attempt === maxPollAttempts - 1) {
              setStatusMessage(text.videoTimeout);
            }
          }

          if (submittedVideoTask?.status === 'failed') {
            throw new Error(submittedVideoTask.error || text.videoFailed);
          }

          if (submittedVideoTask?.status !== 'completed') {
            throw new Error(text.videoTimeout);
          }
        }

        setStatusMessage(text.draftingScene);
        const contentResponse = await fetch('/api/generate/scene-content', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            draft: session.draft,
            sceneIndex: 0,
            sources: research?.sources ?? [],
          }),
          signal: controller.signal,
        });

        if (!contentResponse.ok) {
          throw new Error(text.sceneContentFailed);
        }

        const content = (await contentResponse.json()) as SceneContentResult;
        setFirstSceneContent(content);

        setStatusMessage(text.sequencingActions);
        const actionsResponse = await fetch('/api/generate/scene-actions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content }),
          signal: controller.signal,
        });

        if (!actionsResponse.ok) {
          throw new Error(text.sceneActionsFailed);
        }

        const actionPlan = (await actionsResponse.json()) as SceneActionResult;
        setFirstSceneActions(actionPlan);

        const response = await fetch('/api/generate-classroom/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            draft: session.draft,
            classroomId: session.classroomId,
            classroomTitle: session.classroomTitle,
            pptPreview: session.pptPreview ?? null,
            parsedPdf,
            sources: research?.sources ?? [],
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          const errorPayload = (await response.json().catch(() => null)) as {
            code?: string;
          } | null;

          if (
            response.status === 401
            || (response.status === 403 && errorPayload?.code === 'AUTH_TEACHER_REQUIRED')
          ) {
            finalizeGeneration(session, buildLocalClassroomFallback(session));
            return;
          }

          throw new Error(text.streamFailed);
        }

        if (!response.body) {
          throw new Error(text.streamFailed);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const chunks = buffer.split('\n\n');
          buffer = chunks.pop() || '';

          for (const chunk of chunks) {
            const line = chunk
              .split('\n')
              .find((entry) => entry.startsWith('data:'));

            if (!line) continue;

            const payload = JSON.parse(line.slice(5).trim()) as
              | GenerationStepEvent
              | GenerationDoneEvent
              | GenerationErrorEvent;

            if (payload.type === 'step') {
              const nextIndex = activeSteps.findIndex((step) => step.id === payload.stepId);
              if (nextIndex >= 0) {
                setActiveIndex(nextIndex);
              }
              const localizedStatus = text.stepDescriptions[payload.stepId];
              setStatusMessage(localizedStatus || payload.statusMessage);
              continue;
            }

            if (payload.type === 'done') {
              const generatedVideos = loadGeneratedClassroomVideos();
              saveGenerationSession({
                ...nextSessionWithTask,
                parsedPdf,
                research,
                externalVideos: externalVideoResults,
                internalVideoChunks: internalVideoResults,
                videoGenerationTaskId: submittedVideoTask?.id,
              });

              if (submittedVideoTask?.status === 'completed' && submittedVideoTask.outputUrl) {
                saveGeneratedClassroomVideo({
                  classroomId: session.classroomId,
                  classroomTitle: session.classroomTitle,
                  outputUrl: submittedVideoTask.outputUrl,
                  mode: submittedVideoTask.mode,
                  renderEngine: submittedVideoTask.renderEngine,
                  taskId: submittedVideoTask.id,
                  updatedAt: Date.now(),
                });
              } else if (generatedVideos[session.classroomId]) {
                // Keep previously saved generated video metadata when current run has no completed output yet.
                saveGeneratedClassroomVideo(generatedVideos[session.classroomId]);
              }

              if (session.draft.includeVideoGeneration) {
                const taskId = submittedVideoTask?.id;
                if (!taskId) {
                  setError(text.videoRequiredBeforeClassroom);
                  return;
                }

                let finalTask = submittedVideoTask;

                if (!finalTask || finalTask.status !== 'completed' || !finalTask.outputUrl) {
                  setStatusMessage(text.videoRequiredBeforeClassroom);
                  const maxPollAttempts = getVideoPollMaxAttempts(
                    finalTask || submittedVideoTask || null,
                    estimatedVideoSlideCount,
                  );
                  for (let attempt = 0; attempt < maxPollAttempts; attempt += 1) {
                    await new Promise((resolve) => window.setTimeout(resolve, VIDEO_POLL_INTERVAL_MS));

                    const taskResponse = await fetch(`/api/video-generation/task/${taskId}`, {
                      method: 'GET',
                      cache: 'no-store',
                      signal: controller.signal,
                    });

                    if (!taskResponse.ok) {
                      continue;
                    }

                    const taskPayload = (await taskResponse.json()) as { task: VideoGenerationTask };
                    finalTask = taskPayload.task;
                    setVideoTask(finalTask);

                    if (finalTask.status === 'completed' && finalTask.outputUrl) {
                      saveGeneratedClassroomVideo({
                        classroomId: session.classroomId,
                        classroomTitle: session.classroomTitle,
                        outputUrl: finalTask.outputUrl,
                        mode: finalTask.mode,
                        renderEngine: finalTask.renderEngine,
                        taskId: finalTask.id,
                        updatedAt: Date.now(),
                      });
                      break;
                    }

                    if (finalTask.status === 'failed') {
                      setError(finalTask.error || text.videoFailed);
                      return;
                    }
                  }
                }

                if (!finalTask || finalTask.status !== 'completed' || !finalTask.outputUrl) {
                  setError(text.videoRequiredBeforeClassroom);
                  return;
                }
              }

              finalizeGeneration(session, payload.classroom);
              return;
            }

            if (payload.type === 'error') {
              throw new Error(payload.message);
            }
          }
        }
      } catch (streamError) {
        if (controller.signal.aborted) return;
        setError(streamError instanceof Error ? streamError.message : text.generationFailed);
      }
    };

    void start();

    return () => controller.abort();
  }, [
    activeSteps,
    buildLocalClassroomFallback,
    estimatedVideoSlideCount,
    finalizeGeneration,
    localizedActiveSteps,
    pptSlidesPayload,
    runtimeProviderSettings,
    session,
    text.draftingScene,
    text.externalVideoSearchFailed,
    text.generationFailed,
    text.internalVideoSearchFailed,
    text.pdfFailed,
    text.readingPdf,
    text.sceneActionsFailed,
    text.sceneContentFailed,
    text.searchingExternalVideos,
    text.searchingInternalVideos,
    text.searchingWeb,
    text.sequencingActions,
    text.stepDescriptions,
    text.streamFailed,
    text.submittingVideoTask,
    text.videoDone,
    text.videoFailed,
    text.videoPollingFailed,
    text.videoProgressPrefix,
    text.videoRequiredBeforeClassroom,
    text.videoSubmitFailed,
    text.videoTimeout,
    text.webSearchFailed,
  ]);

  if (!session) {
    return (
      <main className="preview-page preview-page--no-scroll">
        <div className="preview-card preview-card--empty">
          <p className="eyebrow">{text.sessionMissingEyebrow}</p>
          <h1>{text.sessionMissingTitle}</h1>
          <p>{text.sessionMissingDesc}</p>
          <p className="composer-hint">{text.sessionMissingHint}</p>
          <div className="composer-actions__buttons">
            <button type="button" className="roundtable-button" onClick={() => router.push('/pptx-preview')}>
              {text.openPptPreview}
            </button>
            <button type="button" className="primary-action" onClick={() => router.push('/')}>
              {text.backHome}
            </button>
          </div>
        </div>
      </main>
    );
  }

  const generationSummary = language === 'zh-CN'
    ? {
        consoleEyebrow: '生成控制台',
        drawerLabel: '状态抽屉',
        drawerHint: '右侧抽屉聚合进度、阶段、草稿与角色，支持快速扫读与聚焦。',
        stageTimelineLabel: '阶段时间轴',
        pipelineSignalLabel: '流水线信号',
        signalHealthy: '系统稳定',
        signalWarning: '等待中',
        signalError: '异常',
        completedStageLabel: '已完成阶段',
        journeyLabel: '生成流程',
        journeyHint: '阶段按真实执行顺序推进，当前阶段会停留高亮，避免用伪连续进度误导等待预期。',
        progressLabel: '整体进度',
        focusLabel: '当前阶段',
        currentCheckpointLabel: '当前检查点',
        nextCheckpointLabel: '下一检查点',
        noNextCheckpoint: '即将完成',
        agentDraftLabel: '角色草稿',
        agentDraftHint: '课堂角色会先以草稿形式装配，再进入后续场景生成。',
        stageReady: '已完成',
        stageRunning: '进行中',
        stageWaiting: '等待中',
        sceneDraftLabel: '场景草稿',
        actionDraftLabel: '动作编排',
        researchLabel: '资料同步',
        sceneCountLabel: '预计场景数',
        voiceCapability: '语音能力',
        videoCapability: '视频能力',
        viewAgents: '查看角色',
        outlineLabel: '课程大纲流',
        outlineHint: '场景会按生成顺序逐步进入课堂蓝图。',
        sceneDraftPanelLabel: '当前场景草稿',
        sceneDraftHint: '首个场景内容与动作会先被起草，再进入完整课堂生成。',
        draftPending: '等待该阶段开始',
        draftStreaming: '正在流式生成',
        beatCountSuffix: '个教学要点',
        actionsReadySuffix: '个动作已就绪',
        roleTeacher: '教师',
        roleAssistant: '助教',
        roleStudent: '学生',
        ready: '已开启',
        disabled: '未开启',
        videoPipelineTitle: '视频生成管线',
        videoPipelineSubtitle: '从资料解析到动作编排的完整 AI 生成流程',
        processStepsLabel: '过程节点',
        statusOverviewLabel: '状态概览',
      }
    : language === 'es-ES'
      ? {
          consoleEyebrow: 'Consola de generacion',
          drawerLabel: 'Panel de estado',
          drawerHint: 'El panel derecho resume progreso, etapas, borradores y agentes para lectura rapida.',
          stageTimelineLabel: 'Linea de tiempo de etapas',
          pipelineSignalLabel: 'Senal del pipeline',
          signalHealthy: 'Estable',
          signalWarning: 'En espera',
          signalError: 'Error',
          completedStageLabel: 'Etapas completadas',
          journeyLabel: 'Recorrido de generacion',
          journeyHint: 'Las etapas avanzan en su orden real, con el punto activo resaltado para evitar progreso falso.',
          progressLabel: 'Progreso total',
          focusLabel: 'Foco actual',
          currentCheckpointLabel: 'Punto actual',
          nextCheckpointLabel: 'Siguiente punto',
          noNextCheckpoint: 'Finalizando',
          agentDraftLabel: 'Borrador de agentes',
          agentDraftHint: 'Los roles se ensamblan primero y luego pasan a la generacion de escenas.',
          stageReady: 'Listo',
          stageRunning: 'En curso',
          stageWaiting: 'En cola',
          sceneDraftLabel: 'Borrador de escena',
          actionDraftLabel: 'Plan de acciones',
          researchLabel: 'Sincronizacion de fuentes',
          sceneCountLabel: 'Escenas estimadas',
          voiceCapability: 'Capacidad de voz',
          videoCapability: 'Capacidad de video',
          viewAgents: 'Ver agentes',
          outlineLabel: 'Esquema en flujo',
          outlineHint: 'Las escenas llegan progresivamente al plano del aula.',
          sceneDraftPanelLabel: 'Borrador de escena actual',
          sceneDraftHint: 'Se redactan primero el contenido y las acciones de la escena inicial antes de completar el aula.',
          draftPending: 'Esperando esta etapa',
          draftStreaming: 'Generando en tiempo real',
          beatCountSuffix: 'puntos didacticos',
          actionsReadySuffix: 'acciones listas',
          roleTeacher: 'Profesor',
          roleAssistant: 'Asistente',
          roleStudent: 'Estudiante',
          ready: 'Activado',
          disabled: 'Desactivado',
          videoPipelineTitle: 'Pipeline de generacion de video',
          videoPipelineSubtitle: 'Flujo completo de generacion IA desde analisis hasta coreografia',
          processStepsLabel: 'Nodos de proceso',
          statusOverviewLabel: 'Resumen de estado',
        }
      : {
        consoleEyebrow: 'Generation Console',
        drawerLabel: 'State Drawer',
        drawerHint: 'The right drawer condenses progress, checkpoints, drafts, and agents into a scan-first state view.',
        stageTimelineLabel: 'Stage timeline',
        pipelineSignalLabel: 'Pipeline signal',
        signalHealthy: 'Stable',
        signalWarning: 'Waiting',
        signalError: 'Issue',
        completedStageLabel: 'Completed stages',
      journeyLabel: 'Generation journey',
      journeyHint: 'Stages advance in their real execution order, with the active checkpoint highlighted instead of simulating fake continuous progress.',
        progressLabel: 'Overall progress',
        focusLabel: 'Current focus',
      currentCheckpointLabel: 'Current checkpoint',
      nextCheckpointLabel: 'Next checkpoint',
      noNextCheckpoint: 'Wrapping up',
        agentDraftLabel: 'Agent draft',
        agentDraftHint: 'Classroom roles are assembled first, then passed into later scene generation.',
        stageReady: 'Done',
        stageRunning: 'Running',
        stageWaiting: 'Queued',
        sceneDraftLabel: 'Scene draft',
        actionDraftLabel: 'Action plan',
        researchLabel: 'Research sync',
        sceneCountLabel: 'Estimated scenes',
        voiceCapability: 'Voice capability',
        videoCapability: 'Video capability',
        viewAgents: 'View agents',
        outlineLabel: 'Streaming outline',
        outlineHint: 'Scenes arrive progressively into the classroom blueprint.',
        sceneDraftPanelLabel: 'Current scene draft',
        sceneDraftHint: 'The first scene content and actions are drafted before the full classroom finishes.',
        draftPending: 'Waiting for this stage',
        draftStreaming: 'Streaming now',
        beatCountSuffix: 'teaching beats',
        actionsReadySuffix: 'actions ready',
        roleTeacher: 'Teacher',
        roleAssistant: 'Assistant',
        roleStudent: 'Student',
        ready: 'Enabled',
        disabled: 'Disabled',
        videoPipelineTitle: 'Video Generation Pipeline',
        videoPipelineSubtitle: 'End-to-end AI generation flow from parsing to choreography',
        processStepsLabel: 'Process Nodes',
        statusOverviewLabel: 'Status Overview',
      };

  const workflowSummary = language === 'zh-CN'
    ? {
        title: '课堂生成概览',
        subtitle: '这一步只保留真正影响交付的关键信号，避免把执行台做成监控面板。',
        requirementLabel: '课堂目标',
        stepLabel: '当前步骤',
        scenesLabel: '计划场景',
        mediaLabel: '媒体输入',
        featureLabel: '能力',
        webEnabled: '网页检索',
        webDisabled: '无网页检索',
        voiceEnabled: '带语音',
        voiceDisabled: '无语音',
        videoEnabled: '带视频生成',
        videoDisabled: '无视频生成',
        externalMediaSuffix: '个外部视频',
        internalMediaSuffix: '个内部片段',
      }
    : language === 'es-ES'
      ? {
          title: 'Resumen de generacion',
          subtitle: 'Esta vista mantiene solo las senales que cambian la entrega real, en lugar de parecer un panel de monitoreo.',
          requirementLabel: 'Objetivo del aula',
          stepLabel: 'Paso actual',
          scenesLabel: 'Escenas previstas',
          mediaLabel: 'Entradas multimedia',
          featureLabel: 'Capacidades',
          webEnabled: 'Busqueda web',
          webDisabled: 'Sin busqueda web',
          voiceEnabled: 'Con voz',
          voiceDisabled: 'Sin voz',
          videoEnabled: 'Con video',
          videoDisabled: 'Sin video',
          externalMediaSuffix: 'videos externos',
          internalMediaSuffix: 'clips internos',
        }
      : {
          title: 'Generation overview',
          subtitle: 'This view keeps only the signals that materially affect delivery, instead of reading like a monitoring dashboard.',
          requirementLabel: 'Classroom goal',
          stepLabel: 'Current step',
          scenesLabel: 'Planned scenes',
          mediaLabel: 'Media inputs',
          featureLabel: 'Capabilities',
          webEnabled: 'Web research',
          webDisabled: 'No web research',
          voiceEnabled: 'Voice on',
          voiceDisabled: 'Voice off',
          videoEnabled: 'Video on',
          videoDisabled: 'Video off',
          externalMediaSuffix: 'external videos',
          internalMediaSuffix: 'internal clips',
        };

  const journeyVisuals: Record<string, { kicker: string; meta: string; accent: string; accentSoft: string }> = language === 'zh-CN'
    ? {
        'pdf-analysis': { kicker: 'Source', meta: '读取资料约束', accent: '#6d5efc', accentSoft: 'rgba(109, 94, 252, 0.16)' },
        'web-search': { kicker: 'Research', meta: '外部事实补全', accent: '#0a84ff', accentSoft: 'rgba(10, 132, 255, 0.16)' },
        'agent-generation': { kicker: 'Agents', meta: '课堂角色装配', accent: '#c67a10', accentSoft: 'rgba(198, 122, 16, 0.16)' },
        outline: { kicker: 'Outline', meta: '生成场景骨架', accent: '#0f766e', accentSoft: 'rgba(15, 118, 110, 0.16)' },
        'slide-content': { kicker: 'Canvas', meta: '起草首屏内容', accent: '#e25d3f', accentSoft: 'rgba(226, 93, 63, 0.16)' },
        actions: { kicker: 'Motion', meta: '编排课堂动作', accent: '#138a4b', accentSoft: 'rgba(19, 138, 75, 0.16)' },
      }
    : language === 'es-ES'
      ? {
          'pdf-analysis': { kicker: 'Fuente', meta: 'Extraccion de restricciones', accent: '#6d5efc', accentSoft: 'rgba(109, 94, 252, 0.16)' },
          'web-search': { kicker: 'Investigacion', meta: 'Sincronizacion de referencias', accent: '#0a84ff', accentSoft: 'rgba(10, 132, 255, 0.16)' },
          'agent-generation': { kicker: 'Agentes', meta: 'Ensamble de roles', accent: '#c67a10', accentSoft: 'rgba(198, 122, 16, 0.16)' },
          outline: { kicker: 'Esquema', meta: 'Plano de escenas', accent: '#0f766e', accentSoft: 'rgba(15, 118, 110, 0.16)' },
          'slide-content': { kicker: 'Lienzo', meta: 'Borrador de primera escena', accent: '#e25d3f', accentSoft: 'rgba(226, 93, 63, 0.16)' },
          actions: { kicker: 'Accion', meta: 'Coreografia didactica', accent: '#138a4b', accentSoft: 'rgba(19, 138, 75, 0.16)' },
        }
    : {
        'pdf-analysis': { kicker: 'Source', meta: 'Constraint extraction', accent: '#6d5efc', accentSoft: 'rgba(109, 94, 252, 0.16)' },
        'web-search': { kicker: 'Research', meta: 'External reference sync', accent: '#0a84ff', accentSoft: 'rgba(10, 132, 255, 0.16)' },
        'agent-generation': { kicker: 'Agents', meta: 'Role assembly', accent: '#c67a10', accentSoft: 'rgba(198, 122, 16, 0.16)' },
        outline: { kicker: 'Outline', meta: 'Scene blueprinting', accent: '#0f766e', accentSoft: 'rgba(15, 118, 110, 0.16)' },
        'slide-content': { kicker: 'Canvas', meta: 'First-scene drafting', accent: '#e25d3f', accentSoft: 'rgba(226, 93, 63, 0.16)' },
        actions: { kicker: 'Motion', meta: 'Teaching choreography', accent: '#138a4b', accentSoft: 'rgba(19, 138, 75, 0.16)' },
      };

  const activeJourneyVisual = journeyVisuals[activeStep.id] || journeyVisuals['web-search'];
  const livePillText = error
    ? text.generationError
    : activeIndex >= localizedActiveSteps.length - 1
      ? generationSummary.stageRunning
      : `${generationSummary.stageRunning} · ${activeJourneyVisual.meta}`;
  const completedStageCount = error ? activeIndex : Math.min(localizedActiveSteps.length, activeIndex + 1);
  const pipelineSignalTone = error
    ? generationSummary.signalError
    : activeIndex >= localizedActiveSteps.length - 1
      ? generationSummary.signalHealthy
      : generationSummary.signalWarning;

  const videoPromptText = !session?.draft.includeVideoGeneration
    ? videoConsoleText.promptDisabled
    : (() => {
        const actualPrompt = String(videoTask?.prompt || '').trim();
        if (actualPrompt) return actualPrompt;
        return buildVideoPromptConstraints(session.draft.language).trim();
      })();

  const videoPromptModeLabel = videoTask?.prompt?.trim()
    ? videoConsoleText.promptActual
    : videoConsoleText.promptPreview;
  const videoStatusLabel = videoTask?.status === 'completed'
    ? videoConsoleText.completed
    : videoTask?.status === 'failed'
      ? videoConsoleText.failed
      : videoTask?.status === 'queued'
        ? videoConsoleText.queued
        : videoTask
          ? videoConsoleText.running
          : videoConsoleText.queued;
  const videoProgressValue = videoTask?.progress ?? 0;
  const videoStageText = sanitizeText(
    videoTask?.stageMessage || videoTask?.stage,
    videoConsoleText.waitingStage,
  );
  const videoModeText = formatVideoTaskMode(videoTask?.mode, language);
  const videoActiveEngineText = formatVideoTaskEngine(videoTask?.activeEngine, language);
  const videoRenderEngineText = formatVideoTaskEngine(videoTask?.renderEngine, language);
  const videoUpdatedAtLabel = videoTask?.updatedAt
    ? new Date(videoTask.updatedAt).toLocaleTimeString(
        language === 'zh-CN' ? 'zh-CN' : language === 'es-ES' ? 'es-ES' : 'en-US',
        { hour: '2-digit', minute: '2-digit', second: '2-digit' },
      )
    : '--';
  const videoStatusToneClass = videoTask?.status === 'failed'
    ? 'gen-video-console__status--failed'
    : videoTask?.status === 'completed'
      ? 'gen-video-console__status--completed'
      : videoTask
        ? 'gen-video-console__status--running'
        : 'gen-video-console__status--queued';

  if (!isReady) {
    return <main className="preview-page preview-page--pro preview-page--no-scroll" />;
  }

  return (
    <main className="preview-page preview-page--pro preview-page--no-scroll">

      <header className="preview-shell-header">
        <button type="button" className="back-button back-button--inline" onClick={() => router.push('/')}>
          {text.back}
        </button>
        <div className="page-logo-wrap page-logo-wrap--inline page-logo-wrap--bare preview-shell-header__logo">
          <SiteLogo variant="auto" />
        </div>
      </header>

      <GenerationAgentReveal
        agents={draftedAgents}
        open={agentRevealOpen}
        onClose={() => setAgentRevealOpen(false)}
        language={language}
      />

      <motion.section initial={{ opacity: 1 }} animate={{ opacity: 1 }} className="preview-flat-layout">
        <section className="gen-workflow-overview" style={{ gridColumn: 'span 4' }}>
          <div className="gen-workflow-overview__head">
            <div>
              <p className="eyebrow">{workflowSummary.title}</p>
              <h2 className="gen-workflow-overview__title">{session.classroomTitle}</h2>
            </div>
            <p className="gen-workflow-overview__subtitle">{workflowSummary.subtitle}</p>
          </div>
          <div className="gen-workflow-overview__grid">
            <article className="gen-workflow-overview__card">
              <span>{workflowSummary.requirementLabel}</span>
              <strong>{session.classroomTitle}</strong>
            </article>
            <article className="gen-workflow-overview__card">
              <span>{workflowSummary.stepLabel}</span>
              <strong>{activeStep.title}</strong>
            </article>
            <article className="gen-workflow-overview__card">
              <span>{workflowSummary.scenesLabel}</span>
              <strong>{draftedScenes.length}</strong>
            </article>
            <article className="gen-workflow-overview__card">
              <span>{workflowSummary.mediaLabel}</span>
              <strong>{externalVideos.length} {workflowSummary.externalMediaSuffix} · {internalVideoChunks.length} {workflowSummary.internalMediaSuffix}</strong>
            </article>
            <article className="gen-workflow-overview__card gen-workflow-overview__card--chips">
              <span>{workflowSummary.featureLabel}</span>
              <div className="gen-workflow-overview__chips">
                <span className="gen-source-tag">{session.draft.webSearch ? workflowSummary.webEnabled : workflowSummary.webDisabled}</span>
                <span className="gen-source-tag">{session.draft.includeVoice ? workflowSummary.voiceEnabled : workflowSummary.voiceDisabled}</span>
                <span className="gen-source-tag">{session.draft.includeVideoGeneration ? workflowSummary.videoEnabled : workflowSummary.videoDisabled}</span>
              </div>
            </article>
          </div>
        </section>

        {/* Status Overview Row */}
        <div className="gen-status-row" style={{ gridColumn: 'span 4' }}>
          <div className="gen-status-card gen-status-card--brand">
            <span className="gen-status-card__label">{generationSummary.progressLabel}</span>
            <strong className="gen-status-card__value">{overallProgress}%</strong>
          </div>
          <div className="gen-status-card gen-status-card--success">
            <span className="gen-status-card__label">{generationSummary.completedStageLabel}</span>
            <strong className="gen-status-card__value">{completedStageCount}/{localizedActiveSteps.length}</strong>
          </div>
          <div className="gen-status-card gen-status-card--warning">
            <span className="gen-status-card__label">{generationSummary.pipelineSignalLabel}</span>
            <strong className="gen-status-card__value">{pipelineSignalTone}</strong>
          </div>
          <div className="gen-status-card">
            <span className="gen-status-card__label">{generationSummary.sceneCountLabel}</span>
            <strong className="gen-status-card__value">{draftedScenes.length}</strong>
          </div>
        </div>

        <section className="gen-video-console gen-video-console--bare" style={{ gridColumn: 'span 4' }}>
          <div className="gen-video-console__summary">
            <div className="gen-video-console__header">
              <div>
                <p className="eyebrow">{videoConsoleText.eyebrow}</p>
                <h2 className="gen-video-console__title">{videoConsoleText.title}</h2>
                <p className="gen-video-console__subtitle">{videoConsoleText.subtitle}</p>
              </div>
            </div>

            <div className={`gen-video-console__status ${videoStatusToneClass}`}>
              <div className="gen-video-console__percent-block">
                <span className="gen-video-console__status-label">{videoConsoleText.statusLabel}</span>
                <strong className="gen-video-console__percent-value">{videoProgressValue}%</strong>
                <span className="gen-video-console__status-value">{videoStatusLabel}</span>
              </div>

              <div className="gen-video-console__progress-shell" aria-label={`${videoConsoleText.statusLabel} ${videoProgressValue}%`}>
                <div className="gen-video-console__progress-track">
                  <motion.div
                    className="gen-video-console__progress-fill"
                    animate={{ width: `${Math.max(0, Math.min(100, videoProgressValue))}%` }}
                    transition={{ duration: 0.45, ease: 'easeOut' }}
                  />
                </div>
              </div>

              <dl className="gen-video-console__meta-grid">
                <div>
                  <dt>{videoConsoleText.stageLabel}</dt>
                  <dd>{videoStageText}</dd>
                </div>
                <div>
                  <dt>{videoConsoleText.modeLabel}</dt>
                  <dd>{videoModeText}</dd>
                </div>
                <div>
                  <dt>{videoConsoleText.activeEngineLabel}</dt>
                  <dd>{videoActiveEngineText}</dd>
                </div>
                <div>
                  <dt>{videoConsoleText.renderEngineLabel}</dt>
                  <dd>{videoRenderEngineText}</dd>
                </div>
                <div>
                  <dt>{videoConsoleText.updatedAtLabel}</dt>
                  <dd>{videoUpdatedAtLabel}</dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="gen-video-console__prompt-card">
            <div className="gen-video-console__prompt-head">
              <div>
                <span className="eyebrow">{videoConsoleText.promptLabel}</span>
                <strong>{videoPromptModeLabel}</strong>
              </div>
              <span className="gen-video-console__prompt-chip">{session.draft.includeVideoGeneration ? session.classroomTitle : videoConsoleText.promptDisabled}</span>
            </div>
            <pre className="gen-video-console__prompt-body">{videoPromptText}</pre>
          </div>
        </section>


      </motion.section>

      {/* Static step info (no animation) */}
      <div className="gen-step-badge">
        <span className="gen-step-badge__dot" style={{ backgroundColor: activeJourneyVisual.accent }} />
        <span className="gen-step-badge__label">{activeStep.title}</span>
        <span className="gen-step-badge__meta">{livePillText}</span>
      </div>

      {/* Source Strip */}
      <div className="gen-source-strip">
        <span className="gen-source-tag">{session.draft.webSearch ? `${sources.length} ${text.sourceCollectedSuffix}` : text.webSourcesDisabled}</span>
        <span className="gen-source-tag">{session.draft.includeVoice ? text.voiceEnabled : text.voiceDisabled}</span>
        <span className="gen-source-tag">{session.draft.includeVideoSearch ? text.videoSearchEnabled : text.videoSearchDisabled}</span>
        <span className="gen-source-tag">{externalVideos.length} {text.externalVideosSuffix}</span>
        <span className="gen-source-tag">{internalVideoChunks.length} {text.internalClipsSuffix}</span>
        {videoTask && <span className="gen-source-tag">{`${text.videoTaskPrefix}${videoTask.progress}%`}</span>}
        {videoTask?.outputUrl && <span className="gen-source-tag" style={{ borderColor: 'rgba(0, 213, 159, 0.3)' }}>{text.videoOutputReady}</span>}
        {firstSceneContent && <span className="gen-source-tag" style={{ borderColor: 'rgba(78, 192, 255, 0.3)' }}>{text.sceneDraftReady}</span>}
        {firstSceneActions && <span className="gen-source-tag">{firstSceneActions.actions.length} {text.actionsPlannedSuffix}</span>}
        {error && <span className="gen-source-tag gen-source-tag--error">{text.generationError}</span>}
      </div>
    </main>
  );
}
