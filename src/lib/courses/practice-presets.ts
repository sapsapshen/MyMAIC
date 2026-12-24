/**
 * Practice-page presets derived from the open course catalogue.
 *
 * The practice composer ships a hand-written preset list. This module turns the
 * same verified catalogue that powers `/api/courses/open-source` into presets,
 * so every open course is pickable from the「课堂需求」dropdown without
 * duplicating course metadata in the page.
 *
 * Attribution rule (same as the catalogue and the curriculum adapter): the
 * generated prompt always names the source repository and its SPDX license, and
 * forbids copying upstream paragraphs verbatim. Only metadata, topic titles and
 * concept keywords are used here — never upstream chapter text.
 *
 * Localisation: the catalogue keeps ASCII English titles so the API stays
 * locale-neutral. The practice page is fully trilingual, so course names and the
 * 34 topic titles are translated here. Course-name zh/es mirror the SILS
 * catalogue (SILS `assets/external-courses-data.js`) minus its lesson
 * count, so the two sites never show a different name for the same course.
 */

import { OPEN_COURSES, type CourseTopic, type OpenCourse } from './catalog.ts';

export type PracticeLocale = 'zh-CN' | 'en-US' | 'es-ES';

export interface CoursePresetDefaults {
  webSearch: boolean;
  includeVoice: boolean;
  includeVideoSearch: boolean;
  includeVideoGeneration: boolean;
}

export interface CoursePracticePreset {
  /** Prefixed so a course preset can never collide with a curated preset id. */
  id: string;
  group: 'open-course';
  courseId: string;
  /** Matching chapter numbers in the companion SILS open book. */
  silsChapters: number[];
  /** Short dropdown label; the requirement sentence is too long for a menu. */
  label: Record<PracticeLocale, string>;
  requirement: Record<PracticeLocale, string>;
  classroomPrompt: Record<PracticeLocale, string>;
  videoPrompt: Record<PracticeLocale, string>;
  defaults: CoursePresetDefaults;
  attribution: { repo: string; url: string; license: string };
}

export const COURSE_PRESET_ID_PREFIX = 'oc:';

const LOCALES: readonly PracticeLocale[] = ['zh-CN', 'en-US', 'es-ES'];

/**
 * Trilingual course names. English comes from the catalogue (`course.name`) and
 * is asserted in tests, so only zh/es live here.
 */
export const OPEN_COURSE_LABELS: Record<string, Record<'zh-CN' | 'es-ES', string>> = {
  'ms-genai-beginners': { 'zh-CN': '生成式 AI 入门', 'es-ES': 'Introducción a la IA generativa' },
  'ms-agents-beginners': { 'zh-CN': 'AI Agent 入门', 'es-ES': 'Agentes de IA para principiantes' },
  'hf-agents-course': { 'zh-CN': 'Hugging Face Agents 课程', 'es-ES': 'Curso de agentes de Hugging Face' },
  'ms-mcp-beginners': { 'zh-CN': 'MCP 入门', 'es-ES': 'MCP para principiantes' },
  'datawhale-self-llm': { 'zh-CN': '开源大模型食用指南', 'es-ES': 'Guía de modelos abiertos self-llm' },
  'mlabonne-llm-course': { 'zh-CN': 'LLM 全栈课程', 'es-ES': 'Curso de LLM' },
  'dair-prompt-guide': { 'zh-CN': 'Prompt 工程指南', 'es-ES': 'Guía de ingeniería de prompts' },
  'datawhale-hello-agents': { 'zh-CN': '从零开始构建智能体', 'es-ES': 'Hello-Agents: construye agentes desde cero' },
};

/**
 * Trilingual topic titles, keyed `courseId:topicKey`. English stays in the
 * catalogue; a missing entry here is a test failure, which is what keeps a newly
 * added topic from silently showing up in English inside a Chinese requirement.
 */
export const OPEN_COURSE_TOPIC_TITLES: Record<string, Record<'zh-CN' | 'es-ES', string>> = {
  'ms-genai-beginners:genai-model-selection': { 'zh-CN': '比较与选择 LLM', 'es-ES': 'Comparar y elegir un LLM' },
  'ms-genai-beginners:genai-prompt-fundamentals': { 'zh-CN': '面向教学的提示词基础', 'es-ES': 'Fundamentos de prompts para la enseñanza' },
  'ms-genai-beginners:genai-rag-app': { 'zh-CN': '构建检索增强的助手', 'es-ES': 'Construir un asistente con base de recuperación' },
  'ms-genai-beginners:genai-responsible-use': { 'zh-CN': '负责任地使用生成式 AI', 'es-ES': 'Uso responsable de la IA generativa' },

  'ms-agents-beginners:agent-loop': { 'zh-CN': '智能体循环', 'es-ES': 'El bucle del agente' },
  'ms-agents-beginners:agent-tool-use': { 'zh-CN': '工具调用与函数调用', 'es-ES': 'Uso de herramientas y llamada a funciones' },
  'ms-agents-beginners:agent-memory': { 'zh-CN': '工作记忆与上下文', 'es-ES': 'Memoria de trabajo y contexto' },
  'ms-agents-beginners:agent-multi-role': { 'zh-CN': '多智能体的课堂角色', 'es-ES': 'Roles de aula con múltiples agentes' },
  'ms-agents-beginners:agent-evaluation': { 'zh-CN': '评估智能体工作流', 'es-ES': 'Evaluar un flujo de agentes' },

  'hf-agents-course:hf-agent-loop': { 'zh-CN': '开源模型上的智能体循环', 'es-ES': 'Bucle de agente con modelos abiertos' },
  'hf-agents-course:hf-tool-calling': { 'zh-CN': '工具调用实战', 'es-ES': 'Llamada a herramientas en la práctica' },
  'hf-agents-course:hf-agentic-rag': { 'zh-CN': '智能体式 RAG', 'es-ES': 'RAG agéntico' },
  'hf-agents-course:hf-agent-eval': { 'zh-CN': '智能体评测框架', 'es-ES': 'Arnés de evaluación para agentes' },

  'ms-mcp-beginners:mcp-fundamentals': { 'zh-CN': 'MCP 基础', 'es-ES': 'Fundamentos de MCP' },
  'ms-mcp-beginners:mcp-server': { 'zh-CN': '构建 MCP 服务端', 'es-ES': 'Construir un servidor MCP' },
  'ms-mcp-beginners:mcp-client': { 'zh-CN': '构建 MCP 客户端', 'es-ES': 'Construir un cliente MCP' },
  'ms-mcp-beginners:mcp-agent-integration': { 'zh-CN': '通过 MCP 连接智能体', 'es-ES': 'Conectar un agente mediante MCP' },

  'datawhale-self-llm:llm-runtime-setup': { 'zh-CN': '准备开源模型运行环境', 'es-ES': 'Preparar un entorno para modelos abiertos' },
  'datawhale-self-llm:lora-finetune': { 'zh-CN': '运行一次 LoRA 微调', 'es-ES': 'Ejecutar un ajuste fino LoRA' },
  'datawhale-self-llm:model-quantization': { 'zh-CN': '面向受限硬件的量化', 'es-ES': 'Cuantización para hardware limitado' },
  'datawhale-self-llm:open-model-deploy': { 'zh-CN': '部署微调后的模型', 'es-ES': 'Desplegar el modelo adaptado' },

  'mlabonne-llm-course:transformer-foundations': { 'zh-CN': 'Transformer 基础', 'es-ES': 'Fundamentos de Transformer' },
  'mlabonne-llm-course:llm-evaluation': { 'zh-CN': '用基准评测 LLM', 'es-ES': 'Evaluar LLM con un benchmark' },
  'mlabonne-llm-course:llm-rag-pipeline': { 'zh-CN': '搭建 RAG 流水线', 'es-ES': 'Montar un pipeline RAG' },
  'mlabonne-llm-course:llm-quantize-deploy': { 'zh-CN': '量化与部署', 'es-ES': 'Cuantizar y desplegar' },

  'dair-prompt-guide:prompt-patterns': { 'zh-CN': '提示词模式目录', 'es-ES': 'Catálogo de patrones de prompts' },
  'dair-prompt-guide:few-shot-cot': { 'zh-CN': '少样本与思维链', 'es-ES': 'Few-shot y cadena de pensamiento' },
  'dair-prompt-guide:context-engineering': { 'zh-CN': '上下文工程', 'es-ES': 'Ingeniería de contexto' },
  'dair-prompt-guide:prompt-evaluation': { 'zh-CN': '评估提示词改动', 'es-ES': 'Evaluar cambios en los prompts' },

  'datawhale-hello-agents:agent-patterns': { 'zh-CN': '经典智能体范式', 'es-ES': 'Patrones clásicos de agentes' },
  'datawhale-hello-agents:agent-planning': { 'zh-CN': '为一节课做规划', 'es-ES': 'Planificar una sesión de clase' },
  'datawhale-hello-agents:agent-memory-system': { 'zh-CN': '智能体记忆系统', 'es-ES': 'Sistemas de memoria del agente' },
  'datawhale-hello-agents:hello-multi-agent': { 'zh-CN': '多智能体协作', 'es-ES': 'Colaboración multiagente' },
  'datawhale-hello-agents:hello-mcp': { 'zh-CN': '智能体项目中的 MCP', 'es-ES': 'MCP en proyectos de agentes' },
};

function joinInline(items: readonly string[], locale: PracticeLocale): string {
  return items.join(locale === 'zh-CN' ? '、' : ', ');
}

function courseLabel(course: OpenCourse, locale: PracticeLocale): string {
  if (locale === 'en-US') return course.name;
  return OPEN_COURSE_LABELS[course.id]?.[locale] ?? course.name;
}

function topicLabel(courseId: string, topic: CourseTopic, locale: PracticeLocale): string {
  if (locale === 'en-US') return topic.title;
  return OPEN_COURSE_TOPIC_TITLES[`${courseId}:${topic.key}`]?.[locale] ?? topic.title;
}

/** `1. Title (core concepts: a / b); 2. ...` — language-neutral skeleton. */
function buildOutline(course: OpenCourse, locale: PracticeLocale): string {
  const separator = locale === 'zh-CN' ? '；' : '; ';
  return course.topics
    .map((topic, index) => {
      const head = `${index + 1}. ${topicLabel(course.id, topic, locale)}`;
      const concepts = topic.concepts.join(' / ');
      if (locale === 'zh-CN') return `${head}（核心概念：${concepts}）`;
      if (locale === 'es-ES') return `${head} (conceptos clave: ${concepts})`;
      return `${head} (core concepts: ${concepts})`;
    })
    .join(separator);
}

function buildRequirement(course: OpenCourse, locale: PracticeLocale): string {
  const titles = joinInline(
    course.topics.slice(0, 3).map((topic) => topicLabel(course.id, topic, locale)),
    locale,
  );
  const count = course.topics.length;
  const name = courseLabel(course, locale);
  if (locale === 'zh-CN') {
    return `基于开源课程《${name}》（${course.repo}，${course.license}）设计一节课堂，按顺序覆盖 ${count} 个主题，从${titles}开始。`;
  }
  if (locale === 'es-ES') {
    return `Disena una clase a partir del curso abierto "${name}" (${course.repo}, ${course.license}) cubriendo ${count} temas en orden, empezando por ${titles}.`;
  }
  return `Design a classroom from the open course "${name}" (${course.repo}, ${course.license}) covering ${count} topics in order, starting with ${titles}.`;
}

function buildClassroomPrompt(course: OpenCourse, locale: PracticeLocale): string {
  const outline = buildOutline(course, locale);
  const name = courseLabel(course, locale);
  if (locale === 'zh-CN') {
    return `你是一名课程设计师。请基于开源课程《${name}》（仓库 ${course.repo}，许可证 ${course.license}）设计一节 40 分钟课堂，按顺序覆盖以下主题：${outline}。每个主题必须给出概念讲解、一个课堂活动、一个检查点问题。结尾输出 3 条复习要点与 1 个迁移任务。引用上游概念时须注明来源仓库与许可证，不得整段复制原文。`;
  }
  if (locale === 'es-ES') {
    return `Eres un disenador curricular. Crea una clase de 40 minutos a partir del curso abierto "${name}" (repositorio ${course.repo}, licencia ${course.license}) cubriendo en orden: ${outline}. Para cada tema incluye explicacion, una actividad de aula y una pregunta de control. Cierra con 3 ideas clave de repaso y 1 tarea de transferencia. Cita el repositorio y la licencia al referenciar conceptos del curso y no copies parrafos textuales.`;
  }
  return `You are a curriculum designer. Build a 40-minute lesson from the open course "${name}" (repo ${course.repo}, license ${course.license}) covering, in order: ${outline}. For every topic include an explanation, one classroom activity, and one checkpoint question. Close with three review takeaways and one transfer task. Cite the source repository and license whenever you reference an upstream concept, and never copy upstream paragraphs verbatim.`;
}

function buildVideoPrompt(course: OpenCourse, locale: PracticeLocale): string {
  const first = course.topics[0];
  const topicTitle = first ? topicLabel(course.id, first, locale) : courseLabel(course, locale);
  const concepts = first?.concepts.join(' / ') ?? course.repo;
  const name = courseLabel(course, locale);
  if (locale === 'zh-CN') {
    return `生成一段 30 秒 16:9 教学动画，主题取自《${name}》的「${topicTitle}」：用分步图形展示 ${concepts} 之间的关系，配简洁中文字幕，节奏平稳、风格干净。`;
  }
  if (locale === 'es-ES') {
    return `Genera una animacion educativa de 30 segundos en 16:9 sobre "${topicTitle}" del curso "${name}": muestra con pasos graficos la relacion entre ${concepts}, con subtitulos breves y un estilo limpio.`;
  }
  return `Generate a 30-second 16:9 educational animation on "${topicTitle}" from the course "${name}": use step-by-step graphics to show how ${concepts} relate, with concise captions and a clean visual style.`;
}

function buildPreset(course: OpenCourse): CoursePracticePreset {
  const label = {} as Record<PracticeLocale, string>;
  const requirement = {} as Record<PracticeLocale, string>;
  const classroomPrompt = {} as Record<PracticeLocale, string>;
  const videoPrompt = {} as Record<PracticeLocale, string>;
  for (const locale of LOCALES) {
    label[locale] = courseLabel(course, locale);
    requirement[locale] = buildRequirement(course, locale);
    classroomPrompt[locale] = buildClassroomPrompt(course, locale);
    videoPrompt[locale] = buildVideoPrompt(course, locale);
  }

  return {
    id: `${COURSE_PRESET_ID_PREFIX}${course.id}`,
    group: 'open-course',
    courseId: course.id,
    silsChapters: course.silsChapters,
    label,
    requirement,
    classroomPrompt,
    videoPrompt,
    // Video generation stays off by default: it is the slowest, costliest switch
    // and a course preset should not silently opt the user into it.
    defaults: {
      webSearch: true,
      includeVoice: true,
      includeVideoSearch: true,
      includeVideoGeneration: false,
    },
    attribution: {
      repo: course.repo,
      url: course.url,
      license: course.license,
    },
  };
}

/**
 * Most relevant to MyMAIC first, so the dropdown leads with the courses that
 * actually fit a classroom workflow. Ties break on name for a stable order.
 */
export const OPEN_COURSE_PRESETS: readonly CoursePracticePreset[] = [...OPEN_COURSES]
  .sort((left, right) => (
    right.relevance.mymaic - left.relevance.mymaic || left.name.localeCompare(right.name)
  ))
  .map(buildPreset);
