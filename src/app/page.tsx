'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import { RecentClassrooms } from '@/components/recent-classrooms';
import { OnboardingRequirementHighlight } from '@/components/onboarding-requirement-highlight';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';
import { AGENT_PROFILE_LIBRARY, DEFAULT_SELECTED_AGENT_IDS } from '@/lib/agent-profiles';
import { deriveClassroomTitle } from '@/lib/ppt-preview';
import {
  loadProviderSettings,
  loadRecentClassrooms,
  saveGenerationSession,
  seedRecentClassrooms,
} from '@/lib/storage';
import { stripProviderSecrets } from '@/lib/provider-settings';
import type { CourseDraft, GeneratedAgent } from '@/lib/types';

function createSessionId() {
  return `session-${Math.random().toString(36).slice(2, 10)}`;
}

const initialDraft: CourseDraft = {
  requirement: '',
  language: 'zh-CN',
  webSearch: true,
  includeVoice: true,
  includeVideoSearch: true,
  includeVideoGeneration: false,
  agentConfig: {
    mode: 'preset',
    selectedIds: DEFAULT_SELECTED_AGENT_IDS,
    maxDiscussionRounds: 10,
  },
};

type LocaleCode = CourseDraft['language'];

interface RequirementPreset {
  id: string;
  requirement: Record<LocaleCode, string>;
  classroomPrompt: Record<LocaleCode, string>;
  videoPrompt: Record<LocaleCode, string>;
  defaults: Pick<CourseDraft, 'webSearch' | 'includeVoice' | 'includeVideoSearch' | 'includeVideoGeneration'>;
}

const requirementPresets: RequirementPreset[] = [
  {
    id: 'transformer-attention-basics',
    requirement: {
      'zh-CN': '设计一节面向本科生的 Transformer 注意力机制课堂，包含引导问答与小测。',
      'en-US': 'Design an undergraduate lesson on Transformer attention with guided Q&A and one mini quiz.',
      'es-ES': 'Disena una clase universitaria sobre atencion en Transformers con preguntas guiadas y una mini evaluacion.',
    },
    classroomPrompt: {
      'zh-CN': '你是一名大学 AI 课程设计师。请围绕 Transformer 注意力机制输出一节 35 分钟课堂方案，包含：概念导入、Q/K/V 直觉解释、Scaled Dot-Product 数值示例、多头注意力对比、常见误区、互动提问与 3 题形成性小测。学习者为本科生，要求语言清晰、层次分明。',
      'en-US': 'You are an AI curriculum designer. Create a 35-minute undergraduate lesson plan on Transformer attention covering concept warm-up, Q/K/V intuition, scaled dot-product numeric walkthrough, multi-head attention comparison, common misconceptions, guided questions, and a 3-question formative quiz.',
      'es-ES': 'Eres un disenador curricular de IA. Crea una clase de 35 minutos para universitarios sobre atencion en Transformers: introduccion conceptual, intuicion de Q/K/V, ejemplo numerico de producto punto escalado, comparacion de multi-head attention, errores comunes, preguntas guiadas y un mini quiz de 3 preguntas.',
    },
    videoPrompt: {
      'zh-CN': '生成一段 32 秒 16:9 教学动画：主题为 Transformer 注意力机制。画面包含 token 向量、Q/K/V 流向、注意力权重热力图、多头并行示意与简洁字幕，风格干净、科技感、节奏平稳。',
      'en-US': 'Generate a 32-second 16:9 educational animation on Transformer attention. Show token vectors, Q/K/V flow, attention heatmaps, multi-head parallelism, and concise captions. Keep a clean modern visual style and smooth pacing.',
      'es-ES': 'Genera una animacion educativa de 32 segundos en formato 16:9 sobre atencion en Transformers. Muestra vectores de tokens, flujo Q/K/V, mapas de calor de atencion, paralelismo multi-cabeza y subtitulos breves con un estilo moderno y limpio.',
    },
    defaults: {
      webSearch: true,
      includeVoice: true,
      includeVideoSearch: true,
      includeVideoGeneration: false,
    },
  },
  {
    id: 'diffusion-for-beginners',
    requirement: {
      'zh-CN': '为初学者创建一节双语扩散模型课程，带视觉类比。',
      'en-US': 'Create a bilingual lesson about diffusion models for beginners with visual analogies.',
      'es-ES': 'Crea una clase bilingue para principiantes sobre modelos de difusion con analogias visuales.',
    },
    classroomPrompt: {
      'zh-CN': '请生成一节双语（中文主讲 + 英文关键词）扩散模型入门课，覆盖正向加噪、反向去噪、条件生成与常见应用。每个概念都提供生活类比和 1 个可视化活动，最后附 3 条复习要点。',
      'en-US': 'Create a bilingual beginner lesson (Chinese narration + English keywords) on diffusion models, covering forward noise, reverse denoising, conditional generation, and practical applications. Include everyday analogies and one visual activity per concept, then summarize three review takeaways.',
      'es-ES': 'Crea una clase bilingue para principiantes (narracion en espanol + palabras clave en ingles) sobre modelos de difusion: ruido hacia adelante, denoising inverso, generacion condicionada y aplicaciones practicas. Incluye analogias cotidianas y una actividad visual por concepto, y cierra con 3 puntos de repaso.',
    },
    videoPrompt: {
      'zh-CN': '生成一段 32 秒教学视频，展示图像从清晰到噪声再逐步还原的过程，标注“Forward Process / Reverse Process”，配合粒子与网格动画，适合初学者理解。',
      'en-US': 'Generate a 32-second educational clip showing an image evolving from clear to noisy and then denoised back, labeled "Forward Process" and "Reverse Process" with particle and grid effects for beginner understanding.',
      'es-ES': 'Genera un clip educativo de 32 segundos mostrando una imagen desde nitida a ruidosa y luego de vuelta por denoising, con etiquetas "Forward Process" y "Reverse Process" y efectos de particulas y rejilla para principiantes.',
    },
    defaults: {
      webSearch: true,
      includeVoice: true,
      includeVideoSearch: true,
      includeVideoGeneration: true,
    },
  },
  {
    id: 'ai-safety-practice',
    requirement: {
      'zh-CN': '规划一节 AI 安全基础实战课，包含语音讨论和案例参考。',
      'en-US': 'Plan a practical classroom on AI safety basics with voice discussion and case references.',
      'es-ES': 'Planifica una clase practica de fundamentos de seguridad en IA con discusion por voz y casos de referencia.',
    },
    classroomPrompt: {
      'zh-CN': '请设计一节 AI 安全实战导向课程，包含风险识别、越权与数据泄露案例、提示词注入示例、防护清单与课堂辩论环节。输出分阶段教学安排，并给出可直接执行的课堂活动。',
      'en-US': 'Design a practical AI safety lesson with risk identification, misuse and data leakage cases, prompt-injection examples, mitigation checklists, and a structured debate segment. Output a phase-based teaching flow with executable class activities.',
      'es-ES': 'Disena una clase practica de seguridad en IA con identificacion de riesgos, casos de abuso y fuga de datos, ejemplos de prompt injection, checklist de mitigacion y un segmento de debate estructurado. Entrega un flujo por fases con actividades ejecutables.',
    },
    videoPrompt: {
      'zh-CN': '生成一段 30-32 秒安全教育短片：展示 AI 应用中的风险路径、告警提示与防护动作，画面专业简洁，强调“识别风险-设置边界-持续监控”三步法。',
      'en-US': 'Generate a 30-32 second safety explainer clip that visualizes AI risk paths, alerts, and mitigations, emphasizing a three-step loop: identify risks, enforce boundaries, and monitor continuously.',
      'es-ES': 'Genera un clip explicativo de 30-32 segundos que visualice rutas de riesgo en IA, alertas y mitigaciones, destacando un ciclo de tres pasos: identificar riesgos, imponer limites y monitorear continuamente.',
    },
    defaults: {
      webSearch: true,
      includeVoice: true,
      includeVideoSearch: true,
      includeVideoGeneration: false,
    },
  },
  {
    id: 'rl-decision-simulation',
    requirement: {
      'zh-CN': '设计一节强化学习决策模拟课，包含情境推演与策略反馈。',
      'en-US': 'Design a reinforcement learning decision simulation class with scenario gameplay and strategy feedback.',
      'es-ES': 'Disena una clase de simulacion de decisiones con aprendizaje por refuerzo, con escenarios y retroalimentacion estrategica.',
    },
    classroomPrompt: {
      'zh-CN': '请输出一节强化学习课堂，围绕状态、动作、奖励、策略更新展开。加入简化环境模拟（例如机器人路径选择）和分组对抗环节，最后对比不同策略的收益与稳定性。',
      'en-US': 'Create an RL class centered on state, action, reward, and policy updates. Include a simplified environment simulation (e.g., robot path selection), team-based strategy play, and a closing comparison of policy returns and stability.',
      'es-ES': 'Crea una clase de aprendizaje por refuerzo centrada en estado, accion, recompensa y actualizacion de politica. Incluye una simulacion de entorno simplificada (por ejemplo, eleccion de rutas de un robot), dinamicas por equipos y una comparacion final de retorno y estabilidad de estrategias.',
    },
    videoPrompt: {
      'zh-CN': '生成一段 32 秒 16:9 动画，展示智能体在网格环境中试错学习、奖励变化与策略收敛过程，使用路径高亮和回报曲线。',
      'en-US': 'Generate a 32-second 16:9 animation showing an agent learning in a grid world through trial-and-error, with reward shifts and policy convergence using path highlights and return curves.',
      'es-ES': 'Genera una animacion de 32 segundos en 16:9 mostrando a un agente aprendiendo por prueba y error en un entorno de rejilla, con cambios de recompensa y convergencia de politica usando rutas resaltadas y curvas de retorno.',
    },
    defaults: {
      webSearch: true,
      includeVoice: true,
      includeVideoSearch: true,
      includeVideoGeneration: true,
    },
  },
  {
    id: 'prompt-engineering-workshop',
    requirement: {
      'zh-CN': '创建一节 Prompt Engineering 工作坊，包含错误示例与改写练习。',
      'en-US': 'Create a prompt engineering workshop with failure examples and rewrite drills.',
      'es-ES': 'Crea un taller de Prompt Engineering con ejemplos de fallo y ejercicios de reescritura.',
    },
    classroomPrompt: {
      'zh-CN': '请设计一节 Prompt Engineering 工作坊课程，覆盖目标定义、上下文约束、输出格式控制与评估迭代。提供至少 3 个错误 prompt 诊断案例，并给出逐步改写任务。',
      'en-US': 'Design a prompt engineering workshop covering objective framing, context constraints, output formatting control, and evaluation loops. Include at least three failed prompt diagnosis cases and guided rewrite exercises.',
      'es-ES': 'Disena un taller de Prompt Engineering que cubra definicion de objetivos, restricciones de contexto, control del formato de salida y ciclos de evaluacion. Incluye al menos 3 casos de diagnostico de prompts fallidos y ejercicios guiados de reescritura.',
    },
    videoPrompt: {
      'zh-CN': '生成一段 30 秒教学片段，展示 prompt 从模糊到结构化的优化过程，包含前后对比卡片、关键词高亮与结果质量变化。',
      'en-US': 'Generate a 30-second teaching clip visualizing prompt refinement from vague to structured, with before/after cards, keyword highlights, and quality outcome shifts.',
      'es-ES': 'Genera un clip didactico de 30 segundos que muestre el refinamiento de prompts desde ambiguo a estructurado, con tarjetas antes/despues, palabras clave resaltadas y cambios de calidad.',
    },
    defaults: {
      webSearch: true,
      includeVoice: true,
      includeVideoSearch: true,
      includeVideoGeneration: false,
    },
  },
  {
    id: 'multimodal-agent-pipeline',
    requirement: {
      'zh-CN': '搭建一节多模态智能体协作课，串联文本、语音与视频任务。',
      'en-US': 'Build a multimodal agent collaboration class connecting text, voice, and video tasks.',
      'es-ES': 'Construye una clase de colaboracion multimodal de agentes conectando tareas de texto, voz y video.',
    },
    classroomPrompt: {
      'zh-CN': '请生成一节多模态智能体协作课程，重点讲解任务拆解、角色协同、工具调用与结果评估。课堂中需包含文本分析、语音互动与视频参考三种模态联动示例。',
      'en-US': 'Generate a multimodal agent collaboration lesson focused on task decomposition, role coordination, tool invocation, and outcome evaluation. Include integrated examples across text analysis, voice interaction, and video reference workflows.',
      'es-ES': 'Genera una clase de colaboracion multimodal de agentes centrada en descomposicion de tareas, coordinacion de roles, uso de herramientas y evaluacion de resultados. Incluye ejemplos integrados de analisis de texto, interaccion por voz y referencia de video.',
    },
    videoPrompt: {
      'zh-CN': '生成一段 32 秒教学动画，演示多智能体流水线：需求输入、角色分工、工具调用、结果汇总与质量复核，视觉风格简约科技。',
      'en-US': 'Generate a 32-second educational animation of a multi-agent pipeline: requirement intake, role assignment, tool calls, result aggregation, and quality review in a clean modern style.',
      'es-ES': 'Genera una animacion educativa de 32 segundos sobre un pipeline multiagente: entrada de requisitos, asignacion de roles, llamadas a herramientas, agregacion de resultados y control de calidad en un estilo moderno y limpio.',
    },
    defaults: {
      webSearch: true,
      includeVoice: true,
      includeVideoSearch: true,
      includeVideoGeneration: true,
    },
  },
];

const agentLocaleZh: Record<string, { name: string; persona: string }> = {
  'agent-teacher': { name: 'AI 教师', persona: '主讲并控节奏。' },
  'agent-assistant': { name: 'AI 助教', persona: '补例子并查理解。' },
  'agent-curious-student': { name: '好奇宝宝', persona: '代表学生追问。' },
  'agent-note-taker': { name: '笔记员', persona: '提炼重点并记要点。' },
  'agent-debater': { name: '思考者', persona: '质疑假设并追证据。' },
};

const agentLocaleEs: Record<string, { name: string; persona: string }> = {
  'agent-teacher': { name: 'Docente IA', persona: 'Lidera la clase y marca el ritmo.' },
  'agent-assistant': { name: 'Asistente IA', persona: 'Aporta ejemplos y valida comprension.' },
  'agent-curious-student': { name: 'Estudiante Curioso', persona: 'Mantiene viva la exploracion.' },
  'agent-note-taker': { name: 'Relator', persona: 'Resume ideas clave.' },
  'agent-debater': { name: 'Debatiente', persona: 'Cuestiona supuestos y pide evidencia.' },
};

const appleInspirationFrames = [
  {
    id: 'round1',
    titleZh: '课堂起点 · 明确目标',
    titleEn: 'Lesson Start · Lock the Goal',
    titleEs: 'Inicio de Clase · Fijar el Objetivo',
    captionZh: '先说清对象、时长与最终产出，再进入生成。',
    captionEn: 'Define audience, duration, and deliverable before generation starts.',
    captionEs: 'Define publico, duracion y entregable antes de iniciar la generacion.',
    image: '/images/ux-refactor/news-ai-signal.jpg',
  },
  {
    id: 'round2',
    titleZh: '资料对齐 · 拉齐上下文',
    titleEn: 'Source Pass · Align Context',
    titleEs: 'Fuentes · Alinear Contexto',
    captionZh: '网页、语音与资料来源只开必要项，减少噪声。',
    captionEn: 'Only enable the sources you need so the workflow stays focused.',
    captionEs: 'Activa solo las fuentes necesarias para mantener el flujo enfocado.',
    image: '/images/ux-refactor/news-team-collab.jpg',
  },
  {
    id: 'round3',
    titleZh: '互动节奏 · 提前设计',
    titleEn: 'Interaction Rhythm · Plan Ahead',
    titleEs: 'Ritmo de Interaccion · Planificar',
    captionZh: '把提问、停顿和检查点安排进课堂脚本。',
    captionEn: 'Build questions, pauses, and checkpoints directly into the lesson.',
    captionEs: 'Integra preguntas, pausas y checkpoints directamente en la clase.',
    image: '/images/ux-refactor/news-future-city.jpg',
  },
  {
    id: 'round4',
    titleZh: '多角色协作 · 进入推演',
    titleEn: 'Role Setup · Start Simulation',
    titleEs: 'Roles · Iniciar Simulacion',
    captionZh: '教师、助教与学生角色围绕同一目标协同推进。',
    captionEn: 'Teacher, assistant, and learner roles now work toward one shared goal.',
    captionEs: 'Docente, asistente y estudiante avanzan sobre un mismo objetivo.',
    image: '/images/ux-round4/candidate-1.jpg',
  },
  {
    id: 'round5',
    titleZh: '成品交付 · 直接进入课堂',
    titleEn: 'Output Ready · Move into Class',
    titleEs: 'Entrega Lista · Entrar al Aula',
    captionZh: '课堂、PPT 与视频链路在同一套交付节奏里收口。',
    captionEn: 'Classroom, deck, and video outputs converge into one delivery flow.',
    captionEs: 'Aula, deck y video convergen en un mismo flujo de entrega.',
    image: '/images/ux-round5/candidate-1.jpg',
  },
];

export default function HomePage() {
  const router = useRouter();
  const { isReady, language: uiLanguage } = useUiPreferences();
  const sourceInputRef = useRef<HTMLInputElement | null>(null);
  const requirementTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [draft, setDraft] = useState<CourseDraft>(initialDraft);
  const [isUploadingPpt, setIsUploadingPpt] = useState(false);
  const [recentClassrooms, setRecentClassrooms] = useState<Array<ReturnType<typeof loadRecentClassrooms>[number]>>([]);
  const [customAgents, setCustomAgents] = useState<GeneratedAgent[]>([]);
  const [customRoleInput, setCustomRoleInput] = useState('');

  const addCustomAgent = (name: string) => {
    const id = `custom-agent-${Date.now()}`;
    const newAgent: GeneratedAgent = { id, name, role: 'student', persona: `Custom role: ${name}`, accentColor: '#8b5cf6' };
    setCustomAgents(prev => [...prev, newAgent]);
    setDraft(current => ({
      ...current,
      agentConfig: {
        mode: current.agentConfig?.mode || 'preset',
        selectedIds: [...(current.agentConfig?.selectedIds || DEFAULT_SELECTED_AGENT_IDS), id],
        maxDiscussionRounds: current.agentConfig?.maxDiscussionRounds || 10,
      },
    }));
    setCustomRoleInput('');
  };

  const removeCustomAgent = (id: string) => {
    setCustomAgents(prev => prev.filter(a => a.id !== id));
    setDraft(current => ({
      ...current,
      agentConfig: {
        mode: current.agentConfig?.mode || 'preset',
        selectedIds: (current.agentConfig?.selectedIds || DEFAULT_SELECTED_AGENT_IDS).filter(sid => sid !== id),
        maxDiscussionRounds: current.agentConfig?.maxDiscussionRounds || 10,
      },
    }));
  };

  useEffect(() => {
    seedRecentClassrooms();
    const frame = window.requestAnimationFrame(() => {
      setRecentClassrooms(loadRecentClassrooms());
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    setDraft((current) => {
      if (current.language === uiLanguage) {
        return current;
      }

      const presetId = current.promptHints?.presetId;
      const preset = presetId ? requirementPresets.find((item) => item.id === presetId) : undefined;
      if (!preset) {
        return {
          ...current,
          language: uiLanguage,
        };
      }

      return {
        ...current,
        language: uiLanguage,
        requirement: preset.requirement[uiLanguage],
        promptHints: {
          presetId: preset.id,
          classroomPrompt: preset.classroomPrompt[uiLanguage],
          videoPrompt: preset.videoPrompt[uiLanguage],
        },
      };
    });
  }, [uiLanguage]);

  const canGenerate = useMemo(() => draft.requirement.trim().length > 10, [draft.requirement]);
  const hasRequirementContent = draft.requirement.trim().length > 0;
  const text = draft.language === 'zh-CN'
    ? {
        charUnit: '字',
        ready: '可开始生成',
        needObjective: '请先写一个明确目标',
        webSearch: '网页搜索',
        voice: '语音',
        videoSearch: '视频搜索',
        videoGeneration: '视频生成',
        attachSource: '附加资料（PDF/PPT）',
        strictUploadedPptHint: '已上传 PPT：直接复用，不再自动生成。',
        videoLab: '视频实验室',
        previewPptx: '预览 PPTX',
        enterClassroom: '进入课堂',
        hint: '先写需求，再开能力。',
        roleConfigTitle: '角色配置',
        presetMode: '预设',
        autoMode: '自动生成',
        maxRounds: '讨论轮数',
        roleTeacher: '教师',
        roleAssistant: '助教',
        roleStudent: '学生',
        quickGuideTitle: '如何使用此工作区',
        guide1: '在文本框中输入课程目标与学习者层级。',
        guide2: '按需开启功能：网页搜索、语音（可选）、视频生成。',
        guide3: '若要生成视频，请确认本机 minimum TTS、ffmpeg 与本地渲染环境可用。',
        guide4: '进入预览并等待全部步骤完成后，再进入课堂运行。',
        placeholder: '例如：为本科生设计一节 Transformer 注意力课，含讲解、例子、提问与语音答疑。',
        onboardingHint: '先写课堂需求',
        onboardingSkip: '知道了',
      }
    : draft.language === 'es-ES'
    ? {
        charUnit: 'caracteres',
        ready: 'Listo para generar',
        needObjective: 'Describe primero un objetivo claro',
        webSearch: 'Busqueda Web',
        voice: 'Voz',
        videoSearch: 'Busqueda de Video',
        videoGeneration: 'Generacion de Video',
        attachSource: 'Adjuntar Fuente (PDF/PPT)',
        strictUploadedPptHint: 'PPT subido: se reutiliza tal cual.',
        videoLab: 'Laboratorio de Video',
        previewPptx: 'Previsualizar PPTX',
        enterClassroom: 'Entrar al Aula',
        hint: 'Define el objetivo y activa solo lo necesario.',
        roleConfigTitle: 'Configuracion de roles',
        presetMode: 'Preset',
        autoMode: 'Auto',
        maxRounds: 'Rondas',
        roleTeacher: 'Docente',
        roleAssistant: 'Asistente',
        roleStudent: 'Estudiante',
        quickGuideTitle: 'Como usar este espacio',
        guide1: 'Escribe el objetivo de la clase y el nivel del estudiante en el cuadro de texto.',
        guide2: 'Activa funciones segun necesidad: busqueda web, voz (opcional) y generacion de video.',
        guide3: 'Si necesitas generar video, verifica que minimum TTS, ffmpeg y el entorno de render local esten disponibles.',
        guide4: 'Entra a la vista previa y espera a que todos los pasos terminen antes de abrir el aula.',
        placeholder: 'Ejemplo: disena una clase sobre atencion en Transformers para universitarios con ejemplos y voz.',
        onboardingHint: 'Empieza por el objetivo',
        onboardingSkip: 'Entendido',
      }
    : {
        charUnit: 'characters',
        ready: 'Ready to generate',
        needObjective: 'Write one clear learning goal first',
        webSearch: 'Web Search',
        voice: 'Voice',
        videoSearch: 'Video Search',
        videoGeneration: 'Video Generation',
        attachSource: 'Attach Source (PDF/PPT)',
        strictUploadedPptHint: 'Uploaded PPT will be reused as-is.',
        videoLab: 'Video Lab',
        previewPptx: 'Preview PPTX',
        enterClassroom: 'Enter Classroom',
        hint: 'Write the goal first, then enable only what you need.',
        roleConfigTitle: 'Role setup',
        presetMode: 'Preset',
        autoMode: 'Auto',
        maxRounds: 'Rounds',
        roleTeacher: 'Teacher',
        roleAssistant: 'Assistant',
        roleStudent: 'Student',
        quickGuideTitle: 'Quick guide',
        guide1: 'Write the lesson goal and learner level.',
        guide2: 'Enable only the features you need.',
        guide3: 'For video, make sure local TTS and ffmpeg are ready.',
        guide4: 'Preview first, then open the classroom.',
        placeholder: 'Example: design a Transformer attention lesson for undergraduates with examples and voice help.',
        onboardingHint: 'Start with the lesson goal',
        onboardingSkip: 'Got it',
      };
  const localizedPresets = requirementPresets.map((preset) => ({
    id: preset.id,
    label: preset.requirement[draft.language],
  }));
  const selectedPresetByRequirement = requirementPresets.find(
    (preset) => preset.requirement[draft.language] === draft.requirement,
  );
  const selectedPresetId = draft.promptHints?.presetId || selectedPresetByRequirement?.id || '';
  const selectedAgentIds = draft.agentConfig?.selectedIds || DEFAULT_SELECTED_AGENT_IDS;

  const selectedAgents = selectedAgentIds
    .map((id) => AGENT_PROFILE_LIBRARY.find((agent) => agent.id === id))
    .filter((agent): agent is typeof AGENT_PROFILE_LIBRARY[number] => Boolean(agent));
  const featuredFrame = appleInspirationFrames[0];
  const timelineFrames = appleInspirationFrames.slice(1);
  const capabilitySignals = [
    { key: 'web', label: text.webSearch, active: draft.webSearch },
    { key: 'voice', label: text.voice, active: draft.includeVoice },
    { key: 'video-search', label: text.videoSearch, active: draft.includeVideoSearch },
    { key: 'video-generation', label: text.videoGeneration, active: draft.includeVideoGeneration },
  ];
  const activeCapabilityCount = capabilitySignals.filter((signal) => signal.active).length;

  const localizeAgent = (agent: typeof AGENT_PROFILE_LIBRARY[number]) => {
    if (draft.language === 'zh-CN') {
      return agentLocaleZh[agent.id] || { name: agent.name, persona: agent.persona };
    }
    if (draft.language === 'es-ES') {
      return agentLocaleEs[agent.id] || { name: agent.name, persona: agent.persona };
    }
    return { name: agent.name, persona: agent.persona };
  };

  const applyPreset = (presetId: string) => {
    setDraft((current) => {
      const preset = requirementPresets.find((item) => item.id === presetId);

      if (!preset) {
        return {
          ...current,
          promptHints: undefined,
        };
      }

      return {
        ...current,
        requirement: preset.requirement[current.language],
        webSearch: preset.defaults.webSearch,
        includeVoice: preset.defaults.includeVoice,
        includeVideoSearch: preset.defaults.includeVideoSearch,
        includeVideoGeneration: preset.defaults.includeVideoGeneration,
        promptHints: {
          presetId: preset.id,
          classroomPrompt: preset.classroomPrompt[current.language],
          videoPrompt: preset.videoPrompt[current.language],
        },
      };
    });
  };

  const attachedSourceName = draft.uploadedPpt?.sourceName || draft.pdfName;

  const handleAttachSourceClick = () => {
    if (draft.pdfName || draft.uploadedPpt) {
      setDraft((current) => ({
        ...current,
        pdfName: undefined,
        pdfSizeBytes: undefined,
        uploadedPpt: undefined,
      }));
      if (sourceInputRef.current) {
        sourceInputRef.current.value = '';
      }
      return;
    }

    sourceInputRef.current?.click();
  };

  const handleSourceSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const isPdfByType = file.type === 'application/pdf';
    const isPdfByName = /\.pdf$/i.test(file.name);
    const isPptByType = [
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    ].includes(file.type);
    const isPptByName = /\.(ppt|pptx)$/i.test(file.name);

    if (isPdfByType || isPdfByName) {
      setDraft((current) => ({
        ...current,
        pdfName: file.name,
        pdfSizeBytes: file.size,
        uploadedPpt: undefined,
      }));
      return;
    }

    if (isPptByType || isPptByName) {
      try {
        setIsUploadingPpt(true);
        const formData = new FormData();
        formData.append('file', file);

        const uploadResponse = await fetch('/api/video-generation/ppt/upload', {
          method: 'POST',
          body: formData,
        });

        const uploadPayload = (await uploadResponse.json().catch(() => ({}))) as {
          deckId?: string;
          outputUrl?: string;
          sourceName?: string;
          error?: string;
        };

        if (!uploadResponse.ok || !uploadPayload.outputUrl || !uploadPayload.deckId) {
          throw new Error(
            uploadPayload.error
              || (draft.language === 'zh-CN'
                ? 'PPT 上传失败。'
                : draft.language === 'es-ES'
                ? 'La carga de PPT fallo.'
                : 'PPT upload failed.'),
          );
        }

        const sourceUrl = uploadPayload.outputUrl;
        const sourceDeckId = uploadPayload.deckId;

        setDraft((current) => ({
          ...current,
          pdfName: undefined,
          pdfSizeBytes: undefined,
          uploadedPpt: {
            sourceUrl,
            sourceName: uploadPayload.sourceName || file.name,
            sourceDeckId,
          },
        }));
      } catch (uploadError) {
        window.alert(
          uploadError instanceof Error
            ? uploadError.message
            : (draft.language === 'zh-CN'
              ? 'PPT 上传失败。'
              : draft.language === 'es-ES'
              ? 'La carga de PPT fallo.'
              : 'PPT upload failed.'),
        );
      } finally {
        setIsUploadingPpt(false);
      }

      return;
    }

    window.alert(
      draft.language === 'zh-CN'
        ? '请选择 PDF/PPT/PPTX 文件。'
        : draft.language === 'es-ES'
        ? 'Selecciona un archivo PDF/PPT/PPTX.'
        : 'Please select a PDF/PPT/PPTX file.',
    );
    event.target.value = '';
  };

  const createSessionFromDraft = () => {
    if (!canGenerate) return;

    const matchedPreset = requirementPresets.find(
      (preset) => preset.requirement[draft.language] === draft.requirement,
    );
    const normalizedDraft = draft.promptHints || !matchedPreset
      ? draft
      : {
          ...draft,
          promptHints: {
            presetId: matchedPreset.id,
            classroomPrompt: matchedPreset.classroomPrompt[draft.language],
            videoPrompt: matchedPreset.videoPrompt[draft.language],
          },
        };

    const classroomId = `classroom-${Math.random().toString(36).slice(2, 10)}`;
    const title = deriveClassroomTitle(normalizedDraft);

    const nextSession = {
      id: createSessionId(),
      draft: normalizedDraft,
      classroomId,
      classroomTitle: title,
      providerSettings: stripProviderSecrets(loadProviderSettings()),
      pptDeck: undefined,
      pptPreview: null,
    };

    saveGenerationSession(nextSession);

    return nextSession;
  };

  const handleStart = () => {
    const nextSession = createSessionFromDraft();
    if (!nextSession) return;

    router.push('/pptx-preview?autostart=1&next=/generation-preview');
  };

  const handlePreviewPptx = () => {
    const nextSession = createSessionFromDraft();
    if (!nextSession) return;

    router.push('/pptx-preview');
  };

  if (!isReady) {
    return <main className="app-shell app-shell--home" />;
  }

  return (
    <main className="app-shell app-shell--home">
      <style>{`
        body.mymaic-redesign-body .app-shell {
          border: 1px solid var(--editorial-rule);
          border-radius: 24px;
          background: linear-gradient(180deg, var(--editorial-surface), var(--editorial-surface-strong));
          box-shadow: var(--editorial-shadow);
          overflow: clip;
        }

        .app-shell .composer-card {
          background: transparent;
          border: none;
          border-radius: 0;
          box-shadow: none;
          padding: 0;
        }

        .brand-agent-row {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .brand-agent-row__label {
          font-size: 13px;
          font-weight: 700;
          color: var(--text);
        }

        .brand-agent-row__grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 8px;
        }

        .brand-agent-chip {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          justify-content: center;
          gap: 2px;
          padding: 10px 14px;
          border-radius: 12px;
          border: 1.5px solid var(--line);
          cursor: pointer;
          font-size: 13px;
          line-height: 1.3;
          min-height: 48px;
          transition: background 0.15s, border-color 0.15s;
        }

        .brand-agent-chip:hover {
          border-color: var(--line-strong);
        }

        .brand-agent-chip--active {
          border-color: var(--chip-color, var(--brand));
          background: color-mix(in srgb, var(--chip-color, var(--brand)) 8%, transparent 92%);
        }

        .brand-agent-chip input[type="checkbox"] {
          display: none;
        }

        .brand-agent-chip__name {
          font-weight: 700;
          font-size: 13px;
          color: var(--text);
        }

        .brand-agent-chip__role {
          color: var(--text-tertiary);
          font-size: 11px;
        }

        .brand-agent-chip--custom {
          position: relative;
        }

        .brand-agent-chip__remove {
          position: absolute;
          top: -6px;
          right: -6px;
          width: 18px;
          height: 18px;
          border-radius: 50%;
          border: 1px solid var(--line-strong);
          background: var(--surface);
          color: var(--text-secondary);
          font-size: 10px;
          line-height: 16px;
          text-align: center;
          cursor: pointer;
          padding: 0;
        }

        .brand-agent-chip__remove:hover {
          background: var(--surface-tint);
          color: var(--text);
        }

        .brand-agent-chip--custom-input {
          display: flex;
          flex-direction: row;
          align-items: center;
          justify-content: center;
          gap: 0;
          cursor: default;
          padding: 10px 8px;
        }

        .brand-agent-chip__input {
          flex: 1;
          min-width: 0;
          border: none;
          background: transparent;
          outline: none;
          font-size: 13px;
          font-weight: 600;
          color: var(--text);
          text-align: center;
          padding: 0;
        }

        .brand-agent-chip__input::placeholder {
          color: var(--text-tertiary);
          font-size: 12px;
        }

        .brand-agent-row__rounds {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 13px;
          font-weight: 600;
          color: var(--text-secondary);
        }

        .brand-agent-row__rounds input {
          width: 44px;
          height: 28px;
          padding: 0 4px;
          border-radius: 8px;
          border: 1px solid var(--line);
          background: var(--surface);
          text-align: center;
          font-size: 13px;
          font-weight: 600;
          color: var(--text);
        }

        @media (max-width: 640px) {
          .brand-agent-row__grid {
            grid-template-columns: 1fr;
            gap: 6px;
          }

          .brand-agent-chip {
            min-height: 40px;
            padding: 8px 12px;
          }
        }
      `}</style>

      <motion.section
        initial={{ opacity: 1 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.45 }}
        className="hero apple-hero-layout apple-hero-layout--focus-requirement"
      >
        <motion.div
          key="brand-panel"
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.28, ease: 'easeOut' }}
          className={`hero-panel hero-panel--brand${hasRequirementContent ? '' : ' hero-panel--muted'}`}
        >
              <div
                className="hero-showcase"
                aria-label={draft.language === 'zh-CN' ? '课堂生成工作流参考' : draft.language === 'es-ES' ? 'Referencia del flujo de generacion de clases' : 'Classroom workflow references'}
              >
                <figure className="hero-showcase__featured">
                  <Image
                    src={featuredFrame.image}
                    alt={
                      draft.language === 'zh-CN'
                        ? featuredFrame.titleZh
                        : draft.language === 'es-ES'
                        ? featuredFrame.titleEs
                        : featuredFrame.titleEn
                    }
                    fill
                    sizes="(max-width: 900px) 100vw, (max-width: 1200px) 70vw, 32vw"
                    priority
                  />
                  <figcaption>
                    <strong>
                      {draft.language === 'zh-CN'
                        ? featuredFrame.titleZh
                        : draft.language === 'es-ES'
                        ? featuredFrame.titleEs
                        : featuredFrame.titleEn}
                    </strong>
                    <span>
                      {draft.language === 'zh-CN'
                        ? featuredFrame.captionZh
                        : draft.language === 'es-ES'
                        ? featuredFrame.captionEs
                        : featuredFrame.captionEn}
                    </span>
                  </figcaption>
                </figure>
                <div className="hero-showcase__timeline" role="list">
                  {timelineFrames.map((frame) => (
                    <article key={frame.id} className="hero-showcase__timeline-item" role="listitem">
                      <div className="hero-showcase__thumb">
                        <Image
                          src={frame.image}
                          alt={
                            draft.language === 'zh-CN'
                              ? frame.titleZh
                              : draft.language === 'es-ES'
                              ? frame.titleEs
                              : frame.titleEn
                          }
                          fill
                          sizes="(max-width: 1200px) 48vw, 12vw"
                        />
                      </div>
                      <div className="hero-showcase__meta">
                        {/* Only show compact title — no caption to save vertical space */}
                        <p className="hero-showcase__meta-title">
                          {draft.language === 'zh-CN'
                            ? frame.titleZh
                            : draft.language === 'es-ES'
                            ? frame.titleEs
                            : frame.titleEn}
                        </p>
                      </div>
                    </article>
                  ))}
                </div>
              </div>

              {/* Compact role config inside brand panel */}
              <div className="brand-agent-row">
                <span className="brand-agent-row__label">
                  {draft.language === 'zh-CN' ? '角色：' : draft.language === 'es-ES' ? 'Roles:' : 'Roles:'}
                </span>
                <div className="brand-agent-row__grid">
                  {AGENT_PROFILE_LIBRARY.map((agent) => {
                    const checked = selectedAgentIds.includes(agent.id);
                    const localizedAgent = localizeAgent(agent);
                    return (
                      <label
                        key={agent.id}
                        className={`brand-agent-chip${checked ? ' brand-agent-chip--active' : ''}`}
                        style={{ '--chip-color': agent.accentColor } as React.CSSProperties}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setDraft((current) => {
                              const existing = current.agentConfig?.selectedIds || DEFAULT_SELECTED_AGENT_IDS;
                              if (checked && existing.length <= 1) return current;
                              const next = checked ? existing.filter((id) => id !== agent.id) : [...existing, agent.id];
                              return {
                                ...current,
                                agentConfig: {
                                  mode: current.agentConfig?.mode || 'preset',
                                  selectedIds: next,
                                  maxDiscussionRounds: current.agentConfig?.maxDiscussionRounds || 10,
                                },
                              };
                            })
                          }
                        />
                        <span className="brand-agent-chip__name">{localizedAgent.name}</span>
                        <span className="brand-agent-chip__role">
                          {agent.role === 'teacher' ? text.roleTeacher : agent.role === 'assistant' ? text.roleAssistant : text.roleStudent}
                        </span>
                      </label>
                    );
                  })}
                  {customAgents.map((agent) => (
                    <div key={agent.id} className="brand-agent-chip brand-agent-chip--active brand-agent-chip--custom" style={{ '--chip-color': agent.accentColor } as React.CSSProperties}>
                      <span className="brand-agent-chip__name">{agent.name}</span>
                      <span className="brand-agent-chip__role">{text.roleStudent}</span>
                      <button type="button" className="brand-agent-chip__remove" onClick={() => removeCustomAgent(agent.id)} aria-label="移除自定义角色">×</button>
                    </div>
                  ))}
                  <div className="brand-agent-chip brand-agent-chip--custom-input">
                    <input
                      type="text"
                      className="brand-agent-chip__input"
                      placeholder={draft.language === 'zh-CN' ? '自定义角色' : draft.language === 'es-ES' ? 'Rol personalizado' : 'Custom role'}
                      value={customRoleInput}
                      onChange={(e) => setCustomRoleInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && customRoleInput.trim()) {
                          addCustomAgent(customRoleInput.trim());
                        }
                      }}
                      onBlur={() => {
                        if (customRoleInput.trim()) {
                          addCustomAgent(customRoleInput.trim());
                        }
                      }}
                    />
                  </div>
                </div>
                <div className="brand-agent-row__rounds">
                  <span>{text.maxRounds}</span>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={draft.agentConfig?.maxDiscussionRounds || 10}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        agentConfig: {
                          mode: current.agentConfig?.mode || 'preset',
                          selectedIds: current.agentConfig?.selectedIds || DEFAULT_SELECTED_AGENT_IDS,
                          maxDiscussionRounds: Math.max(1, Math.min(20, Number(event.target.value) || 10)),
                        },
                      }))
                    }
                  />
                </div>
              </div>

              {/* Compact video replay list at bottom of left panel */}
              <RecentClassrooms classrooms={recentClassrooms} language={draft.language} />
        </motion.div>

        <div className={`hero-panel hero-panel--composer${hasRequirementContent ? '' : ' hero-panel--composer--focus-requirement'}`}>
          <div className={`composer-card${hasRequirementContent ? '' : ' composer-card--focus-requirement'}`} id="requirement-composer-target">
            <div
              className="panel-section"
              style={{
                flex: hasRequirementContent ? 1 : undefined,
                minHeight: 0,
                overflowY: hasRequirementContent ? 'auto' : undefined,
              }}
            >
              <p className="panel-section__label">
                {draft.language === 'zh-CN' ? '课堂需求' : draft.language === 'es-ES' ? 'Requisito del Curso' : 'Course Requirement'}
              </p>
              <select
                className="preset-select"
                value={selectedPresetId}
                onChange={(event) => applyPreset(event.target.value)}
              >
                <option value="">{draft.language === 'zh-CN' ? '请选择预设...' : draft.language === 'es-ES' ? 'Selecciona un preset...' : 'Select a preset...'}</option>
                {localizedPresets.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.label}
                  </option>
                ))}
              </select>

              <textarea
                id="requirement-composer-input"
                data-guide-focus="requirement-composer-input"
                ref={requirementTextareaRef}
                className="composer-textarea"
                rows={3}
                value={draft.requirement}
                aria-label={draft.language === 'zh-CN' ? '课程需求' : draft.language === 'es-ES' ? 'Requisito del curso' : 'Course requirement'}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    requirement: event.target.value,
                    promptHints: undefined,
                  }))
                }
                placeholder={text.placeholder}
              />

              <div className={`composer-reveal-stack${hasRequirementContent ? '' : ' composer-reveal-stack--muted'}`}>
                {!hasRequirementContent ? (
                  <p className="composer-empty-note">
                    {draft.language === 'zh-CN'
                      ? '写下目标或范围后，这里会切到生成视图。'
                      : draft.language === 'es-ES'
                        ? 'Al escribir el objetivo o el alcance, aqui aparecera la vista de generacion.'
                        : 'Once you add the goal or scope, this area switches to the generation view.'}
                  </p>
                ) : null}
                <div className="composer-meta">
                  <span>{draft.requirement.trim().length} {text.charUnit}</span>
                  <span>{canGenerate ? text.ready : text.needObjective}</span>
                </div>

                <div className="composer-status-grid" aria-label={draft.language === 'zh-CN' ? '能力状态' : draft.language === 'es-ES' ? 'Estado de capacidades' : 'Capability status'}>
                  {capabilitySignals.map((signal) => (
                    <div
                      key={signal.key}
                      className={signal.active ? 'composer-status-chip composer-status-chip--active' : 'composer-status-chip'}
                    >
                      <span>{signal.label}</span>
                      <strong>
                        {signal.active
                          ? (draft.language === 'zh-CN' ? '已启用' : draft.language === 'es-ES' ? 'Activo' : 'Active')
                          : (draft.language === 'zh-CN' ? '关闭' : draft.language === 'es-ES' ? 'Desactivado' : 'Off')}
                      </strong>
                    </div>
                  ))}
                </div>

                {/* ThemedHeroSection carousel removed — reduces middle panel height */}
              </div>
            </div>

            <div className={`composer-reveal-stack${hasRequirementContent ? '' : ' composer-reveal-stack--muted'}`}>
              <div className="panel-divider" />

              {/* Zone 2: Capabilities */}
              <div className="panel-section">
                <p className="panel-section__label">
                  {draft.language === 'zh-CN' ? '能力开关' : draft.language === 'es-ES' ? 'Capacidades' : 'Capabilities'}
                </p>
                <div className="composer-toolbar">
                  <button
                    type="button"
                    className={draft.webSearch ? 'feature-pill feature-pill--active' : 'feature-pill'}
                    aria-pressed={draft.webSearch}
                    onClick={() => setDraft((current) => ({ ...current, webSearch: !current.webSearch }))}
                  >
                    {text.webSearch}
                  </button>
                  <button
                    type="button"
                    className={draft.includeVoice ? 'feature-pill feature-pill--active' : 'feature-pill'}
                    aria-pressed={draft.includeVoice}
                    onClick={() => setDraft((current) => ({ ...current, includeVoice: !current.includeVoice }))}
                  >
                    {text.voice}
                  </button>
                  <button
                    type="button"
                    className={draft.includeVideoSearch ? 'feature-pill feature-pill--active' : 'feature-pill'}
                    aria-pressed={draft.includeVideoSearch}
                    onClick={() =>
                      setDraft((current) => ({ ...current, includeVideoSearch: !current.includeVideoSearch }))
                    }
                  >
                    {text.videoSearch}
                  </button>
                  <button
                    type="button"
                    className={draft.includeVideoGeneration ? 'feature-pill feature-pill--active' : 'feature-pill'}
                    aria-pressed={draft.includeVideoGeneration}
                    onClick={() =>
                      setDraft((current) => ({ ...current, includeVideoGeneration: !current.includeVideoGeneration }))
                    }
                  >
                    {text.videoGeneration}
                  </button>
                  <button
                    type="button"
                    className={attachedSourceName ? 'feature-pill feature-pill--active' : 'feature-pill'}
                    aria-pressed={Boolean(attachedSourceName)}
                    onClick={handleAttachSourceClick}
                    disabled={isUploadingPpt}
                  >
                    {isUploadingPpt
                      ? (draft.language === 'zh-CN' ? '正在上传 PPT...' : draft.language === 'es-ES' ? 'Subiendo PPT...' : 'Uploading PPT...')
                      : (attachedSourceName || text.attachSource)}
                  </button>
                  <input
                    ref={sourceInputRef}
                    type="file"
                    accept="application/pdf,.pdf,application/vnd.ms-powerpoint,.ppt,application/vnd.openxmlformats-officedocument.presentationml.presentation,.pptx"
                    onChange={handleSourceSelected}
                    style={{ display: 'none' }}
                  />
                </div>
                {draft.uploadedPpt?.sourceUrl ? (
                  <p className="composer-hint" style={{ marginTop: 8 }}>
                    {text.strictUploadedPptHint}
                  </p>
                ) : null}
              </div>

              <div className="panel-divider" />

              {/* Zone 3: Actions */}
              <div className="composer-actions">
                <p className="composer-hint">{text.hint}</p>
                <div className="composer-actions__buttons">
                  <button
                    type="button"
                    className="roundtable-button"
                    onClick={() => router.push(`/video-lab?lang=${encodeURIComponent(draft.language)}`)}
                  >
                    {text.videoLab}
                  </button>
                  <button type="button" className="roundtable-button" data-guide-focus="home-preview-launch" disabled={!canGenerate} onClick={handlePreviewPptx}>
                    {text.previewPptx}
                  </button>
                  <button type="button" className="primary-action" data-guide-focus="home-generate-launch" disabled={!canGenerate} onClick={handleStart}>
                    {text.enterClassroom}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

      </motion.section>

      <OnboardingRequirementHighlight
        targetId="requirement-composer-target"
        localeText={{
          hint: text.onboardingHint,
          skip: text.onboardingSkip,
        }}
      />
    </main>
  );
}
