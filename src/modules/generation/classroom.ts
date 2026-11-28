import { z } from 'zod';
import { withLearnerProfile } from '@/lib/server/learner-profile';
import { createEmptyClassroomInteractionSession } from '@/lib/classroom-trace';
import {
  buildAgentsFromDraft,
  buildClassroomPayload,
  buildSceneVisual,
  buildScenesFromPptPreview,
} from '@/lib/mock';
import type {
  ClassroomPayload,
  CourseDraft,
  GeneratedAgent,
  GeneratedScene,
  PdfAnalysisResult,
  PptPreviewSnapshot,
  ResearchSource,
} from '@/lib/types';
import { isLlmConfigured, type LlmClient, deepSeekLlmClient } from '@/modules/kernel';

const AGENT_ROLES = ['teacher', 'assistant', 'student'] as const;

const classroomPlanSchema = z.object({
  subject: z.string().trim().min(1).max(120).optional(),
  scenes: z.array(z.object({
    title: z.string().trim().min(1).max(180),
    summary: z.string().trim().min(1).max(900),
    beats: z.array(z.string().trim().min(1).max(400)).min(2).max(8),
  })).min(3).max(8),
  agents: z.array(z.object({
    role: z.enum(AGENT_ROLES),
    name: z.string().trim().min(1).max(80),
    persona: z.string().trim().min(1).max(400),
  })).min(2).max(6).optional(),
});

export type ClassroomPlan = z.infer<typeof classroomPlanSchema>;

export type ClassroomGenerationEngine = 'llm' | 'deck' | 'deterministic';

export interface ClassroomGenerationInput {
  classroomId: string;
  classroomTitle: string;
  draft: CourseDraft;
  sources?: ResearchSource[];
  parsedPdf?: PdfAnalysisResult | null;
  pptPreview?: PptPreviewSnapshot | null;
  /** 学习者 ID：带上时课堂设计会照顾这个人的已知水平与误区。 */
  learnerId?: string;
}

export interface ClassroomGenerationResult {
  classroom: ClassroomPayload;
  engine: ClassroomGenerationEngine;
  warnings: string[];
}

export interface ClassroomGeneratorDeps {
  llm?: Pick<LlmClient, 'json'>;
  env?: NodeJS.ProcessEnv;
  onStep?: (stepId: 'agent-generation' | 'outline' | 'slide-content' | 'actions', message: string) => void;
}

const LANGUAGE_NAMES: Record<CourseDraft['language'], string> = {
  'zh-CN': 'Simplified Chinese',
  'en-US': 'English',
  'es-ES': 'Spanish',
};

const ROLE_ACCENTS: Record<(typeof AGENT_ROLES)[number], string> = {
  teacher: '#4f46e5',
  assistant: '#0e7490',
  student: '#b45309',
};

function normalizeSources(sources: ResearchSource[] | undefined): ResearchSource[] {
  if (!sources?.length) return [];
  const seen = new Set<string>();
  return sources
    .filter((source) => {
      if (!source.url || seen.has(source.url)) return false;
      seen.add(source.url);
      return true;
    })
    .slice(0, 12);
}

function buildPrompt(input: ClassroomGenerationInput, sources: ResearchSource[]): string {
  const { draft, parsedPdf, pptPreview } = input;
  const sourceLines = sources.length
    ? sources.map((source, index) => `${index + 1}. [${source.kind}] ${source.title} — ${source.url}`).join('\n')
    : 'None';
  const deckLines = pptPreview?.slides?.length
    ? pptPreview.slides.map((slide, index) => `${index + 1}. ${slide.title}: ${slide.bullets.join(' | ')}`).join('\n')
    : 'None';


  // The summary loses the facts a lesson needs (names, numbers, experimental
  // details). The verbatim text is what the model can actually teach from.
  const material = [parsedPdf?.text, draft.uploadedPpt?.text]
    .filter((value): value is string => Boolean(value && value.trim()))
    .join('\n\n---\n\n')
    .slice(0, 16000);

  return [
    `Course requirement:\n${draft.requirement}`,
    `Output language: ${LANGUAGE_NAMES[draft.language]}`,
    parsedPdf?.summary ? `Source PDF summary:\n${parsedPdf.summary}` : 'Source PDF summary: none',
    `Web research sources:\n${sourceLines}`,
    `Uploaded deck outline:\n${deckLines}`,
    material ? `Uploaded material (authoritative -- use its facts, names and numbers):\n${material}` : 'Uploaded material: none',
    'Create a teachable classroom plan with 4-6 scenes. Each scene needs a title, a concise summary, and 3-5 concrete teaching beats.',
    'When uploaded material is present, every scene must use at least one specific fact from it; do not substitute generic textbook content.',
    'Also define 3-5 classroom agents: exactly one teacher, one assistant, and one to three students. Personas must be specific to this lesson.',
    'Return only JSON with this shape: {"subject": string, "scenes": [{"title": string, "summary": string, "beats": string[]}], "agents": [{"role": "teacher"|"assistant"|"student", "name": string, "persona": string}]}',
  ].join('\n\n');
}

function fallbackAgents(draft: CourseDraft): GeneratedAgent[] {
  return buildAgentsFromDraft(draft);
}

function buildAgents(plan: ClassroomPlan | null, draft: CourseDraft): GeneratedAgent[] {
  const templates = fallbackAgents(draft);
  if (!plan?.agents?.length) {
    return templates;
  }

  const teacherTemplate = templates.find((agent) => agent.role === 'teacher');
  const assistantTemplate = templates.find((agent) => agent.role === 'assistant');
  const studentTemplates = templates.filter((agent) => agent.role === 'student');
  const usedIds = new Set<string>();
  let studentIndex = 0;

  return plan.agents.map((agent, index) => {
    const template = agent.role === 'teacher'
      ? teacherTemplate
      : agent.role === 'assistant'
        ? assistantTemplate
        : studentTemplates[studentIndex++ % Math.max(studentTemplates.length, 1)];
    const id = template?.id && !usedIds.has(template.id) ? template.id : `agent-${agent.role}-${index + 1}`;
    usedIds.add(id);

    return {
      id,
      name: agent.name,
      role: agent.role,
      persona: agent.persona,
      accentColor: template?.accentColor ?? ROLE_ACCENTS[agent.role],
    };
  });
}

function buildScenesFromPlan(plan: ClassroomPlan, draft: CourseDraft): GeneratedScene[] {
  return plan.scenes.map((scene, index) => ({
    id: `scene-${index + 1}`,
    title: scene.title,
    summary: scene.summary,
    beats: scene.beats,
    visual: buildSceneVisual({
      language: draft.language,
      sceneIndex: index,
      title: scene.title,
      summary: scene.summary,
      beats: scene.beats,
    }),
  }));
}

function subjectFor(plan: ClassroomPlan | null, draft: CourseDraft): string {
  if (plan?.subject) return plan.subject;
  const firstLine = draft.requirement.split(/[\n。.!?]/)[0]?.trim();
  if (firstLine) return firstLine.slice(0, 80);
  if (draft.language === 'zh-CN') return 'AI 课堂';
  if (draft.language === 'es-ES') return 'Clase de IA';
  return 'AI Lesson';
}

function assembleClassroom(args: {
  input: ClassroomGenerationInput;
  scenes: GeneratedScene[];
  agents: GeneratedAgent[];
  sources: ResearchSource[];
  subject: string;
  engine: ClassroomGenerationEngine;
  warnings: string[];
}): ClassroomPayload {
  const { input, scenes, agents, sources, subject, engine, warnings } = args;
  const classroom: ClassroomPayload = {
    id: input.classroomId,
    title: input.classroomTitle,
    subject,
    updatedAt: Date.now(),
    sceneCount: scenes.length,
    scenes,
    agents,
    sources,
    maxDiscussionRounds: input.draft.agentConfig?.maxDiscussionRounds,
    interaction: createEmptyClassroomInteractionSession(),
    generation: {
      engine,
      warnings,
      generatedAt: Date.now(),
    },
  };

  return classroom;
}

export async function generateClassroom(
  input: ClassroomGenerationInput,
  deps: ClassroomGeneratorDeps = {},
): Promise<ClassroomGenerationResult> {
  const sources = normalizeSources(input.sources);
  const warnings: string[] = [];

  if (input.draft.pdfName && !input.parsedPdf) {
    warnings.push('A PDF was attached but no parsed content was available for generation.');
  }
  if (input.draft.webSearch && sources.length === 0) {
    warnings.push('Web research was enabled but returned no sources.');
  }

  deps.onStep?.('agent-generation', 'Assembling classroom roles');
  deps.onStep?.('outline', 'Planning the lesson arc');

  if (input.pptPreview?.slides?.length) {
    const agents = fallbackAgents(input.draft);
    const scenes = buildScenesFromPptPreview(input.pptPreview);
    deps.onStep?.('slide-content', 'Linking slides to classroom scenes');
    deps.onStep?.('actions', 'Preparing classroom interaction');
    return {
      classroom: assembleClassroom({
        input,
        scenes,
        agents,
        sources,
        subject: subjectFor(null, input.draft),
        engine: 'deck',
        warnings,
      }),
      engine: 'deck',
      warnings,
    };
  }

  const env = deps.env ?? process.env;
  const llm = deps.llm ?? deepSeekLlmClient;

  if (isLlmConfigured(env)) {
    try {
      const systemParts = await withLearnerProfile(
        [
          'You are an expert instructional designer building AI-native classrooms. '
          + 'Ground every scene in the supplied sources when they are relevant. '
          + 'Never invent citations or URLs. Return strict JSON only.',
        ],
        input.learnerId,
        { language: input.draft.language },
      );

      const rawPlan = await llm.json<unknown>([
        // 空行分隔：画像块以 `## ` 标题开头，紧贴上一段会被读成同一段。
        { role: 'system', content: systemParts.join('\n\n') },
        { role: 'user', content: buildPrompt(input, sources) },
      ], { temperature: 0.4, maxTokens: 2400, timeoutMs: 90_000 });

      const parsed = classroomPlanSchema.safeParse(rawPlan);
      if (!parsed.success) {
        throw new Error(`Classroom plan failed validation: ${parsed.error.issues.map((issue) => issue.path.join('.')).join(', ')}`);
      }

      const plan = parsed.data;
      deps.onStep?.('slide-content', 'Drafting visual scenes');
      const scenes = buildScenesFromPlan(plan, input.draft);
      const agents = buildAgents(plan, input.draft);
      deps.onStep?.('actions', 'Orchestrating teaching actions');

      return {
        classroom: assembleClassroom({
          input,
          scenes,
          agents,
          sources,
          subject: subjectFor(plan, input.draft),
          engine: 'llm',
          warnings,
        }),
        engine: 'llm',
        warnings,
      };
    } catch (error) {
      warnings.push(`LLM classroom generation failed; used the deterministic lesson template (${error instanceof Error ? error.message : String(error)}).`);
    }
  } else {
    warnings.push('DEEPSEEK_API_KEY is not configured; used the deterministic lesson template.');
  }

  const fallback = buildClassroomPayload(input.classroomId, input.classroomTitle, input.draft);
  deps.onStep?.('slide-content', 'Drafting visual scenes');
  deps.onStep?.('actions', 'Orchestrating teaching actions');

  return {
    classroom: {
      ...fallback,
      sources,
      updatedAt: Date.now(),
      generation: {
        engine: 'deterministic',
        warnings,
        generatedAt: Date.now(),
      },
    },
    engine: 'deterministic',
    warnings,
  };
}
