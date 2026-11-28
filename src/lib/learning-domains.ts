/**
 * Learning domains shown at sign-up / in Settings and used to filter the
 * practice presets. Domains are optional: an empty selection keeps every
 * preset visible.
 *
 * Domains are organised by schooling stage (primary → doctoral → lifelong),
 * while `LEARNING_DOMAINS` stays a flat list so the existing normalisation,
 * label lookup, preset filtering, and API whitelist keep working unchanged.
 *
 * Every domain owns exactly one scoped requirement preset (`domain:<id>`), so
 * selecting a stage shows only that stage's lesson requirements in the practice
 * dropdown instead of unrelated generic AI presets.
 */

export type LearningDomainLanguage = 'zh-CN' | 'en-US' | 'es-ES';

export interface LearningDomain {
  id: string;
  groupId?: string;
  label: Record<LearningDomainLanguage, string>;
  description: Record<LearningDomainLanguage, string>;
  presetIds: string[];
}

/** A domain typed by the learner; stored per user, not baked into the build. */
export interface CustomLearningDomain {
  id: string;
  groupId: string;
  label: string;
  description?: string;
}

export interface LearningDomainGroup {
  id: string;
  label: Record<LearningDomainLanguage, string>;
  description?: Record<LearningDomainLanguage, string>;
  domains: LearningDomain[];
}

/**
 * Shared preset bundles for stage-based domains. Every id here is one of the
 * 14 presets in the practice dropdown (6 curated + 8 open courses), so stage
 * domains always keep both dropdown groups non-empty when filtered.
 */
const GENERAL_PRESETS: string[] = ['prompt-engineering-workshop', 'oc:ms-genai-beginners', 'oc:dair-prompt-guide'];
const STEM_PRESETS: string[] = ['transformer-attention-basics', 'diffusion-for-beginners', 'oc:ms-genai-beginners'];
const HUMANITIES_PRESETS: string[] = ['prompt-engineering-workshop', 'ai-safety-practice', 'oc:dair-prompt-guide'];
const ADVANCED_PRESETS: string[] = ['transformer-attention-basics', 'oc:mlabonne-llm-course', 'oc:ms-genai-beginners'];
const FRONTIER_PRESETS: string[] = ['transformer-attention-basics', 'diffusion-for-beginners', 'oc:mlabonne-llm-course', 'oc:hf-agents-course'];
const VOCATIONAL_PRESETS: string[] = ['prompt-engineering-workshop', 'oc:ms-mcp-beginners', 'oc:ms-agents-beginners'];

const RAW_LEARNING_DOMAIN_GROUPS: readonly LearningDomainGroup[] = [
  {
    id: 'primary',
    label: { 'zh-CN': '小学', 'en-US': 'Primary School', 'es-ES': 'Primaria' },
    description: {
      'zh-CN': '面向小学阶段的基础学科与跨学科启蒙。',
      'en-US': 'Foundational subjects and cross-curricular starters for primary learners.',
      'es-ES': 'Materias básicas e iniciación interdisciplinar para primaria.',
    },
    domains: [
      {
        id: 'elementary-math',
        label: { 'zh-CN': '小学数学', 'en-US': 'Primary Mathematics', 'es-ES': 'Matemáticas primarias' },
        description: {
          'zh-CN': '用生活情境与可视化讲解数量、图形与逻辑推理基础。',
          'en-US': 'Number, shapes, and logical reasoning foundations taught through everyday contexts and visuals.',
          'es-ES': 'Números, formas y razonamiento lógico mediante situaciones cotidianas y recursos visuales.',
        },
        presetIds: GENERAL_PRESETS,
      },
      {
        id: 'elementary-science',
        label: { 'zh-CN': '小学科学', 'en-US': 'Primary Science', 'es-ES': 'Ciencias primarias' },
        description: {
          'zh-CN': '以观察与实验为主的自然现象、生命科学和简单技术启蒙。',
          'en-US': 'Observation-led introductions to nature, life science, and simple technology.',
          'es-ES': 'Introducción a la naturaleza, las ciencias de la vida y la tecnología simple mediante observación.',
        },
        presetIds: STEM_PRESETS,
      },
      {
        id: 'elementary-language',
        label: { 'zh-CN': '小学语文', 'en-US': 'Primary Language Arts', 'es-ES': 'Lenguaje primario' },
        description: {
          'zh-CN': '阅读、表达与识字写作的启蒙，结合故事和互动活动。',
          'en-US': 'Early reading, expression, and writing skills built around stories and interactive activities.',
          'es-ES': 'Iniciación a la lectura, la expresión y la escritura con cuentos y actividades interactivas.',
        },
        presetIds: HUMANITIES_PRESETS,
      },
    ],
  },
  {
    id: 'junior',
    label: { 'zh-CN': '初中', 'en-US': 'Junior High', 'es-ES': 'Secundaria' },
    description: {
      'zh-CN': '面向初中阶段的学科基础与方法训练。',
      'en-US': 'Core subjects and study methods for junior high learners.',
      'es-ES': 'Materias básicas y métodos de estudio para estudiantes de secundaria.',
    },
    domains: [
      {
        id: 'junior-math',
        label: { 'zh-CN': '初中数学', 'en-US': 'Junior High Mathematics', 'es-ES': 'Matemáticas de secundaria' },
        description: {
          'zh-CN': '代数、几何与统计的入门训练，强调解题步骤与直观理解。',
          'en-US': 'Introductory algebra, geometry, and statistics with an emphasis on steps and intuition.',
          'es-ES': 'Introducción al álgebra, la geometría y la estadística con énfasis en los pasos y la intuición.',
        },
        presetIds: STEM_PRESETS,
      },
      {
        id: 'junior-physics',
        label: { 'zh-CN': '初中物理', 'en-US': 'Junior High Physics', 'es-ES': 'Física de secundaria' },
        description: {
          'zh-CN': '力、运动、光、电等基础概念，配合演示实验和生活案例。',
          'en-US': 'Foundations of force, motion, light, and electricity with demonstrations and real-life cases.',
          'es-ES': 'Fundamentos de fuerza, movimiento, luz y electricidad con demostraciones y casos reales.',
        },
        presetIds: STEM_PRESETS,
      },
      {
        id: 'junior-english',
        label: { 'zh-CN': '初中英语', 'en-US': 'Junior High English', 'es-ES': 'Inglés de secundaria' },
        description: {
          'zh-CN': '词汇、语法与听说读写的综合训练，注重情境化表达。',
          'en-US': 'Integrated vocabulary, grammar, and four-skills practice in meaningful contexts.',
          'es-ES': 'Práctica integrada de vocabulario, gramática y las cuatro habilidades en contextos reales.',
        },
        presetIds: HUMANITIES_PRESETS,
      },
      {
        id: 'junior-informatics',
        label: { 'zh-CN': '初中信息科技', 'en-US': 'Junior High Informatics', 'es-ES': 'Informática de secundaria' },
        description: {
          'zh-CN': '计算思维、基础编程与数字素养的入门课程设计。',
          'en-US': 'Lesson design for computational thinking, introductory coding, and digital literacy.',
          'es-ES': 'Diseño de clases de pensamiento computacional, programación inicial y alfabetización digital.',
        },
        presetIds: GENERAL_PRESETS,
      },
    ],
  },
  {
    id: 'senior',
    label: { 'zh-CN': '高中', 'en-US': 'Senior High', 'es-ES': 'Bachillerato' },
    description: {
      'zh-CN': '面向高中阶段的进阶学科与升学衔接。',
      'en-US': 'Advanced subjects and college-readiness support for senior high learners.',
      'es-ES': 'Materias avanzadas y preparación universitaria para bachillerato.',
    },
    domains: [
      {
        id: 'senior-math',
        label: { 'zh-CN': '高中数学', 'en-US': 'Senior High Mathematics', 'es-ES': 'Matemáticas de bachillerato' },
        description: {
          'zh-CN': '函数、几何、概率与导数的系统讲解及综合题训练。',
          'en-US': 'Systematic coverage of functions, geometry, probability, and derivatives with mixed exercises.',
          'es-ES': 'Tratamiento sistemático de funciones, geometría, probabilidad y derivadas con ejercicios mixtos.',
        },
        presetIds: STEM_PRESETS,
      },
      {
        id: 'senior-physics',
        label: { 'zh-CN': '高中物理', 'en-US': 'Senior High Physics', 'es-ES': 'Física de bachillerato' },
        description: {
          'zh-CN': '力学、电磁学与能量观点的建模训练与实验分析。',
          'en-US': 'Modelling and lab analysis for mechanics, electromagnetism, and energy perspectives.',
          'es-ES': 'Modelado y análisis experimental de mecánica, electromagnetismo y energía.',
        },
        presetIds: STEM_PRESETS,
      },
      {
        id: 'senior-chemistry',
        label: { 'zh-CN': '高中化学', 'en-US': 'Senior High Chemistry', 'es-ES': 'Química de bachillerato' },
        description: {
          'zh-CN': '物质结构、反应规律与实验设计的概念建构和计算练习。',
          'en-US': 'Concept building and calculation practice for structure, reactions, and experiment design.',
          'es-ES': 'Construcción de conceptos y cálculo para estructura, reacciones y diseño experimental.',
        },
        presetIds: STEM_PRESETS,
      },
      {
        id: 'senior-informatics',
        label: { 'zh-CN': '高中信息技术', 'en-US': 'Senior High Informatics', 'es-ES': 'Informática de bachillerato' },
        description: {
          'zh-CN': '算法思维、数据处理与人工智能通识的衔接课程。',
          'en-US': 'Bridge courses in algorithmic thinking, data processing, and AI literacy.',
          'es-ES': 'Cursos puente de pensamiento algorítmico, tratamiento de datos y alfabetización en IA.',
        },
        presetIds: GENERAL_PRESETS,
      },
    ],
  },
  {
    id: 'undergraduate',
    label: { 'zh-CN': '本科', 'en-US': 'Undergraduate', 'es-ES': 'Grado universitario' },
    description: {
      'zh-CN': '面向本科阶段的核心课程、工程能力与通识实践。',
      'en-US': 'Core coursework, engineering practice, and general studies for undergraduates.',
      'es-ES': 'Materias básicas, práctica de ingeniería y formación general para estudiantes de grado.',
    },
    domains: [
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
    ],
  },
  {
    id: 'graduate',
    label: { 'zh-CN': '硕士', 'en-US': "Master's", 'es-ES': 'Máster' },
    description: {
      'zh-CN': '面向硕士阶段的专题研究、学术表达与综合应用。',
      'en-US': 'Specialised research, academic communication, and applied work for master’s students.',
      'es-ES': 'Investigación especializada, comunicación académica y aplicación para estudiantes de máster.',
    },
    domains: [
      {
        id: 'academic-writing',
        label: { 'zh-CN': '学术写作', 'en-US': 'Academic Writing', 'es-ES': 'Escritura académica' },
        description: {
          'zh-CN': '论文结构、论证逻辑、文献引用与学术表达规范。',
          'en-US': 'Paper structure, argumentation, citation practice, and scholarly expression.',
          'es-ES': 'Estructura del artículo, argumentación, citas y expresión académica.',
        },
        presetIds: HUMANITIES_PRESETS,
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
    ],
  },
  {
    id: 'doctoral',
    label: { 'zh-CN': '博士', 'en-US': 'Doctoral', 'es-ES': 'Doctorado' },
    description: {
      'zh-CN': '面向博士阶段的研究设计、论文指导与前沿探索。',
      'en-US': 'Research design, thesis supervision, and frontier exploration for doctoral candidates.',
      'es-ES': 'Diseño de investigación, tutoría de tesis y exploración de frontera para doctorados.',
    },
    domains: [
      {
        id: 'research-methods',
        label: { 'zh-CN': '研究方法', 'en-US': 'Research Methods', 'es-ES': 'Métodos de investigación' },
        description: {
          'zh-CN': '研究问题设计、实验与调查方法、数据分析与结果验证。',
          'en-US': 'Research questions, experimental and survey methods, data analysis, and validation.',
          'es-ES': 'Preguntas de investigación, métodos experimentales y de encuesta, análisis y validación.',
        },
        presetIds: ADVANCED_PRESETS,
      },
      {
        id: 'thesis-supervision',
        label: { 'zh-CN': '论文指导', 'en-US': 'Thesis Supervision', 'es-ES': 'Tutoría de tesis' },
        description: {
          'zh-CN': '选题把关、里程碑规划、阶段反馈与答辩准备。',
          'en-US': 'Topic scoping, milestone planning, stage feedback, and defence preparation.',
          'es-ES': 'Delimitación del tema, planificación de hitos, feedback por fases y preparación de la defensa.',
        },
        presetIds: ADVANCED_PRESETS,
      },
      {
        id: 'frontier-research',
        label: { 'zh-CN': '前沿研究', 'en-US': 'Frontier Research', 'es-ES': 'Investigación de frontera' },
        description: {
          'zh-CN': '跟踪前沿论文与开源模型，设计可复现的探索性课堂。',
          'en-US': 'Track frontier papers and open models, and design reproducible exploratory lessons.',
          'es-ES': 'Seguir artículos de frontera y modelos abiertos, y diseñar clases exploratorias reproducibles.',
        },
        presetIds: FRONTIER_PRESETS,
      },
    ],
  },
  {
    id: 'lifelong',
    label: { 'zh-CN': '职业与终身', 'en-US': 'Vocational & Lifelong', 'es-ES': 'Profesional y permanente' },
    description: {
      'zh-CN': '面向职业发展、企业培训与社会学习者的实用课程。',
      'en-US': 'Practical courses for career growth, corporate training, and independent learners.',
      'es-ES': 'Cursos prácticos para el desarrollo profesional, la formación empresarial y el aprendizaje autónomo.',
    },
    domains: [
      {
        id: 'vocational-skills',
        label: { 'zh-CN': '职业技能', 'en-US': 'Vocational Skills', 'es-ES': 'Habilidades profesionales' },
        description: {
          'zh-CN': '岗位技能、工具链实操与项目交付能力的训练。',
          'en-US': 'Job skills, hands-on toolchains, and project delivery practice.',
          'es-ES': 'Habilidades laborales, herramientas prácticas y entrega de proyectos.',
        },
        presetIds: VOCATIONAL_PRESETS,
      },
      {
        id: 'corporate-training',
        label: { 'zh-CN': '企业培训', 'en-US': 'Corporate Training', 'es-ES': 'Formación empresarial' },
        description: {
          'zh-CN': '面向团队的工作坊设计、流程规范与合规意识培养。',
          'en-US': 'Team workshops, process standards, and compliance awareness for organisations.',
          'es-ES': 'Talleres de equipo, normas de proceso y conciencia de cumplimiento para organizaciones.',
        },
        presetIds: ['ai-safety-practice', 'oc:ms-genai-beginners', 'oc:ms-agents-beginners'],
      },
      {
        id: 'ai-literacy',
        label: { 'zh-CN': 'AI 素养', 'en-US': 'AI Literacy', 'es-ES': 'Alfabetización en IA' },
        description: {
          'zh-CN': '面向所有人的 AI 基本概念、能力边界与负责任使用。',
          'en-US': 'Essential AI concepts, capability limits, and responsible use for everyone.',
          'es-ES': 'Conceptos esenciales de IA, límites de capacidad y uso responsable para todos.',
        },
        presetIds: ['ai-safety-practice', 'oc:ms-genai-beginners', 'oc:dair-prompt-guide'],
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
    ],
  },
];

/** Flat view kept for normalisation, label lookup, filtering, and API whitelists. */
/**
 * Each domain gets its own requirement preset and remembers its stage, so the
 * practice dropdown can group options by stage and filter them by selection.
 */
export const LEARNING_DOMAIN_GROUPS: readonly LearningDomainGroup[] = RAW_LEARNING_DOMAIN_GROUPS.map((group) => ({
  ...group,
  domains: group.domains.map((domain) => ({
    ...domain,
    groupId: group.id,
    presetIds: [`domain:${domain.id}`],
  })),
}));

export const LEARNING_DOMAINS: readonly LearningDomain[] = LEARNING_DOMAIN_GROUPS.flatMap((group) => group.domains);

export const LEARNING_DOMAIN_IDS: readonly string[] = LEARNING_DOMAINS.map((domain) => domain.id);
export const LEARNING_DOMAIN_GROUP_IDS: readonly string[] = LEARNING_DOMAIN_GROUPS.map((group) => group.id);

const DOMAIN_BY_ID = new Map(LEARNING_DOMAINS.map((domain) => [domain.id, domain]));
const GROUP_BY_ID = new Map(LEARNING_DOMAIN_GROUPS.map((group) => [group.id, group]));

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

export function getDomainGroupLabel(id: string, language: LearningDomainLanguage): string {
  return GROUP_BY_ID.get(id)?.label[language] ?? id;
}

/** Empty domains means no preference: show every preset. */
export function filterPresetsByDomains<T extends { id: string }>(presets: readonly T[], domains: readonly string[]): T[] {
  // Custom ids are not in DOMAIN_BY_ID, so filtering must not discard them.
  const selected = [...new Set(domains.filter((id): id is string => typeof id === 'string' && id.length > 0))];
  if (selected.length === 0) return [...presets];

  const presetIds = new Set<string>();
  for (const id of selected) {
    // Every domain (curated or custom) owns `domain:<id>`.
    presetIds.add(`domain:${id}`);
    for (const presetId of DOMAIN_BY_ID.get(id)?.presetIds ?? []) presetIds.add(presetId);
  }
  // Iterating presets (rather than concatenating domain lists) keeps the union duplicate-free.
  return presets.filter((preset) => presetIds.has(preset.id));
}
