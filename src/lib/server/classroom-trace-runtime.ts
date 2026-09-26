import { callDeepSeekJson } from '@/lib/server/deepseek-client';
import { loadEvolvedGuidance } from '@/lib/server/self-evolving/agent-state';
import { aggregateTraceReplies, type AggregationResult } from '@/lib/server/aggregation-engine';
import {
  getOrCreateAgentMemory,
  getOrCreateLearnerProfile,
  formatProfileForPrompt,
  formatAgentMemoryForPrompt,
  saveSession,
} from '@/lib/server/memory';
import { retrieveFromKnowledgeBase, formatRetrievalResultsForPrompt } from '@/lib/server/knowledge-hub';
import type {
  AgentRun,
  AgentTraceEvent,
  ClassroomChatMessage,
  GeneratedAgent,
} from '@/lib/types';

type SupportedTool = 'read_scene_context' | 'read_recent_history' | 'read_support_state' | 'search_knowledge_base';

interface TraceToolCall {
  tool: SupportedTool;
  input?: Record<string, unknown>;
}

interface TracePlannerResponse {
  thinking: string;
  toolCalls?: TraceToolCall[];
}

interface TraceResponderResponse {
  thinking: string;
  reply: string;
  supportCard?: {
    now: string;
    next: string;
    sayBack?: string;
    caregiverNote?: string;
  };
}

export interface ClassroomTraceReplyInput {
  classroomId: string;
  message: string;
  sceneId?: string;
  sceneTitle?: string;
  sceneSummary?: string;
  sceneBeats?: string[];
  classroomTitle?: string;
  supportMode?: boolean;
  learnerState?: string[];
  agents: GeneratedAgent[];
  history?: ClassroomChatMessage[];
  learnerId?: string;
  knowledgeBaseId?: string;
}

export interface ClassroomTraceReply {
  agentId: string;
  role: 'teacher' | 'assistant' | 'student';
  speaker: string;
  text: string;
  supportCard?: {
    now: string;
    next: string;
    sayBack?: string;
    caregiverNote?: string;
  };
  /** Pedagogical quality tier (TIER_1=excellent, TIER_2=acceptable, TIER_3=poor) */
  tier?: 'TIER_1' | 'TIER_2' | 'TIER_3';
  /** Human-readable explanation of the quality score */
  scoreExplanation?: string;
  /** Actionable next-step suggestion for the learner */
  suggestedAction?: string;
}

export interface ClassroomTraceReplyResult {
  turnId: string;
  replies: ClassroomTraceReply[];
  runs: AgentRun[];
  /** The aggregated, quality-classified reply selected for the learner */
  aggregated: AggregationResult;
}

function createId(prefix: string) {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

function normalizeAgents(agents: GeneratedAgent[]) {
  const selected = agents.filter(
    (agent): agent is GeneratedAgent & { role: 'teacher' | 'assistant' | 'student' } =>
      agent.role === 'teacher' || agent.role === 'assistant' || agent.role === 'student',
  );

  if (selected.length > 0) return selected;

  return [{
    id: 'agent-teacher-fallback',
    role: 'teacher' as const,
    name: 'AI Teacher',
    persona: 'Leads the lesson and answers learner questions clearly.',
    accentColor: '#4966ff',
  }];
}

function buildHistoryText(history: ClassroomChatMessage[] | undefined) {
  return (history || [])
    .slice(-8)
    .map((line) => `${line.speaker} (${line.role}): ${line.text}`)
    .join('\n');
}

async function resolveToolResult(tool: SupportedTool, input: ClassroomTraceReplyInput, toolInput?: Record<string, unknown>) {
  switch (tool) {
    case 'read_scene_context':
      return {
        title: input.sceneTitle || 'Current scene',
        summary: input.sceneSummary || '',
        beats: input.sceneBeats || [],
      };
    case 'read_recent_history':
      return {
        history: (input.history || []).slice(-6),
      };
    case 'read_support_state':
      return {
        supportMode: Boolean(input.supportMode),
        learnerState: input.learnerState || [],
      };
    case 'search_knowledge_base': {
      if (!input.knowledgeBaseId) {
        return { error: 'No knowledge base attached to this classroom.' };
      }
      const query = typeof toolInput?.query === 'string' ? toolInput.query : input.message;
      const results = await retrieveFromKnowledgeBase(input.knowledgeBaseId, query, { topK: 3 });
      return {
        resultCount: results.length,
        sources: results.map((r) => ({
          fileName: r.fileName,
          heading: r.heading,
          text: r.text,
        })),
        formatted: formatRetrievalResultsForPrompt(results),
      };
    }
  }
}

function createRunBuilder(
  input: ClassroomTraceReplyInput,
  turnId: string,
  agent: GeneratedAgent & { role: 'teacher' | 'assistant' | 'student' },
) {
  const runId = createId(`run-${agent.id}`);
  const createdAt = Date.now();
  const events: AgentTraceEvent[] = [];
  let sequence = 0;

  const pushEvent = (
    event: Omit<AgentTraceEvent, 'id' | 'runId' | 'classroomId' | 'sceneId' | 'turnId' | 'agentId' | 'agentRole' | 'seq' | 'createdAt'>,
  ) => {
    sequence += 1;
    events.push({
      id: `${runId}-event-${sequence}`,
      runId,
      classroomId: input.classroomId,
      sceneId: input.sceneId,
      turnId,
      agentId: agent.id,
      agentRole: agent.role,
      seq: sequence,
      createdAt: Date.now(),
      ...event,
    });
  };

  const buildRun = (status: AgentRun['status']): AgentRun => ({
    id: runId,
    classroomId: input.classroomId,
    sceneId: input.sceneId,
    turnId,
    agentId: agent.id,
    role: agent.role,
    speaker: agent.name,
    status,
    createdAt,
    updatedAt: Date.now(),
    events,
  });

  return {
    pushEvent,
    buildRun,
  };
}

async function executeAgentRun(
  input: ClassroomTraceReplyInput,
  turnId: string,
  agent: GeneratedAgent & { role: 'teacher' | 'assistant' | 'student' },
): Promise<{ run: AgentRun; reply: ClassroomTraceReply }> {
  const historyText = buildHistoryText(input.history);
  const { pushEvent, buildRun } = createRunBuilder(input, turnId, agent);

  const learnerId = input.learnerId || input.classroomId;
  const [learnerProfile, agentMemory] = await Promise.all([
    getOrCreateLearnerProfile(learnerId).catch(() => null),
    getOrCreateAgentMemory(learnerId, agent.id).catch(() => null),
  ]);

  const memoryContextParts: string[] = [];
  if (learnerProfile) {
    const profileText = formatProfileForPrompt(learnerProfile);
    if (profileText) memoryContextParts.push(profileText);
  }
  if (agentMemory) {
    const memoryText = formatAgentMemoryForPrompt(agentMemory);
    if (memoryText) memoryContextParts.push(memoryText);
  }
  const memoryContext = memoryContextParts.length > 0
    ? `\n\n--- Learner Context ---\n${memoryContextParts.join('\n\n')}`
    : '';

  try {
    const planner = await callDeepSeekJson<TracePlannerResponse>([
      {
        role: 'system',
        content: [
          `You are classroom role agent: ${agent.name} (${agent.role}).`,
          `Persona: ${agent.persona}`,
          'Return strict JSON with keys thinking and toolCalls.',
          'thinking must contain your raw planning trace for this turn in under 120 words.',
          'toolCalls must be an array using only read_scene_context, read_recent_history, read_support_state, search_knowledge_base.',
          input.knowledgeBaseId
            ? 'search_knowledge_base is available because a knowledge base is attached to this classroom. Use it when the learner asks about content from uploaded documents.'
            : 'search_knowledge_base is NOT available (no knowledge base attached).',
          'Do not answer the learner yet.',
          memoryContext,
        ].join('\n'),
      },
      {
        role: 'user',
        content: [
          input.classroomTitle ? `Classroom: ${input.classroomTitle}` : 'Classroom: current',
          input.sceneTitle ? `Scene: ${input.sceneTitle}` : 'Scene: current',
          input.learnerState?.length ? `Learner state: ${input.learnerState.join(', ')}` : 'Learner state: not provided',
          historyText ? `Recent conversation:\n${historyText}` : 'Recent conversation: none',
          `Learner input: ${input.message}`,
        ].join('\n\n'),
      },
    ], {
      temperature: 0.3,
      maxTokens: 500,
    });

    pushEvent({ type: 'thinking', content: planner.thinking?.trim() || 'Planning the next response.' });

    const validTools = new Set<SupportedTool>(['read_scene_context', 'read_recent_history', 'read_support_state', 'search_knowledge_base']);
    const toolCalls = (planner.toolCalls || []).filter((tc) => validTools.has(tc.tool));

    const toolResults: Array<{ tool: SupportedTool; result: unknown }> = [];
    for (const toolCall of toolCalls) {
      pushEvent({ type: 'tool_use', tool: toolCall.tool, input: toolCall.input || {} });
      const result = await resolveToolResult(toolCall.tool, input, toolCall.input || {});
      pushEvent({ type: 'tool_result', tool: toolCall.tool, output: JSON.stringify(result) });
      toolResults.push({
        tool: toolCall.tool,
        result,
      });
    }

    const responder = await callDeepSeekJson<TraceResponderResponse>([
      {
        role: 'system',
        content: [
          `You are classroom role agent: ${agent.name} (${agent.role}).`,
          `Persona: ${agent.persona}`,
          loadEvolvedGuidance('classroom-discussion'),
          'Return strict JSON with keys thinking, reply, and optional supportCard.',
          'thinking must contain your final raw reasoning in under 140 words.',
          input.supportMode
            ? 'reply must be calm, concrete, and step-by-step.'
            : 'reply must stay concise and in role.',
          input.supportMode && agent.role === 'teacher'
            ? 'As teacher in support mode, include supportCard.now, supportCard.next, supportCard.sayBack, and optional supportCard.caregiverNote.'
            : 'Omit supportCard unless you are the teacher in support mode.',
          memoryContext,
        ].join('\n'),
      },
      {
        role: 'user',
        content: [
          `Learner input: ${input.message}`,
          toolResults.length > 0
            ? `Tool results:\n${toolResults.map((item) => `${item.tool}: ${JSON.stringify(item.result)}`).join('\n')}`
            : 'Tool results: none',
        ].join('\n\n'),
      },
    ], {
      temperature: input.supportMode ? 0.4 : 0.5,
      maxTokens: input.supportMode && agent.role === 'teacher' ? 420 : 320,
    });

    pushEvent({ type: 'thinking', content: responder.thinking?.trim() || 'Finalizing the response.' });
    pushEvent({ type: 'text', content: responder.reply.trim() });
    pushEvent({ type: 'completed', content: 'Run completed.' });

    return {
      run: buildRun('completed'),
      reply: {
        agentId: agent.id,
        role: agent.role,
        speaker: agent.name,
        text: responder.reply.trim(),
        supportCard: input.supportMode && agent.role === 'teacher' ? responder.supportCard : undefined,
      },
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown runtime error';
    const fallbackText = agent.role === 'teacher'
      ? 'I could not complete the traced run just now. Please retry and I will explain step by step.'
      : 'I am temporarily offline for this traced turn. Please continue and I will rejoin next turn.';

    pushEvent({ type: 'error', content: errorMessage, error: errorMessage });
    pushEvent({ type: 'text', content: fallbackText });
    pushEvent({ type: 'failed', content: 'Run failed.', error: errorMessage });

    return {
      run: buildRun('failed'),
      reply: {
        agentId: agent.id,
        role: agent.role,
        speaker: agent.name,
        text: fallbackText,
        supportCard: input.supportMode && agent.role === 'teacher'
          ? {
              now: 'The traced teacher run failed just now.',
              next: 'Pause and retry with one short question.',
              sayBack: input.message.trim(),
              caregiverNote: 'The runtime returned a failed traced turn.',
            }
          : undefined,
      },
    };
  }
}

export async function runClassroomTraceReply(
  input: ClassroomTraceReplyInput,
): Promise<ClassroomTraceReplyResult> {
  const turnId = createId('turn');
  const agents = normalizeAgents(input.agents);
  const runs: AgentRun[] = [];
  const replies: ClassroomTraceReply[] = [];

  // Execute all agent runs in parallel for ~3x latency reduction
  const settled = await Promise.allSettled(
    agents.map((agent) => executeAgentRun(input, turnId, agent)),
  );

  for (const result of settled) {
    if (result.status === 'fulfilled') {
      runs.push(result.value.run);
      replies.push(result.value.reply);
    }
  }

  // Aggregate all agent replies into a single quality-classified response
  const aggregated = await aggregateTraceReplies(
    input.message,
    replies,
    runs,
    {
      sceneTitle: input.sceneTitle,
      sceneSummary: input.sceneSummary,
      sceneBeats: input.sceneBeats,
    },
  );

  // Annotate each reply with the aggregated tier info for transparency
  const annotatedReplies = replies.map((reply) => ({
    ...reply,
    tier: aggregated.tier,
    scoreExplanation: aggregated.scoreExplanation,
    suggestedAction: aggregated.suggestedAction,
  }));

  // Persist session history (fire-and-forget)
  const history = input.history ?? [];
  const updatedHistory: ClassroomChatMessage[] = [
    ...history,
    {
      id: `${turnId}-student`,
      role: 'student',
      speaker: 'Learner',
      text: input.message,
      createdAt: Date.now(),
    },
    {
      id: `${turnId}-aggregated`,
      role: 'teacher',
      speaker: 'AI Teacher',
      text: aggregated.text,
      createdAt: Date.now(),
      scoreTier: aggregated.tier,
      scoreExplanation: aggregated.scoreExplanation,
      suggestedAction: aggregated.suggestedAction,
    },
  ];
  saveSession(input.classroomId, updatedHistory).catch(() => undefined);

  return {
    turnId,
    replies: annotatedReplies,
    runs,
    aggregated,
  };
}
