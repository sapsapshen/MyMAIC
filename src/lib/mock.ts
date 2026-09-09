import { createEmptyClassroomInteractionSession } from '@/lib/classroom-trace';
import type {
  ClassroomPayload,
  CourseDraft,
  ExternalVideoResult,
  GeneratedAgent,
  GeneratedScene,
  GenerationStep,
  InternalVideoChunkResult,
  PdfAnalysisResult,
  PptPreviewSnapshot,
  ResearchSource,
  SceneActionResult,
  SceneContentResult,
  VideoGenerationTask,
  WebSearchResult,
} from '@/lib/types';
import { resolveAgentsFromDraft } from '@/lib/agent-profiles';
import { resolveVideoPrompt } from '@/lib/prompt-mapping';

export const generationSteps = [
  {
    id: 'pdf-analysis',
    title: 'Parsing source material',
    description: 'Extracting structure, examples, and classroom constraints.',
  },
  {
    id: 'web-search',
    title: 'Researching the web',
    description: 'Collecting supporting facts, examples, and current references.',
  },
  {
    id: 'agent-generation',
    title: 'Creating classroom roles',
    description: 'Assembling the teacher, assistant, and student personas.',
  },
  {
    id: 'outline',
    title: 'Planning the lesson arc',
    description: 'Building scene-by-scene progression and learning checkpoints.',
  },
  {
    id: 'slide-content',
    title: 'Drafting visual scenes',
    description: 'Generating canvases, activities, and referenced media slots.',
  },
  {
    id: 'actions',
    title: 'Orchestrating teaching actions',
    description: 'Sequencing narration, prompts, spotlighting, and discussion turns.',
  },
] satisfies readonly GenerationStep[];

export function getGenerationStepsForDraft(draft: CourseDraft): GenerationStep[] {
  return generationSteps.filter((step) => {
    if (step.id === 'pdf-analysis') return Boolean(draft.pdfName);
    if (step.id === 'web-search') return draft.webSearch;
    return true;
  });
}

function getVisualPalette(index: number) {
  const palettes = [
    ['#6b5b4d', '#c6a978', '#efe2c4'],
    ['#155e75', '#38bdf8', '#d9f3ff'],
    ['#7c2d12', '#fb923c', '#ffedd5'],
    ['#365314', '#84cc16', '#ecfccb'],
    ['#312e81', '#818cf8', '#e0e7ff'],
    ['#7f1d1d', '#f87171', '#fee2e2'],
  ];
  return palettes[index % palettes.length] ?? palettes[0];
}

function buildVisualGradient(palette: string[]) {
  const [deep, mid, light] = palette;
  return `linear-gradient(135deg, ${deep} 0%, ${mid} 54%, ${light} 100%)`;
}

function buildSceneVisual(
  options: {
    language: CourseDraft['language'] | PptPreviewSnapshot['language'];
    sceneIndex: number;
    title: string;
    summary: string;
    beats: string[];
    directionHint?: string;
  },
): GeneratedScene['visual'] {
  const palette = getVisualPalette(options.sceneIndex);
  const beatA = options.beats[0] || options.summary;
  const beatB = options.beats[1] || options.summary;
  const isZh = options.language === 'zh-CN';
  const isEs = options.language === 'es-ES';
  const sceneOrder = options.sceneIndex + 1;
  const direction = options.directionHint
    || (isZh
      ? '电影感教学插图，层次化构图，适合课堂投屏'
      : isEs
        ? 'Ilustracion didactica cinematografica con composicion por capas para proyectar en clase'
        : 'Cinematic teaching illustration with layered composition for classroom projection');

  return {
    mode: sceneOrder % 2 === 0 ? 'explore' : 'guided',
    headline: isZh
      ? `视觉场景 ${sceneOrder}`
      : isEs
        ? `Escena visual ${sceneOrder}`
        : `Visual scene ${sceneOrder}`,
    artDirection: direction,
    atmosphere: isZh
      ? '沉浸、可浏览、可继续延展'
      : isEs
        ? 'Inmersivo, navegable y extensible'
        : 'Immersive, browsable, and expandable',
    imagePrompt: isZh
      ? `${options.title}，${options.summary}，${direction}，主视觉突出“${beatA}”，辅视觉表现“${beatB}”，适合 AI 教学场景浏览。`
      : isEs
        ? `${options.title}, ${options.summary}, ${direction}, visual principal sobre "${beatA}" y visual secundario sobre "${beatB}", para exploracion educativa con IA.`
        : `${options.title}, ${options.summary}, ${direction}, hero visual focused on "${beatA}" with a secondary frame showing "${beatB}", designed for AI-native lesson exploration.`,
    palette,
    cards: [
      {
        id: `${options.sceneIndex}-hero`,
        title: isZh ? '主场景' : isEs ? 'Escena principal' : 'Hero frame',
        caption: beatA,
        imagePrompt: isZh
          ? `为“${options.title}”生成主视觉教学插图，强调 ${beatA}`
          : isEs
            ? `Generar ilustracion principal para "${options.title}" destacando ${beatA}`
            : `Generate a hero teaching frame for "${options.title}" emphasizing ${beatA}`,
        gradient: buildVisualGradient(palette),
        accentColor: palette[1] || palette[0],
      },
      {
        id: `${options.sceneIndex}-detail`,
        title: isZh ? '细节镜头' : isEs ? 'Detalle' : 'Detail lens',
        caption: beatB,
        imagePrompt: isZh
          ? `为“${options.title}”生成辅助镜头，表现 ${beatB}`
          : isEs
            ? `Generar un encuadre de apoyo para "${options.title}" mostrando ${beatB}`
            : `Generate a supporting frame for "${options.title}" showing ${beatB}`,
        gradient: `linear-gradient(145deg, ${palette[2]} 0%, ${palette[1]} 68%, ${palette[0]} 100%)`,
        accentColor: palette[0],
      },
      {
        id: `${options.sceneIndex}-bridge`,
        title: isZh ? '延展入口' : isEs ? 'Puerta de exploracion' : 'Explore bridge',
        caption: options.summary,
        imagePrompt: isZh
          ? `为“${options.title}”设计可继续探索的延展画面`
          : isEs
            ? `Disenar una escena expandible para seguir explorando "${options.title}"`
            : `Design an expandable frame that invites further exploration of "${options.title}"`,
        gradient: `linear-gradient(160deg, ${palette[1]} 0%, ${palette[0]} 50%, ${palette[2]} 100%)`,
        accentColor: palette[2] || palette[1],
      },
    ],
    exploreQuestions: isZh
      ? [
          `如果继续翻阅“${options.title}”，下一张图最应该展开什么？`,
          `${beatA} 背后最值得补充的场景证据是什么？`,
          `这一场景如何与后续课堂互动连接起来？`,
        ]
      : isEs
        ? [
            `Si sigues explorando "${options.title}", que imagen deberia venir despues?`,
            `Que evidencia visual conviene ampliar detras de ${beatA}?`,
            `Como se conecta esta escena con la siguiente interaccion del aula?`,
          ]
        : [
            `If you keep exploring "${options.title}", what image should appear next?`,
            `What visual evidence should expand on ${beatA}?`,
            'How should this scene connect to the next classroom interaction?',
          ],
  };
}

export function buildScenesFromDraft(draft: CourseDraft): GeneratedScene[] {
  const isZh = draft.language === 'zh-CN';
  const isEs = draft.language === 'es-ES';
  const topic = draft.requirement.split(/[\n。.!?]/)[0]?.trim() || (isZh ? '未命名课程' : isEs ? 'Leccion sin titulo' : 'Untitled lesson');

  if (isZh) {
    return [
      {
        id: 'scene-1',
        title: '场景 1 · 导入与框架',
        summary: `以教师主导的引入方式介绍“${topic}”，并完成约 1 分钟课程总览。`,
        beats: [
          '教师向学习者问候，并明确本节课学习目标。',
          '助教补充该主题在真实场景中的价值与应用。',
          '画布展示课程议程与预期学习成果。',
        ],
        visual: buildSceneVisual({
          language: draft.language,
          sceneIndex: 0,
          title: '场景 1 · 导入与框架',
          summary: `以教师主导的引入方式介绍“${topic}”，并完成约 1 分钟课程总览。`,
          beats: ['教师向学习者问候，并明确本节课学习目标。', '画布展示课程议程与预期学习成果。'],
        }),
      },
      {
        id: 'scene-2',
        title: '场景 2 · 核心概念讲解',
        summary: '围绕核心概念进行分步讲解，配合视觉锚点与简短解释。',
        beats: [
          '教师按步骤解释关键概念与关系。',
          '聚光灯依次强调关键视觉元素。',
          '学生角色提出澄清性问题，帮助查漏补缺。',
        ],
        visual: buildSceneVisual({
          language: draft.language,
          sceneIndex: 1,
          title: '场景 2 · 核心概念讲解',
          summary: '围绕核心概念进行分步讲解，配合视觉锚点与简短解释。',
          beats: ['教师按步骤解释关键概念与关系。', '聚光灯依次强调关键视觉元素。'],
        }),
      },
      {
        id: 'scene-3',
        title: '场景 3 · 引导式练习',
        summary: '从讲授过渡到带教练习与应用推理，强化理解。',
        beats: [
          '讨论区抛出引导问题并组织多角色互动。',
          '白板标注解题路径与关键判断点。',
          '系统预留学习者输入或语音提问时间。',
        ],
        visual: buildSceneVisual({
          language: draft.language,
          sceneIndex: 2,
          title: '场景 3 · 引导式练习',
          summary: '从讲授过渡到带教练习与应用推理，强化理解。',
          beats: ['讨论区抛出引导问题并组织多角色互动。', '白板标注解题路径与关键判断点。'],
        }),
      },
      {
        id: 'scene-4',
        title: '场景 4 · 总结与延伸',
        summary: '总结核心结论，强化记忆，并给出下一步学习建议。',
        beats: [
          '教师总结本节课三条关键收获。',
          '助教给出可执行的巩固练习建议。',
          '课堂生成一张简要学习笔记卡片。',
        ],
        visual: buildSceneVisual({
          language: draft.language,
          sceneIndex: 3,
          title: '场景 4 · 总结与延伸',
          summary: '总结核心结论，强化记忆，并给出下一步学习建议。',
          beats: ['教师总结本节课三条关键收获。', '课堂生成一张简要学习笔记卡片。'],
        }),
      },
    ];
  }

  if (isEs) {
    return [
      {
        id: 'scene-1',
        title: 'Escena 1 · Bienvenida y marco',
        summary: `Presenta ${topic} con un inicio guiado por el docente y una vista general de un minuto.`,
        beats: [
          'El docente saluda y define el objetivo de aprendizaje.',
          'El asistente destaca el valor del tema en contextos reales.',
          'El lienzo muestra la agenda y el resultado esperado.',
        ],
        visual: buildSceneVisual({
          language: draft.language,
          sceneIndex: 0,
          title: 'Escena 1 · Bienvenida y marco',
          summary: `Presenta ${topic} con un inicio guiado por el docente y una vista general de un minuto.`,
          beats: ['El docente saluda y define el objetivo de aprendizaje.', 'El lienzo muestra la agenda y el resultado esperado.'],
        }),
      },
      {
        id: 'scene-2',
        title: 'Escena 2 · Recorrido del concepto central',
        summary: 'Expone la idea principal con anclas visuales y explicaciones breves.',
        beats: [
          'El docente explica el concepto paso a paso.',
          'El foco visual recorre los elementos clave.',
          'El estudiante formula una pregunta de aclaracion.',
        ],
        visual: buildSceneVisual({
          language: draft.language,
          sceneIndex: 1,
          title: 'Escena 2 · Recorrido del concepto central',
          summary: 'Expone la idea principal con anclas visuales y explicaciones breves.',
          beats: ['El docente explica el concepto paso a paso.', 'El foco visual recorre los elementos clave.'],
        }),
      },
      {
        id: 'scene-3',
        title: 'Escena 3 · Practica guiada',
        summary: 'Pasa de la explicacion a la interaccion guiada y al razonamiento aplicado.',
        beats: [
          'La mesa de dialogo abre una consigna de discusion.',
          'La pizarra anota la ruta de resolucion.',
          'El sistema deja una pausa para entrada o pregunta por voz.',
        ],
        visual: buildSceneVisual({
          language: draft.language,
          sceneIndex: 2,
          title: 'Escena 3 · Practica guiada',
          summary: 'Pasa de la explicacion a la interaccion guiada y al razonamiento aplicado.',
          beats: ['La mesa de dialogo abre una consigna de discusion.', 'La pizarra anota la ruta de resolucion.'],
        }),
      },
      {
        id: 'scene-4',
        title: 'Escena 4 · Cierre y extension',
        summary: 'Resume, refuerza y propone una actividad para continuar aprendiendo.',
        beats: [
          'El docente resume los tres aprendizajes clave.',
          'El asistente propone una actividad de practica.',
          'El aula guarda una tarjeta breve de notas.',
        ],
        visual: buildSceneVisual({
          language: draft.language,
          sceneIndex: 3,
          title: 'Escena 4 · Cierre y extension',
          summary: 'Resume, refuerza y propone una actividad para continuar aprendiendo.',
          beats: ['El docente resume los tres aprendizajes clave.', 'El aula guarda una tarjeta breve de notas.'],
        }),
      },
    ];
  }

  return [
    {
      id: 'scene-1',
      title: 'Scene 1 · Welcome and framing',
      summary: `Introduce ${topic} with a teacher-led hook and a one-minute overview.`,
      beats: [
        'Teacher greets the learner and states the lesson objective.',
        'Assistant highlights the real-world value of the topic.',
        'Canvas shows the agenda and expected outcome.',
      ],
      visual: buildSceneVisual({
        language: draft.language,
        sceneIndex: 0,
        title: 'Scene 1 · Welcome and framing',
        summary: `Introduce ${topic} with a teacher-led hook and a one-minute overview.`,
        beats: ['Teacher greets the learner and states the lesson objective.', 'Canvas shows the agenda and expected outcome.'],
      }),
    },
    {
      id: 'scene-2',
      title: 'Scene 2 · Core concept walkthrough',
      summary: 'Present the main concept with visual anchors and short explanations.',
      beats: [
        'Teacher explains the core idea step by step.',
        'Spotlight moves across key visual elements.',
        'Student agent asks a clarifying question.',
      ],
      visual: buildSceneVisual({
        language: draft.language,
        sceneIndex: 1,
        title: 'Scene 2 · Core concept walkthrough',
        summary: 'Present the main concept with visual anchors and short explanations.',
        beats: ['Teacher explains the core idea step by step.', 'Spotlight moves across key visual elements.'],
      }),
    },
    {
      id: 'scene-3',
      title: 'Scene 3 · Guided practice',
      summary: 'Shift from lecture into coached interaction and applied reasoning.',
      beats: [
        'Roundtable opens a discussion prompt.',
        'Whiteboard annotates the solution path.',
        'System pauses for learner input or voice question.',
      ],
      visual: buildSceneVisual({
        language: draft.language,
        sceneIndex: 2,
        title: 'Scene 3 · Guided practice',
        summary: 'Shift from lecture into coached interaction and applied reasoning.',
        beats: ['Roundtable opens a discussion prompt.', 'Whiteboard annotates the solution path.'],
      }),
    },
    {
      id: 'scene-4',
      title: 'Scene 4 · Wrap-up and extension',
      summary: 'Summarize, reinforce, and suggest a next-step task.',
      beats: [
        'Teacher summarizes the three takeaways.',
        'Assistant proposes a practice activity.',
        'Classroom records a short notes card.',
      ],
      visual: buildSceneVisual({
        language: draft.language,
        sceneIndex: 3,
        title: 'Scene 4 · Wrap-up and extension',
        summary: 'Summarize, reinforce, and suggest a next-step task.',
        beats: ['Teacher summarizes the three takeaways.', 'Classroom records a short notes card.'],
      }),
    },
  ];
}

export function buildScenesFromPptPreview(preview: PptPreviewSnapshot): GeneratedScene[] {
  return preview.slides.map((slide, index) => {
    const title = slide.title || `Scene ${index + 1}`;
    const summary = slide.narration || slide.bullets[0] || `Slide ${index + 1}`;
    const beats = (slide.bullets || []).slice(0, 6);

    return {
      id: `scene-${index + 1}`,
      title,
      summary,
      beats,
      visual: buildSceneVisual({
        language: preview.language,
        sceneIndex: index,
        title,
        summary,
        beats,
      }),
    };
  });
}

export function buildAgentsFromDraft(draft: CourseDraft): GeneratedAgent[] {
  const isZh = draft.language === 'zh-CN';
  const isEs = draft.language === 'es-ES';
  const topic = draft.requirement.split(/[\n。.!?]/)[0]?.trim() || (isZh ? '该主题' : isEs ? 'este tema' : 'this topic');
  const zhAgentNames: Record<string, string> = {
    'agent-teacher': 'AI 教师',
    'agent-assistant': 'AI 助教',
    'agent-curious-student': '好奇学生',
    'agent-note-taker': '笔记员',
    'agent-debater': '批判思考者',
  };
  const zhAgentPersonas: Record<string, string> = {
    'agent-teacher': '结构化讲解者，善于把复杂知识拆解为清晰步骤。',
    'agent-assistant': '学习支持者，负责补充解释、管理节奏并答疑。',
    'agent-curious-student': '提问驱动者，通过关键问题暴露学习盲点。',
    'agent-note-taker': '信息整理者，提炼结论并输出可复习要点。',
    'agent-debater': '批判思考者，提出反例与边界条件促进深度理解。',
  };
  const esAgentNames: Record<string, string> = {
    'agent-teacher': 'Docente IA',
    'agent-assistant': 'Asistente IA',
    'agent-curious-student': 'Estudiante curioso',
    'agent-note-taker': 'Tomador de notas',
    'agent-debater': 'Pensador critico',
  };
  const esAgentPersonas: Record<string, string> = {
    'agent-teacher': 'Explicador estructurado que divide ideas complejas en pasos claros.',
    'agent-assistant': 'Apoyo de aprendizaje para ampliar explicaciones, ritmo y dudas.',
    'agent-curious-student': 'Impulsa preguntas clave para descubrir vacios de comprension.',
    'agent-note-taker': 'Organiza informacion y resume puntos para repaso.',
    'agent-debater': 'Propone contraejemplos y limites para profundizar la comprension.',
  };

  return resolveAgentsFromDraft(draft).map((agent) => ({
    ...agent,
    name: isZh ? (zhAgentNames[agent.id] || agent.name) : isEs ? (esAgentNames[agent.id] || agent.name) : agent.name,
    persona: isZh
      ? `${zhAgentPersonas[agent.id] || '课堂协作者。'} 重点围绕“${topic}”组织讲解与互动。`
      : isEs
        ? `${esAgentPersonas[agent.id] || 'Colaborador del aula.'} Se centra en ${topic}.`
      : `${agent.persona} Focuses on ${topic}.`,
  }));
}

export function buildSourcesFromDraft(draft: CourseDraft): ResearchSource[] {
  const topic = encodeURIComponent(draft.requirement.slice(0, 80));
  const sources: ResearchSource[] = [];

  if (draft.webSearch) {
    sources.push(
      {
        id: 'source-web-1',
        title: 'Background article for lesson grounding',
        url: `https://example.com/search?q=${topic}`,
        kind: 'web',
      },
      {
        id: 'source-web-2',
        title: 'Reference notes and supporting explanation',
        url: `https://example.org/context?q=${topic}`,
        kind: 'web',
      },
    );
  }

  if (draft.includeVideoSearch) {
    sources.push({
      id: 'source-video-1',
      title: 'Suggested video reference clip',
      url: `https://video.example.com/watch?q=${topic}`,
      kind: 'video',
    });
  }

  return sources;
}

export function buildClassroomPayload(
  classroomId: string,
  classroomTitle: string,
  draft: CourseDraft,
  options?: {
    scenes?: GeneratedScene[];
  },
): ClassroomPayload {
  const scenes = options?.scenes && options.scenes.length > 0
    ? options.scenes
    : buildScenesFromDraft(draft);
  const agents = buildAgentsFromDraft(draft);
  const sources = buildSourcesFromDraft(draft);

  return {
    id: classroomId,
    title: classroomTitle,
    subject: draft.language === 'zh-CN' ? 'AI 课堂' : draft.language === 'es-ES' ? 'Clase de IA' : 'AI Lesson',
    updatedAt: Date.now(),
    sceneCount: scenes.length,
    scenes,
    agents,
    sources,
    maxDiscussionRounds: draft.agentConfig?.maxDiscussionRounds,
    interaction: createEmptyClassroomInteractionSession(),
  };
}

export function buildPdfAnalysisFromDraft(draft: CourseDraft): PdfAnalysisResult {
  const topic = draft.requirement.split(/[\n。.!?]/)[0]?.trim() || 'Untitled lesson';
  const fileSizeText = draft.pdfSizeBytes
    ? ` (${(draft.pdfSizeBytes / (1024 * 1024)).toFixed(2)} MB)`
    : '';

  return {
    documentName: draft.pdfName ? `${draft.pdfName}${fileSizeText}` : 'No uploaded document',
    summary: `${topic} source packet extracted into teaching notes, examples, and reference constraints.`,
    warnings: draft.pdfName
      ? [
          'Large figures are converted into textual descriptions for the MVP pipeline.',
          draft.pdfSizeBytes
            ? `Attached PDF metadata captured: ${(draft.pdfSizeBytes / 1024).toFixed(0)} KB.`
            : 'Attached PDF metadata captured.',
        ]
      : [],
  };
}

export function buildWebSearchResultFromDraft(draft: CourseDraft): WebSearchResult {
  const sources = buildSourcesFromDraft(draft);
  const topic = draft.requirement.split(/[\n。.!?]/)[0]?.trim() || 'the requested topic';

  return {
    context: `Collected background context for ${topic}, including definitions, examples, and one related video reference.`,
    sources,
  };
}

export function buildSceneContentFromDraft(
  draft: CourseDraft,
  index: number,
  sources: ResearchSource[] = [],
): SceneContentResult {
  const scenes = buildScenesFromDraft(draft);
  const scene = scenes[index] ?? scenes[0];

  return {
    title: scene.title,
    summary: `${scene.summary} ${sources.length > 0 ? `Grounded by ${sources.length} supporting source(s).` : ''}`.trim(),
    beats: scene.beats,
  };
}

export function buildSceneActionsFromContent(content: SceneContentResult): SceneActionResult {
  return {
    actions: [
      `speech:${content.title}`,
      'spotlight:key-visual',
      'discussion:checkpoint-question',
      'whiteboard:summary-note',
    ],
  };
}

export function buildExternalVideoResultsFromDraft(draft: CourseDraft): ExternalVideoResult[] {
  const topic = draft.requirement.split(/[\n。.!?]/)[0]?.trim() || 'lesson topic';
  const topicToken = encodeURIComponent(topic.slice(0, 60));

  return [
    {
      id: 'ext-video-1',
      title: `${topic} explained in 10 minutes`,
      platform: 'YouTube',
      url: `https://www.youtube.com/results?search_query=${topicToken}`,
      durationSec: 620,
      relevance: 0.93,
    },
    {
      id: 'ext-video-2',
      title: `${topic} visual intuition and examples`,
      platform: 'Bilibili',
      url: `https://search.bilibili.com/all?keyword=${topicToken}`,
      durationSec: 810,
      relevance: 0.89,
    },
  ];
}

export function buildInternalVideoChunksFromDraft(draft: CourseDraft): InternalVideoChunkResult[] {
  const topic = draft.requirement.split(/[\n。.!?]/)[0]?.trim() || 'requested topic';

  return [
    {
      id: 'internal-chunk-1',
      libraryVideoId: 'library-teaching-archive-01',
      title: `Archived lecture: ${topic}`,
      startSec: 75,
      endSec: 168,
      summary: 'Clear conceptual setup with one practical analogy and pacing suitable for intro scenes.',
      relevance: 0.91,
    },
    {
      id: 'internal-chunk-2',
      libraryVideoId: 'library-teaching-archive-07',
      title: `${topic} worked example clip`,
      startSec: 240,
      endSec: 356,
      summary: 'Step-by-step walkthrough matching guided practice scene structure.',
      relevance: 0.87,
    },
  ];
}

export function buildVideoGenerationTaskFromDraft(
  draft: CourseDraft,
  mode: 'local-ppt-slideshow' = 'local-ppt-slideshow',
): VideoGenerationTask {
  const topic = resolveVideoPrompt(draft).split(/[\n。.!?]/)[0]?.trim() || 'lesson concept';
  const now = Date.now();

  return {
    id: `video-task-${Math.random().toString(36).slice(2, 10)}`,
    status: 'queued',
    progress: 0,
    mode,
    activeEngine: 'local-workspace',
    renderEngine: 'remotion',
    prompt: `Generate a concise educational explainer clip for: ${topic}`,
    createdAt: now,
    updatedAt: now,
  };
}
