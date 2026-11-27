/**
 * Learning domains shown at sign-up / in Settings and used to filter the
 * practice presets. Domains are optional: an empty selection keeps every
 * preset visible.
 *
 * Preset ids mirror the two sources in the practice dropdown:
 * - curated presets in `src/app/practice/page.tsx`
 * - open-course presets in `src/lib/courses/practice-presets.ts`
 */

export type LearningDomainLanguage = 'zh-CN' | 'en-US' | 'es-ES';

export interface LearningDomain {
  id: string;
  label: Record<LearningDomainLanguage, string>;
  description: Record<LearningDomainLanguage, string>;
  presetIds: string[];
}

export const LEARNING_DOMAINS: readonly LearningDomain[] = [
  {
    id: 'ai-foundations',
    label: {
      'zh-CN': 'AI 基础',
      'en-US': 'AI Foundations',
      'es-ES': 'Fundamentos de IA',
    },
    description: {
      'zh-CN': '机器学习与深度学习的核心概念、模型结构与训练方法。',
      'en-US': 'Core machine-learning and deep-learning concepts, model architectures, and training methods.',
      'es-ES': 'Conceptos esenciales de aprendizaje automático y profundo, arquitecturas y entrenamiento.',
    },
    presetIds: [
      'transformer-attention-basics',
      'oc:ms-genai-beginners',
      'oc:mlabonne-llm-course',
    ],
  },
  {
    id: 'llm-applications',
    label: {
      'zh-CN': '大模型应用',
      'en-US': 'LLM Applications',
      'es-ES': 'Aplicaciones de LLM',
    },
    description: {
      'zh-CN': '提示词工程、检索增强、模型选型与面向场景的应用开发。',
      'en-US': 'Prompt engineering, retrieval augmentation, model selection, and scenario-driven applications.',
      'es-ES': 'Ingeniería de prompts, recuperación, selección de modelos y aplicaciones por escenario.',
    },
    presetIds: [
      'prompt-engineering-workshop',
      'oc:ms-genai-beginners',
      'oc:dair-prompt-guide',
      'oc:mlabonne-llm-course',
      'oc:ms-mcp-beginners',
    ],
  },
  {
    id: 'agents',
    label: {
      'zh-CN': '智能体',
      'en-US': 'Agents',
      'es-ES': 'Agentes',
    },
    description: {
      'zh-CN': '智能体循环、工具调用、记忆、多角色协作与评估。',
      'en-US': 'Agent loops, tool use, memory, multi-role collaboration, and evaluation.',
      'es-ES': 'Bucles de agentes, uso de herramientas, memoria, colaboración multi-rol y evaluación.',
    },
    presetIds: [
      'rl-decision-simulation',
      'multimodal-agent-pipeline',
      'oc:ms-agents-beginners',
      'oc:hf-agents-course',
      'oc:datawhale-hello-agents',
      'oc:ms-mcp-beginners',
    ],
  },
  {
    id: 'multimodal',
    label: {
      'zh-CN': '多模态',
      'en-US': 'Multimodal',
      'es-ES': 'Multimodal',
    },
    description: {
      'zh-CN': '文本、图像、语音与视频的联合建模和跨模态教学设计。',
      'en-US': 'Joint modeling and cross-modal lesson design across text, images, voice, and video.',
      'es-ES': 'Modelado conjunto y diseño de clases entre texto, imágenes, voz y video.',
    },
    presetIds: [
      'diffusion-for-beginners',
      'multimodal-agent-pipeline',
      'oc:ms-genai-beginners',
    ],
  },
  {
    id: 'ai-safety',
    label: {
      'zh-CN': 'AI 安全',
      'en-US': 'AI Safety',
      'es-ES': 'Seguridad en IA',
    },
    description: {
      'zh-CN': '风险识别、数据与提示词注入防护、负责任使用与合规实践。',
      'en-US': 'Risk identification, data and prompt-injection defenses, responsible use, and compliance practice.',
      'es-ES': 'Identificación de riesgos, defensas ante inyección de prompts, uso responsable y cumplimiento.',
    },
    presetIds: [
      'ai-safety-practice',
      'oc:ms-genai-beginners',
    ],
  },
  {
    id: 'data-science',
    label: {
      'zh-CN': '数据科学',
      'en-US': 'Data Science',
      'es-ES': 'Ciencia de datos',
    },
    description: {
      'zh-CN': '数据处理、统计思维、仿真实验与开源模型实践。',
      'en-US': 'Data processing, statistical thinking, simulation experiments, and open-model practice.',
      'es-ES': 'Procesamiento de datos, pensamiento estadístico, simulación y modelos abiertos.',
    },
    presetIds: [
      'diffusion-for-beginners',
      'rl-decision-simulation',
      'oc:datawhale-self-llm',
      'oc:mlabonne-llm-course',
    ],
  },
  {
    id: 'education',
    label: {
      'zh-CN': '教育应用',
      'en-US': 'Education',
      'es-ES': 'Educación',
    },
    description: {
      'zh-CN': '课程设计、课堂互动、形成性评估与教学案例。',
      'en-US': 'Curriculum design, classroom interaction, formative assessment, and teaching cases.',
      'es-ES': 'Diseño curricular, interacción en clase, evaluación formativa y casos docentes.',
    },
    presetIds: [
      'transformer-attention-basics',
      'prompt-engineering-workshop',
      'ai-safety-practice',
      'oc:dair-prompt-guide',
      'oc:ms-genai-beginners',
    ],
  },
  {
    id: 'engineering',
    label: {
      'zh-CN': '工程实践',
      'en-US': 'Engineering',
      'es-ES': 'Ingeniería',
    },
    description: {
      'zh-CN': '工作流编排、工具链集成、协议接入与质量复核。',
      'en-US': 'Workflow orchestration, toolchain integration, protocol onboarding, and quality review.',
      'es-ES': 'Orquestación de flujos, integración de herramientas, protocolos y revisión de calidad.',
    },
    presetIds: [
      'multimodal-agent-pipeline',
      'oc:ms-agents-beginners',
      'oc:hf-agents-course',
      'oc:ms-mcp-beginners',
    ],
  },
];

export const LEARNING_DOMAIN_IDS: readonly string[] = LEARNING_DOMAINS.map((domain) => domain.id);

const DOMAIN_BY_ID = new Map(LEARNING_DOMAINS.map((domain) => [domain.id, domain]));

/** Keep only known, unique domain ids (in the user's original order). */
export function normalizeLearningDomains(domains: readonly string[] | undefined | null): string[] {
  if (!Array.isArray(domains)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const id of domains) {
    if (typeof id !== 'string' || !DOMAIN_BY_ID.has(id) || seen.has(id)) continue;
    seen.add(id);
    result.push(id);
  }
  return result;
}

export function getDomainLabel(id: string, language: LearningDomainLanguage): string {
  return DOMAIN_BY_ID.get(id)?.label[language] ?? id;
}

/** Empty domains means no preference: show every preset. */
export function filterPresetsByDomains<T extends { id: string }>(presets: readonly T[], domains: readonly string[]): T[] {
  const selected = normalizeLearningDomains(domains);
  if (selected.length === 0) return [...presets];

  const presetIds = new Set<string>();
  for (const id of selected) {
    for (const presetId of DOMAIN_BY_ID.get(id)?.presetIds ?? []) presetIds.add(presetId);
  }
  // Iterating presets (rather than concatenating domain lists) keeps the union duplicate-free.
  return presets.filter((preset) => presetIds.has(preset.id));
}
