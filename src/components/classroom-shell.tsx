'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { appendInteractionTurn, normalizeClassroomInteractionSession } from '@/lib/classroom-trace';
import { ClassroomShellCenter } from '@/components/classroom-shell-center';
import { ClassroomShellControls } from '@/components/classroom-shell-controls';
import { ClassroomShellNav } from '@/components/classroom-shell-nav';
import type {
  ChatLine,
  ScenePlaybackAction,
  SupportEvent,
  SupportNeed,
  SupportScript,
  TeacherSupportCard,
} from '@/components/classroom-shell-types';
import { ClassroomShellVideoModal } from '@/components/classroom-shell-video-modal';
import { AgentActivityModal } from '@/components/agent-activity-modal';
import { AgentTracePanel } from '@/components/agent-trace-panel';
import { QuizScene } from '@/components/quiz-scene';
import { PBLSessionPanel } from '@/components/pbl-session-panel';
import {
  deriveExploreHealingStatus,
  EXPLORE_FINGERPRINT_STORAGE_KEY,
  isConflictTag,
  isSameClassroomStatus,
  isSameHealingStatus,
  type ExploreFingerprintSummary,
} from '@/lib/explore-fingerprint';
import type { PBLMilestone, QuizQuestion, PBLSession } from '@/lib/types';
import { useAudioRecorder } from '@/lib/hooks/use-audio-recorder';
import { useBrowserASR } from '@/lib/hooks/use-browser-asr';
import { useEdgeTTS } from '@/lib/hooks/use-edge-tts';
import { hasPaidTeacherAccess, hasPaidWorkspaceAccess, type AuthSessionView } from '@/lib/account';
import { AGENT_PROFILE_LIBRARY } from '@/lib/agent-profiles';
import { loadClassroomSnapshot, loadDiscussionLines, loadProviderSettings, saveClassroomSnapshot, saveDiscussionLines } from '@/lib/storage';
import { sanitizeForUiLanguage, sanitizeListForUiLanguage } from '@/lib/ui-text-sanitizer';
import type {
  AgentRun,
  ASRProviderId,
  ClassroomChatMessage,
  ClassroomInteractionSession,
  GeneratedAgent,
  GeneratedScene,
  PptPreviewSnapshot,
  ResearchSource,
  TTSProviderId,
} from '@/lib/types';

// --- Decomposition: extracted sub-components (migration in progress) ---
// These controllers will progressively replace inline state in ClassroomShell.
// See voice-controller.tsx: owns TTS playback + voiceEnabled state.
// See scene-playback-controller.tsx: owns scene navigation + auto-play timer.
// --- End decomposition imports ---

interface ClassroomShellProps {
  classroomId: string;
  title: string;
  subject: string;
  scenes: GeneratedScene[];
  agents: GeneratedAgent[];
  sources: ResearchSource[];
  initialInteraction?: ClassroomInteractionSession;
  pptPreview?: PptPreviewSnapshot | null;
  voiceEnabled: boolean;
  language: 'zh-CN' | 'en-US' | 'es-ES';
  activeSceneId?: string;
  onSceneChange?: (sceneId: string) => void;
  generatedVideoUrl?: string;
  generatedVideoStatus?: string;
  maxDiscussionRounds?: number;
}

const ASR_PROVIDER_STORAGE_KEY = 'mymaic:asr-provider';
const TTS_PROVIDER_STORAGE_KEY = 'mymaic:tts-provider';
const SUPPORT_MODE_STORAGE_KEY = 'mymaic:classroom-support-mode';
const FOCUS_MODE_STORAGE_KEY = 'mymaic:classroom-focus-mode';

function loadInitialSupportMode() {
  if (typeof window === 'undefined') return true;
  const value = window.localStorage.getItem(SUPPORT_MODE_STORAGE_KEY);
  return value !== 'off';
}

function loadInitialFocusMode() {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(FOCUS_MODE_STORAGE_KEY) === 'on';
}

function loadInitialASRProvider(): ASRProviderId {
  if (typeof window === 'undefined') return 'mock';
  const value = window.localStorage.getItem(ASR_PROVIDER_STORAGE_KEY);
  if (!value) {
    return loadProviderSettings().asr.providerId;
  }
  return value === 'openai-whisper' ? 'openai-whisper' : 'mock';
}

function loadInitialTTSProvider(): TTSProviderId {
  // Classroom quick actions use one audio path: server-rendered Edge TTS.
  // Ignore legacy local preferences so no browser or local provider can leak in.
  return 'edge-tts';
}

const TTS_GPU_REQUIRED_ALERT = '条件（GPU）计算资源不满足使用';

type DiscussionRole = 'teacher' | 'assistant' | 'student';

function buildMockDiscussionLine(
  agent: { role: DiscussionRole },
  round: number,
  totalRounds: number,
  language: 'zh-CN' | 'en-US' | 'es-ES',
  topic: string,
): string {
  const isFinal = round >= totalRounds;

  if (language === 'zh-CN') {
    if (isFinal) {
      return agent.role === 'teacher'
        ? `综合大家的讨论，关于“${topic}”记住三点核心结论，课后围绕它们继续练习。`
        : agent.role === 'assistant'
          ? '我来把刚才的要点整理成一张复习卡片，方便课后回顾。'
          : '这轮讨论让我把思路理顺了，知道接下来该练什么。';
    }
    return agent.role === 'teacher'
      ? `第 ${round} 轮讨论：先聚焦“${topic}”的关键概念，大家说说自己的理解。`
      : agent.role === 'assistant'
        ? `补充一个例子帮助理解“${topic}”，大家对照刚才的讲解想一想。`
        : `我对“${topic}”还有疑问，想请大家从不同角度再解释一下。`;
  }

  if (language === 'es-ES') {
    if (isFinal) {
      return agent.role === 'teacher'
        ? `En resumen, sobre ${topic} quedamos con tres ideas clave para seguir practicando.`
        : agent.role === 'assistant'
          ? 'Voy a organizar los puntos de la discusion en una tarjeta de repaso.'
          : 'Esta discusion me ayudo a ordenar mis ideas sobre el tema.';
    }
    return agent.role === 'teacher'
      ? `Ronda ${round}: centremos la discusion en las ideas clave de ${topic}.`
      : agent.role === 'assistant'
        ? `Aporto un ejemplo para entender mejor ${topic}.`
        : `Tengo una duda sobre ${topic}, pueden explicarlo desde otro angulo?`;
  }

  if (isFinal) {
    return agent.role === 'teacher'
      ? `To wrap up, keep three key takeaways on ${topic} and practice them after class.`
      : agent.role === 'assistant'
        ? 'I will collect today\'s points into a review card for everyone.'
        : 'This discussion clarified my thinking on the topic.';
  }
  return agent.role === 'teacher'
    ? `Round ${round}: let's focus on the key ideas of ${topic}.`
    : agent.role === 'assistant'
      ? `Here's an example to make ${topic} easier to grasp.`
      : `I still have a question about ${topic} — can we look at it from another angle?`;
}

export function ClassroomShell({
  classroomId,
  title,
  subject,
  scenes,
  agents,
  sources,
  initialInteraction,
  pptPreview,
  voiceEnabled,
  language,
  activeSceneId,
  onSceneChange,
  generatedVideoUrl,
  generatedVideoStatus,
  maxDiscussionRounds,
}: ClassroomShellProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const roundtablePanelRef = useRef<HTMLElement | null>(null);
  const chatPanelRef = useRef<HTMLElement | null>(null);
  const videoPlayerRef = useRef<HTMLVideoElement | null>(null);
  const shouldResumeVideoAfterSpeechRef = useRef(false);
  const dragStartXRef = useRef(0);
  const dragStartYRef = useRef(0);
  const dragStartPositionRef = useRef({ x: 0, y: 0 });
  const chatDragStartXRef = useRef(0);
  const chatDragStartYRef = useRef(0);
  const chatDragStartPositionRef = useRef({ x: 0, y: 0 });
  const [isVideoModalOpen, setIsVideoModalOpen] = useState(false);
  const [authSession, setAuthSession] = useState<AuthSessionView | null>(null);
  const [isQuizPanelOpen, setIsQuizPanelOpen] = useState(false);
  const [isPblPanelOpen, setIsPblPanelOpen] = useState(false);
  const [supportMode, setSupportMode] = useState(loadInitialSupportMode);
  const [focusMode, setFocusMode] = useState(loadInitialFocusMode);
  // TODO(migration): Scene navigation state below will be replaced by <ScenePlaybackController />
  // See @/components/classroom/scene-playback-controller.tsx — owns activeSceneIndex, auto-play timer.
  const [activeSceneIndex, setActiveSceneIndex] = useState(0);
  const [isPptPreviewLightboxOpen, setIsPptPreviewLightboxOpen] = useState(false);
  const [lightboxPptSlideIndex, setLightboxPptSlideIndex] = useState(0);
  const [isPptPreviewAutoplaying, setIsPptPreviewAutoplaying] = useState(false);
  const [isDraggablePanel, setIsDraggablePanel] = useState(false);
  const [panelPosition, setPanelPosition] = useState({ x: 0, y: 0 });
  const [isDraggingPanel, setIsDraggingPanel] = useState(false);
  const [chatPanelPosition, setChatPanelPosition] = useState({ x: 0, y: 0 });
  const [isDraggingChatPanel, setIsDraggingChatPanel] = useState(false);
  const [hasReplyCompleted, setHasReplyCompleted] = useState(false);
  const [hasJoinTopicCompleted, setHasJoinTopicCompleted] = useState(false);
  const [interactionSession, setInteractionSession] = useState<ClassroomInteractionSession>(() => normalizeClassroomInteractionSession(initialInteraction));
  const interactionSessionRef = useRef<ClassroomInteractionSession>(normalizeClassroomInteractionSession(initialInteraction));
  const [activeActionIndex, setActiveActionIndex] = useState(0);
  const [isScenePlaying, setIsScenePlaying] = useState(true);
  const [isSceneListCollapsed, setIsSceneListCollapsed] = useState(true);
  const [isActionTrackCollapsed, setIsActionTrackCollapsed] = useState(true);
  const [isLeftPanelVisible, setIsLeftPanelVisible] = useState(true);
  const [isRightPanelVisible, setIsRightPanelVisible] = useState(true);
  const [selectedTraceRunId, setSelectedTraceRunId] = useState<string | null>(null);
  const [agentModalOpen, setAgentModalOpen] = useState(false);
  const [agentModalRun, setAgentModalRun] = useState<AgentRun | null>(null);
  const [agentModalTurnIndex, setAgentModalTurnIndex] = useState(0);
  const [tracePanelAgentId, setTracePanelAgentId] = useState<string | null>(null);
  const [exploreFingerprint, setExploreFingerprint] = useState<ExploreFingerprintSummary | null>(null);
  const displayScenes = useMemo(() => {
    if (language === 'zh-CN') return scenes;

    // The classroom is generated in ONE language; the UI language does not
    // translate its content. The old code ran the CJK sanitizer over every
    // scene, so a Spanish reader saw "Escena 1 / Punto clave pendiente" for a
    // perfectly good Chinese lesson. Showing the original beats beats showing
    // nothing: keep them, and fall back only when a field is genuinely empty.
    return scenes.map((scene, index) => ({
      ...scene,
      title: scene.title?.trim() || (language === 'es-ES' ? `Escena ${index + 1}` : `Scene ${index + 1}`),
      summary: scene.summary?.trim() || '',
      beats: (scene.beats ?? []).filter((beat) => Boolean(beat && beat.trim())),
    }));
  }, [language, scenes]);
  const exploreBlindspotLabels = useMemo(() => (
    language === 'en-US'
      ? {
          'model-overtrust': 'Model Overtrust',
          'single-path-bias': 'Single-path Bias',
          'speed-bias': 'Speed Bias',
          'engagement-illusion': 'Engagement Illusion',
        }
      : language === 'es-ES'
        ? {
            'model-overtrust': 'Confianza Excesiva en el Modelo',
            'single-path-bias': 'Sesgo de Ruta Unica',
            'speed-bias': 'Sesgo de Velocidad',
            'engagement-illusion': 'Ilusion de Participacion',
          }
        : {
            'model-overtrust': '模型过度信任',
            'single-path-bias': '单一路径偏见',
            'speed-bias': '速度优先偏见',
            'engagement-illusion': '参与感幻觉',
          }
  ), [language]);

  // The quiz used to be three hard-coded questions whose options had nothing to
  // do with the lesson ("了解历史事件 / 记住所有公式"). It is now generated from
  // this classroom's own scenes, cached per classroom, and a failure surfaces
  // as a failure instead of silently showing a template.
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[] | null>(null);
  const [quizLoading, setQuizLoading] = useState(false);

  useEffect(() => {
    if (!isQuizPanelOpen || quizQuestions || quizLoading) return;
    let cancelled = false;
    const topic = `${title || subject || ''}${subject ? `（${subject}）` : ''}`;
    const context = displayScenes
      .slice(0, 8)
      .map((scene) => `${scene.title}：${scene.summary} ${(scene.beats ?? []).join('；')}`)
      .join('\n')
      .slice(0, 3200);
    setQuizLoading(true);
    fetch('/api/generate/quiz', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        topic,
        context,
        language,
        questionCount: 5,
        questionTypes: ['single-choice'],
      }),
    })
      .then(async (response) => {
        if (!response.ok) throw new Error('quiz failed');
        const payload = await response.json();
        const questions = Array.isArray(payload?.questions) ? payload.questions : [];
        const usable = questions.filter((question: QuizQuestion) =>
          question?.question && Array.isArray(question.options) && question.options.length >= 2);
        if (!usable.length) throw new Error('quiz empty');
        if (!cancelled) setQuizQuestions(usable);
      })
      .catch(() => { if (!cancelled) setQuizQuestions(null); })
      .finally(() => { if (!cancelled) setQuizLoading(false); });
    return () => { cancelled = true; };
  }, [displayScenes, isQuizPanelOpen, language, quizLoading, quizQuestions, subject, title]);

  // PBL used to be a fixed two-role, three-milestone card that no button could
  // advance. The session is now generated from this classroom's own scenes and
  // kept in state, so submitting a deliverable unlocks the next milestone.
  const [pblSession, setPblSession] = useState<PBLSession | null>(null);
  const [pblLoading, setPblLoading] = useState(false);

  const pblFallback = useMemo((): PBLSession => {
    const scene = displayScenes[activeSceneIndex];
    const sceneTitle = scene?.title?.trim() || title || subject || '本课';
    const beats = (scene?.beats ?? []).filter(Boolean).slice(0, 3);
    const milestones = (beats.length ? beats : [scene?.summary || sceneTitle]).map((beat, index) => ({
      id: `milestone_${index}`,
      index,
      title: beat.length > 26 ? `${beat.slice(0, 26)}…` : beat,
      description: beat,
      deliverableHint: language === 'en-US' ? 'Explain this point in your own words.' : language === 'es-ES' ? 'Explica este punto con tus palabras.' : '用自己的话解释这一点。',
      status: (index === 0 ? 'active' : 'locked') as PBLMilestone['status'],
    }));
    return {
      id: `pbl-${classroomId || 'classroom'}`,
      classroomId: classroomId || 'classroom',
      title: `${sceneTitle} · PBL`,
      theme: 'ai-education',
      roles: [
        { id: 'r1', name: language === 'en-US' ? 'Learner' : language === 'es-ES' ? 'Estudiante' : '学习者', persona: '', responsibilities: [], accentColor: '#6366f1' },
        { id: 'r2', name: 'Mentor Pal', persona: '', responsibilities: [], accentColor: '#22c55e' },
      ],
      milestones,
      currentRoleId: null,
    };
  }, [activeSceneIndex, classroomId, displayScenes, language, subject, title]);

  useEffect(() => {
    if (!isPblPanelOpen || pblSession || pblLoading) return;
    let cancelled = false;
    const topic = [
      title || subject || '',
      ...displayScenes.slice(0, 4).map((scene) => `${scene.title}: ${scene.summary}`),
    ].filter(Boolean).join('\n').slice(0, 1600);
    setPblLoading(true);
    fetch('/api/generate/pbl', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        theme: 'ai-education',
        topic,
        language,
        classroomId,
        roleCount: 3,
        milestoneCount: Math.min(Math.max(displayScenes.length, 3), 5),
      }),
    })
      .then(async (response) => {
        if (!response.ok) throw new Error('pbl failed');
        const payload = await response.json();
        const generated = payload?.session ?? payload;
        if (!generated?.milestones?.length) throw new Error('pbl empty');
        const milestones = generated.milestones.map((milestone: PBLMilestone, index: number) => ({
          ...milestone,
          status: index === 0 ? 'active' : 'locked',
        }));
        if (!cancelled) setPblSession({ ...generated, milestones, currentRoleId: null });
      })
      .catch(() => {
        // A content-grounded fallback is honest; the old generic card was not.
        if (!cancelled) setPblSession(pblFallback);
      })
      .finally(() => { if (!cancelled) setPblLoading(false); });
    return () => { cancelled = true; };
  }, [classroomId, displayScenes, isPblPanelOpen, language, pblFallback, pblLoading, pblSession, subject, title]);

  const handlePblMilestoneUpdate = useCallback((updated: PBLMilestone) => {
    setPblSession((prev) => {
      if (!prev) return prev;
      const submitted = updated.status === 'submitted';
      const milestones = prev.milestones.map((milestone) => {
        if (milestone.id !== updated.id) return milestone;
        if (!submitted) return updated;
        return {
          ...updated,
          status: 'approved' as const,
          feedback: language === 'en-US'
            ? 'Deliverable recorded. The next milestone is now open.'
            : language === 'es-ES'
              ? 'Entregable registrado. El siguiente hito esta abierto.'
              : '交付物已记录，下一个里程碑已解锁。',
        };
      });
      if (submitted) {
        const nextIndex = milestones.findIndex((milestone) => milestone.status === 'locked');
        if (nextIndex >= 0) milestones[nextIndex] = { ...milestones[nextIndex], status: 'active' };
      }
      return { ...prev, milestones };
    });
  }, [language]);

  const dynamicPblSession = pblSession ?? pblFallback;

  const currentScene = displayScenes[activeSceneIndex] || displayScenes[0];

  useEffect(() => {
    if (currentScene?.id) {
      onSceneChange?.(currentScene.id);
    }
  }, [currentScene?.id, onSceneChange]);
  const lessonVisualFrames = useMemo(
    () =>
      language === 'zh-CN'
        ? [
            {
              src: '/images/ux-refactor/news-ai-signal.jpg',
              alt: '导入阶段视觉提示图',
              label: '导入',
              hint: '先观察画面，再复述你看到的重点。',
            },
            {
              src: '/images/ux-refactor/news-team-collab.jpg',
              alt: '讲解阶段视觉提示图',
              label: '讲解',
              hint: '跟随老师说明，定位关键词与关系。',
            },
            {
              src: '/images/ux-refactor/news-future-city.jpg',
              alt: '练习阶段视觉提示图',
              label: '练习',
              hint: '尝试用一句话总结，并提出一个问题。',
            },
          ]
        : language === 'es-ES'
          ? [
              {
                src: '/images/ux-refactor/news-ai-signal.jpg',
                alt: 'Pista visual de introduccion',
                label: 'Inicio',
                hint: 'Primero observa la imagen y luego resume la idea principal con tus palabras.',
              },
              {
                src: '/images/ux-refactor/news-team-collab.jpg',
                alt: 'Pista visual de explicacion',
                label: 'Explicar',
                hint: 'Sigue la explicacion e identifica palabras clave y relaciones.',
              },
              {
                src: '/images/ux-refactor/news-future-city.jpg',
                alt: 'Pista visual de practica',
                label: 'Practicar',
                hint: 'Resume en una frase y plantea una pregunta de seguimiento.',
              },
            ]
        : [
            {
              src: '/images/ux-refactor/news-ai-signal.jpg',
              alt: 'Warm-up visual cue',
              label: 'Warm-up',
              hint: 'Observe first, then restate the key idea in your own words.',
            },
            {
              src: '/images/ux-refactor/news-team-collab.jpg',
              alt: 'Explainer visual cue',
              label: 'Explain',
              hint: 'Follow the explanation and track keywords and relationships.',
            },
            {
              src: '/images/ux-refactor/news-future-city.jpg',
              alt: 'Practice visual cue',
              label: 'Practice',
              hint: 'Summarize in one sentence, then ask one follow-up question.',
            },
          ],
    [language],
  );
  const providerSettings = useMemo(() => loadProviderSettings(), []);
  const ui = useMemo(() => (
    language === 'zh-CN'
      ? {
          aiTeacher: 'AI 教师',
          aiAssistant: 'AI 助教',
          curiousStudent: '好奇学生',
          you: '你',
          seedTeacherText: '欢迎来到课堂。我们会先做简要概览，再进入引导练习。',
          seedStudentText: '我们可以在第一段讲解后暂停，并用语音提问吗？',
          providerFallbackAsr: 'OpenAI Whisper 未在服务端配置，已回退为 mock。',
          serverAsrMockNotice: '服务器语音识别未配置：语音输入使用浏览器识别；上传音频转写需要先配置 Whisper。',
          providerFallbackTts: 'OpenAI TTS 未在服务端配置，已回退为 mock。',
          ttsGpuRequiredAlert: TTS_GPU_REQUIRED_ALERT,
          agentReplyFailed: '智能体回复服务暂时不可用，请稍后重试。',
          suggestedActionPrefix: '建议',
          voiceDisabled: '本次课堂已关闭语音能力。',
          ttsPrepOkPrefix: '服务端 TTS 预处理成功：',
          ttsPrepOkSuffix: '。',
          ttsPrepFail: '服务端 TTS 预处理失败。',
          asrFallbackPrompt: '浏览器 ASR 不可用。请输入要作为转写文本的内容：',
          asrFallbackOk: '服务端 ASR 文本回退成功：',
          asrFallbackFail: '服务端 ASR 文本回退失败。',
          asrAudioOk: '服务端 ASR 音频转写成功：',
          asrAudioFail: '服务端 ASR 音频转写失败。',
          asrRecorderStarted: '服务端 ASR 录音已开始，再次点击可停止并上传。',
          scenes: '场景',
          back: '返回',
          collapse: '折叠',
          expand: '展开',
          currentScene: '当前场景',
          waitingGeneration: '等待生成',
          export: '导出',
          canvasArea: '画布区域',
          chat: '对话',
          notes: '笔记',
          bubbleIntro: '课堂回放、实时问答和讨论能力已就绪。',
          inClassFlow: '课堂流程',
          flowVoiceOn1: '使用 Voice 或 Server Mic 采集学习者问题。',
          flowVoiceOff1: '直接通过文本输入学习者问题。',
          flow2: '检查输入内容后点击 Ask。',
          flowVoiceOn3: '可使用 Speak Reply 朗读教师回复。',
          flowVoiceOff3: '直接阅读聊天区中的教师回复。',
          inputPlaceholder: '输入文字提问，或点击 Voice 进行语音输入。',
          recording: '录音中，请开始说话。',
          asrNotSupported: '当前浏览器不支持 ASR，请使用服务端回退。',
          serverAsrRecording: '服务端 ASR 正在录音。',
          ttsSpeaking: '教师语音正在播放。',
          asrProvider: 'ASR 提供商',
          ttsProvider: 'TTS 提供商',
          language: '语言',
          rate: '语速',
          volume: '音量',
          muteTts: '静音 TTS',
          play: '播放',
          pause: '暂停',
          previousStep: '上一步',
          nextStep: '下一步',
          stopVoice: '停止语音',
          voice: '语音',
          asrBusy: 'ASR 处理中...',
          serverAsrBusy: '服务端 ASR 处理中...',
          stopUpload: '停止并上传',
          serverMic: '服务端麦克风',
          serverAsr: '服务端 ASR',
          ask: '提问',
          asking: '提问中...',
          stopTts: '停止 TTS',
          ttsBusy: 'TTS 处理中...',
          speakReply: '朗读回复',
          joinTopic: '加入话题',
          openMentorPal: '进入 Mentor Pal',
          openMentorPalLocked: '请先充值解锁高级功能',
          generatedVideo: '生成视频回放',
          generatedVideoHint: '该视频会保存在首页，可随时回看。',
          generatedVideoPending: '暂无可播放视频，如已提交任务请稍后刷新。',
          openVideo: '点击打开完整播放',
          downloadVideo: '下载视频文件',
          closeVideo: '关闭视频窗口',
          supportMode: '支持模式',
          supportModeOn: '低刺激支持模式已开启',
          supportModeOff: '标准课堂模式',
          supportModeHint: '减少界面刺激，突出一步一条指令与常用社交脚本。',
          focusMode: '专注模式',
          focusModeOn: '专注模式已开启',
          focusModeOff: '专注模式已关闭',
          focusModeHint: '弱化装饰背景，强调当前步骤、输入与反馈。',
          oneStepTitle: '现在只做这一件事',
          oneStepAsk: '把你的问题说清楚，然后点击“提问”。',
          oneStepListen: '先听老师回答，再决定是否继续追问。',
          oneStepJoin: '如果你想参与讨论，可以点击“加入话题”。',
          supportNeeds: '我现在的状态',
          needAnxious: '我有点紧张',
          needAnxiousText: '我现在有点紧张，你可以慢一点并一步一步告诉我吗？',
          needTime: '我需要更多时间',
          needTimeText: '我需要更多时间来思考，请等我一下。',
          needReady: '我准备好了',
          needReadyText: '我准备好了，你可以继续。',
          needBreakSoon: '我想休息一下',
          needBreakSoonText: '我快要累了，想先休息一下再继续。',
          supportSnapshot: '陪伴者快照',
          snapshotQuestions: '主动提问',
          snapshotSignals: '状态表达',
          snapshotLatest: '最近状态',
          snapshotNone: '暂无',
          snapshotNote: '陪伴建议',
          snapshotSummary: '本轮摘要',
          summaryReady: '孩子已准备继续',
          snapshotTimeline: '状态时间线',
          timelineEmpty: '还没有记录，先选择一个状态表达试试。',
          transitionHintPrefix: '场景切换提示',
          summarySteady: '孩子正在稳定参与',
          summaryPause: '建议先暂停再继续',
          summaryReadyDesc: '已完成表达并准备继续，可以给出下一步。',
          summarySteadyDesc: '孩子正在提问或表达需求，适合保持当前节奏。',
          summaryPauseDesc: '孩子刚表达疲劳或紧张，建议减少信息量并给出休息。',
          supportVoiceProfile: '支持模式下将自动使用更慢、更稳的朗读节奏。',
          teacherSupportCard: '老师提示卡',
          teacherNow: '老师现在在说',
          teacherNext: '你下一步可以做',
          teacherSayBack: '你也可以这样说',
          socialScripts: '常用表达',
          scriptNeedHelp: '我需要帮助',
          scriptNeedHelpText: '我有点不明白，可以再解释一次吗？',
          scriptSlowDown: '请讲慢一点',
          scriptSlowDownText: '可以讲慢一点吗？我想跟上你的思路。',
          scriptWantAnswer: '我想回答',
          scriptWantAnswerText: '我想试着回答这个问题。',
          scriptNeedBreak: '我想暂停一下',
          scriptNeedBreakText: '我需要暂停一下，等会儿再继续。',
          participants: '参与角色',
          quickActions: '快捷操作',
          roundtableTitle: '圆桌讨论',
          startDiscussion: '开始讨论',
          restartDiscussion: '重新讨论',
          discussionBusy: '讨论中...',
          discussionRoundsTotal: '共 {count} 轮',
          discussionRoundOf: '第 {current} / {total} 轮',
          traceTitle: '智能体轨迹',
          traceEmpty: '还没有轨迹记录。发起一次提问后即可查看。',
          traceRunCountSuffix: '个运行',
          traceEventCountSuffix: '个事件',
          traceThinking: '思考',
          traceToolUse: '工具调用',
          traceToolResult: '工具结果',
          traceText: '最终发言',
          traceError: '错误',
          traceCompleted: '完成',
          traceFailed: '失败',
          openAgentTrace: '查看智能体轨迹',
          agentActivityReview: '智能体活动回顾',
          dragHandle: '拖拽问答面板',
          dragHint: '页面空间不足时，可上下拖动该面板查看完整内容。',
          dragChatHandle: '拖拽对话面板',
          dragChatHint: '回答完成后，对话与笔记面板可自由拖动。',
          joinTopicDone: '已加入话题，面板现在可自由拖动。',
          quiz: '发起测验',
          pbl: 'PBL 项目',
          lessonReady: '课堂就绪',
          videoReady: '视频已就绪',
          videoPending: '视频生成中',
          sceneProgress: '场景进度',
          chatTimestampPrefix: '时间',
          actionTimeline: '教学动作轨道',
          nowPlaying: '当前动作',
          scenePlaying: '场景播放中',
          scenePaused: '场景已暂停',
          sceneCompleted: '本场景已播放完成',
          teacherAction: '教师讲解',
          assistantAction: '助教补充',
          studentAction: '学生互动',
          slidePreview: 'PPT 幻灯片预览',
          slideNarration: '讲解旁白',
          slideBulletFallback: '本页暂无要点',
          slidePreviewUnavailable: '当前课堂没有可展示的 PPTX 预览，请先完成 PPTX 生成或上传。',
          slidePreviewDerived: '据课堂场景生成',
          pptPreviewZoomTitle: 'PPTX 预览放大查看',
          openPptPreviewCue: '打开 PPTX 预览',
          openPptPreviewHint: '点击查看课件',
          closePptPreviewCue: '关闭 PPTX 预览',
          previousPptPreviewCue: '上一页',
          nextPptPreviewCue: '下一页',
          autoPlayPptPreviewCue: '自动播放',
          pausePptPreviewCue: '暂停',
          showLeftPanelCue: '显示左侧面板',
          hideLeftPanelCue: '隐藏左侧面板',
          showRightPanelCue: '显示右侧面板',
          hideRightPanelCue: '隐藏右侧面板',
        }
      : language === 'es-ES'
        ? {
            aiTeacher: 'Docente IA',
            aiAssistant: 'Asistente IA',
            curiousStudent: 'Estudiante curioso',
            you: 'Tu',
            seedTeacherText: 'Bienvenido al aula. Empezaremos con una vista general breve y despues pasaremos a practica guiada.',
            seedStudentText: 'Podemos pausar despues de la primera explicacion y hacer una pregunta por voz?',
            providerFallbackAsr: 'OpenAI Whisper no esta configurado en el servidor. Se usa proveedor mock.',
            serverAsrMockNotice: 'El ASR del servidor no esta configurado: la voz usa el reconocimiento del navegador; subir audio para transcribir requiere Whisper.',
            providerFallbackTts: 'OpenAI TTS no esta configurado en el servidor. Se usa proveedor mock.',
            ttsGpuRequiredAlert: TTS_GPU_REQUIRED_ALERT,
            agentReplyFailed: 'El servicio de respuesta del agente no esta disponible temporalmente. Intentalo de nuevo.',
            suggestedActionPrefix: 'Siguiente:',
            voiceDisabled: 'La capacidad de voz esta desactivada para esta ejecucion de clase.',
            ttsPrepOkPrefix: 'La preparacion de TTS en servidor con ',
            ttsPrepOkSuffix: ' se completo correctamente.',
            ttsPrepFail: 'Fallo la preparacion de TTS en servidor.',
            asrFallbackPrompt: 'ASR del navegador no disponible. Escribe o pega la transcripcion para usar el servidor:',
            asrFallbackOk: 'Fallback de ASR en servidor via ',
            asrFallbackFail: 'Fallo el fallback de ASR en servidor.',
            asrAudioOk: 'Transcripcion de audio ASR en servidor via ',
            asrAudioFail: 'Fallo la transcripcion de audio ASR en servidor.',
            asrRecorderStarted: 'Grabacion ASR del servidor iniciada. Pulsa otra vez para detener y subir.',
            scenes: 'Escenas',
            back: 'Volver',
            collapse: 'Contraer',
            expand: 'Expandir',
            currentScene: 'Escena actual',
            waitingGeneration: 'Esperando generacion',
            export: 'Exportar',
            canvasArea: 'Area de lienzo',
            chat: 'Chat',
            notes: 'Notas',
            bubbleIntro: 'La reproduccion, preguntas en vivo, captura de voz y control de discusion ya estan activos con ASR/TTS del navegador.',
            inClassFlow: 'Flujo en clase',
            flowVoiceOn1: 'Usa Voz o Microfono del servidor para capturar una pregunta del estudiante.',
            flowVoiceOff1: 'Usa texto para hacer preguntas del estudiante.',
            flow2: 'Revisa la transcripcion o el texto y pulsa Preguntar.',
            flowVoiceOn3: 'Usa Leer respuesta para reproducir la respuesta del docente con la configuracion TTS actual.',
            flowVoiceOff3: 'Lee las respuestas del docente directamente en el chat.',
            inputPlaceholder: 'Pregunta por texto o pulsa Voz para dictar tu pregunta.',
            recording: 'Grabando... habla ahora.',
            asrNotSupported: 'ASR no es compatible con este navegador. Usa fallback de servidor.',
            serverAsrRecording: 'Grabacion ASR del servidor en curso.',
            ttsSpeaking: 'El TTS del docente esta hablando.',
            asrProvider: 'Proveedor ASR',
            ttsProvider: 'Proveedor TTS',
            language: 'Idioma',
            rate: 'Velocidad',
            volume: 'Volumen',
            muteTts: 'Silenciar TTS',
            play: 'Reproducir',
            pause: 'Pausar',
            previousStep: 'Anterior',
            nextStep: 'Siguiente',
            stopVoice: 'Detener voz',
            voice: 'Voz',
            asrBusy: 'ASR en curso...',
            serverAsrBusy: 'ASR del servidor en curso...',
            stopUpload: 'Detener y subir',
            serverMic: 'Microfono del servidor',
            serverAsr: 'ASR servidor',
            ask: 'Preguntar',
            asking: 'Preguntando...',
            stopTts: 'Detener TTS',
            ttsBusy: 'TTS en curso...',
            speakReply: 'Leer respuesta',
            joinTopic: 'Unirse al tema',
            openMentorPal: 'Abrir Mentor Pal',
            openMentorPalLocked: 'Recarga primero para desbloquear las funciones avanzadas.',
            generatedVideo: 'Repeticion de video generado',
            generatedVideoHint: 'Este video se guarda en inicio y puede verse en cualquier momento.',
            generatedVideoPending: 'Aun no hay video reproducible. Si ya lo enviaste, espera un momento.',
            openVideo: 'Pulsa para abrir el reproductor completo',
            downloadVideo: 'Descargar archivo de video',
            closeVideo: 'Cerrar ventana de video',
            supportMode: 'Modo de apoyo',
            supportModeOn: 'El modo de apoyo de baja estimulacion esta activado',
            supportModeOff: 'Modo de clase estandar',
            supportModeHint: 'Reduce carga visual y centra una instruccion por paso con frases sociales reutilizables.',
            focusMode: 'Modo de enfoque',
            focusModeOn: 'Modo de enfoque activado',
            focusModeOff: 'Modo de enfoque desactivado',
            focusModeHint: 'Reduce ruido visual y enfatiza el paso actual, entrada y retroalimentacion.',
            oneStepTitle: 'Haz solo esto ahora',
            oneStepAsk: 'Di tu pregunta con claridad y luego pulsa Preguntar.',
            oneStepListen: 'Escucha la respuesta del docente antes de decidir si vuelves a preguntar.',
            oneStepJoin: 'Si quieres participar en la discusion, pulsa Unirse al tema.',
            supportNeeds: 'Como me siento ahora',
            needAnxious: 'Me siento nervioso',
            needAnxiousText: 'Ahora me siento nervioso. Puedes hablar mas despacio y guiarme paso a paso?',
            needTime: 'Necesito mas tiempo',
            needTimeText: 'Necesito mas tiempo para pensar. Esperame por favor.',
            needReady: 'Estoy listo',
            needReadyText: 'Estoy listo. Puedes continuar.',
            needBreakSoon: 'Necesito un descanso',
            needBreakSoonText: 'Me estoy cansando. Quiero un descanso corto antes de continuar.',
            supportSnapshot: 'Resumen para acompanante',
            snapshotQuestions: 'Preguntas realizadas',
            snapshotSignals: 'Senales de apoyo',
            snapshotLatest: 'Estado mas reciente',
            snapshotNone: 'Aun no hay',
            snapshotNote: 'Nota para acompanante',
            snapshotSummary: 'Resumen del turno',
            summaryReady: 'El estudiante esta listo para continuar',
            snapshotTimeline: 'Linea de tiempo de apoyo',
            timelineEmpty: 'Aun no hay eventos. Primero selecciona una senal de estado.',
            transitionHintPrefix: 'Pista de transicion de escena',
            summarySteady: 'El estudiante participa de forma estable',
            summaryPause: 'Se recomienda una pausa',
            summaryReadyDesc: 'El estudiante expreso que esta listo y puede pasar al siguiente paso.',
            summarySteadyDesc: 'El estudiante pregunta o expresa necesidades. Mantener el ritmo actual.',
            summaryPauseDesc: 'El estudiante senalo estres o fatiga. Reduce carga y ofrece descanso.',
            supportVoiceProfile: 'En modo de apoyo se usa automaticamente una voz mas lenta y estable.',
            teacherSupportCard: 'Tarjeta de apoyo del docente',
            teacherNow: 'Lo que el docente esta diciendo ahora',
            teacherNext: 'Que hacer a continuacion',
            teacherSayBack: 'Tambien puedes decir',
            socialScripts: 'Frases utiles',
            scriptNeedHelp: 'Necesito ayuda',
            scriptNeedHelpText: 'Aun no lo entiendo. Puedes explicarlo otra vez?',
            scriptSlowDown: 'Por favor, mas despacio',
            scriptSlowDownText: 'Puedes ir un poco mas despacio para que pueda seguirte?',
            scriptWantAnswer: 'Quiero responder',
            scriptWantAnswerText: 'Quiero intentar responder esta pregunta.',
            scriptNeedBreak: 'Necesito un descanso',
            scriptNeedBreakText: 'Necesito un descanso corto. Continuare en un momento.',
            participants: 'Participantes',
            quickActions: 'Acciones rapidas',
            roundtableTitle: 'Mesa Redonda',
            startDiscussion: 'Iniciar discusion',
            restartDiscussion: 'Reiniciar',
            discussionBusy: 'Discutiendo...',
            discussionRoundsTotal: '{count} rondas en total',
            discussionRoundOf: 'Ronda {current} / {total}',
            traceTitle: 'Trazas del agente',
            traceEmpty: 'Todavia no hay trazas. Haz una pregunta para ver la ejecucion.',
            traceRunCountSuffix: 'ejecuciones',
            traceEventCountSuffix: 'eventos',
            traceThinking: 'Pensamiento',
            traceToolUse: 'Uso de herramienta',
            traceToolResult: 'Resultado de herramienta',
            traceText: 'Respuesta final',
            traceError: 'Error',
            traceCompleted: 'Completado',
            traceFailed: 'Fallido',
            openAgentTrace: 'Ver traza del agente',
            agentActivityReview: 'Revisión de actividad del agente',
            dragHandle: 'Arrastrar panel de preguntas y respuestas',
            dragHint: 'Si hay poco espacio, arrastra este panel hacia arriba o abajo para ver todo.',
            dragChatHandle: 'Arrastrar panel de chat',
            dragChatHint: 'Tras completar la respuesta, chat y notas se pueden arrastrar libremente.',
            joinTopicDone: 'Tema unido. El panel ya se puede arrastrar libremente.',
            quiz: 'Iniciar evaluacion',
            pbl: 'Proyecto PBL',
            lessonReady: 'Clase lista',
            videoReady: 'Video listo',
            videoPending: 'Renderizando video',
            sceneProgress: 'Progreso de escena',
            chatTimestampPrefix: 'Hora',
            actionTimeline: 'Linea de tiempo de acciones docentes',
            nowPlaying: 'Reproduciendo ahora',
            scenePlaying: 'La escena se esta reproduciendo',
            scenePaused: 'La escena esta pausada',
            sceneCompleted: 'Reproduccion de escena completada',
            teacherAction: 'Narracion del docente',
            assistantAction: 'Apoyo del asistente',
            studentAction: 'Interaccion del estudiante',
            slidePreview: 'Vista previa de diapositiva PPT',
            slideNarration: 'Narracion',
            slideBulletFallback: 'No hay puntos clave para esta diapositiva',
            slidePreviewUnavailable: 'No hay vista previa renderizable de PPTX para esta clase todavia. Genera o sube un PPTX primero.',
            slidePreviewDerived: 'Generada desde las escenas',
            pptPreviewZoomTitle: 'Vista previa PPTX ampliada',
            openPptPreviewCue: 'Abrir vista previa PPTX',
            openPptPreviewHint: 'Pulsa para abrir diapositivas',
            closePptPreviewCue: 'Cerrar vista previa PPTX',
            previousPptPreviewCue: 'Anterior',
            nextPptPreviewCue: 'Siguiente',
            autoPlayPptPreviewCue: 'Reproduccion automatica',
            pausePptPreviewCue: 'Pausar',
            showLeftPanelCue: 'Mostrar panel izquierdo',
            hideLeftPanelCue: 'Ocultar panel izquierdo',
            showRightPanelCue: 'Mostrar panel derecho',
            hideRightPanelCue: 'Ocultar panel derecho',
          }
        : {
          aiTeacher: 'AI Teacher',
          aiAssistant: 'AI Assistant',
          curiousStudent: 'Curious Student',
          you: 'You',
          seedTeacherText: 'Welcome to the classroom. We will start with a concise overview, then shift into guided practice.',
          seedStudentText: 'Can we pause after the first explanation and ask a voice question?',
          providerFallbackAsr: 'OpenAI Whisper is not configured on server. Falling back to mock provider.',
          serverAsrMockNotice: 'Server ASR is not configured: voice input uses browser recognition; uploading audio for transcription requires Whisper.',
          providerFallbackTts: 'OpenAI TTS is not configured on server. Falling back to mock provider.',
          ttsGpuRequiredAlert: TTS_GPU_REQUIRED_ALERT,
          agentReplyFailed: 'Agent LLM service is temporarily unavailable. Please retry your question.',
          suggestedActionPrefix: 'Next:',
          voiceDisabled: 'Voice capability is disabled for this classroom run.',
          ttsPrepOkPrefix: 'Server TTS preparation via ',
          ttsPrepOkSuffix: ' succeeded.',
          ttsPrepFail: 'Server TTS preparation failed.',
          asrFallbackPrompt: 'Browser ASR unavailable. Paste or type transcript for server fallback:',
          asrFallbackOk: 'Server ASR fallback via ',
          asrFallbackFail: 'Server ASR fallback failed.',
          asrAudioOk: 'Server ASR audio transcription via ',
          asrAudioFail: 'Server ASR audio transcription failed.',
          asrRecorderStarted: 'Server ASR recorder started. Click again to stop and upload.',
          scenes: 'Scenes',
          back: 'Back',
          collapse: 'Collapse',
          expand: 'Expand',
          currentScene: 'Current scene',
          waitingGeneration: 'Waiting for generation',
          export: 'Export',
          canvasArea: 'Canvas area',
          chat: 'Chat',
          notes: 'Notes',
          bubbleIntro: 'Playback, live QA, voice capture, and proactive discussion controls are now wired to browser ASR/TTS.',
          inClassFlow: 'In-class flow',
          flowVoiceOn1: 'Use Voice or Server Mic to capture a learner question.',
          flowVoiceOff1: 'Use text input to ask learner questions.',
          flow2: 'Review transcript or text in the input box and press Ask.',
          flowVoiceOn3: 'Use Speak Reply to read teacher response with current TTS settings.',
          flowVoiceOff3: 'Read teacher responses directly from chat output.',
          inputPlaceholder: 'Ask by text, or press Voice to dictate your question.',
          recording: 'Recording... speak now.',
          asrNotSupported: 'ASR is not supported in this browser. Use server fallback.',
          serverAsrRecording: 'Server ASR recording in progress.',
          ttsSpeaking: 'Teacher TTS is speaking.',
          asrProvider: 'ASR Provider',
          ttsProvider: 'TTS Provider',
          language: 'Language',
          rate: 'Rate',
          volume: 'Volume',
          muteTts: 'Mute TTS',
          play: 'Play',
          pause: 'Pause',
          previousStep: 'Previous',
          nextStep: 'Next',
          stopVoice: 'Stop Voice',
          voice: 'Voice',
          asrBusy: 'ASR...',
          serverAsrBusy: 'Server ASR...',
          stopUpload: 'Stop & Upload',
          serverMic: 'Server Mic',
          serverAsr: 'Server ASR',
          ask: 'Ask',
          asking: 'Asking...',
          stopTts: 'Stop TTS',
          ttsBusy: 'TTS...',
          speakReply: 'Speak Reply',
          joinTopic: 'Join topic',
          openMentorPal: 'Open Mentor Pal',
          openMentorPalLocked: 'Please recharge first to unlock advanced features.',
          generatedVideo: 'Generated Video Replay',
          generatedVideoHint: 'This video is saved on home and can be replayed anytime.',
          generatedVideoPending: 'No playable video yet. If you submitted one, wait a moment.',
          openVideo: 'Tap to open full player',
          downloadVideo: 'Download video file',
          closeVideo: 'Close video window',
          supportMode: 'Support mode',
          supportModeOn: 'Low-stimulation support mode is on',
          supportModeOff: 'Standard classroom mode',
          supportModeHint: 'Reduce visual load and focus on one step plus reusable social scripts.',
          focusMode: 'Focus mode',
          focusModeOn: 'Focus mode is on',
          focusModeOff: 'Focus mode is off',
          focusModeHint: 'Reduce decorative noise and emphasize current step, input, and feedback.',
          oneStepTitle: 'Do this one thing now',
          oneStepAsk: 'Say your question clearly, then press Ask.',
          oneStepListen: 'Listen to the teacher reply before deciding whether to ask again.',
          oneStepJoin: 'If you want to join discussion, press Join topic.',
          supportNeeds: 'How I feel right now',
          needAnxious: 'I feel nervous',
          needAnxiousText: 'I feel nervous right now. Can you slow down and guide me step by step?',
          needTime: 'I need more time',
          needTimeText: 'I need more time to think. Please wait for me.',
          needReady: 'I am ready',
          needReadyText: 'I am ready. You can continue.',
          needBreakSoon: 'I need a break',
          needBreakSoonText: 'I am getting tired. I want a short break before continuing.',
          supportSnapshot: 'Caregiver snapshot',
          snapshotQuestions: 'Questions asked',
          snapshotSignals: 'Support signals',
          snapshotLatest: 'Latest state',
          snapshotNone: 'None yet',
          snapshotNote: 'Caregiver note',
          snapshotSummary: 'Turn summary',
          summaryReady: 'Learner is ready to continue',
          snapshotTimeline: 'Support timeline',
          timelineEmpty: 'No events yet. Try selecting a learner-state signal first.',
          transitionHintPrefix: 'Scene transition cue',
          summarySteady: 'Learner is engaging steadily',
          summaryPause: 'A pause is recommended',
          summaryReadyDesc: 'The learner expressed readiness and can move to the next step.',
          summarySteadyDesc: 'The learner is asking or signaling needs. Keep the current pace.',
          summaryPauseDesc: 'The learner recently signaled stress or fatigue. Reduce load and offer a break.',
          supportVoiceProfile: 'Support mode uses a slower, steadier speaking pace automatically.',
          teacherSupportCard: 'Teacher support card',
          teacherNow: 'What the teacher is saying now',
          teacherNext: 'What to do next',
          teacherSayBack: 'You can also say',
          socialScripts: 'Useful phrases',
          scriptNeedHelp: 'I need help',
          scriptNeedHelpText: 'I do not understand yet. Can you explain it again?',
          scriptSlowDown: 'Please slow down',
          scriptSlowDownText: 'Can you go a bit slower so I can follow?',
          scriptWantAnswer: 'I want to answer',
          scriptWantAnswerText: 'I want to try answering this question.',
          scriptNeedBreak: 'I need a break',
          scriptNeedBreakText: 'I need a short break. I will continue in a moment.',
          participants: 'Participants',
          quickActions: 'Quick actions',
          roundtableTitle: 'Roundtable',
          startDiscussion: 'Start discussion',
          restartDiscussion: 'Restart',
          discussionBusy: 'Discussing...',
          discussionRoundsTotal: '{count} rounds total',
          discussionRoundOf: 'Round {current} / {total}',
          traceTitle: 'Agent trace',
          traceEmpty: 'No trace recorded yet. Ask one question to inspect a run.',
          traceRunCountSuffix: 'runs',
          traceEventCountSuffix: 'events',
          traceThinking: 'Thinking',
          traceToolUse: 'Tool use',
          traceToolResult: 'Tool result',
          traceText: 'Final reply',
          traceError: 'Error',
          traceCompleted: 'Completed',
          traceFailed: 'Failed',
          openAgentTrace: 'View agent trace',
          agentActivityReview: 'Agent activity review',
          dragHandle: 'Drag Q&A panel',
          dragHint: 'When space is tight, drag this panel up or down to view full content.',
          dragChatHandle: 'Drag chat panel',
          dragChatHint: 'After response completion, chat and notes panel becomes freely draggable.',
          joinTopicDone: 'Topic joined. Panel is now freely draggable.',
          quiz: 'Start Quiz',
          pbl: 'PBL Project',
          lessonReady: 'Lesson ready',
          videoReady: 'Video ready',
          videoPending: 'Video rendering',
          sceneProgress: 'Scene progress',
          chatTimestampPrefix: 'Time',
          actionTimeline: 'Teaching action timeline',
          nowPlaying: 'Now playing',
          scenePlaying: 'Scene is playing',
          scenePaused: 'Scene is paused',
          sceneCompleted: 'Scene playback completed',
          teacherAction: 'Teacher narration',
          assistantAction: 'Assistant support',
          studentAction: 'Student interaction',
          slidePreview: 'PPT Slide Preview',
          slideNarration: 'Narration',
          slideBulletFallback: 'No key bullets for this slide',
          slidePreviewUnavailable: 'No renderable PPTX preview is available for this classroom yet. Generate or upload a PPTX first.',
          slidePreviewDerived: 'Built from scenes',
          pptPreviewZoomTitle: 'Zoomed PPTX preview',
          openPptPreviewCue: 'Open PPTX preview',
          openPptPreviewHint: 'Tap to open slides',
          closePptPreviewCue: 'Close PPTX preview',
          previousPptPreviewCue: 'Previous',
          nextPptPreviewCue: 'Next',
          autoPlayPptPreviewCue: 'Auto Play',
          pausePptPreviewCue: 'Pause',
          showLeftPanelCue: 'Show left panel',
          hideLeftPanelCue: 'Hide left panel',
          showRightPanelCue: 'Show right panel',
          hideRightPanelCue: 'Hide right panel',
        }
  ), [language]);

  useEffect(() => {
    setActiveSceneIndex(0);
  }, [scenes.length]);

  useEffect(() => {
    if (!activeSceneId) return;
    const nextIndex = scenes.findIndex((scene) => scene.id === activeSceneId);
    if (nextIndex < 0) return;
    setActiveSceneIndex(nextIndex);
  }, [activeSceneId, scenes]);

  useEffect(() => {
    setActiveActionIndex(0);
    setIsScenePlaying(true);
  }, [activeSceneIndex, currentScene?.id]);

  useEffect(() => {
    setIsPptPreviewLightboxOpen(false);
    setIsPptPreviewAutoplaying(false);
  }, [activeSceneIndex]);

  useEffect(() => {
    if (!isPptPreviewLightboxOpen) return;

    const handleKeydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsPptPreviewLightboxOpen(false);
        setIsPptPreviewAutoplaying(false);
      }
    };

    window.addEventListener('keydown', handleKeydown);
    return () => window.removeEventListener('keydown', handleKeydown);
  }, [isPptPreviewLightboxOpen]);

  useEffect(() => {
    if (!isVideoModalOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isVideoModalOpen]);

  const handleDragStart = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!isDraggablePanel) return;
    dragStartXRef.current = event.clientX;
    dragStartYRef.current = event.clientY;
    dragStartPositionRef.current = panelPosition;
    setIsDraggingPanel(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handleDragMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!isDraggablePanel || !isDraggingPanel) return;
    const deltaX = event.clientX - dragStartXRef.current;
    const delta = event.clientY - dragStartYRef.current;
    setPanelPosition({
      x: dragStartPositionRef.current.x + deltaX,
      y: dragStartPositionRef.current.y + delta,
    });
  };

  const handleDragEnd = () => {
    if (!isDraggablePanel) return;
    setIsDraggingPanel(false);
  };

  const handleChatDragStart = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!isDraggablePanel) return;
    chatDragStartXRef.current = event.clientX;
    chatDragStartYRef.current = event.clientY;
    chatDragStartPositionRef.current = chatPanelPosition;
    setIsDraggingChatPanel(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handleChatDragMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!isDraggablePanel || !isDraggingChatPanel) return;
    const deltaX = event.clientX - chatDragStartXRef.current;
    const deltaY = event.clientY - chatDragStartYRef.current;
    setChatPanelPosition({
      x: chatDragStartPositionRef.current.x + deltaX,
      y: chatDragStartPositionRef.current.y + deltaY,
    });
  };

  const handleChatDragEnd = () => {
    if (!isDraggablePanel) return;
    setIsDraggingChatPanel(false);
  };

  const handleJoinTopic = () => {
    pauseGeneratedVideo(false);
    setHasJoinTopicCompleted(true);
    setServerVoiceStatus(ui.joinTopicDone);
  };

  useEffect(() => {
    if (isVideoModalOpen) return;
    shouldResumeVideoAfterSpeechRef.current = false;
  }, [isVideoModalOpen]);

  const sceneProgressText = `${activeSceneIndex + 1} / ${Math.max(displayScenes.length, 1)}`;

  const formatChatTime = (timestamp: number) => {
    try {
      return new Intl.DateTimeFormat(language === 'zh-CN' ? 'zh-CN' : language === 'es-ES' ? 'es-ES' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(timestamp));
    } catch {
      return '';
    }
  };
  const formatEventTime = (timestamp: number) => {
    try {
      return new Intl.DateTimeFormat(language === 'zh-CN' ? 'zh-CN' : language === 'es-ES' ? 'es-ES' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(timestamp));
    } catch {
      return '';
    }
  };
  const [composer, setComposer] = useState('');
  const [voiceLanguage, setVoiceLanguage] = useState<'zh-CN' | 'en-US' | 'es-ES'>(language);
  const [ttsRate, setTtsRate] = useState(1);
  const [ttsVolume, setTtsVolume] = useState(1);
  const [ttsMuted, setTtsMuted] = useState(false);
  const [asrProviderId, setAsrProviderId] = useState<ASRProviderId>(loadInitialASRProvider);
  const [ttsProviderId] = useState<TTSProviderId>(loadInitialTTSProvider);
  const [asrProviderEnabled, setAsrProviderEnabled] = useState<Record<ASRProviderId, boolean>>({
    mock: true,
    'openai-whisper': false,
  });
  const [ttsProviderEnabled, setTtsProviderEnabled] = useState<Record<TTSProviderId, boolean>>({
    mock: false,
    'minimum-local': false,
    'edge-tts': false,
  });
  const [serverVoiceStatus, setServerVoiceStatus] = useState<string | null>(null);
  const [isServerASRBusy, setIsServerASRBusy] = useState(false);
  const [isServerTTSBusy, setIsServerTTSBusy] = useState(false);
  const [isAgentReplyBusy, setIsAgentReplyBusy] = useState(false);
  const [selectedSupportNeed, setSelectedSupportNeed] = useState<string | null>(null);
  const [supportEvents, setSupportEvents] = useState<SupportEvent[]>([]);
  const [teacherSupportCard, setTeacherSupportCard] = useState<TeacherSupportCard | null>(null);
  const [sceneTransitionHint, setSceneTransitionHint] = useState<string | null>(null);
  const pricingFlashTimeoutRef = useRef<number | null>(null);
  const activeAgents = useMemo(() => {
    if (agents.length > 0) return agents;
    return AGENT_PROFILE_LIBRARY.slice(0, 3);
  }, [agents]);
  const displayAgents = useMemo(() => {
    if (language === 'zh-CN') return activeAgents;

    return activeAgents.map((agent) => ({
      ...agent,
      name: sanitizeForUiLanguage(
        agent.name,
        agent.role === 'teacher'
          ? (language === 'es-ES' ? 'Docente' : 'Teacher')
          : agent.role === 'assistant'
            ? (language === 'es-ES' ? 'Asistente' : 'Assistant')
            : (language === 'es-ES' ? 'Estudiante' : 'Student'),
        language,
      ),
      persona: sanitizeForUiLanguage(agent.persona, language === 'es-ES' ? 'Rol de apoyo en el aula.' : 'Supportive classroom role.', language),
    }));
  }, [activeAgents, language]);
  const teacherAgent = useMemo(
    () => displayAgents.find((agent) => agent.role === 'teacher') || displayAgents[0],
    [displayAgents],
  );
  const studentAgent = useMemo(
    () => displayAgents.find((agent) => agent.role === 'student') || displayAgents[displayAgents.length - 1],
    [displayAgents],
  );
  const assistantAgent = useMemo(
    () => displayAgents.find((agent) => agent.role === 'assistant') || displayAgents[1] || teacherAgent,
    [displayAgents, teacherAgent],
  );
  const currentSceneActions = useMemo<ScenePlaybackAction[]>(() => {
    const beats = currentScene?.beats || [];
    return beats.map((beat, index) => {
      const role = index % 3 === 0 ? 'teacher' : index % 3 === 1 ? 'assistant' : 'student';
      const actor = role === 'teacher'
        ? (teacherAgent?.name || ui.aiTeacher)
        : role === 'assistant'
          ? (assistantAgent?.name || ui.aiAssistant)
          : (studentAgent?.name || ui.curiousStudent);
      const label = role === 'teacher'
        ? ui.teacherAction
        : role === 'assistant'
          ? ui.assistantAction
          : ui.studentAction;

      return {
        id: `${currentScene?.id || 'scene'}-action-${index}`,
        role,
        actor,
        label,
        detail: beat,
      };
    });
  }, [assistantAgent, currentScene?.beats, currentScene?.id, studentAgent, teacherAgent, ui.aiAssistant, ui.aiTeacher, ui.assistantAction, ui.curiousStudent, ui.studentAction, ui.teacherAction]);
  const activePlaybackAction = currentSceneActions[activeActionIndex] || currentSceneActions[0] || null;
  // A classroom without an attached deck (generated on another device, local cache cleared, or a
  // run that never produced a PPTX) would leave the stage empty and playback silent. The scenes
  // already carry a title and beats per scene, so derive one slide per scene and let playback show
  // the lesson instead of an unavailable-preview notice.
  const derivedPptPreview = useMemo(() => {
    if (pptPreview || scenes.length === 0) return null;
    const slides = scenes.map((scene, index) => ({
      title: scene.title?.trim() || (language === 'zh-CN' ? `场景 ${index + 1}` : language === 'es-ES' ? `Escena ${index + 1}` : `Scene ${index + 1}`),
      bullets: ((scene.beats?.length ? scene.beats : [scene.summary]) ?? []).filter(Boolean).slice(0, 6),
      narration: '',
    }));
    return { title, language, slides };
  }, [pptPreview, scenes, title, language]);

  const displayPptPreview = useMemo(() => {
    if (!pptPreview) return derivedPptPreview;
    if (language === 'zh-CN') return pptPreview;

    return {
      ...pptPreview,
      // Same rule as displayScenes: the deck's own language is authoritative.
      // Replacing its CJK text with placeholders made the Spanish UI look
      // broken, which is exactly what the assessment report recorded.
      slides: pptPreview.slides.map((slide, index) => ({
        ...slide,
        chapterTitle: slide.chapterTitle || undefined,
        title: slide.title?.trim() || (language === 'es-ES' ? `Diapositiva ${index + 1}` : `Slide ${index + 1}`),
        bullets: (slide.bullets ?? []).filter((bullet) => Boolean(bullet && bullet.trim())),
        narration: slide.narration || '',
      })),
    };
  }, [derivedPptPreview, language, pptPreview]);
  const pptSlides = displayPptPreview?.slides || [];
  const pptPreviewDerived = !pptPreview && pptSlides.length > 0;
  const activePptSlideIndex = pptSlides.length > 0
    ? Math.min(activeSceneIndex, pptSlides.length - 1)
    : -1;
  const activePptSlide = pptSlides.length > 0
    ? pptSlides[activePptSlideIndex]
    : null;
  const lightboxPptSlide = isPptPreviewLightboxOpen && pptSlides.length > 0
    ? pptSlides[Math.min(lightboxPptSlideIndex, pptSlides.length - 1)]
    : null;
  const playbackStatusText = !activePlaybackAction
    ? ui.scenePaused
    : isScenePlaying
      ? activeActionIndex >= currentSceneActions.length - 1
        ? ui.sceneCompleted
        : ui.scenePlaying
      : ui.scenePaused;
  const exploreFingerprintDisplay = useMemo(() => {
    if (!exploreFingerprint) return null;
    return {
      scenarioTopic: exploreFingerprint.scenarioTopic,
      blindspots: exploreFingerprint.blindspots.map((blindspot) => (
        exploreBlindspotLabels[blindspot as keyof typeof exploreBlindspotLabels] || blindspot
      )),
      mentorPrompt: exploreFingerprint.mentorPrompt,
      classroomStatus: exploreFingerprint.classroomStatus ?? null,
      healingStatus: exploreFingerprint.healingStatus ?? null,
    };
  }, [exploreBlindspotLabels, exploreFingerprint]);

  const seedChatLines = useMemo<ChatLine[]>(() => ([
    {
      id: 'seed-teacher',
      role: 'teacher',
      speaker: teacherAgent?.name || ui.aiTeacher,
      text: ui.seedTeacherText,
      createdAt: Date.now(),
    },
    {
      id: 'seed-student',
      role: 'student',
      speaker: studentAgent?.name || ui.curiousStudent,
      text: ui.seedStudentText,
      createdAt: Date.now() + 300,
    },
  ]), [studentAgent?.name, teacherAgent?.name, ui.aiTeacher, ui.curiousStudent, ui.seedStudentText, ui.seedTeacherText]);
  const [chatLines, setChatLines] = useState<ChatLine[]>(() => {
    const normalized = normalizeClassroomInteractionSession(initialInteraction);
    if (normalized.transcript.length > 0) return normalized.transcript;
    // A roundtable takes ~40 seconds and a Q&A answer ~5; losing both on a
    // refresh was the most-complained state bug in the report.
    const cached = loadDiscussionLines<ChatLine>(classroomId);
    return cached && cached.length > 0 ? cached : seedChatLines;
  });

  useEffect(() => {
    if (chatLines.length > 0) saveDiscussionLines(classroomId, chatLines);
  }, [chatLines, classroomId]);

  const chatLinesRef = useRef<ChatLine[]>([]);
  useEffect(() => {
    chatLinesRef.current = chatLines;
  }, [chatLines]);

  const [discussionStatus, setDiscussionStatus] = useState<'idle' | 'running' | 'done'>('idle');
  const [discussionRound, setDiscussionRound] = useState(0);
  const discussionAbortRef = useRef(false);
  const discussionTotalRounds = Math.max(1, Math.min(20, maxDiscussionRounds || 10));

  const startRoundtableDiscussion = useCallback(async () => {
    if (discussionStatus === 'running') return;
    discussionAbortRef.current = false;
    setDiscussionStatus('running');
    setDiscussionRound(0);

    const total = discussionTotalRounds;
    const agents = displayAgents;
    const topic = title;
    const sceneTitle = currentScene?.title;
    const waitMs = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

    for (let round = 1; round <= total; round += 1) {
      if (discussionAbortRef.current) break;
      setDiscussionRound(round);

      let lines: Array<{ agentId: string; speaker: string; role: DiscussionRole; text: string }> = [];
      try {
        const response = await fetch('/api/agents/discussion-round', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            classroomId,
            topic,
            sceneTitle,
            roundIndex: round,
            totalRounds: total,
            agents: agents.map((agent) => ({ id: agent.id, name: agent.name, role: agent.role, persona: agent.persona })),
            history: chatLinesRef.current.slice(-10),
            language,
          }),
        });
        if (response.ok) {
          const payload = (await response.json()) as { lines?: Array<{ agentId: string; speaker: string; role: DiscussionRole; text: string }> };
          lines = Array.isArray(payload.lines) ? payload.lines : [];
        }
      } catch {
        lines = [];
      }

      if (lines.length === 0) {
        lines = agents.map((agent) => ({
          agentId: agent.id,
          speaker: agent.name,
          role: agent.role as DiscussionRole,
          text: buildMockDiscussionLine(agent, round, total, language, topic),
        }));
      }

      for (const line of lines) {
        if (discussionAbortRef.current) break;
        setChatLines((prev) => [
          ...prev,
          {
            id: `discussion-r${round}-${line.agentId}-${Date.now()}`,
            role: line.role,
            speaker: line.speaker,
            text: line.text,
            createdAt: Date.now(),
          },
        ]);
        await waitMs(850);
      }
    }

    if (!discussionAbortRef.current) {
      const wrapText = language === 'zh-CN'
        ? `圆桌讨论已完成 ${total} 轮，要点已记录在上方对话中。`
        : language === 'es-ES'
          ? `La discusion en mesa redonda termino despues de ${total} rondas.`
          : `Roundtable discussion completed ${total} rounds.`;
      setChatLines((prev) => [
        ...prev,
        {
          id: `discussion-wrap-${Date.now()}`,
          role: 'teacher',
          speaker: teacherAgent?.name || ui.aiTeacher,
          text: wrapText,
          createdAt: Date.now(),
        },
      ]);
    }

    setDiscussionStatus('done');
  }, [classroomId, currentScene?.title, discussionStatus, discussionTotalRounds, displayAgents, language, teacherAgent?.name, title, ui.aiTeacher]);

  useEffect(() => {
    if (typeof window === 'undefined' || !exploreFingerprint) return;

    const questionCount = chatLines.filter((line) => line.role === 'student' && line.speaker === ui.you).length;
    const supportSignalCount = supportEvents.length;
    const stage: 'entered' | 'engaged' | 'validated' = (
      (activeActionIndex >= currentSceneActions.length - 1 && questionCount > 0)
      || hasJoinTopicCompleted
      || isQuizPanelOpen
    )
      ? 'validated'
      : (questionCount > 0 || supportSignalCount > 0)
        ? 'engaged'
        : 'entered';

    const nextClassroomStatus = {
      stage,
      sceneTitle: currentScene?.title || '',
      questionCount,
      supportSignalCount,
      updatedAt: Date.now(),
    };
    const nextHealingStatus = deriveExploreHealingStatus(nextClassroomStatus);
    const nextFingerprint: ExploreFingerprintSummary = {
      ...exploreFingerprint,
      linkedClassroomId: classroomId,
      classroomStatus: nextClassroomStatus,
      healingStatus: nextHealingStatus,
    };

    const previousStatus = exploreFingerprint.classroomStatus ?? null;
    const previousHealingStatus = exploreFingerprint.healingStatus ?? null;
    if (
      isSameClassroomStatus(previousStatus, nextClassroomStatus)
      && isSameHealingStatus(previousHealingStatus, nextHealingStatus)
      && exploreFingerprint.linkedClassroomId === classroomId
    ) {
      return;
    }

    window.localStorage.setItem(EXPLORE_FINGERPRINT_STORAGE_KEY, JSON.stringify(nextFingerprint));
    setExploreFingerprint(nextFingerprint);
  }, [
    activeActionIndex,
    chatLines,
    classroomId,
    currentScene,
    currentSceneActions.length,
    exploreFingerprint,
    hasJoinTopicCompleted,
    isQuizPanelOpen,
    supportEvents,
    ui.you,
  ]);

  useEffect(() => {
    if (!isScenePlaying || currentSceneActions.length <= 1) return;
    if (activeActionIndex >= currentSceneActions.length - 1) {
      setIsScenePlaying(false);
      return;
    }

    const timer = window.setTimeout(() => {
      setActiveActionIndex((current) => Math.min(current + 1, currentSceneActions.length - 1));
    }, 2800);

    return () => window.clearTimeout(timer);
  }, [activeActionIndex, currentSceneActions.length, isScenePlaying]);

  useEffect(() => {
    if (!isPptPreviewLightboxOpen || !isPptPreviewAutoplaying || pptSlides.length <= 1) return;

    const timer = window.setInterval(() => {
      setLightboxPptSlideIndex((current) => (current + 1) % pptSlides.length);
    }, 2400);

    return () => window.clearInterval(timer);
  }, [isPptPreviewAutoplaying, isPptPreviewLightboxOpen, pptSlides.length]);

  const openPptPreviewLightbox = () => {
    setLightboxPptSlideIndex(Math.max(activePptSlideIndex, 0));
    setIsPptPreviewAutoplaying(false);
    setIsPptPreviewLightboxOpen(true);
  };

  const closePptPreviewLightbox = () => {
    setIsPptPreviewAutoplaying(false);
    setIsPptPreviewLightboxOpen(false);
  };

  const handlePptPreviewPrev = () => {
    if (pptSlides.length <= 1) return;
    setLightboxPptSlideIndex((current) => (current - 1 + pptSlides.length) % pptSlides.length);
  };

  const handlePptPreviewNext = () => {
    if (pptSlides.length <= 1) return;
    setLightboxPptSlideIndex((current) => (current + 1) % pptSlides.length);
  };

  useEffect(() => {
    if (interactionSession.transcript.length > 0) {
      setChatLines(interactionSession.transcript);
      return;
    }

    setChatLines(seedChatLines);
  }, [interactionSession.transcript, seedChatLines]);

  useEffect(() => {
    setChatLines((prev) => {
      if (
        interactionSession.transcript.length > 0
        || prev.length !== 2
        || prev[0]?.id !== 'seed-teacher'
        || prev[1]?.id !== 'seed-student'
      ) {
        return prev;
      }

      return [
        {
          ...prev[0],
          speaker: teacherAgent?.name || ui.aiTeacher,
        },
        {
          ...prev[1],
          speaker: studentAgent?.name || ui.curiousStudent,
        },
      ];
    });
  }, [interactionSession.transcript.length, teacherAgent, studentAgent, ui.aiTeacher, ui.curiousStudent]);

  const asr = useBrowserASR(voiceLanguage);
  // Error copy belongs to the reader's language; the hook used to hardcode
  // English, so a Chinese classroom showed "Unable to access microphone."
  const recorder = useAudioRecorder(
    language === 'zh-CN'
      ? { unsupported: '当前浏览器不支持录音。', denied: '无法访问麦克风，请检查权限或改用文字输入。' }
      : language === 'es-ES'
        ? { unsupported: 'Este navegador no permite grabar audio.', denied: 'No se puede acceder al microfono. Revisa los permisos o escribe tu pregunta.' }
        : undefined,
  );
  const tts = useEdgeTTS();
  const resumeGeneratedVideo = useCallback(() => {
    const video = videoPlayerRef.current;
    if (!video || !isVideoModalOpen) {
      shouldResumeVideoAfterSpeechRef.current = false;
      return;
    }

    shouldResumeVideoAfterSpeechRef.current = false;
    void video.play().catch(() => undefined);
  }, [isVideoModalOpen]);
  const pauseGeneratedVideo = useCallback((resumeAfterSpeech = false) => {
    const video = videoPlayerRef.current;
    if (!video || !isVideoModalOpen) {
      shouldResumeVideoAfterSpeechRef.current = false;
      return false;
    }

    const shouldPause = !video.paused && !video.ended;
    shouldResumeVideoAfterSpeechRef.current = resumeAfterSpeech && shouldPause;
    if (shouldPause) {
      video.pause();
    }
    return shouldPause;
  }, [isVideoModalOpen]);
  const speakTeacherReply = useCallback(async (replyText: string, resumeAfterSpeech = false) => {
    if (!voiceEnabled) {
      if (resumeAfterSpeech) resumeGeneratedVideo();
      return;
    }

    const normalizedReply = replyText.trim();
    if (!normalizedReply) {
      if (resumeAfterSpeech) resumeGeneratedVideo();
      return;
    }

    setIsServerTTSBusy(true);
    setServerVoiceStatus(null);
    const requestedRate = supportMode ? Math.min(ttsRate, 0.85) : ttsRate;
    const requestedVolume = supportMode ? Math.min(ttsVolume, 0.9) : ttsMuted ? 0 : ttsVolume;
    const resumeAfterSpeechIfNeeded = () => {
      if (resumeAfterSpeech && shouldResumeVideoAfterSpeechRef.current) {
        resumeGeneratedVideo();
      }
    };
    try {
      await tts.speak(normalizedReply, {
        language: voiceLanguage,
        rate: requestedRate,
        volume: requestedVolume,
        timeoutMs: providerSettings.tts.timeoutMs,
        onEnd: resumeAfterSpeechIfNeeded,
        onError: resumeAfterSpeechIfNeeded,
      });

      setServerVoiceStatus(
        supportMode
          ? `${ui.ttsPrepOkPrefix}edge-tts${ui.ttsPrepOkSuffix} ${ui.supportVoiceProfile}`
          : `${ui.ttsPrepOkPrefix}edge-tts${ui.ttsPrepOkSuffix}`,
      );
    } catch {
      setServerVoiceStatus(ui.ttsPrepFail);
      if (resumeAfterSpeech) {
        resumeGeneratedVideo();
      }
    } finally {
      setIsServerTTSBusy(false);
    }
  }, [
    providerSettings.tts.openaiApiKey,
    providerSettings.tts.openaiBaseUrl,
    providerSettings.tts.openaiModel,
    providerSettings.tts.openaiVoice,
    providerSettings.tts.timeoutMs,
    resumeGeneratedVideo,
    supportMode,
    tts,
    ttsMuted,
    ttsRate,
    ttsVolume,
    ui.supportVoiceProfile,
    ui.ttsPrepFail,
    ui.ttsGpuRequiredAlert,
    ui.ttsPrepOkPrefix,
    ui.ttsPrepOkSuffix,
    voiceEnabled,
    voiceLanguage,
  ]);
  const mergedComposer = useMemo(() => {
    if (asr.transcript.trim().length === 0) return composer;
    if (composer.trim().length === 0) return asr.transcript;
    return `${composer} ${asr.transcript}`.trim();
  }, [asr.transcript, composer]);
  const supportScripts = useMemo<SupportScript[]>(() => [
    { id: 'help', label: ui.scriptNeedHelp, text: ui.scriptNeedHelpText },
    { id: 'slow', label: ui.scriptSlowDown, text: ui.scriptSlowDownText },
    { id: 'answer', label: ui.scriptWantAnswer, text: ui.scriptWantAnswerText },
    { id: 'break', label: ui.scriptNeedBreak, text: ui.scriptNeedBreakText },
  ], [
    ui.scriptNeedBreak,
    ui.scriptNeedBreakText,
    ui.scriptNeedHelp,
    ui.scriptNeedHelpText,
    ui.scriptSlowDown,
    ui.scriptSlowDownText,
    ui.scriptWantAnswer,
    ui.scriptWantAnswerText,
  ]);
  const supportNeeds = useMemo<SupportNeed[]>(() => [
    { id: 'anxious', label: ui.needAnxious, text: ui.needAnxiousText },
    { id: 'time', label: ui.needTime, text: ui.needTimeText },
    { id: 'ready', label: ui.needReady, text: ui.needReadyText },
    { id: 'break-soon', label: ui.needBreakSoon, text: ui.needBreakSoonText },
  ], [
    ui.needAnxious,
    ui.needAnxiousText,
    ui.needBreakSoon,
    ui.needBreakSoonText,
    ui.needReady,
    ui.needReadyText,
    ui.needTime,
    ui.needTimeText,
  ]);
  const effectiveDraggable = isDraggablePanel && !supportMode;
  const latestTeacherReply = useMemo(
    () => [...chatLines].reverse().find((line) => line.role === 'teacher')?.text || '',
    [chatLines],
  );
  const teacherSupportSegments = useMemo(() => {
    if (teacherSupportCard) {
      return teacherSupportCard;
    }

    const parts = latestTeacherReply
      .split(/(?<=[。！？.!?])\s+/)
      .map((item) => item.trim())
      .filter(Boolean);

    return {
      now: parts[0] || latestTeacherReply,
      next: parts[1] || parts[0] || latestTeacherReply,
      sayBack: mergedComposer || parts[2] || '',
    };
  }, [latestTeacherReply, mergedComposer, teacherSupportCard]);
  const supportSnapshot = useMemo(() => ({
    questionsAsked: chatLines.filter((line) => line.role === 'student' && line.speaker === ui.you).length,
    supportSignals: supportEvents.length,
    latestNeed: supportEvents[supportEvents.length - 1]?.label || ui.snapshotNone,
  }), [chatLines, supportEvents, ui.snapshotNone, ui.you]);
  const supportTurnSummary = useMemo(() => {
    const latestNeed = supportEvents[supportEvents.length - 1]?.label || '';
    const normalizedNeed = latestNeed.toLowerCase();

    if (/紧张|休息|nervous|break/.test(normalizedNeed)) {
      return {
        title: ui.summaryPause,
        description: ui.summaryPauseDesc,
      };
    }

    if (/准备好了|ready/.test(normalizedNeed)) {
      return {
        title: ui.summaryReady,
        description: ui.summaryReadyDesc,
      };
    }

    return {
      title: ui.summarySteady,
      description: ui.summarySteadyDesc,
    };
  }, [supportEvents, ui.summaryPause, ui.summaryPauseDesc, ui.summaryReady, ui.summaryReadyDesc, ui.summarySteady, ui.summarySteadyDesc]);
  const supportTimeline = useMemo(
    () => supportEvents.slice(-6).reverse(),
    [supportEvents],
  );
  const traceRuns = useMemo(() => interactionSession.runs, [interactionSession.runs]);
  const selectedTraceRun = useMemo(
    () => traceRuns.find((run) => run.id === selectedTraceRunId) || traceRuns[traceRuns.length - 1] || null,
    [selectedTraceRunId, traceRuns],
  );

  useEffect(() => {
    interactionSessionRef.current = interactionSession;
  }, [interactionSession]);

  useEffect(() => {
    const normalized = normalizeClassroomInteractionSession(initialInteraction);
    interactionSessionRef.current = normalized;
    setInteractionSession(normalized);
  }, [initialInteraction]);

  useEffect(() => {
    if (traceRuns.length === 0) {
      setSelectedTraceRunId(null);
      return;
    }

    setSelectedTraceRunId((current) => (
      current && traceRuns.some((run) => run.id === current)
        ? current
        : traceRuns[traceRuns.length - 1]?.id || null
    ));
  }, [traceRuns]);

  const persistInteractionSession = useCallback((nextInteraction: ClassroomInteractionSession) => {
    const existingSnapshot = loadClassroomSnapshot(classroomId);
    const nextSnapshot = existingSnapshot ?? {
      id: classroomId,
      title,
      subject,
      updatedAt: Date.now(),
      sceneCount: scenes.length,
      scenes,
      agents,
      sources,
    };

    saveClassroomSnapshot({
      ...nextSnapshot,
      updatedAt: Date.now(),
      interaction: nextInteraction,
    });
  }, [agents, classroomId, scenes, sources, subject, title]);

  const handleSceneSelect = (nextIndex: number) => {
    if (nextIndex === activeSceneIndex) return;
    if (nextIndex < 0 || nextIndex >= displayScenes.length) return;

    if (supportMode) {
      const nextScene = displayScenes[nextIndex];
      if (nextScene?.title) {
        setSceneTransitionHint(`${ui.transitionHintPrefix}: ${nextScene.title}`);
      }
    }

    setActiveSceneIndex(nextIndex);
    const nextScene = displayScenes[nextIndex];
    if (nextScene?.id) {
      onSceneChange?.(nextScene.id);
    }
  };

  const handleSlidePrev = () => {
    if (displayScenes.length <= 1) return;
    handleSceneSelect((activeSceneIndex - 1 + displayScenes.length) % displayScenes.length);
  };

  const handleSlideNext = () => {
    if (displayScenes.length <= 1) return;
    handleSceneSelect((activeSceneIndex + 1) % displayScenes.length);
  };

  const handlePlayVideoFromSlide = () => {
    if (!generatedVideoUrl) return;
    const videoEl = videoPlayerRef.current;
    setIsVideoModalOpen(true);
    requestAnimationFrame(() => {
      const seekTo = (idx: number, total: number) => {
        if (videoEl && videoEl.duration && total > 0) {
          videoEl.currentTime = (idx / total) * videoEl.duration;
        }
      };
      if (videoEl && videoEl.readyState >= 1) {
        seekTo(activeSceneIndex, displayScenes.length);
      } else if (videoEl) {
        videoEl.addEventListener('loadedmetadata', () => seekTo(activeSceneIndex, displayScenes.length), { once: true });
      }
    });
  };

  const handleToggleLeftPanel = () => {
    setIsLeftPanelVisible((current) => !current);
  };

  const handleToggleRightPanel = () => {
    setIsRightPanelVisible((current) => !current);
  };

  const handleChatBubbleClick = useCallback((lineId: string) => {
    const line = chatLines.find((l) => l.id === lineId);
    if (!line) return;

    const turns = interactionSession.turns;
    const runs = interactionSession.runs;

    for (const turn of turns) {
      const matchingRuns = turn.runIds
        .map((runId) => runs.find((r) => r.id === runId))
        .filter((r): r is AgentRun => !!r)
        .filter((r) => {
          const textEvent = [...r.events].reverse().find((e) => e.type === 'text' && e.content?.trim());
          return (
            r.agentId === '' ||
            r.role === line.role ||
            r.speaker === line.speaker ||
            textEvent?.content === line.text
          );
        });

      if (matchingRuns.length > 0) {
        const turnIndex = turns.indexOf(turn);
        setAgentModalRun(matchingRuns[0]);
        setAgentModalTurnIndex(turnIndex);
        setAgentModalOpen(true);
        return;
      }
    }
  }, [chatLines, interactionSession]);

  const handleAgentModalPrevTurn = useCallback(() => {
    if (agentModalTurnIndex <= 0) return;
    const prevTurn = interactionSession.turns[agentModalTurnIndex - 1];
    if (!prevTurn) return;
    const prevRun = prevTurn.runIds
      .map((id) => interactionSession.runs.find((r) => r.id === id))
      .filter((r): r is AgentRun => !!r)[0];
    if (prevRun) {
      setAgentModalRun(prevRun);
      setAgentModalTurnIndex(agentModalTurnIndex - 1);
    }
  }, [agentModalTurnIndex, interactionSession]);

  const handleAgentModalNextTurn = useCallback(() => {
    if (agentModalTurnIndex >= interactionSession.turns.length - 1) return;
    const nextTurn = interactionSession.turns[agentModalTurnIndex + 1];
    if (!nextTurn) return;
    const nextRun = nextTurn.runIds
      .map((id) => interactionSession.runs.find((r) => r.id === id))
      .filter((r): r is AgentRun => !!r)[0];
    if (nextRun) {
      setAgentModalRun(nextRun);
      setAgentModalTurnIndex(agentModalTurnIndex + 1);
    }
  }, [agentModalTurnIndex, interactionSession]);

  const handleOpenAgentReview = useCallback(() => {
    setAgentModalOpen(false);
    window.location.href = `/classroom/${classroomId}/agents`;
  }, [classroomId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleResponsiveReset = () => {
      if (window.innerWidth <= 1120) {
        setIsLeftPanelVisible(true);
        setIsRightPanelVisible(true);
      }
    };

    handleResponsiveReset();
    window.addEventListener('resize', handleResponsiveReset);

    return () => {
      window.removeEventListener('resize', handleResponsiveReset);
    };
  }, []);

  const handlePlaybackStep = (direction: 'next' | 'previous') => {
    setIsScenePlaying(false);
    if (direction === 'next') {
      if (activeActionIndex < currentSceneActions.length - 1) {
        setActiveActionIndex((current) => current + 1);
        return;
      }
      // At the last step the button used to do nothing, so "下一步" looked
      // broken at the end of every slide. It now turns the page instead.
      if (activeSceneIndex < displayScenes.length - 1) {
        setActiveSceneIndex((current) => current + 1);
        setActiveActionIndex(0);
      }
      return;
    }
    if (activeActionIndex > 0) {
      setActiveActionIndex((current) => current - 1);
      return;
    }
    if (activeSceneIndex > 0) {
      setActiveSceneIndex((current) => current - 1);
      setActiveActionIndex(0);
    }
  };

  const applySupportText = (text: string, needLabel?: string) => {
    pauseGeneratedVideo(false);
    setComposer(text);
    setSelectedSupportNeed(needLabel || null);
    if (needLabel) {
      setSupportEvents((prev) => [
        ...prev,
        {
          id: `support-${Date.now()}-${prev.length}`,
          label: needLabel,
          createdAt: Date.now(),
        },
      ]);
    }
  };

  useEffect(() => {
    const evaluateDraggableMode = () => {
      const shouldEnable = hasReplyCompleted || hasJoinTopicCompleted;
      const panel = roundtablePanelRef.current;

      setIsDraggablePanel(shouldEnable);

      if (!shouldEnable) {
        setPanelPosition({ x: 0, y: 0 });
        setChatPanelPosition({ x: 0, y: 0 });
        return;
      }

      if (panel) {
        const rect = panel.getBoundingClientRect();
        setPanelPosition({
          x: Math.round((window.innerWidth - rect.width) / 2),
          y: Math.round((window.innerHeight - rect.height) / 2),
        });
      }

      const chatPanel = chatPanelRef.current;
      if (chatPanel) {
        const rect = chatPanel.getBoundingClientRect();
        setChatPanelPosition({
          x: Math.round((window.innerWidth - rect.width) / 2),
          y: Math.round(72),
        });
      }
    };

    evaluateDraggableMode();
    window.addEventListener('resize', evaluateDraggableMode);
    const timer = window.setTimeout(evaluateDraggableMode, 80);
    return () => {
      window.removeEventListener('resize', evaluateDraggableMode);
      window.clearTimeout(timer);
    };
  }, [
    hasJoinTopicCompleted,
    hasReplyCompleted,
  ]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(ASR_PROVIDER_STORAGE_KEY, asrProviderId);
  }, [asrProviderId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(TTS_PROVIDER_STORAGE_KEY, ttsProviderId);
  }, [ttsProviderId]);

  useEffect(() => {
    setVoiceLanguage(language);
  }, [language]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(SUPPORT_MODE_STORAGE_KEY, supportMode ? 'on' : 'off');
  }, [supportMode]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(FOCUS_MODE_STORAGE_KEY, focusMode ? 'on' : 'off');
  }, [focusMode]);

  useEffect(() => {
    if (!sceneTransitionHint) return;
    const timer = window.setTimeout(() => setSceneTransitionHint(null), 7000);
    return () => window.clearTimeout(timer);
  }, [sceneTransitionHint]);

  useEffect(() => {
    let cancelled = false;

    const loadCapabilities = async () => {
      try {
        const response = await fetch('/api/health', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ providerSettings }),
        });
        if (!response.ok) return;

        const payload = (await response.json()) as {
          capabilities?: {
            asr?: {
              providers?: {
                mock?: { enabled?: boolean };
                'openai-whisper'?: { enabled?: boolean };
              };
            };
            tts?: {
              gpu?: {
                available?: boolean;
              };
              providers?: {
                mock?: { enabled?: boolean };
                'minimum-local'?: { enabled?: boolean };
                'edge-tts'?: { enabled?: boolean };
              };
            };
          };
        };

        if (cancelled) return;

        const mockEnabled = payload.capabilities?.asr?.providers?.mock?.enabled ?? true;
        const openaiEnabled = payload.capabilities?.asr?.providers?.['openai-whisper']?.enabled ?? false;

        setAsrProviderEnabled({
          mock: mockEnabled,
          'openai-whisper': openaiEnabled,
        });

        const ttsEdgeEnabled = payload.capabilities?.tts?.providers?.['edge-tts']?.enabled ?? false;

        setTtsProviderEnabled({
          mock: false,
          'minimum-local': false,
          'edge-tts': ttsEdgeEnabled,
        });

        if (!openaiEnabled && asrProviderId === 'openai-whisper') {
          setAsrProviderId('mock');
          setServerVoiceStatus(ui.providerFallbackAsr);
        } else if (!openaiEnabled && voiceEnabled) {
          // 服务器 ASR 仍是 mock 时不要把「语音已开启」当成服务端识别可用。
          // 浏览器识别照常可用，这条提示只说明音频上传转写尚未配置。
          setServerVoiceStatus((current) => current ?? ui.serverAsrMockNotice);
        }

      } catch {
        // Keep defaults if capabilities endpoint is not available.
      }
    };

    void loadCapabilities();

    return () => {
      cancelled = true;
    };
  }, [asrProviderId, providerSettings, ui.providerFallbackAsr, ui.serverAsrMockNotice, voiceEnabled]);

  const flashPricingEntry = useCallback(() => {
    if (typeof window === 'undefined') return;
    const pricingLink = document.querySelector('.toolbar-chip--nav');
    if (!(pricingLink instanceof HTMLElement)) return;

    pricingLink.classList.remove('toolbar-chip--nav-flash');
    void pricingLink.offsetWidth;
    pricingLink.classList.add('toolbar-chip--nav-flash');

    if (pricingFlashTimeoutRef.current) {
      window.clearTimeout(pricingFlashTimeoutRef.current);
    }

    pricingFlashTimeoutRef.current = window.setTimeout(() => {
      pricingLink.classList.remove('toolbar-chip--nav-flash');
      pricingFlashTimeoutRef.current = null;
    }, 4200);
  }, []);

  useEffect(() => (
    () => {
      if (pricingFlashTimeoutRef.current) {
        window.clearTimeout(pricingFlashTimeoutRef.current);
      }
    }
  ), []);

  useEffect(() => {
    let active = true;

    async function loadSession() {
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

    void loadSession();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const querySource = searchParams.get('source')?.trim() || '';
    const queryScenario = searchParams.get('scenario')?.trim() || '';
    const raw = window.localStorage.getItem(EXPLORE_FINGERPRINT_STORAGE_KEY);
    if (!raw) {
      setExploreFingerprint(null);
      return;
    }

    try {
      const parsed = JSON.parse(raw) as Partial<ExploreFingerprintSummary>;
      const linkedMatch = !parsed.linkedClassroomId || parsed.linkedClassroomId === classroomId;
      const scenarioMatch = !queryScenario || parsed.scenarioId === queryScenario;
      if ((querySource === 'explore' || linkedMatch) && scenarioMatch && typeof parsed.scenarioId === 'string' && typeof parsed.scenarioTopic === 'string' && Array.isArray(parsed.blindspots) && typeof parsed.mentorPrompt === 'string') {
        setExploreFingerprint({
          scenarioId: parsed.scenarioId,
          scenarioTopic: parsed.scenarioTopic,
          blindspots: parsed.blindspots.filter(isConflictTag),
          mentorPrompt: parsed.mentorPrompt,
          linkedClassroomId: typeof parsed.linkedClassroomId === 'string' ? parsed.linkedClassroomId : null,
          classroomStatus: parsed.classroomStatus,
          healingStatus: parsed.healingStatus ?? deriveExploreHealingStatus(parsed.classroomStatus),
        });
        return;
      }
    } catch {
      window.localStorage.removeItem(EXPLORE_FINGERPRINT_STORAGE_KEY);
    }

    setExploreFingerprint(null);
  }, [classroomId, searchParams]);

  const openMentorPalWorkspace = useCallback(async () => {
    if (typeof window === 'undefined') return;
    try {
      const response = await fetch('/api/auth/session', { cache: 'no-store' });
      const payload = await response.json().catch(() => null) as { session?: AuthSessionView } | null;
      const hasWorkspaceAccess = hasPaidWorkspaceAccess(payload?.session?.user);

      if (!hasWorkspaceAccess) {
        flashPricingEntry();
        window.alert(ui.openMentorPalLocked);
        setServerVoiceStatus(ui.openMentorPalLocked);
        return;
      }
    } catch {
      flashPricingEntry();
      window.alert(ui.openMentorPalLocked);
      setServerVoiceStatus(ui.openMentorPalLocked);
      return;
    }

    const params = new URLSearchParams(searchParams.toString());
    params.set('learnerId', classroomId);
    params.set('linkedClassroomId', classroomId);
    params.set('capability', 'post-class-qna');
    router.push(`/mentor?${params.toString()}`);
  }, [classroomId, flashPricingEntry, router, searchParams, ui.openMentorPalLocked]);

  const pushStudentQuestion = async () => {
    const text = mergedComposer.trim();
    if (!text) return;

    pauseGeneratedVideo(true);

    const now = Date.now();
    const studentLine: ChatLine = {
      id: `student-${now}`,
      role: 'student',
      speaker: ui.you,
      text,
      createdAt: now,
    };

    setChatLines((prev) => [
      ...prev,
      studentLine,
    ]);

    setComposer('');
    setSelectedSupportNeed(null);
    asr.clear();
    setServerVoiceStatus(null);

    setIsAgentReplyBusy(true);
    try {
      const response = await fetch('/api/agents/reply-trace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          classroomId,
          message: text,
          sceneId: currentScene?.id,
          sceneTitle: currentScene?.title,
          sceneSummary: currentScene?.summary,
          sceneBeats: currentScene?.beats || [],
          classroomTitle: title,
          supportMode,
          learnerState: selectedSupportNeed ? [selectedSupportNeed] : [],
          agents: displayAgents,
          history: [...chatLines, studentLine].slice(-8),
        }),
      });

      if (!response.ok) {
        throw new Error('Agent reply failed');
      }

      const payload = (await response.json()) as {
        turnId?: string;
        runs?: AgentRun[];
        replies?: Array<{
          agentId: string;
          role: 'teacher' | 'assistant' | 'student';
          speaker: string;
          text: string;
          supportCard?: TeacherSupportCard;
          tier?: 'TIER_1' | 'TIER_2' | 'TIER_3';
          scoreExplanation?: string;
          suggestedAction?: string;
        }>;
        aggregated?: {
          text: string;
          tier: 'TIER_1' | 'TIER_2' | 'TIER_3';
          scoreExplanation: string;
          suggestedAction: string;
          selectedAgentId: string;
          supportCard?: TeacherSupportCard;
        };
      };

      const replies = payload.replies || [];
      const runs = payload.runs || [];
      if (replies.length === 0) return;

      const aggregated = payload.aggregated;
      const aggregatedMessage: ClassroomChatMessage | undefined = aggregated
        ? {
            id: `${payload.turnId || `turn-${Date.now()}`}-aggregated`,
            role: 'teacher',
            speaker: ui.aiTeacher,
            text: aggregated.text,
            createdAt: Date.now(),
            scoreTier: aggregated.tier,
            scoreExplanation: aggregated.scoreExplanation,
            suggestedAction: aggregated.suggestedAction,
          }
        : undefined;

      const nextInteraction = appendInteractionTurn(interactionSessionRef.current, {
        classroomId,
        sceneId: currentScene?.id,
        sceneTitle: currentScene?.title,
        turnId: payload.turnId || `turn-${Date.now()}`,
        studentMessage: studentLine as ClassroomChatMessage,
        runs,
        aggregated: aggregatedMessage,
      });

      setInteractionSession(nextInteraction);
      setChatLines(nextInteraction.transcript);
      persistInteractionSession(nextInteraction);

      const spokenText = aggregated?.text || (replies.find((reply) => reply.role === 'teacher') || replies[0])?.text;

      const supportCard = aggregated?.supportCard || replies.find((reply) => reply.role === 'teacher' && reply.supportCard)?.supportCard;
      if (supportCard) {
        setTeacherSupportCard(supportCard);
      }

      if (spokenText) {
        void speakTeacherReply(
          language === 'zh-CN'
            ? spokenText
            : sanitizeForUiLanguage(
              spokenText,
              language === 'es-ES' ? 'Respuesta disponible.' : 'Response available.',
              language,
            ),
          true,
        );
      }
    } catch {
      const fallbackRunId = `run-fallback-${Date.now()}`;
      const fallbackTurnId = `turn-fallback-${Date.now()}`;
      const fallbackRun: AgentRun = {
        id: fallbackRunId,
        classroomId,
        sceneId: currentScene?.id,
        turnId: fallbackTurnId,
        agentId: teacherAgent?.id || 'teacher-fallback',
        role: 'teacher',
        speaker: teacherAgent?.name || ui.aiTeacher,
        status: 'failed',
        createdAt: Date.now(),
        updatedAt: Date.now(),
        events: [
          {
            id: `${fallbackRunId}-event-1`,
            runId: fallbackRunId,
            classroomId,
            sceneId: currentScene?.id,
            turnId: fallbackTurnId,
            agentId: teacherAgent?.id || 'teacher-fallback',
            agentRole: 'teacher',
            seq: 1,
            type: 'error',
            createdAt: Date.now(),
            error: ui.agentReplyFailed,
            content: ui.agentReplyFailed,
          },
          {
            id: `${fallbackRunId}-event-2`,
            runId: fallbackRunId,
            classroomId,
            sceneId: currentScene?.id,
            turnId: fallbackTurnId,
            agentId: teacherAgent?.id || 'teacher-fallback',
            agentRole: 'teacher',
            seq: 2,
            type: 'text',
            createdAt: Date.now(),
            content: ui.agentReplyFailed,
          },
        ],
      };

      const fallbackAggregatedMessage: ClassroomChatMessage = {
        id: `${fallbackTurnId}-aggregated`,
        role: 'teacher',
        speaker: teacherAgent?.name || ui.aiTeacher,
        text: ui.agentReplyFailed,
        createdAt: Date.now(),
        scoreTier: 'TIER_3',
        scoreExplanation: 'Agent reply service temporarily unavailable.',
        suggestedAction: 'Please retry your question in a moment.',
      };

      const fallbackInteraction = appendInteractionTurn(interactionSessionRef.current, {
        classroomId,
        sceneId: currentScene?.id,
        sceneTitle: currentScene?.title,
        turnId: fallbackTurnId,
        studentMessage: studentLine as ClassroomChatMessage,
        runs: [fallbackRun],
        aggregated: fallbackAggregatedMessage,
      });

      setInteractionSession(fallbackInteraction);
      setChatLines(fallbackInteraction.transcript);
      persistInteractionSession(fallbackInteraction);
      void speakTeacherReply(ui.agentReplyFailed, true);
    } finally {
      setIsAgentReplyBusy(false);
      setHasReplyCompleted(true);
    }
  };

  const handleVoiceToggle = () => {
    if (!voiceEnabled) {
      setServerVoiceStatus(ui.voiceDisabled);
      return;
    }

    pauseGeneratedVideo(false);

    if (!asr.isSupported) {
      void handleServerASRTextFallback();
      return;
    }

    if (asr.isRecording) {
      asr.stop();
      return;
    }
    asr.start();
  };

  const handleSpeakLatest = async () => {
    if (!voiceEnabled) {
      setServerVoiceStatus(ui.voiceDisabled);
      return;
    }

    const latestTeacher = [...chatLines].reverse().find((line) => line.role === 'teacher');
    if (!latestTeacher) return;

    pauseGeneratedVideo(true);
    await speakTeacherReply(latestTeacher.text, true);
  };

  const handleServerASRTextFallback = async () => {
    if (!voiceEnabled) {
      setServerVoiceStatus(ui.voiceDisabled);
      return;
    }

    pauseGeneratedVideo(false);

    const fallbackText = window.prompt(ui.asrFallbackPrompt);
    if (!fallbackText || fallbackText.trim().length === 0) return;

    setIsServerASRBusy(true);
    setServerVoiceStatus(null);

    try {
      const response = await fetch('/api/transcription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fallbackText,
          language: voiceLanguage,
          providerId: asrProviderId,
          providerOptions: {
            openaiApiKey: providerSettings.asr.openaiApiKey,
            openaiBaseUrl: providerSettings.asr.openaiBaseUrl,
            openaiModel: providerSettings.asr.openaiModel,
            timeoutMs: providerSettings.asr.timeoutMs,
          },
        }),
      });

      if (!response.ok) {
        throw new Error('Transcription failed');
      }

      const payload = (await response.json()) as { transcript: string; provider: string };
      setComposer((prev) => `${prev} ${payload.transcript}`.trim());
      asr.clear();
      setServerVoiceStatus(`${ui.asrFallbackOk}${payload.provider} succeeded.`);
    } catch {
      setServerVoiceStatus(ui.asrFallbackFail);
    } finally {
      setIsServerASRBusy(false);
    }
  };

  const handleServerASRAudio = async () => {
    if (!voiceEnabled) {
      setServerVoiceStatus(ui.voiceDisabled);
      return;
    }

    // Over plain HTTP the browser does not expose getUserMedia at all. Saying so
    // is better than a disabled button that looks broken.
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setServerVoiceStatus(
        language === 'zh-CN'
          ? '当前通过 HTTP 访问，浏览器不提供麦克风。请改用文字输入，或在 HTTPS 下使用语音。'
          : language === 'es-ES'
            ? 'Esta pagina usa HTTP, asi que el navegador no ofrece microfono. Escribe tu pregunta o usa HTTPS.'
            : 'This page is served over HTTP, so the browser does not expose the microphone. Type instead, or use HTTPS.',
      );
      return;
    }

    pauseGeneratedVideo(false);

    if (recorder.isRecording) {
      setIsServerASRBusy(true);
      setServerVoiceStatus(null);
      try {
        const blob = await recorder.stop();
        if (!blob) {
          throw new Error('No recorded audio found');
        }

        const form = new FormData();
        form.append('audio', blob, 'voice.webm');
        form.append('language', voiceLanguage);
        form.append('providerId', asrProviderId);
        form.append('openaiApiKey', providerSettings.asr.openaiApiKey);
        form.append('openaiBaseUrl', providerSettings.asr.openaiBaseUrl);
        form.append('openaiModel', providerSettings.asr.openaiModel);
        form.append('timeoutMs', String(providerSettings.asr.timeoutMs));

        const response = await fetch('/api/transcription', {
          method: 'POST',
          body: form,
        });

        if (!response.ok) {
          throw new Error('Server ASR upload failed');
        }

        const payload = (await response.json()) as { transcript: string; provider: string };
        setComposer((prev) => `${prev} ${payload.transcript}`.trim());
        setServerVoiceStatus(`${ui.asrAudioOk}${payload.provider} succeeded.`);
      } catch {
        setServerVoiceStatus(ui.asrAudioFail);
      } finally {
        setIsServerASRBusy(false);
      }
      return;
    }

    if (!recorder.isSupported) {
      await handleServerASRTextFallback();
      return;
    }

    await recorder.start();
    setServerVoiceStatus(ui.asrRecorderStarted);
  };

  const shellClassName = [
    'cr-shell',
    supportMode ? 'cr-shell--support' : '',
    focusMode ? 'cr-shell--focus' : '',
    isLeftPanelVisible ? '' : 'cr-shell--left-hidden',
    isRightPanelVisible ? '' : 'cr-shell--right-hidden',
  ].filter(Boolean).join(' ');
  const viewportClassName = [
    'cr-viewport',
    isQuizPanelOpen ? 'cr-viewport--quiz' : '',
    isPblPanelOpen ? 'cr-viewport--pbl' : '',
  ].filter(Boolean).join(' ');
  const canDownloadGeneratedVideo = hasPaidTeacherAccess(authSession?.user);
  const modeBackLabel = language === 'zh-CN' ? '返回课堂' : language === 'es-ES' ? 'Volver al aula' : 'Back to class';
  const quizModeTitle = language === 'zh-CN' ? '课堂测验' : language === 'es-ES' ? 'Prueba del aula' : 'Classroom quiz';
  const pblModeTitle = language === 'zh-CN' ? 'PBL 项目' : language === 'es-ES' ? 'Proyecto PBL' : 'PBL project';

  return (
    <>
    <div className="cr-top-progress" aria-label={language === 'zh-CN' ? '课堂进度' : 'Lesson progress'}>
      <div
        className="cr-top-progress__fill"
        style={{ width: `${((activeSceneIndex + 1) / Math.max(displayScenes.length, 1)) * 100}%` }}
      />
    </div>
    <div className={viewportClassName}>
      <div className="cr-viewport__track">
        <div className="cr-viewport__main">
    <div className={shellClassName}>
      <ClassroomShellNav
        ui={ui}
        scenes={displayScenes}
        activeSceneIndex={activeSceneIndex}
        isSceneListCollapsed={isSceneListCollapsed}
        sceneProgressText={sceneProgressText}
        sceneTransitionHint={sceneTransitionHint}
        onToggleSceneList={() => setIsSceneListCollapsed((value) => !value)}
        onSceneSelect={handleSceneSelect}
        language={language}
        onOpenQuiz={() => {
          setIsPblPanelOpen(false);
          setIsQuizPanelOpen(true);
        }}
        onOpenPbl={() => {
          setIsQuizPanelOpen(false);
          setIsPblPanelOpen(true);
        }}
      />
      <ClassroomShellCenter
        ui={ui}
        language={language}
        classroomTitle={title}
        classroomSubject={subject}
        currentScene={currentScene}
        exploreFingerprint={null}
        activeSceneIndex={activeSceneIndex}
        totalScenes={displayScenes.length}
        activePlaybackAction={activePlaybackAction}
        supportMode={supportMode}
        focusMode={focusMode}
        isScenePlaying={isScenePlaying}
        activeActionIndex={activeActionIndex}
        currentSceneActionsLength={currentSceneActions.length}
        playbackStatusText={playbackStatusText}
        activePptSlide={activePptSlide}
        pptPreviewDerived={pptPreviewDerived}
        lightboxPptSlide={lightboxPptSlide}
        lessonVisualFrames={lessonVisualFrames}
        isPptPreviewLightboxOpen={isPptPreviewLightboxOpen}
        effectiveDraggable={effectiveDraggable}
        chatPanelRef={chatPanelRef}
        chatPanelPosition={chatPanelPosition}
        chatLines={chatLines}
        onOpenPptPreview={openPptPreviewLightbox}
        onClosePptPreview={closePptPreviewLightbox}
        onPptPreviewPrev={handlePptPreviewPrev}
        onPptPreviewNext={handlePptPreviewNext}
        onTogglePptPreviewAutoplay={() => setIsPptPreviewAutoplaying((current) => !current)}
        isPptPreviewAutoplaying={isPptPreviewAutoplaying}
        isLeftPanelVisible={isLeftPanelVisible}
        isRightPanelVisible={isRightPanelVisible}
        onToggleLeftPanel={handleToggleLeftPanel}
        onToggleRightPanel={handleToggleRightPanel}
        onChatDragStart={handleChatDragStart}
        onChatDragMove={handleChatDragMove}
        onChatDragEnd={handleChatDragEnd}
        formatChatTime={formatChatTime}
        onChatBubbleClick={handleChatBubbleClick}
        onSlidePrev={handleSlidePrev}
        onSlideNext={handleSlideNext}
        onPlayVideo={handlePlayVideoFromSlide}
        hasGeneratedVideo={Boolean(generatedVideoUrl)}
        canSlideNav={displayScenes.length > 1}
        teacherName={teacherAgent?.name}
        teacherAccentColor={teacherAgent?.accentColor}
        teacherIsSpeaking={tts.isSpeaking}
        teacherSpeechBoundary={tts.speechBoundary}
        teacherAudioElement={tts.audioElement}
      />
      <ClassroomShellControls
        ui={ui}
        language={language}
        roundtablePanelRef={roundtablePanelRef}
        effectiveDraggable={effectiveDraggable}
        supportMode={supportMode}
        panelPosition={panelPosition}
        activeAgents={displayAgents}
        isActionTrackCollapsed={isActionTrackCollapsed}
        currentSceneActions={currentSceneActions}
        activeActionIndex={activeActionIndex}
        currentScene={currentScene}
        activePlaybackAction={activePlaybackAction}
        voiceEnabled={voiceEnabled}
        isScenePlaying={isScenePlaying}
        isServerASRBusy={isServerASRBusy}
        isServerTTSBusy={isServerTTSBusy}
        isAgentReplyBusy={isAgentReplyBusy}
        asrProviderId={asrProviderId}
        ttsProviderId={ttsProviderId}
        voiceLanguage={voiceLanguage}
        ttsRate={ttsRate}
        ttsVolume={ttsVolume}
        ttsMuted={ttsMuted}
        mergedComposer={mergedComposer}
        selectedSupportNeed={selectedSupportNeed}
        supportNeeds={supportNeeds}
        supportScripts={supportScripts}
        latestTeacherReply={latestTeacherReply}
        teacherSupportSegments={teacherSupportSegments}
        traceRuns={traceRuns}
        selectedTraceRun={selectedTraceRun}
        asrProviderEnabled={asrProviderEnabled}
        ttsProviderEnabled={ttsProviderEnabled}
        asr={asr}
        recorder={recorder}
        tts={tts}
        serverVoiceStatus={serverVoiceStatus}
        discussionStatus={discussionStatus}
        discussionRound={discussionRound}
        discussionTotalRounds={discussionTotalRounds}
        onStartDiscussion={() => {
          void startRoundtableDiscussion();
        }}
        onDragStart={handleDragStart}
        onDragMove={handleDragMove}
        onDragEnd={handleDragEnd}
        onToggleActionTrack={() => setIsActionTrackCollapsed((value) => !value)}
        onTogglePlay={() => setIsScenePlaying((current) => !current)}
        onPlaybackPrevious={() => handlePlaybackStep('previous')}
        onPlaybackNext={() => handlePlaybackStep('next')}
        onVoiceToggle={handleVoiceToggle}
        onServerASRAudio={() => {
          void handleServerASRAudio();
        }}
        onAsk={() => {
          void pushStudentQuestion();
        }}
        onSpeakLatest={() => {
          void handleSpeakLatest();
        }}
        onJoinTopic={handleJoinTopic}
        onComposerChange={setComposer}
        onSetAsrProviderId={setAsrProviderId}
        onSetTtsProviderId={() => undefined}
        onSetVoiceLanguage={setVoiceLanguage}
        onSetTtsRate={setTtsRate}
        onSetTtsVolume={setTtsVolume}
        onSetTtsMuted={setTtsMuted}
        onSelectTraceRun={setSelectedTraceRunId}
        onAgentClick={setTracePanelAgentId}
        onApplySupportText={applySupportText}
        onOpenMentorPal={openMentorPalWorkspace}
        chatLines={chatLines}
        formatChatTime={formatChatTime}
        onChatBubbleClick={handleChatBubbleClick}
        chatPanelRef={chatPanelRef}
        chatPanelPosition={chatPanelPosition}
        onChatDragStart={handleChatDragStart}
        onChatDragMove={handleChatDragMove}
        onChatDragEnd={handleChatDragEnd}
      />
    </div>
        </div>
        <div className="cr-viewport__mode">
          {(isQuizPanelOpen || isPblPanelOpen) ? (
            <>
              <div className="cr-mode-header">
                <button
                  type="button"
                  className="cr-mode-header__back"
                  onClick={() => {
                    setIsQuizPanelOpen(false);
                    setIsPblPanelOpen(false);
                  }}
                >
                  {modeBackLabel}
                </button>
                <h2 className="cr-mode-header__title">
                  {isQuizPanelOpen ? quizModeTitle : pblModeTitle}
                </h2>
              </div>
              <div className="cr-mode-body">
                {isQuizPanelOpen ? (
                  quizLoading ? (
                    <p className="cr-mode-loading">{language === 'en-US' ? 'Writing questions from this lesson…' : language === 'es-ES' ? 'Escribiendo preguntas de esta clase…' : '正在根据本课内容出题…'}</p>
                  ) : quizQuestions && quizQuestions.length > 0 ? (
                    <QuizScene
                      questions={quizQuestions}
                      locale={language}
                      onComplete={(result) => {
                        setIsQuizPanelOpen(false);
                        // Fire-and-forget: the learner already saw the score.
                        // A failed write must not turn the result screen into
                        // an error dialog.
                        void fetch('/api/practice/quiz-attempt', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            classroomId,
                            score: result.score,
                            totalPoints: result.totalPoints,
                            percentage: result.percentage,
                          }),
                        }).catch(() => undefined);
                      }}
                      onExit={() => setIsQuizPanelOpen(false)}
                    />
                  ) : (
                    <div className="cr-mode-error" role="alert">
                      <p>{language === 'en-US' ? 'The quiz could not be generated for this lesson. Please try again in a moment.' : language === 'es-ES' ? 'No se pudo generar el cuestionario de esta clase. Intentalo de nuevo en un momento.' : '这节课的测验暂时没能生成，请稍后重试。'}</p>
                      <button type="button" onClick={() => { setQuizQuestions(null); }}>
                        {language === 'en-US' ? 'Retry' : language === 'es-ES' ? 'Reintentar' : '重试'}
                      </button>
                    </div>
                  )
                ) : null}
                {isPblPanelOpen ? (
                  pblLoading ? (
                    <p className="cr-mode-loading">{language === 'en-US' ? 'Building the project brief…' : language === 'es-ES' ? 'Preparando el proyecto…' : '正在根据本课内容生成项目…'}</p>
                  ) : (
                    <PBLSessionPanel
                      session={dynamicPblSession}
                      visible={true}
                      language={language}
                      onMilestoneUpdate={handlePblMilestoneUpdate}
                      onClose={() => setIsPblPanelOpen(false)}
                    />
                  )
                ) : null}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
    <ClassroomShellVideoModal
      ui={ui}
      generatedVideoUrl={generatedVideoUrl}
      canDownloadGeneratedVideo={canDownloadGeneratedVideo}
      isVideoModalOpen={isVideoModalOpen}
      videoRef={videoPlayerRef}
      onClose={() => setIsVideoModalOpen(false)}
    />
    {agentModalRun && (
      <AgentActivityModal
        open={agentModalOpen}
        onClose={() => setAgentModalOpen(false)}
        run={agentModalRun}
        agent={agents.find((a) => a.id === agentModalRun.agentId)}
        turnIndex={agentModalTurnIndex}
        totalTurns={interactionSession.turns.length}
        onPrevTurn={handleAgentModalPrevTurn}
        onNextTurn={handleAgentModalNextTurn}
        onOpenReviewPage={handleOpenAgentReview}
        language={language}
        eventLabels={{
          thinking: ui.traceThinking,
          tool_use: ui.traceToolUse,
          tool_result: ui.traceToolResult,
          text: ui.traceText,
          error: ui.traceError,
          completed: ui.traceCompleted,
          failed: ui.traceFailed,
        }}
      />
    )}
    <AgentTracePanel
      open={tracePanelAgentId !== null}
      agent={agents.find((a) => a.id === tracePanelAgentId)}
      runs={interactionSession.runs}
      eventLabels={{
        thinking: ui.traceThinking,
        tool_use: ui.traceToolUse,
        tool_result: ui.traceToolResult,
        text: ui.traceText,
        error: ui.traceError,
        completed: ui.traceCompleted,
        failed: ui.traceFailed,
      }}
      language={language}
      onClose={() => setTracePanelAgentId(null)}
    />
    </>
  );
}
