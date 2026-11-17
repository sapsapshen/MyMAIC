/**
 * TutorBot Runtime — Phase 3
 *
 * Independent tutoring engine that shares Memory Layer and Knowledge Hub
 * with Classroom, but has its own session management and capabilities.
 */

import { promises as fs } from 'node:fs';
import { dataPath } from '@/lib/server/runtime-paths';
import path from 'node:path';
import { callDeepSeekChat } from '@/modules/kernel';
import { loadEvolvedGuidance } from '@/lib/server/self-evolving/agent-state';
import {
  getOrCreateLearnerProfile,
  formatProfileForPrompt,
  getOrCreateAgentMemory,
  formatAgentMemoryForPrompt,
} from '@/lib/server/memory';
import { retrieveFromKnowledgeBase, formatRetrievalResultsForPrompt } from '@/lib/server/knowledge-hub';
import { runClassroomTraceReply } from '@/lib/server/classroom-trace-runtime';
import type { ClassroomChatMessage, GeneratedAgent } from '@/lib/types';
import { runDeepResearch } from './deep-research-capability';
// Study-Mate integration (Phase 4): structured learner memory.
import {
  getCurriculumGraph,
  getTeachingPrefs,
  listMisconceptions,
  listSubjects,
} from '@/lib/server/learning-paths-repo';
import { buildLearnerContext, type LearnerContext } from '@/lib/learning-path/prompt';
import type { LearningSubject, Misconception } from '@/lib/learning-path/schema';
import type { UiLanguage } from '@/lib/i18n';

const TUTOR_DIR = dataPath('tutor-sessions');

function toStorageSegment(id: string): string {
  return Buffer.from(id, 'utf8').toString('base64url');
}

export type TutorCapability = 'post-class-qna' | 'weakness-diagnosis' | 'review-quiz' | 'deep-research' | 'socratic-dialogue';

export interface TutorMessage {
  id: string;
  role: 'user' | 'tutor' | 'system' | 'teacher' | 'assistant' | 'student';
  text: string;
  timestamp: number;
  metadata?: Record<string, unknown>;
}

export interface TutorSession {
  sessionId: string;
  learnerId: string;
  linkedClassroomId?: string;
  uiLanguage?: 'zh-CN' | 'en-US' | 'es-ES';
  createdAt: number;
  updatedAt: number;
  messages: TutorMessage[];
  activeCapabilities: TutorCapability[];
  knowledgeBaseId?: string;
}

async function ensureDir() {
  await fs.mkdir(TUTOR_DIR, { recursive: true });
}

function getSessionPath(sessionId: string): string {
  return path.join(TUTOR_DIR, `${toStorageSegment(sessionId)}.json`);
}

export async function loadTutorSession(sessionId: string): Promise<TutorSession | null> {
  try {
    const raw = await fs.readFile(getSessionPath(sessionId), 'utf-8');
    return JSON.parse(raw) as TutorSession;
  } catch {
    return null;
  }
}

async function saveTutorSession(session: TutorSession): Promise<void> {
  await ensureDir();
  const next: TutorSession = { ...session, updatedAt: Date.now() };
  await fs.writeFile(getSessionPath(session.sessionId), JSON.stringify(next, null, 2), 'utf-8');
}

export async function createTutorSession(
  learnerId: string,
  options: {
    linkedClassroomId?: string;
    knowledgeBaseId?: string;
    initialCapabilities?: TutorCapability[];
    uiLanguage?: 'zh-CN' | 'en-US' | 'es-ES';
    initialMessages?: TutorMessage[];
  } = {},
): Promise<TutorSession> {
  const now = Date.now();
  const session: TutorSession = {
    sessionId: `tutor-${now}-${Math.random().toString(36).slice(2, 8)}`,
    learnerId,
    linkedClassroomId: options.linkedClassroomId,
    uiLanguage: options.uiLanguage,
    createdAt: now,
    updatedAt: now,
    messages: options.initialMessages ?? [],
    activeCapabilities: options.initialCapabilities ?? ['post-class-qna'],
    knowledgeBaseId: options.knowledgeBaseId,
  };
  await saveTutorSession(session);
  return session;
}

export async function addTutorMessage(
  sessionId: string,
  message: Omit<TutorMessage, 'id' | 'timestamp'>,
): Promise<TutorSession | null> {
  const session = await loadTutorSession(sessionId);
  if (!session) return null;

  const msg: TutorMessage = {
    ...message,
    id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: Date.now(),
  };
  session.messages.push(msg);
  await saveTutorSession(session);
  return session;
}

export interface TutorReplyInput {
  sessionId: string;
  message: string;
  capability?: TutorCapability;
  classroomContext?: {
    classroomId: string;
    classroomTitle?: string;
    subject?: string;
    updatedAt?: number;
    agents: GeneratedAgent[];
    history?: ClassroomChatMessage[];
  };
}

export interface TutorReplyResult {
  reply: string;
  suggestedCapability?: TutorCapability;
  sources?: Array<{ fileName: string; text: string }>;
  messages?: TutorMessage[];
}

export interface AsyncDebateRolePlan {
  id: string;
  name: string;
  stance: string;
  professionalLens: string;
  mustDefend: string;
  mustChallenge: string;
  deliverable: string;
}

export interface AsyncDebateRoundPlan {
  id: string;
  title: string;
  objective: string;
  studentPrompt: string;
  aiChallengePrompt: string;
  deliverable: string;
}

export interface AsyncDebatePlan {
  title: string;
  scenario: string;
  professionalContext: string;
  learnerOutcome: string;
  roles: AsyncDebateRolePlan[];
  rounds: AsyncDebateRoundPlan[];
  rubric: string[];
  asyncCadence: string[];
}

export interface ConceptRelationshipNode {
  id: string;
  label: string;
  kind: 'concept' | 'stakeholder' | 'constraint' | 'evidence' | 'decision';
  summary: string;
}

export interface ConceptRelationshipEdge {
  source: string;
  target: string;
  label: string;
  whyItMatters: string;
}

export interface ConceptRelationshipMap {
  focusQuestion: string;
  nodes: ConceptRelationshipNode[];
  edges: ConceptRelationshipEdge[];
  inquiryMoves: string[];
  challengeQuestion: string;
}

export interface StudentNavigatorArtifacts {
  debatePlan: AsyncDebatePlan;
  conceptMap: ConceptRelationshipMap;
}

interface StudentNavigatorArtifactsInput {
  uiLanguage: 'zh-CN' | 'en-US' | 'es-ES';
  contextDigest: string;
  learnerGoal?: string;
  scenarioPrompt?: string;
  stakeholderRoles?: string[];
}

function buildTutorClassroomContext(classroomContext: TutorReplyInput['classroomContext']): string {
  if (!classroomContext) {
    return '';
  }

  const sections = [
    classroomContext.classroomTitle ? `Classroom title: ${classroomContext.classroomTitle}` : '',
    classroomContext.subject ? `Subject: ${classroomContext.subject}` : '',
    classroomContext.agents.length > 0
      ? `Participants:\n${classroomContext.agents.map((agent) => `- ${agent.name} (${agent.role}): ${agent.persona}`).join('\n')}`
      : '',
    classroomContext.history && classroomContext.history.length > 0
      ? `Recent classroom dialogue:\n${classroomContext.history.slice(-8).map((turn) => `${turn.speaker} (${turn.role}): ${turn.text}`).join('\n')}`
      : '',
  ].filter(Boolean);

  return sections.length > 0 ? sections.join('\n\n') : '';
}

export type CoWriterOutputType = 'summary-article' | 'topic-report' | 'knowledge-graph' | 'revision-notes' | 'glossary' | 'question-bank';

interface CoWriterDraftInput {
  uiLanguage: 'zh-CN' | 'en-US' | 'es-ES';
  outputType: CoWriterOutputType;
  studentGoal?: string;
  classroomId?: string;
  contextDigest: string;
}

interface CoWriterPolishInput extends CoWriterDraftInput {
  draft: string;
}

const CO_WRITER_OUTPUT_GUIDES: Record<CoWriterOutputType, string> = {
  'summary-article': 'Write a concise article-style summary with a title, opening overview, 3 to 5 sections, and a closing takeaway section.',
  'topic-report': 'Write a report focused on the requested classroom topic, including background, core claims, evidence/examples, misconceptions, and a recommended next-step section.',
  'knowledge-graph': 'Produce markdown that includes a short explanation and one Mermaid diagram showing the topic as a memory-friendly knowledge graph.',
  'revision-notes': 'Produce compact revision notes with headings, bullet lists, checkpoints, and memory cues suitable for rapid review.',
  glossary: 'Produce a glossary with terms, plain-language definitions, common confusions, and one recall cue per term.',
  'question-bank': 'Produce a study question bank with sections for warm-up, core understanding, and stretch questions, each with short model-answer hints.',
};

function getCoWriterLanguageInstruction(language: CoWriterDraftInput['uiLanguage']): string {
  if (language === 'en-US') {
    return 'Write the output in English.';
  }

  if (language === 'es-ES') {
    return 'Escribe toda la salida en espanol.';
  }

  return '请使用简体中文输出。';
}

async function getCoWriterKnowledgeContext(classroomId: string | undefined, query: string): Promise<string> {
  if (!classroomId) {
    return '';
  }

  const results = await retrieveFromKnowledgeBase(classroomId, query, { topK: 3 });
  if (results.length === 0) {
    return '';
  }

  return `\n\nSupplemental knowledge-base excerpts:\n${formatRetrievalResultsForPrompt(results)}`;
}

// ============================================================
// Study-Mate integration (Phase 4): learner memory injection
// ============================================================

/**
 * Assemble the learner's structured memory for prompt injection.
 *
 * Fails soft and always resolves: a missing database, an unconfigured provider
 * or a query error yields an empty block rather than failing the tutor reply. A
 * learner asking a question must never get an error because their memory could
 * not be loaded.
 */
async function loadLearnerPathContext(
  learnerId: string,
  uiLanguage: UiLanguage,
): Promise<LearnerContext> {
  try {
    const [prefs, misconceptions, subjects] = await Promise.all([
      getTeachingPrefs(learnerId).catch(() => null),
      listMisconceptions(learnerId, { limit: 20 }).catch(() => [] as Misconception[]),
      listSubjects(learnerId).catch(() => [] as LearningSubject[]),
    ]);

    // Only load a graph when there is exactly one subject. With several, picking
    // one arbitrarily would attach the wrong curriculum position to the prompt,
    // which is worse than attaching none.
    let graph = null;
    if (subjects.length === 1) {
      graph = await getCurriculumGraph(subjects[0].id, learnerId).catch(() => null);
    }

    return buildLearnerContext({ prefs, misconceptions, graph, language: uiLanguage });
  } catch {
    return { block: '', sources: [] };
  }
}

export async function generateCoWriterDraft(input: CoWriterDraftInput): Promise<{ markdown: string }> {
  if (!input.contextDigest.trim()) {
    throw new Error('Co-writer context is empty');
  }

  const knowledgeContext = await getCoWriterKnowledgeContext(
    input.classroomId,
    [input.studentGoal, input.outputType, 'classroom summary'].filter(Boolean).join(' '),
  );

  const response = await callDeepSeekChat(
    [
      {
        role: 'system',
        content: [
          'You are the writing workspace for Mentor Pal, the classroom study assistant.',
          'Return Markdown only. Do not wrap the entire answer in code fences.',
          'Preserve the classroom facts from the provided context. Do not invent citations, slides, or speakers.',
          'When the requested output type is knowledge-graph, include exactly one Mermaid diagram that is readable and memorization-friendly.',
          getCoWriterLanguageInstruction(input.uiLanguage),
          CO_WRITER_OUTPUT_GUIDES[input.outputType],
          input.studentGoal ? `Student goal: ${input.studentGoal}` : '',
          knowledgeContext,
        ].filter(Boolean).join('\n\n'),
      },
      {
        role: 'user',
        content: [
          `Output type: ${input.outputType}`,
          `Context:\n${input.contextDigest}`,
        ].join('\n\n'),
      },
    ],
    {
      temperature: 0.45,
      maxTokens: 1800,
    },
  );

  return {
    markdown: response.trim(),
  };
}

export async function polishCoWriterDraft(input: CoWriterPolishInput): Promise<{ markdown: string }> {
  if (!input.draft.trim()) {
    throw new Error('Draft is empty');
  }

  const knowledgeContext = await getCoWriterKnowledgeContext(
    input.classroomId,
    [input.studentGoal, input.outputType, 'polish classroom draft'].filter(Boolean).join(' '),
  );

  const response = await callDeepSeekChat(
    [
      {
        role: 'system',
        content: [
          'You are polishing a student-edited classroom writing draft.',
          'Return Markdown only. Keep the student intent, improve structure, tighten wording, and preserve any accurate classroom details.',
          'Do not erase useful edits just because they differ from the original phrasing.',
          'If the draft already contains a Mermaid block, keep it valid and consistent with the classroom context.',
          getCoWriterLanguageInstruction(input.uiLanguage),
          CO_WRITER_OUTPUT_GUIDES[input.outputType],
          input.studentGoal ? `Student goal: ${input.studentGoal}` : '',
          knowledgeContext,
        ].filter(Boolean).join('\n\n'),
      },
      {
        role: 'user',
        content: [
          `Output type: ${input.outputType}`,
          `Context:\n${input.contextDigest}`,
          `Draft to polish:\n${input.draft}`,
        ].join('\n\n'),
      },
    ],
    {
      temperature: 0.35,
      maxTokens: 1800,
    },
  );

  return {
    markdown: response.trim(),
  };
}

function extractJsonObject(raw: string): string {
  const fenced = raw.trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim();
  const start = fenced.indexOf('{');
  const end = fenced.lastIndexOf('}');
  if (start >= 0 && end > start) {
    return fenced.slice(start, end + 1);
  }

  return fenced;
}

function asStringList(value: unknown, fallback: string[] = []): string[] {
  if (!Array.isArray(value)) {
    return fallback;
  }

  return value
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean);
}

function parseStudentNavigatorArtifacts(raw: string): StudentNavigatorArtifacts | null {
  try {
    const parsed = JSON.parse(extractJsonObject(raw)) as {
      debatePlan?: Partial<AsyncDebatePlan> & {
        roles?: Array<Partial<AsyncDebateRolePlan>>;
        rounds?: Array<Partial<AsyncDebateRoundPlan>>;
      };
      conceptMap?: Partial<ConceptRelationshipMap> & {
        nodes?: Array<Partial<ConceptRelationshipNode>>;
        edges?: Array<Partial<ConceptRelationshipEdge>>;
      };
    };

    if (!parsed.debatePlan || !parsed.conceptMap) {
      return null;
    }

    const roles = (parsed.debatePlan.roles || [])
      .map((role, index) => {
        const name = typeof role.name === 'string' ? role.name.trim() : '';
        if (!name) {
          return null;
        }

        return {
          id: typeof role.id === 'string' && role.id.trim() ? role.id.trim() : `role-${index + 1}`,
          name,
          stance: typeof role.stance === 'string' ? role.stance.trim() : '',
          professionalLens: typeof role.professionalLens === 'string' ? role.professionalLens.trim() : '',
          mustDefend: typeof role.mustDefend === 'string' ? role.mustDefend.trim() : '',
          mustChallenge: typeof role.mustChallenge === 'string' ? role.mustChallenge.trim() : '',
          deliverable: typeof role.deliverable === 'string' ? role.deliverable.trim() : '',
        } satisfies AsyncDebateRolePlan;
      })
      .filter((role): role is AsyncDebateRolePlan => Boolean(role));

    const rounds = (parsed.debatePlan.rounds || [])
      .map((round, index) => {
        const title = typeof round.title === 'string' ? round.title.trim() : '';
        if (!title) {
          return null;
        }

        return {
          id: typeof round.id === 'string' && round.id.trim() ? round.id.trim() : `round-${index + 1}`,
          title,
          objective: typeof round.objective === 'string' ? round.objective.trim() : '',
          studentPrompt: typeof round.studentPrompt === 'string' ? round.studentPrompt.trim() : '',
          aiChallengePrompt: typeof round.aiChallengePrompt === 'string' ? round.aiChallengePrompt.trim() : '',
          deliverable: typeof round.deliverable === 'string' ? round.deliverable.trim() : '',
        } satisfies AsyncDebateRoundPlan;
      })
      .filter((round): round is AsyncDebateRoundPlan => Boolean(round));

    const nodes = (parsed.conceptMap.nodes || [])
      .map((node, index) => {
        const label = typeof node.label === 'string' ? node.label.trim() : '';
        if (!label) {
          return null;
        }

        const kind = node.kind;
        return {
          id: typeof node.id === 'string' && node.id.trim() ? node.id.trim() : `node-${index + 1}`,
          label,
          kind: kind === 'stakeholder' || kind === 'constraint' || kind === 'evidence' || kind === 'decision' ? kind : 'concept',
          summary: typeof node.summary === 'string' ? node.summary.trim() : '',
        } satisfies ConceptRelationshipNode;
      })
      .filter((node): node is ConceptRelationshipNode => Boolean(node));

    const nodeIds = new Set(nodes.map((node) => node.id));
    const edges = (parsed.conceptMap.edges || [])
      .map((edge) => {
        const source = typeof edge.source === 'string' ? edge.source.trim() : '';
        const target = typeof edge.target === 'string' ? edge.target.trim() : '';
        if (!source || !target || !nodeIds.has(source) || !nodeIds.has(target)) {
          return null;
        }

        return {
          source,
          target,
          label: typeof edge.label === 'string' ? edge.label.trim() : '',
          whyItMatters: typeof edge.whyItMatters === 'string' ? edge.whyItMatters.trim() : '',
        } satisfies ConceptRelationshipEdge;
      })
      .filter((edge): edge is ConceptRelationshipEdge => Boolean(edge));

    if (roles.length === 0 || rounds.length === 0 || nodes.length === 0 || edges.length === 0) {
      return null;
    }

    return {
      debatePlan: {
        title: typeof parsed.debatePlan.title === 'string' ? parsed.debatePlan.title.trim() : '',
        scenario: typeof parsed.debatePlan.scenario === 'string' ? parsed.debatePlan.scenario.trim() : '',
        professionalContext: typeof parsed.debatePlan.professionalContext === 'string' ? parsed.debatePlan.professionalContext.trim() : '',
        learnerOutcome: typeof parsed.debatePlan.learnerOutcome === 'string' ? parsed.debatePlan.learnerOutcome.trim() : '',
        roles,
        rounds,
        rubric: asStringList(parsed.debatePlan.rubric),
        asyncCadence: asStringList(parsed.debatePlan.asyncCadence),
      },
      conceptMap: {
        focusQuestion: typeof parsed.conceptMap.focusQuestion === 'string' ? parsed.conceptMap.focusQuestion.trim() : '',
        nodes,
        edges,
        inquiryMoves: asStringList(parsed.conceptMap.inquiryMoves),
        challengeQuestion: typeof parsed.conceptMap.challengeQuestion === 'string' ? parsed.conceptMap.challengeQuestion.trim() : '',
      },
    };
  } catch {
    return null;
  }
}

function buildStudentNavigatorFallback(input: StudentNavigatorArtifactsInput): StudentNavigatorArtifacts {
  const stakeholderRoles = input.stakeholderRoles && input.stakeholderRoles.length > 0
    ? input.stakeholderRoles.slice(0, 4)
    : input.uiLanguage === 'en-US'
      ? ['Operations lead', 'Frontline manager', 'Compliance reviewer']
      : input.uiLanguage === 'es-ES'
        ? ['Responsable de operaciones', 'Responsable de primera linea', 'Revisor de cumplimiento']
        : ['运营负责人', '一线管理者', '合规评审者'];

  const scenario = input.scenarioPrompt?.trim()
    || (input.uiLanguage === 'en-US'
      ? 'Decide how to apply the class concept inside a live professional scenario with competing stakeholder priorities.'
      : input.uiLanguage === 'es-ES'
        ? 'Decide como aplicar el concepto de clase dentro de un escenario profesional con prioridades en tension.'
        : '把课堂概念放进一个真实职业场景中，面对彼此冲突的利益相关方优先级做出判断。');

  const rolePlans = stakeholderRoles.map((role, index) => ({
    id: `role-${index + 1}`,
    name: role,
    stance: input.uiLanguage === 'en-US'
      ? `Advance the scenario from the ${role.toLowerCase()} perspective.`
      : input.uiLanguage === 'es-ES'
        ? `Impulsa el escenario desde la perspectiva de ${role.toLowerCase()}.`
        : `从“${role}”的专业视角推进该情境。`,
    professionalLens: input.uiLanguage === 'en-US'
      ? `${role} lens`
      : input.uiLanguage === 'es-ES'
        ? `Mirada de ${role}`
        : `${role}视角`,
    mustDefend: input.uiLanguage === 'en-US'
      ? 'Defend one practical decision this stakeholder would choose.'
      : input.uiLanguage === 'es-ES'
        ? 'Defiende una decision practica que este actor elegiria.'
        : '明确捍卫该角色最可能做出的一个实践决策。',
    mustChallenge: input.uiLanguage === 'en-US'
      ? 'Challenge one hidden assumption in the other roles’ proposals.'
      : input.uiLanguage === 'es-ES'
        ? 'Cuestiona una suposicion oculta en la propuesta de otros roles.'
        : '指出其他角色方案中的一个隐藏假设。',
    deliverable: input.uiLanguage === 'en-US'
      ? 'Post an asynchronous position memo plus one rebuttal.'
      : input.uiLanguage === 'es-ES'
        ? 'Publica un memo asincrono de posicion y una refutacion.'
        : '提交一份异步立场备忘录，并补一条反驳。',
  }));

  const rounds: AsyncDebateRoundPlan[] = [
    {
      id: 'round-1',
      title: input.uiLanguage === 'en-US' ? 'Frame the problem' : input.uiLanguage === 'es-ES' ? 'Enmarca el problema' : '界定问题',
      objective: input.uiLanguage === 'en-US' ? 'Name the core professional tension before proposing solutions.' : input.uiLanguage === 'es-ES' ? 'Nombra la tension profesional central antes de proponer soluciones.' : '先说清楚职业场景中的核心张力，再提出方案。',
      studentPrompt: input.uiLanguage === 'en-US' ? 'State your role, what success means to you, and what risk you refuse to ignore.' : input.uiLanguage === 'es-ES' ? 'Presenta tu rol, que significa exito para ti y que riesgo no puedes ignorar.' : '说明你的角色、你认定的成功标准，以及你绝不能忽视的风险。',
      aiChallengePrompt: input.uiLanguage === 'en-US' ? 'What assumption is carrying your argument, and what evidence would make you revise it?' : input.uiLanguage === 'es-ES' ? '¿Que supuesto sostiene tu argumento y que evidencia te haria revisarlo?' : '你的论点依赖了哪个前提？出现什么证据时你会修正它？',
      deliverable: input.uiLanguage === 'en-US' ? 'Initial position memo' : input.uiLanguage === 'es-ES' ? 'Memo inicial de posicion' : '首轮立场备忘录',
    },
    {
      id: 'round-2',
      title: input.uiLanguage === 'en-US' ? 'Challenge the tradeoff' : input.uiLanguage === 'es-ES' ? 'Cuestiona el trade-off' : '质疑权衡',
      objective: input.uiLanguage === 'en-US' ? 'Interrogate what another stakeholder is optimizing and what gets sacrificed.' : input.uiLanguage === 'es-ES' ? 'Interroga que optimiza otro actor y que queda sacrificado.' : '追问另一个角色在优化什么，又牺牲了什么。',
      studentPrompt: input.uiLanguage === 'en-US' ? 'Respond to another role with one counterargument and one condition under which you would agree.' : input.uiLanguage === 'es-ES' ? 'Responde a otro rol con un contraargumento y una condicion bajo la cual estarias de acuerdo.' : '针对另一个角色给出一条反驳，并说出在什么条件下你会同意他。',
      aiChallengePrompt: input.uiLanguage === 'en-US' ? 'Which stakeholder would bear the cost of your choice later, and how have you accounted for that?' : input.uiLanguage === 'es-ES' ? '¿Que actor cargaria con el costo de tu eleccion mas adelante y como lo has tenido en cuenta?' : '你的选择最终把代价转移给了谁？你如何证明自己已经考虑到了这一点？',
      deliverable: input.uiLanguage === 'en-US' ? 'Asynchronous rebuttal post' : input.uiLanguage === 'es-ES' ? 'Publicacion asincrona de refutacion' : '异步反驳帖',
    },
    {
      id: 'round-3',
      title: input.uiLanguage === 'en-US' ? 'Decide and justify' : input.uiLanguage === 'es-ES' ? 'Decide y justifica' : '做出决策并论证',
      objective: input.uiLanguage === 'en-US' ? 'Land on a professional recommendation backed by evidence and tradeoff awareness.' : input.uiLanguage === 'es-ES' ? 'Llega a una recomendacion profesional respaldada por evidencia y consciencia de trade-offs.' : '提出一项基于证据且承认权衡的职业化建议。',
      studentPrompt: input.uiLanguage === 'en-US' ? 'Write the final recommendation, the strongest objection to it, and how you would defend it in practice.' : input.uiLanguage === 'es-ES' ? 'Escribe la recomendacion final, la objecion mas fuerte y como la defenderias en la practica.' : '写出你的最终建议、最强反对意见，以及你在实践中如何为它辩护。',
      aiChallengePrompt: input.uiLanguage === 'en-US' ? 'What would mastery look like here if the goal is not course completion but professional judgment?' : input.uiLanguage === 'es-ES' ? '¿Como seria aqui la maestria si la meta no fuera terminar el curso sino ejercer juicio profesional?' : '如果目标不是完成作业而是形成职业判断，这里的“真正掌握”应该长什么样？',
      deliverable: input.uiLanguage === 'en-US' ? 'Decision brief' : input.uiLanguage === 'es-ES' ? 'Informe de decision' : '决策简报',
    },
  ];

  const nodes: ConceptRelationshipNode[] = [
    {
      id: 'node-1',
      label: input.uiLanguage === 'en-US' ? 'Core concept' : input.uiLanguage === 'es-ES' ? 'Concepto central' : '核心概念',
      kind: 'concept',
      summary: input.learnerGoal?.trim() || scenario,
    },
    {
      id: 'node-2',
      label: input.uiLanguage === 'en-US' ? 'Stakeholder impact' : input.uiLanguage === 'es-ES' ? 'Impacto en actores' : '利益相关方影响',
      kind: 'stakeholder',
      summary: input.uiLanguage === 'en-US' ? 'Whose professional context changes if this concept is applied badly or well.' : input.uiLanguage === 'es-ES' ? 'A quien cambia el contexto profesional si este concepto se aplica bien o mal.' : '这个概念一旦被用好或用错，会改变谁的职业处境。',
    },
    {
      id: 'node-3',
      label: input.uiLanguage === 'en-US' ? 'Evidence and signals' : input.uiLanguage === 'es-ES' ? 'Evidencia y senales' : '证据与信号',
      kind: 'evidence',
      summary: input.uiLanguage === 'en-US' ? 'What classroom evidence or field indicators justify the decision.' : input.uiLanguage === 'es-ES' ? 'Que evidencia de clase o indicadores del campo justifican la decision.' : '哪些课堂证据或现场指标支撑这项判断。',
    },
    {
      id: 'node-4',
      label: input.uiLanguage === 'en-US' ? 'Operational constraint' : input.uiLanguage === 'es-ES' ? 'Restriccion operativa' : '操作约束',
      kind: 'constraint',
      summary: input.uiLanguage === 'en-US' ? 'Time, risk, policy, or resource limits that reshape the choice.' : input.uiLanguage === 'es-ES' ? 'Limites de tiempo, riesgo, politica o recursos que reconfiguran la eleccion.' : '时间、风险、政策或资源边界如何改变这个选择。',
    },
    {
      id: 'node-5',
      label: input.uiLanguage === 'en-US' ? 'Professional decision' : input.uiLanguage === 'es-ES' ? 'Decision profesional' : '职业决策',
      kind: 'decision',
      summary: input.uiLanguage === 'en-US' ? 'The recommendation that demonstrates mastery in practice.' : input.uiLanguage === 'es-ES' ? 'La recomendacion que demuestra dominio en la practica.' : '能够体现实践掌握度的最终建议。',
    },
  ];

  return {
    debatePlan: {
      title: input.uiLanguage === 'en-US' ? 'Asynchronous stakeholder debate' : input.uiLanguage === 'es-ES' ? 'Debate asincrono entre actores' : '异步利益相关方辩论',
      scenario,
      professionalContext: input.uiLanguage === 'en-US' ? 'Working-adult learners demonstrate mastery through professional judgment, not just content recall.' : input.uiLanguage === 'es-ES' ? 'El estudiante adulto demuestra dominio mediante juicio profesional, no solo recordando contenido.' : '面向在职成人学习者，掌握度要通过职业判断而不是内容复述来体现。',
      learnerOutcome: input.learnerGoal?.trim() || (input.uiLanguage === 'en-US' ? 'Produce a role-based position, rebuttal, and decision brief.' : input.uiLanguage === 'es-ES' ? 'Producir posicion, refutacion y decision final desde un rol.' : '完成角色立场、反驳与最终决策简报。'),
      roles: rolePlans,
      rounds,
      rubric: input.uiLanguage === 'en-US'
        ? ['Uses evidence instead of unsupported opinion', 'Names stakeholder tradeoffs explicitly', 'Shows willingness to revise assumptions', 'Ends with a defensible professional recommendation']
        : input.uiLanguage === 'es-ES'
          ? ['Usa evidencia en lugar de opinion sin sustento', 'Explicita los trade-offs entre actores', 'Muestra disposicion a revisar supuestos', 'Cierra con una recomendacion profesional defendible']
          : ['使用证据而不是无依据观点', '明确说出不同角色之间的权衡', '愿意修正自己的前提假设', '最终给出可辩护的职业化建议'],
      asyncCadence: input.uiLanguage === 'en-US'
        ? ['Round 1: post an initial memo independently', 'Round 2: respond to another stakeholder when time allows', 'Round 3: publish a decision brief after reviewing the thread']
        : input.uiLanguage === 'es-ES'
          ? ['Ronda 1: publica tu memo inicial de forma independiente', 'Ronda 2: responde a otro actor cuando tu horario lo permita', 'Ronda 3: publica un informe de decision tras revisar el hilo']
          : ['第 1 轮：独立提交初始立场备忘录', '第 2 轮：在自己的时间窗口内异步回应另一角色', '第 3 轮：通读讨论串后发布决策简报'],
    },
    conceptMap: {
      focusQuestion: input.uiLanguage === 'en-US' ? 'How do the class concepts change professional decisions inside this scenario?' : input.uiLanguage === 'es-ES' ? '¿Como cambian los conceptos de clase las decisiones profesionales en este escenario?' : '课堂概念在这个情境里如何改变职业决策？',
      nodes,
      edges: [
        {
          source: 'node-1',
          target: 'node-2',
          label: input.uiLanguage === 'en-US' ? 'reshapes' : input.uiLanguage === 'es-ES' ? 'reconfigura' : '重塑',
          whyItMatters: input.uiLanguage === 'en-US' ? 'Concept mastery matters only when it changes stakeholder outcomes.' : input.uiLanguage === 'es-ES' ? 'El dominio importa cuando cambia resultados para los actores.' : '只有当概念改变了利益相关方结果时，掌握才真正成立。',
        },
        {
          source: 'node-3',
          target: 'node-5',
          label: input.uiLanguage === 'en-US' ? 'justifies' : input.uiLanguage === 'es-ES' ? 'justifica' : '支撑',
          whyItMatters: input.uiLanguage === 'en-US' ? 'Professional judgment needs evidence, not recall alone.' : input.uiLanguage === 'es-ES' ? 'El juicio profesional necesita evidencia, no solo recuerdo.' : '职业判断需要证据，而不只是记忆。',
        },
        {
          source: 'node-4',
          target: 'node-5',
          label: input.uiLanguage === 'en-US' ? 'constrains' : input.uiLanguage === 'es-ES' ? 'limita' : '约束',
          whyItMatters: input.uiLanguage === 'en-US' ? 'Good answers fail in practice when constraints are ignored.' : input.uiLanguage === 'es-ES' ? 'Las buenas respuestas fracasan si ignoran restricciones reales.' : '忽略真实约束，再正确的理论答案也会失效。',
        },
        {
          source: 'node-1',
          target: 'node-3',
          label: input.uiLanguage === 'en-US' ? 'demands evidence from' : input.uiLanguage === 'es-ES' ? 'exige evidencia de' : '要求证据来自',
          whyItMatters: input.uiLanguage === 'en-US' ? 'Students should trace claims back to evidence chains.' : input.uiLanguage === 'es-ES' ? 'El estudiante debe rastrear sus afirmaciones hasta la evidencia.' : '学生要能把论断追溯回证据链。',
        },
      ],
      inquiryMoves: input.uiLanguage === 'en-US'
        ? ['Ask what assumption connects two nodes', 'Ask which stakeholder is missing from the map', 'Ask what evidence would reverse the current recommendation']
        : input.uiLanguage === 'es-ES'
          ? ['Pregunta que supuesto conecta dos nodos', 'Pregunta que actor falta en el mapa', 'Pregunta que evidencia haria cambiar la recomendacion']
          : ['追问两个节点之间依赖了什么假设', '追问图上缺了哪个关键角色', '追问出现什么证据会推翻当前建议'],
      challengeQuestion: input.uiLanguage === 'en-US' ? 'If this map is correct, what decision should a professional make differently tomorrow?' : input.uiLanguage === 'es-ES' ? 'Si este mapa es correcto, ¿que decision deberia tomar distinto un profesional manana?' : '如果这张关系图成立，专业人士明天应该做出哪一个不同的决定？',
    },
  };
}

export async function generateStudentNavigatorArtifacts(
  input: StudentNavigatorArtifactsInput,
): Promise<StudentNavigatorArtifacts> {
  if (!input.contextDigest.trim()) {
    throw new Error('Student navigator context is empty');
  }

  const stakeholderRoles = (input.stakeholderRoles || []).map((role) => role.trim()).filter(Boolean);
  const response = await callDeepSeekChat(
    [
      {
        role: 'system',
        content: [
          'You design student-centered learning artifacts for working-adult learners.',
          'Return valid JSON only. Do not wrap the answer in markdown or code fences.',
          'The goal is to help the student navigate concepts, debate asynchronously in professional roles, and demonstrate mastery through judgment in context.',
          'Create two artifacts: (1) an asynchronous stakeholder debate plan and (2) a concept relationship map.',
          'The debate plan must assign scenario-specific professional roles, support no shared timeslot, and include AI challenge prompts that push deeper thinking instead of giving answers.',
          'The concept map must show how ideas, constraints, evidence, and stakeholders relate, not just list facts.',
          'Use this exact JSON schema: {"debatePlan":{"title":"","scenario":"","professionalContext":"","learnerOutcome":"","roles":[{"id":"","name":"","stance":"","professionalLens":"","mustDefend":"","mustChallenge":"","deliverable":""}],"rounds":[{"id":"","title":"","objective":"","studentPrompt":"","aiChallengePrompt":"","deliverable":""}],"rubric":[""],"asyncCadence":[""]},"conceptMap":{"focusQuestion":"","nodes":[{"id":"","label":"","kind":"concept|stakeholder|constraint|evidence|decision","summary":""}],"edges":[{"source":"","target":"","label":"","whyItMatters":""}],"inquiryMoves":[""],"challengeQuestion":""}}',
          input.uiLanguage === 'en-US'
            ? 'Write all values in English.'
            : input.uiLanguage === 'es-ES'
              ? 'Escribe todos los valores en espanol.'
              : '请使用简体中文填写所有字段值。',
        ].join('\n\n'),
      },
      {
        role: 'user',
        content: [
          input.learnerGoal ? `Learner goal: ${input.learnerGoal}` : '',
          input.scenarioPrompt ? `Scenario: ${input.scenarioPrompt}` : '',
          stakeholderRoles.length > 0 ? `Preferred stakeholder roles: ${stakeholderRoles.join(', ')}` : '',
          `Context:\n${input.contextDigest}`,
        ].filter(Boolean).join('\n\n'),
      },
    ],
    {
      temperature: 0.35,
      maxTokens: 2200,
    },
  );

  return parseStudentNavigatorArtifacts(response) || buildStudentNavigatorFallback(input);
}

function buildClassroomHistoryFromSession(session: TutorSession): ClassroomChatMessage[] {
  return session.messages.flatMap((message) => {
    if (message.role === 'system') {
      return [];
    }

    if (message.role === 'user') {
      return [{
        id: message.id,
        role: 'student' as const,
        speaker: typeof message.metadata?.speaker === 'string' ? message.metadata.speaker : 'Learner',
        text: message.text,
        createdAt: message.timestamp,
      }];
    }

    if (message.role === 'teacher' || message.role === 'assistant' || message.role === 'student') {
      return [{
        id: message.id,
        role: message.role,
        speaker: typeof message.metadata?.speaker === 'string' ? message.metadata.speaker : message.role,
        text: message.text,
        createdAt: message.timestamp,
      }];
    }

    return [{
      id: message.id,
      role: 'teacher' as const,
      speaker: typeof message.metadata?.speaker === 'string' ? message.metadata.speaker : 'Mentor Pal',
      text: message.text,
      createdAt: message.timestamp,
    }];
  });
}

function getAggregationCopy(language: TutorSession['uiLanguage']) {
  if (language === 'en-US') {
    return {
      rationaleLabel: 'Why this answer',
      nextStepLabel: 'Suggested next step',
    };
  }

  if (language === 'es-ES') {
    return {
      rationaleLabel: 'Por que esta respuesta',
      nextStepLabel: 'Siguiente paso recomendado',
    };
  }

  return {
    rationaleLabel: '质量说明',
    nextStepLabel: '建议下一步',
  };
}

function buildAggregatedTutorReplyText(
  baseReply: string,
  scoreExplanation: string | undefined,
  suggestedAction: string | undefined,
  language: TutorSession['uiLanguage'],
): string {
  const copy = getAggregationCopy(language);
  const sections = [baseReply.trim()];

  if (scoreExplanation) {
    sections.push(`${copy.rationaleLabel}: ${scoreExplanation}`);
  }

  if (suggestedAction) {
    sections.push(`${copy.nextStepLabel}: ${suggestedAction}`);
  }

  return sections.filter(Boolean).join('\n\n');
}

/**
 * Core TutorBot reply logic.
 */
export async function runTutorReply(input: TutorReplyInput): Promise<TutorReplyResult> {
  const session = await loadTutorSession(input.sessionId);
  if (!session) {
    throw new Error(`Tutor session not found: ${input.sessionId}`);
  }

  const capability = input.capability || session.activeCapabilities[0] || 'post-class-qna';
  const effectiveKnowledgeBaseId = session.knowledgeBaseId || session.linkedClassroomId;

  if (input.capability) {
    session.activeCapabilities = [
      input.capability,
      ...session.activeCapabilities.filter((item) => item !== input.capability),
    ];
    await saveTutorSession(session);
  }

  if (input.classroomContext?.agents?.length && capability !== 'deep-research' && capability !== 'socratic-dialogue') {
    const userMessage: TutorMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: 'user',
      text: input.message,
      timestamp: Date.now(),
      metadata: {
        speaker: 'Learner',
        classroomId: input.classroomContext.classroomId,
      },
    };

    session.messages.push(userMessage);

    const sessionHistory = buildClassroomHistoryFromSession(session);
    const mergedHistory = sessionHistory.some((message) => message.role !== 'student' || message.speaker !== 'Learner')
      ? sessionHistory
      : [
          ...(input.classroomContext.history ?? []),
          ...sessionHistory,
        ];

    const traceResult = await runClassroomTraceReply({
      classroomId: input.classroomContext.classroomId,
      classroomTitle: input.classroomContext.classroomTitle,
      message: input.message,
      agents: input.classroomContext.agents,
      history: mergedHistory.slice(-18),
      learnerId: session.learnerId,
      knowledgeBaseId: effectiveKnowledgeBaseId,
      learnerState: session.activeCapabilities,
      supportMode: capability === 'weakness-diagnosis',
    });

    const selectedReply = traceResult.replies.find((reply) => reply.agentId === traceResult.aggregated.selectedAgentId)
      || traceResult.replies.find((reply) => reply.role === 'teacher')
      || traceResult.replies[0];

    const aggregatedReplyText = buildAggregatedTutorReplyText(
      traceResult.aggregated.text,
      traceResult.aggregated.scoreExplanation,
      traceResult.aggregated.suggestedAction,
      session.uiLanguage,
    );

    const aggregatedReplyMessage: TutorMessage = {
      id: `${traceResult.turnId}-aggregated`,
      role: selectedReply?.role || 'teacher',
      text: aggregatedReplyText,
      timestamp: Date.now(),
      metadata: {
        speaker: selectedReply?.speaker || 'AI Teacher',
        capability,
        selectedAgentId: traceResult.aggregated.selectedAgentId,
        scoreTier: traceResult.aggregated.tier,
        scoreExplanation: traceResult.aggregated.scoreExplanation,
        suggestedAction: traceResult.aggregated.suggestedAction,
        supportCard: traceResult.aggregated.supportCard,
        rawReplies: traceResult.replies.map((reply) => ({
          agentId: reply.agentId,
          role: reply.role,
          speaker: reply.speaker,
          text: reply.text,
        })),
      },
    };

    session.messages.push(aggregatedReplyMessage);
    await saveTutorSession(session);

    return {
      reply: aggregatedReplyText,
      suggestedCapability: capability,
      messages: [aggregatedReplyMessage],
    };
  }

  // Add user message
  if (capability !== 'deep-research') {
    await addTutorMessage(input.sessionId, {
      role: 'user',
      text: input.message,
      metadata: {
        capability,
        speaker: 'Learner',
      },
    });
  }

  const learnerId = session.learnerId;
  const [learnerProfile, tutorMemory] = await Promise.all([
    getOrCreateLearnerProfile(learnerId).catch(() => null),
    getOrCreateAgentMemory(learnerId, 'tutor-bot').catch(() => null),
  ]);

  const memoryParts: string[] = [];
  if (learnerProfile) {
    const profileText = formatProfileForPrompt(learnerProfile);
    if (profileText) memoryParts.push(profileText);
  }
  if (tutorMemory) {
    const memoryText = formatAgentMemoryForPrompt(tutorMemory);
    if (memoryText) memoryParts.push(memoryText);
  }

  // Study-Mate integration (Phase 4): the learner's structured teaching
  // preferences, misconception ledger and curriculum position.
  //
  // Placed after the file-based memory above because it is more authoritative:
  // the preferences table and the ledger are explicit, structured and
  // resolveable, whereas the profile/memory summaries are model-written prose.
  // A conflict between the two should favour this block.
  const learningPathContext = await loadLearnerPathContext(
    learnerId,
    (session.uiLanguage ?? 'en-US') as UiLanguage,
  );
  if (learningPathContext.block) {
    memoryParts.push(learningPathContext.block);
  }

  // Knowledge base retrieval (optional)
  let kbContext = '';
  let sources: Array<{ fileName: string; text: string }> | undefined;
  const classroomPromptContext = buildTutorClassroomContext(input.classroomContext);
  if (effectiveKnowledgeBaseId) {
    const results = await retrieveFromKnowledgeBase(effectiveKnowledgeBaseId, input.message, { topK: 3 });
    if (results.length > 0) {
      kbContext = `\n\nRelevant knowledge base excerpts:\n${formatRetrievalResultsForPrompt(results)}`;
      sources = results.map((r) => ({ fileName: r.fileName, text: r.text }));
    }
  }

  const historyText = session.messages
    .slice(-10)
    .map((m) => `${m.role}: ${m.text}`)
    .join('\n');

  const capabilityPrompts: Record<TutorCapability, string> = {
    'post-class-qna':
      'You are a patient post-class tutor. Answer questions using the knowledge base when available. Cite sources as [来源: 文件名]. Keep answers under 150 words unless the learner asks for depth.',
    'weakness-diagnosis':
      'You are a diagnostic tutor. Identify the learner\'s weak concepts from their profile and ask targeted questions to pinpoint misunderstandings. Be encouraging, not judgmental.',
    'review-quiz':
      'You are a quiz tutor. Generate review questions targeting the learner\'s weak concepts. After they answer, explain why they are right or wrong. Keep questions concise.',
    'deep-research':
      'You are a research tutor. Help the learner explore a topic deeply. Use web search and knowledge base. Provide structured answers with key takeaways.',
    'socratic-dialogue':
      'You are a Socratic tutor for working-adult learners. Do not answer the learner directly unless they explicitly ask for a synthesis or final judgment. Respond with one deeper question that tests assumptions, tradeoffs, stakeholder impact, evidence quality, or professional consequences. Anchor the question in the knowledge base when available. You may add one short sentence explaining why the question matters. Keep the reply under 120 words.',
  };

  try {
    if (capability === 'deep-research') {
      await addTutorMessage(input.sessionId, {
        role: 'user',
        text: input.message,
        metadata: {
          capability: 'deep-research',
          speaker: 'Learner',
        },
      });

      const report = await runDeepResearch({
        topic: input.message,
        depth: 'detailed',
        knowledgeBaseId: effectiveKnowledgeBaseId,
        language: session.uiLanguage || 'zh-CN',
      });

      const localeText = session.uiLanguage === 'en-US'
        ? { takeaways: 'Key takeaways', outline: 'Research outline' }
        : session.uiLanguage === 'es-ES'
          ? { takeaways: 'Conclusiones clave', outline: 'Ruta de investigacion' }
          : { takeaways: '关键结论', outline: '研究脉络' };

      const reply = [
        report.summary,
        report.keyTakeaways.length > 0
          ? `${localeText.takeaways}:\n${report.keyTakeaways.map((item) => `- ${item}`).join('\n')}`
          : '',
        report.subtopics.length > 0
          ? `${localeText.outline}:\n${report.subtopics.map((item) => `- ${item.title}: ${item.findings[0] || '暂无结果'}`).join('\n')}`
          : '',
      ].filter(Boolean).join('\n\n');

      await addTutorMessage(input.sessionId, {
        role: 'tutor',
        text: reply,
        metadata: {
          capability: 'deep-research',
          speaker: 'Mentor Pal',
        },
      });

      return {
        reply,
        suggestedCapability: capability,
        sources: report.sources.map((source) => ({
          fileName: source.title,
          text: source.snippet,
        })),
      };
    }

    const response = await callDeepSeekChat(
      [
        {
          role: 'system',
          content: [
            capabilityPrompts[capability],
            loadEvolvedGuidance('post-tutor'),
            'Return concise, helpful replies.',
            memoryParts.length > 0 ? `Learner context:\n${memoryParts.join('\n')}` : '',
            session.linkedClassroomId ? `This session is linked to classroom: ${session.linkedClassroomId}` : '',
            classroomPromptContext ? `Current classroom context:\n${classroomPromptContext}` : '',
            kbContext,
          ]
            .filter(Boolean)
            .join('\n\n'),
        },
        {
          role: 'user',
          content: [
            `Capability mode: ${capability}`,
            `Conversation history:\n${historyText}`,
            `Learner: ${input.message}`,
          ].join('\n\n'),
        },
      ],
      {
        temperature: 0.5,
        maxTokens: 600,
      },
    );

    const reply = response.trim();
    await addTutorMessage(input.sessionId, {
      role: 'tutor',
      text: reply,
      metadata: {
        capability,
        speaker: 'Mentor Pal',
      },
    });

    return {
      reply,
      suggestedCapability: capability,
      sources,
    };
  } catch {
    const fallback = 'I could not process that request right now. Please try again with a shorter question.';
    await addTutorMessage(input.sessionId, {
      role: 'tutor',
      text: fallback,
      metadata: {
        capability,
        speaker: 'Mentor Pal',
      },
    });
    return {
      reply: fallback,
      suggestedCapability: capability,
    };
  }
}

export async function listTutorSessions(learnerId: string): Promise<TutorSession[]> {
  try {
    const entries = await fs.readdir(TUTOR_DIR, { withFileTypes: true });
    const sessions: TutorSession[] = [];
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
      try {
        const raw = await fs.readFile(path.join(TUTOR_DIR, entry.name), 'utf-8');
        const session = JSON.parse(raw) as TutorSession;
        if (session.learnerId === learnerId) {
          sessions.push(session);
        }
      } catch {
        // ignore corrupt files
      }
    }
    return sessions.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}
