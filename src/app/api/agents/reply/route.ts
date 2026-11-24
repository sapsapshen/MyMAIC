import { NextRequest } from 'next/server';
import { withLearnerProfile } from '@/lib/server/learner-profile';
import { callDeepSeekChat, callDeepSeekJson } from '@/modules/kernel';
import { checkRateLimit, createRequestId, getClientIp, jsonError, jsonSuccess, parseJsonBody } from '@/lib/server/api-utils';
import { getRequestSession } from '@/modules/identity';
import type { GeneratedAgent } from '@/lib/types';

interface AgentReplyRequest {
  message: string;
  /** 可选；仅用于画像 block 的「课程位置」段选语言，不影响回复语言（回复跟随 message）。 */
  language?: string;
  /** 可选；有会话时以服务端会话 uid 为准，忽略客户端自报值。 */
  learnerId?: string;
  sceneTitle?: string;
  classroomTitle?: string;
  supportMode?: boolean;
  learnerState?: string[];
  agents: GeneratedAgent[];
  history?: Array<{
    role: 'teacher' | 'assistant' | 'student';
    speaker: string;
    text: string;
  }>;
}

interface AgentReply {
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
}

const VALID_ROLES = new Set(['teacher', 'assistant', 'student']);

function estimateTokensFromText(text: string) {
  const normalized = text.trim();
  if (!normalized) return 0;
  // Chinese text averages ~1.5 chars/token; use a blended heuristic
  const cjkChars = (normalized.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) || []).length;
  const nonCjkChars = normalized.length - cjkChars;
  return Math.ceil(cjkChars / 1.5 + nonCjkChars / 4);
}

function normalizeAgents(agents: GeneratedAgent[]) {
  const selected = agents.filter(
    (agent): agent is GeneratedAgent & { role: 'teacher' | 'assistant' | 'student' } =>
      VALID_ROLES.has(agent.role),
  );
  if (selected.length > 0) return selected;
  return [
    {
      id: 'agent-teacher-fallback',
      role: 'teacher' as const,
      name: 'AI Teacher',
      persona: 'Leads the lesson and answers learner questions clearly.',
      accentColor: '#4966ff',
    },
  ];
}

async function generateAgentReply(
  agent: GeneratedAgent & { role: 'teacher' | 'assistant' | 'student' },
  body: AgentReplyRequest,
  historyText: string,
  learnerStateText: string,
  profileLearnerId: string | null,
): Promise<{ reply: AgentReply; latencyMs: number; ok: boolean; inputTokens: number; outputTokens: number }> {
  const startedAt = Date.now();
  const promptTokens = estimateTokensFromText([
    body.classroomTitle || '',
    body.sceneTitle || '',
    body.message,
    historyText,
    agent.persona,
  ].join('\n'));

  try {
    if (body.supportMode && agent.role === 'teacher') {
      const payload = await callDeepSeekJson<{
        reply: string;
        supportCard: {
          now: string;
          next: string;
          sayBack?: string;
          caregiverNote?: string;
        };
      }>([
        {
          role: 'system',
          content: (
            await withLearnerProfile(
              [
                `You are classroom role agent: ${agent.name} (${agent.role}).`,
                `Persona: ${agent.persona}`,
                'Return strict JSON with keys: reply, supportCard.',
            'reply must be calm, concrete, low-pressure, under 80 words, and one step at a time.',
            'supportCard.now explains the teacher message in one short sentence.',
            'supportCard.next gives exactly one next action for the learner.',
            'supportCard.sayBack gives a short phrase the learner can reuse.',
                'supportCard.caregiverNote gives one concise observation for an adult supporter.',
              ],
              profileLearnerId,
              { language: body.language },
            )
          ).join('\n'),
        },
        {
          role: 'user',
          content: [
            body.classroomTitle ? `Classroom: ${body.classroomTitle}` : 'Classroom: current',
            body.sceneTitle ? `Scene: ${body.sceneTitle}` : 'Scene: current',
            learnerStateText ? `Learner state: ${learnerStateText}` : 'Learner state: not provided',
            historyText ? `Recent conversation:\n${historyText}` : 'Recent conversation: none',
            `Learner input: ${body.message}`,
          ].join('\n\n'),
        },
      ], {
        temperature: 0.4,
        maxTokens: 350,
      });

      return {
        reply: {
          agentId: agent.id,
          role: agent.role,
          speaker: agent.name,
          text: payload.reply.trim(),
          supportCard: {
            now: payload.supportCard?.now?.trim() || payload.reply.trim(),
            next: payload.supportCard?.next?.trim() || 'Take one small next step.',
            sayBack: payload.supportCard?.sayBack?.trim() || body.message.trim(),
            caregiverNote: payload.supportCard?.caregiverNote?.trim(),
          },
        },
        latencyMs: Date.now() - startedAt,
        ok: true,
        inputTokens: promptTokens,
        outputTokens: estimateTokensFromText(`${payload.reply} ${JSON.stringify(payload.supportCard || {})}`),
      };
    }

    const content = await callDeepSeekChat([
      {
        role: 'system',
        content: (
          await withLearnerProfile(
            [
              `You are classroom role agent: ${agent.name} (${agent.role}).`,
              `Persona: ${agent.persona}`,
          body.supportMode
            ? 'Return a calm, concrete, low-pressure reply under 80 words. Use short sentences, one step at a time, and acknowledge the learner state without sounding clinical.'
            : 'Return a concise reply under 120 words and stay in role.',
              body.supportMode && agent.role === 'teacher'
                ? 'As the teacher, avoid abstract language, avoid multiple questions in one turn, and offer a single next action.'
                : 'Stay in role and respond naturally.',
            ],
            profileLearnerId,
            { language: body.language },
          )
        ).join('\n'),
      },
      {
        role: 'user',
        content: [
          body.classroomTitle ? `Classroom: ${body.classroomTitle}` : 'Classroom: current',
          body.sceneTitle ? `Scene: ${body.sceneTitle}` : 'Scene: current',
          learnerStateText ? `Learner state: ${learnerStateText}` : 'Learner state: not provided',
          historyText ? `Recent conversation:\n${historyText}` : 'Recent conversation: none',
          `Learner input: ${body.message}`,
        ].join('\n\n'),
      },
    ], {
      temperature: 0.5,
      maxTokens: 300,
    });

    return {
      reply: {
        agentId: agent.id,
        role: agent.role,
        speaker: agent.name,
        text: content.trim(),
      },
      latencyMs: Date.now() - startedAt,
      ok: true,
      inputTokens: promptTokens,
      outputTokens: estimateTokensFromText(content),
    };
  } catch {
    return {
      reply: {
        agentId: agent.id,
        role: agent.role,
        speaker: agent.name,
        text: agent.role === 'teacher'
          ? 'I could not reach the model service just now. Please retry and I will explain step by step.'
          : 'I am temporarily offline. Please continue and I will rejoin on next turn.',
        supportCard: body.supportMode && agent.role === 'teacher'
          ? {
              now: 'The teacher could not respond normally just now.',
              next: 'Pause and try asking again with one short question.',
              sayBack: body.message.trim(),
              caregiverNote: 'Model response failed on this turn; retry with a shorter prompt.',
            }
          : undefined,
      },
      latencyMs: Date.now() - startedAt,
      ok: false,
      inputTokens: promptTokens,
      outputTokens: 0,
    };
  }
}

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'agents-reply', startMs, provider: 'deepseek' } as const;

  // Authentication required for this expensive LLM endpoint
  const session = await getRequestSession(request);
  if (!session) {
    return jsonError(requestId, 'Authentication required', 401, 'AUTH_REQUIRED', undefined, logContext);
  }

  const ip = getClientIp(request);
  const rate = checkRateLimit({ key: 'agents-reply', identifier: `${session.uid}:${ip}`, limit: 40, windowMs: 60_000 });

  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  const body = await parseJsonBody<AgentReplyRequest>(request);
  if (!body?.message || !Array.isArray(body.agents)) {
    return jsonError(requestId, 'Missing agent reply payload', 400, 'MISSING_AGENT_REPLY_PAYLOAD', undefined, logContext);
  }

  const agents = normalizeAgents(body.agents);
  const historyText = (body.history || [])
    .slice(-6)
    .map((line) => `${line.speaker} (${line.role}): ${line.text}`)
    .join('\n');
  const learnerStateText = (body.learnerState || []).filter(Boolean).join(', ');
  // 有会话时以服务端 uid 为准：客户端自报 learnerId 只在匿名场景下使用。
  const profileLearnerId = session.uid || body.learnerId || null;

  // Execute all agent LLM calls in parallel for ~3x latency reduction
  const results = await Promise.allSettled(
    agents.map((agent) => generateAgentReply(agent, body, historyText, learnerStateText, profileLearnerId)),
  );

  const replies: AgentReply[] = [];
  const metrics: Array<{
    agentId: string;
    role: 'teacher' | 'assistant' | 'student';
    latencyMs: number;
    ok: boolean;
    inputTokens: number;
    outputTokens: number;
  }> = [];

  results.forEach((result, index) => {
    const agent = agents[index];
    if (result.status === 'fulfilled') {
      replies.push(result.value.reply);
      metrics.push({
        agentId: agent.id,
        role: agent.role,
        latencyMs: result.value.latencyMs,
        ok: result.value.ok,
        inputTokens: result.value.inputTokens,
        outputTokens: result.value.outputTokens,
      });
    } else {
      replies.push({
        agentId: agent.id,
        role: agent.role,
        speaker: agent.name,
        text: 'I am temporarily offline. Please continue and I will rejoin on next turn.',
      });
      metrics.push({
        agentId: agent.id,
        role: agent.role,
        latencyMs: 0,
        ok: false,
        inputTokens: 0,
        outputTokens: 0,
      });
    }
  });

  console.info(
    `[agents-reply] ${JSON.stringify({
      requestId,
      agentCount: agents.length,
      totalLatencyMs: Date.now() - startMs,
      totalInputTokens: metrics.reduce((sum, item) => sum + item.inputTokens, 0),
      totalOutputTokens: metrics.reduce((sum, item) => sum + item.outputTokens, 0),
      failures: metrics.filter((item) => !item.ok).length,
      metrics,
    })}`,
  );

  return jsonSuccess(requestId, { replies }, 200, logContext);
}
