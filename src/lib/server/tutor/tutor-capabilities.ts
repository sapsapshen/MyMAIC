/**
 * TutorBot Capabilities — Phase 3
 *
 * High-level tutoring capabilities that compose tools and memory.
 */

import { getOrCreateLearnerProfile, updateLearnerProfile } from '@/lib/server/memory';
import { retrieveFromKnowledgeBase } from '@/lib/server/knowledge-hub';
import type { TutorCapability } from './tutor-bot';

type LearningInsightsLanguage = 'zh-CN' | 'en-US' | 'es-ES';
type LearningReadinessLevel = 'support' | 'core' | 'stretch';
type LearningPlanTier = 'support' | 'core' | 'stretch';

export interface LearningInsightsInput {
  learnerId: string;
  uiLanguage?: LearningInsightsLanguage;
  classroomContext?: {
    classroomId?: string;
    classroomTitle?: string;
    subject?: string;
    scenes?: Array<{
      title: string;
      summary?: string;
    }>;
    sources?: Array<{
      title: string;
      kind?: string;
    }>;
    transcript?: Array<{
      speaker: string;
      role?: 'teacher' | 'assistant' | 'student';
      text: string;
    }>;
    agents?: Array<{
      name?: string;
      role: 'teacher' | 'assistant' | 'student';
    }>;
  };
  diagnosisSummary?: {
    concept: string;
    total: number;
    correct: number;
    masteryLevel: 'weak' | 'developing' | 'strong';
  };
  quizScore?: {
    score: number;
    totalPoints: number;
    percentage: number;
    weakAreas: string[];
  };
}

export interface LearningInsightsResult {
  readinessLevel: LearningReadinessLevel;
  readinessLabel: string;
  summary: string;
  evidence: string[];
  focusConcepts: string[];
  classSignals: string[];
  differentiatedPlan: Array<{
    tier: LearningPlanTier;
    title: string;
    objective: string;
    teacherMoves: string[];
    learnerTask: string;
    triggerPrompt: string;
  }>;
  recommendedAction: {
    type: 'chat' | 'quiz' | 'cowriter';
    label: string;
    prompt: string;
  };
}

function dedupeValues(values: string[]): string[] {
  const seen = new Set<string>();

  return values.filter((value) => {
    const normalized = value.trim();
    const key = normalized.toLowerCase();
    if (!normalized || seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

function getLearningInsightsCopy(language: LearningInsightsLanguage) {
  if (language === 'en-US') {
    return {
      fallbackConcept: 'the current lesson focus',
      readiness: {
        support: 'Support needed',
        core: 'Ready to consolidate',
        stretch: 'Ready to extend',
      },
      summary: {
        support: (concept: string) => `The learner should rebuild ${concept} with a slower, more explicit teacher-guided sequence before moving on.`,
        core: (concept: string) => `The learner is ready to stabilize ${concept} through short practice and one more round of guided explanation.`,
        stretch: (concept: string) => `The learner can now extend ${concept} into transfer, comparison, and expression tasks rather than more basic repetition.`,
      },
      evidence: {
        classroom: (title: string) => `Linked classroom context: ${title}`,
        subject: (subject: string) => `Current subject anchor: ${subject}`,
        weakConcepts: (concepts: string[]) => `Profile weak concepts: ${concepts.join(', ')}`,
        masteredConcepts: (concepts: string[]) => `Profile mastered concepts: ${concepts.join(', ')}`,
        preferredStyle: (style: string) => `Preferred learning style: ${style}`,
        diagnosis: (concept: string, correct: number, total: number, mastery: string) => `Diagnosis on ${concept}: ${correct}/${total} correct, mastery ${mastery}`,
        quiz: (percentage: number, weakAreas: string[]) => `Quick quiz score: ${percentage}%, missed prompts ${weakAreas.join(', ')}`,
      },
      signal: {
        scenes: (titles: string[]) => `Recent lesson scenes: ${titles.join(' / ')}`,
        transcript: (speaker: string, text: string) => `${speaker}: ${text}`,
      },
      styleMove: {
        'step-by-step': 'Break the explanation into three explicit steps and verify each step before continuing.',
        'overview-first': 'Start from the full map of the idea before drilling into one example.',
        'analogy-driven': 'Anchor the explanation in one familiar analogy before using formal language.',
        'practice-heavy': 'Alternate one short teacher demo with one quick learner attempt.',
      },
      tierTitle: {
        support: 'Support lane',
        core: 'On-level lane',
        stretch: 'Stretch lane',
      },
      tierObjective: {
        support: (concept: string) => `Rebuild the core meaning of ${concept} with concrete scaffolds.`,
        core: (concept: string) => `Stabilize ${concept} in familiar but slightly varied exercises.`,
        stretch: (concept: string) => `Extend ${concept} through transfer, comparison, or explanation output.`,
      },
      teacherMoves: {
        support: (concept: string, styleMove: string) => [
          `Model one solved example focused only on ${concept}.`,
          styleMove,
          'Pause after each micro-step and ask the learner to restate the logic in plain words.',
        ],
        core: (concept: string, styleMove: string) => [
          `Use one worked example and one near-transfer task around ${concept}.`,
          styleMove,
          'Ask the learner to compare the correct method with a common mistake from class.',
        ],
        stretch: (concept: string) => [
          `Ask the learner to explain ${concept} to a peer using their own structure.`,
          'Introduce one contrast case or mixed-condition question.',
          'Turn the explanation into a short summary or mini note for retrieval practice.',
        ],
      },
      learnerTask: {
        support: (concept: string) => `Complete one guided example on ${concept}, then restate the rule without looking at notes.`,
        core: (concept: string) => `Solve two short problems on ${concept} and explain why the correct method works.`,
        stretch: (concept: string) => `Create a brief comparison, summary, or teach-back on ${concept} and apply it in a new context.`,
      },
      triggerPrompt: {
        support: (concept: string) => `Use Mentor Pal to reteach ${concept} in a slower, step-by-step way, then ask one quick check question.`,
        core: (concept: string) => `Use Mentor Pal to review ${concept}, contrast it with one common mistake, and finish with a short practice item.`,
        stretch: (concept: string) => `Use Mentor Pal to extend ${concept} with a transfer example, then ask the learner to summarize it in their own words.`,
      },
      recommendedAction: {
        support: (concept: string) => ({
          type: 'chat' as const,
          label: 'Open guided reteaching in chat',
          prompt: `Reteach ${concept} in a calm step-by-step way, surface the likely misconception, and end with one short check question.`,
        }),
        core: (concept: string) => ({
          type: 'quiz' as const,
          label: 'Build a targeted quiz',
          prompt: concept,
        }),
        stretch: (concept: string) => ({
          type: 'cowriter' as const,
          label: 'Draft tiered revision notes',
          prompt: `Create differentiated revision notes for ${concept} with support, on-level, and stretch tasks.`,
        }),
      },
    };
  }

  if (language === 'es-ES') {
    return {
      fallbackConcept: 'el foco actual de la clase',
      readiness: {
        support: 'Necesita refuerzo',
        core: 'Listo para consolidar',
        stretch: 'Listo para ampliar',
      },
      summary: {
        support: (concept: string) => `Conviene reconstruir ${concept} con una secuencia mas lenta y guiada antes de seguir avanzando.`,
        core: (concept: string) => `El estudiante puede consolidar ${concept} con practica breve y una ronda mas de explicacion guiada.`,
        stretch: (concept: string) => `El estudiante ya puede ampliar ${concept} con tareas de transferencia, comparacion y expresion.`,
      },
      evidence: {
        classroom: (title: string) => `Contexto de aula vinculado: ${title}`,
        subject: (subject: string) => `Ancla tematica actual: ${subject}`,
        weakConcepts: (concepts: string[]) => `Conceptos fragiles en el perfil: ${concepts.join(', ')}`,
        masteredConcepts: (concepts: string[]) => `Conceptos ya dominados: ${concepts.join(', ')}`,
        preferredStyle: (style: string) => `Estilo de aprendizaje preferido: ${style}`,
        diagnosis: (concept: string, correct: number, total: number, mastery: string) => `Diagnostico sobre ${concept}: ${correct}/${total} correctas, dominio ${mastery}`,
        quiz: (percentage: number, weakAreas: string[]) => `Resultado del quiz rapido: ${percentage}%, preguntas falladas ${weakAreas.join(', ')}`,
      },
      signal: {
        scenes: (titles: string[]) => `Escenas recientes de la clase: ${titles.join(' / ')}`,
        transcript: (speaker: string, text: string) => `${speaker}: ${text}`,
      },
      styleMove: {
        'step-by-step': 'Divide la explicacion en tres pasos visibles y valida cada paso antes de seguir.',
        'overview-first': 'Empieza por el mapa completo de la idea antes de bajar al detalle.',
        'analogy-driven': 'Usa una analogia familiar antes del lenguaje formal.',
        'practice-heavy': 'Alterna una demostracion corta con un intento rapido del estudiante.',
      },
      tierTitle: {
        support: 'Carril de apoyo',
        core: 'Carril base',
        stretch: 'Carril de ampliacion',
      },
      tierObjective: {
        support: (concept: string) => `Reconstruir ${concept} con apoyos concretos.`,
        core: (concept: string) => `Consolidar ${concept} en ejercicios familiares con una pequena variacion.`,
        stretch: (concept: string) => `Extender ${concept} mediante transferencia, comparacion o explicacion.`,
      },
      teacherMoves: {
        support: (concept: string, styleMove: string) => [
          `Modela un ejemplo resuelto centrado solo en ${concept}.`,
          styleMove,
          'Detente tras cada micro-paso y pide al estudiante que lo reformule con palabras sencillas.',
        ],
        core: (concept: string, styleMove: string) => [
          `Usa un ejemplo resuelto y una tarea de casi-transferencia sobre ${concept}.`,
          styleMove,
          'Pide al estudiante que compare el metodo correcto con un error frecuente visto en clase.',
        ],
        stretch: (concept: string) => [
          `Pide al estudiante que explique ${concept} a un companero con su propia estructura.`,
          'Introduce un caso de contraste o una pregunta con condiciones mezcladas.',
          'Convierte la explicacion en un resumen breve o mini-apunte para recuperacion activa.',
        ],
      },
      learnerTask: {
        support: (concept: string) => `Completa un ejemplo guiado sobre ${concept} y luego reexplica la regla sin mirar apuntes.`,
        core: (concept: string) => `Resuelve dos ejercicios cortos sobre ${concept} y explica por que funciona el metodo correcto.`,
        stretch: (concept: string) => `Prepara una comparacion, resumen o mini explicacion sobre ${concept} y aplicalo en un contexto nuevo.`,
      },
      triggerPrompt: {
        support: (concept: string) => `Usa Mentor Pal para reexplicar ${concept} de forma lenta y guiada, y termina con una pregunta breve de comprobacion.`,
        core: (concept: string) => `Usa Mentor Pal para repasar ${concept}, contrastarlo con un error comun y cerrar con una practica corta.`,
        stretch: (concept: string) => `Usa Mentor Pal para ampliar ${concept} con un ejemplo de transferencia y luego pide un resumen en palabras propias.`,
      },
      recommendedAction: {
        support: (concept: string) => ({
          type: 'chat' as const,
          label: 'Abrir reexplicacion guiada',
          prompt: `Reexplica ${concept} paso a paso, detecta la confusion mas probable y termina con una pregunta breve de comprobacion.`,
        }),
        core: (concept: string) => ({
          type: 'quiz' as const,
          label: 'Crear quiz focalizado',
          prompt: concept,
        }),
        stretch: (concept: string) => ({
          type: 'cowriter' as const,
          label: 'Redactar notas diferenciadas',
          prompt: `Crea notas de repaso diferenciadas para ${concept} con tareas de apoyo, base y ampliacion.`,
        }),
      },
    };
  }

  return {
    fallbackConcept: '当前课堂核心概念',
    readiness: {
      support: '需要补弱',
      core: '适合稳固',
      stretch: '可以拓展',
    },
    summary: {
      support: (concept: string) => `当前更适合围绕“${concept}”做慢节奏、显性化的补弱讲解，再进入下一步练习。`,
      core: (concept: string) => `当前可以围绕“${concept}”做稳固练习，并补一轮针对性的讲解与迁移。`,
      stretch: (concept: string) => `当前可以把“${concept}”推进到迁移、比较和表达任务，而不只是重复基础练习。`,
    },
    evidence: {
      classroom: (title: string) => `关联课堂：${title}`,
      subject: (subject: string) => `当前主题锚点：${subject}`,
      weakConcepts: (concepts: string[]) => `画像中的薄弱概念：${concepts.join('、')}`,
      masteredConcepts: (concepts: string[]) => `画像中的稳固概念：${concepts.join('、')}`,
      preferredStyle: (style: string) => `偏好学习方式：${style}`,
      diagnosis: (concept: string, correct: number, total: number, mastery: string) => `诊断结果“${concept}”：${correct}/${total} 正确，掌握度 ${mastery}`,
      quiz: (percentage: number, weakAreas: string[]) => `速测得分：${percentage}%，答错题目：${weakAreas.join('、')}`,
    },
    signal: {
      scenes: (titles: string[]) => `最近课堂场景：${titles.join(' / ')}`,
      transcript: (speaker: string, text: string) => `${speaker}：${text}`,
    },
    styleMove: {
      'step-by-step': '把讲解拆成三个可见步骤，每一步都先确认再继续。',
      'overview-first': '先给完整知识地图，再下钻到具体例子。',
      'analogy-driven': '先用一个熟悉类比搭桥，再进入正式表述。',
      'practice-heavy': '每讲一小段就立刻配一个短练习。',
    },
    tierTitle: {
      support: '托底层',
      core: '标准层',
      stretch: '拓展层',
    },
    tierObjective: {
      support: (concept: string) => `用更具体的支架重新建立“${concept}”的核心理解。`,
      core: (concept: string) => `在熟悉但略有变化的题型里稳固“${concept}”。`,
      stretch: (concept: string) => `把“${concept}”推进到迁移、比较或输出表达。`,
    },
    teacherMoves: {
      support: (concept: string, styleMove: string) => [
        `先示范一个只围绕“${concept}”的标准例题。`,
        styleMove,
        '每完成一个微步骤，就要求学生用自己的话复述判断依据。',
      ],
      core: (concept: string, styleMove: string) => [
        `围绕“${concept}”安排 1 个讲解例题和 1 个近迁移练习。`,
        styleMove,
        '让学生比较正确方法与课堂中出现过的典型误区。',
      ],
      stretch: (concept: string) => [
        `让学生尝试把“${concept}”讲给同伴听，并说明关键判断点。`,
        '补一个对比情境或混合条件问题，观察是否能迁移。',
        '要求学生把讲解压缩成简短总结，形成可回忆的提纲。',
      ],
    },
    learnerTask: {
      support: (concept: string) => `先完成 1 个带支架的“${concept}”例题，再不看提示复述规则。`,
      core: (concept: string) => `完成 2 个围绕“${concept}”的短题，并解释为什么这个方法成立。`,
      stretch: (concept: string) => `围绕“${concept}”做一份比较、总结或小型讲解，并迁移到新情境。`,
    },
    triggerPrompt: {
      support: (concept: string) => `请用更慢、更分步的方式重新讲解“${concept}”，指出最可能的误解，并在最后补一个确认问题。`,
      core: (concept: string) => `请围绕“${concept}”先复盘核心方法，再对比一个常见误区，最后出一道短练习。`,
      stretch: (concept: string) => `请把“${concept}”扩展到一个迁移情境，并要求学生用自己的话做简短总结。`,
    },
    recommendedAction: {
      support: (concept: string) => ({
        type: 'chat' as const,
        label: '带回对话区补讲',
        prompt: `请围绕“${concept}”做一轮更慢的分步补讲，明确误解点，并在结尾补一个确认问题。`,
      }),
      core: (concept: string) => ({
        type: 'quiz' as const,
        label: '生成针对性速测',
        prompt: concept,
      }),
      stretch: (concept: string) => ({
        type: 'cowriter' as const,
        label: '生成分层复习提纲',
        prompt: `请围绕“${concept}”生成包含托底层、标准层、拓展层任务的分层复习提纲。`,
      }),
    },
  };
}

function resolveReadinessLevel(input: LearningInsightsInput, weakSignalCount: number): LearningReadinessLevel {
  const diagnosisLevel = input.diagnosisSummary?.masteryLevel;
  const quizPercentage = input.quizScore?.percentage;

  if (diagnosisLevel === 'weak' || (typeof quizPercentage === 'number' && quizPercentage < 60) || weakSignalCount >= 3) {
    return 'support';
  }

  if (
    diagnosisLevel === 'strong'
    && (typeof quizPercentage !== 'number' || quizPercentage >= 85)
    && weakSignalCount <= 1
  ) {
    return 'stretch';
  }

  return 'core';
}

function countRelevantProfileWeaknesses(input: LearningInsightsInput, weakConcepts: string[]): number {
  const contextTokens = dedupeValues([
    input.diagnosisSummary?.concept || '',
    input.classroomContext?.subject || '',
    input.classroomContext?.classroomTitle || '',
    ...(input.classroomContext?.scenes || []).map((scene) => scene.title),
  ]).map((token) => token.toLowerCase());

  if (contextTokens.length === 0) {
    return Math.min(weakConcepts.length, 1);
  }

  return weakConcepts.filter((concept) => {
    const normalized = concept.trim().toLowerCase();
    return contextTokens.some((token) => normalized.includes(token) || token.includes(normalized));
  }).length;
}

export async function generateLearningInsights(input: LearningInsightsInput): Promise<LearningInsightsResult> {
  const language = input.uiLanguage ?? 'zh-CN';
  const copy = getLearningInsightsCopy(language);
  const profile = await getOrCreateLearnerProfile(input.learnerId);
  const classroomContext = input.classroomContext;
  const focusConcepts = dedupeValues([
    input.diagnosisSummary?.concept || '',
    classroomContext?.subject || '',
    ...(classroomContext?.scenes || []).slice(0, 2).map((scene) => scene.title),
    ...profile.weakConcepts,
  ]).slice(0, 4);
  const primaryConcept = focusConcepts[0] || classroomContext?.classroomTitle || classroomContext?.subject || copy.fallbackConcept;
  const relevantProfileWeakCount = countRelevantProfileWeaknesses(input, profile.weakConcepts);
  const weakSignalCount = relevantProfileWeakCount
    + ((input.quizScore?.weakAreas.length || 0) > 0 ? 1 : 0)
    + (input.diagnosisSummary?.masteryLevel === 'weak'
      ? 2
      : input.diagnosisSummary?.masteryLevel === 'developing'
        ? 1
        : 0);
  const readinessLevel = resolveReadinessLevel(input, weakSignalCount);
  const readinessLabel = copy.readiness[readinessLevel];
  const styleMove = copy.styleMove[profile.preferredStyle];

  const evidence = dedupeValues([
    classroomContext?.classroomTitle ? copy.evidence.classroom(classroomContext.classroomTitle) : '',
    classroomContext?.subject ? copy.evidence.subject(classroomContext.subject) : '',
    profile.weakConcepts.length > 0 ? copy.evidence.weakConcepts(profile.weakConcepts.slice(0, 4)) : '',
    profile.masteredConcepts.length > 0 ? copy.evidence.masteredConcepts(profile.masteredConcepts.slice(0, 3)) : '',
    copy.evidence.preferredStyle(profile.preferredStyle),
    input.diagnosisSummary
      ? copy.evidence.diagnosis(
          input.diagnosisSummary.concept,
          input.diagnosisSummary.correct,
          input.diagnosisSummary.total,
          input.diagnosisSummary.masteryLevel,
        )
      : '',
    input.quizScore
      ? copy.evidence.quiz(input.quizScore.percentage, input.quizScore.weakAreas.slice(0, 3))
      : '',
  ]).slice(0, 5);

  const classSignals = dedupeValues([
    classroomContext?.scenes && classroomContext.scenes.length > 0
      ? copy.signal.scenes(classroomContext.scenes.slice(0, 3).map((scene) => scene.title))
      : '',
    ...(classroomContext?.transcript || [])
      .filter((turn) => turn.text.trim())
      .slice(-2)
      .map((turn) => copy.signal.transcript(turn.speaker, turn.text)),
  ]).slice(0, 3);

  const differentiatedPlan = (['support', 'core', 'stretch'] as LearningPlanTier[]).map((tier) => ({
    tier,
    title: copy.tierTitle[tier],
    objective: copy.tierObjective[tier](primaryConcept),
    teacherMoves: copy.teacherMoves[tier](primaryConcept, styleMove),
    learnerTask: copy.learnerTask[tier](primaryConcept),
    triggerPrompt: copy.triggerPrompt[tier](primaryConcept),
  }));

  return {
    readinessLevel,
    readinessLabel,
    summary: copy.summary[readinessLevel](primaryConcept),
    evidence,
    focusConcepts,
    classSignals,
    differentiatedPlan,
    recommendedAction: copy.recommendedAction[readinessLevel](primaryConcept),
  };
}

export interface CapabilityDescriptor {
  id: TutorCapability;
  name: string;
  description: string;
  icon: string;
}

export const TUTOR_CAPABILITIES: CapabilityDescriptor[] = [
  {
    id: 'post-class-qna',
    name: '课后答疑',
    description: 'Ask follow-up questions about classroom content',
    icon: 'message-circle',
  },
  {
    id: 'weakness-diagnosis',
    name: '薄弱点诊断',
    description: 'Identify and work through weak concepts',
    icon: 'stethoscope',
  },
  {
    id: 'review-quiz',
    name: '复习测验',
    description: 'Spaced-repetition quizzes targeting weak areas',
    icon: 'clipboard-check',
  },
  {
    id: 'deep-research',
    name: '深度研究',
    description: 'Explore topics beyond the classroom material',
    icon: 'search',
  },
  {
    id: 'socratic-dialogue',
    name: '苏格拉底追问',
    description: 'Challenge assumptions with deeper questions instead of direct answers',
    icon: 'sparkles',
  },
];

export function getCapabilityDescriptor(id: TutorCapability): CapabilityDescriptor | undefined {
  return TUTOR_CAPABILITIES.find((c) => c.id === id);
}

export function listCapabilities(): CapabilityDescriptor[] {
  return TUTOR_CAPABILITIES;
}

/**
 * Analyze quiz results and update learner profile weak concepts.
 */
export async function analyzeQuizResults(
  learnerId: string,
  quizResults: Array<{ topic: string; correct: boolean; question: string }>,
): Promise<{ updatedWeakConcepts: string[]; newMastered: string[] }> {
  const profile = await getOrCreateLearnerProfile(learnerId);
  const weakSet = new Set(profile.weakConcepts);
  const masteredSet = new Set(profile.masteredConcepts);

  for (const result of quizResults) {
    if (!result.correct) {
      weakSet.add(result.topic);
      masteredSet.delete(result.topic);
    } else {
      // Require 2 consecutive correct answers to remove from weak
      const existingMastered = profile.masteredConcepts.includes(result.topic);
      if (!existingMastered && !weakSet.has(result.topic)) {
        masteredSet.add(result.topic);
      }
      if (existingMastered) {
        weakSet.delete(result.topic);
      }
    }
  }

  const updatedWeakConcepts = Array.from(weakSet);
  const newMastered = Array.from(masteredSet);

  await updateLearnerProfile(learnerId, {
    weakConcepts: updatedWeakConcepts,
    masteredConcepts: newMastered,
  });

  return { updatedWeakConcepts, newMastered };
}

/**
 * Recommend the best next capability based on learner profile.
 */
export async function recommendCapability(learnerId: string): Promise<TutorCapability> {
  const profile = await getOrCreateLearnerProfile(learnerId);

  if (profile.weakConcepts.length > 0) {
    return 'weakness-diagnosis';
  }
  if (profile.masteredConcepts.length > 0) {
    return 'review-quiz';
  }
  return 'post-class-qna';
}

/**
 * Generate a study plan based on learner profile and linked classroom content.
 */
export async function generateStudyPlan(
  learnerId: string,
  options: { knowledgeBaseId?: string; days?: number } = {},
): Promise<{ days: number; tasks: Array<{ day: number; topic: string; action: string; durationMin: number }> }> {
  const profile = await getOrCreateLearnerProfile(learnerId);
  const days = options.days ?? 7;

  let kbTopics: string[] = [];
  if (options.knowledgeBaseId) {
    const results = await retrieveFromKnowledgeBase(options.knowledgeBaseId, 'table of contents outline', { topK: 5 });
    kbTopics = results.map((r) => r.heading || r.text.slice(0, 40)).filter(Boolean);
  }

  const topics = profile.weakConcepts.length > 0
    ? profile.weakConcepts
    : kbTopics.length > 0
      ? kbTopics
      : ['Review recent material'];

  // Distribute topics across days
  const tasks: Array<{ day: number; topic: string; action: string; durationMin: number }> = [];
  for (let day = 1; day <= days; day++) {
    const topic = topics[(day - 1) % topics.length];
    tasks.push({
      day,
      topic,
      action: day % 3 === 0 ? 'Quiz review' : 'Study & practice',
      durationMin: 20,
    });
  }

  return { days, tasks };
}
