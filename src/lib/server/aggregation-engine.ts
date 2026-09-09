import { callDeepSeekJson } from '@/lib/server/deepseek-client';
import type { AgentRun, ClassroomTraceReply } from '@/lib/types';

export type ScoreTier = 'TIER_1' | 'TIER_2' | 'TIER_3';

export interface AggregationResult {
  /** Final unified reply text that the learner will see */
  text: string;
  /** Which tier this reply was classified into */
  tier: ScoreTier;
  /** Human-readable explanation of why this tier was chosen */
  scoreExplanation: string;
  /** Actionable next-step suggestion for the learner */
  suggestedAction: string;
  /** The winning agent ID that produced the best response */
  selectedAgentId: string;
  /** Whether support card data should be shown */
  supportCard?: {
    now: string;
    next: string;
    sayBack?: string;
    caregiverNote?: string;
  };
}

interface TierClassifierResponse {
  thinking: string;
  /** TIER_1 = excellent, TIER_2 = acceptable, TIER_3 = poor/needs help */
  tier: ScoreTier;
  /** 1-2 sentence explanation of the classification */
  explanation: string;
  /** Concrete next action for the learner */
  suggestedAction: string;
  /** Which agent produced the best response */
  selectedAgentId: string;
}

/**
 * Rules for tier classification:
 * - TIER_1: Correct, helpful, pedagogically sound, concise.
 * - TIER_2: Partially correct or missing depth, but not harmful.
 * - TIER_3: Incorrect, off-topic, confusing, or potentially misleading.
 */
const TIER_CLASSIFIER_SYSTEM_PROMPT = `You are a pedagogical quality evaluator.
Your job is to evaluate agent responses to a learner message and classify the BEST response into one of three tiers.

TIER_1 (Excellent): The response is correct, directly addresses the learner's question, pedagogically sound, appropriately concise, and actionable.
TIER_2 (Acceptable): The response is partially correct, somewhat helpful, but missing depth, nuance, or completeness. Not harmful, but could be better.
TIER_3 (Poor): The response is incorrect, off-topic, confusing, overly verbose without value, or potentially misleading. Needs human or system intervention.

Return strict JSON with keys:
- thinking: your raw evaluation reasoning in under 100 words
- tier: one of "TIER_1", "TIER_2", "TIER_3"
- explanation: 1-2 sentence human-readable explanation of WHY this tier was chosen
- suggestedAction: a concrete, actionable next step suggestion for the learner (e.g., "Try rephrasing your question with a specific example", "Review the previous scene's key points", or "Ask for a step-by-step breakdown")
- selectedAgentId: the id of the agent that produced the best response`;

function buildRunsText(runs: AgentRun[], replies: ClassroomTraceReply[]): string {
  return replies
    .map((reply) => {
      const run = runs.find((r) => r.agentId === reply.agentId);
      const thinkingEvents = run?.events.filter((e) => e.type === 'thinking').map((e) => e.content) || [];
      return [
        `--- Agent: ${reply.speaker} (${reply.role}) [id=${reply.agentId}] ---`,
        `Thinking: ${thinkingEvents.join(' | ') || 'No thinking recorded'}`,
        `Reply: ${reply.text}`,
      ].join('\n');
    })
    .join('\n\n');
}

function buildFallbackAggregation(replies: ClassroomTraceReply[]): AggregationResult {
  // Prefer teacher, then assistant, then first available
  const preferred = replies.find((r) => r.role === 'teacher') ||
    replies.find((r) => r.role === 'assistant') ||
    replies[0];

  if (!preferred) {
    return {
      text: 'No response available.',
      tier: 'TIER_3',
      scoreExplanation: 'No agent produced a response.',
      suggestedAction: 'Please retry your question or contact support.',
      selectedAgentId: 'none',
    };
  }

  return {
    text: preferred.text,
    tier: 'TIER_2',
    scoreExplanation: 'Aggregation engine unavailable; using best-effort fallback selection.',
    suggestedAction: 'Continue with the lesson. If the answer seems incomplete, ask for clarification.',
    selectedAgentId: preferred.agentId,
    supportCard: preferred.supportCard,
  };
}

function getCandidateReplies(replies: ClassroomTraceReply[]): ClassroomTraceReply[] {
  const instructionalReplies = replies.filter((reply) => reply.role !== 'student');
  return instructionalReplies.length > 0 ? instructionalReplies : replies;
}

/**
 * Aggregates multiple agent trace replies into a single unified response
 * with quality tier classification.
 */
export async function aggregateTraceReplies(
  learnerMessage: string,
  replies: ClassroomTraceReply[],
  runs: AgentRun[],
  sceneContext?: {
    sceneTitle?: string;
    sceneSummary?: string;
    sceneBeats?: string[];
  },
): Promise<AggregationResult> {
  const candidateReplies = getCandidateReplies(replies);

  if (candidateReplies.length === 0) {
    return {
      text: 'No response available.',
      tier: 'TIER_3',
      scoreExplanation: 'No agent produced a response.',
      suggestedAction: 'Please retry your question or contact support.',
      selectedAgentId: 'none',
    };
  }

  // If only one reply, classify it directly
  if (candidateReplies.length === 1) {
    const reply = candidateReplies[0];
    try {
      const result = await callDeepSeekJson<TierClassifierResponse>([
        { role: 'system', content: TIER_CLASSIFIER_SYSTEM_PROMPT },
        {
          role: 'user',
          content: [
            sceneContext?.sceneTitle ? `Scene: ${sceneContext.sceneTitle}` : '',
            sceneContext?.sceneSummary ? `Summary: ${sceneContext.sceneSummary}` : '',
            sceneContext?.sceneBeats?.length ? `Beats: ${sceneContext.sceneBeats.join(', ')}` : '',
            `Learner message: ${learnerMessage}`,
            `Agent: ${reply.speaker} (${reply.role})`,
            `Reply: ${reply.text}`,
            'Since there is only one response, evaluate it directly and set selectedAgentId to the agent id above.',
          ].filter(Boolean).join('\n'),
        },
      ], { temperature: 0.2, maxTokens: 400 });

      return {
        text: reply.text,
        tier: result.tier,
        scoreExplanation: result.explanation,
        suggestedAction: result.suggestedAction,
        selectedAgentId: result.selectedAgentId || reply.agentId,
        supportCard: reply.supportCard,
      };
    } catch {
      return buildFallbackAggregation(candidateReplies);
    }
  }

  // Multiple replies: compare and select best
  const runsText = buildRunsText(runs, candidateReplies);

  try {
    const result = await callDeepSeekJson<TierClassifierResponse>([
      { role: 'system', content: TIER_CLASSIFIER_SYSTEM_PROMPT },
      {
        role: 'user',
        content: [
          sceneContext?.sceneTitle ? `Scene: ${sceneContext.sceneTitle}` : '',
          sceneContext?.sceneSummary ? `Summary: ${sceneContext.sceneSummary}` : '',
          sceneContext?.sceneBeats?.length ? `Beats: ${sceneContext.sceneBeats.join(', ')}` : '',
          `Learner message: ${learnerMessage}`,
          'Agent responses:',
          runsText,
          '\nEvaluate all responses and select the BEST one. Return the selectedAgentId matching the agent id in brackets above.',
        ].filter(Boolean).join('\n'),
      },
    ], { temperature: 0.2, maxTokens: 500 });

    const selectedReply = candidateReplies.find((r) => r.agentId === result.selectedAgentId) || candidateReplies[0];

    return {
      text: selectedReply.text,
      tier: result.tier,
      scoreExplanation: result.explanation,
      suggestedAction: result.suggestedAction,
      selectedAgentId: result.selectedAgentId || selectedReply.agentId,
      supportCard: selectedReply.supportCard,
    };
  } catch {
    return buildFallbackAggregation(candidateReplies);
  }
}
