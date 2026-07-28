import { callDeepSeekJson } from '@/lib/server/deepseek-client';
import type { ClassroomChatMessage, GeneratedAgent } from '@/lib/types';

export interface DiscussionRoundInput {
  classroomId: string;
  topic: string;
  sceneTitle?: string;
  roundIndex: number;
  totalRounds: number;
  agents: GeneratedAgent[];
  history?: ClassroomChatMessage[];
  language: 'zh-CN' | 'en-US' | 'es-ES';
}

export interface DiscussionLine {
  agentId: string;
  speaker: string;
  role: 'teacher' | 'assistant' | 'student';
  text: string;
}

export interface DiscussionRoundResult {
  round: number;
  lines: DiscussionLine[];
}

interface DiscussionModelResponse {
  lines?: Array<{ agentId?: string; text?: string }>;
}

export async function runDiscussionRound(input: DiscussionRoundInput): Promise<DiscussionRoundResult> {
  const agents = input.agents.filter(
    (agent): agent is GeneratedAgent & { role: 'teacher' | 'assistant' | 'student' } =>
      agent.role === 'teacher' || agent.role === 'assistant' || agent.role === 'student',
  );

  const isFinalRound = input.roundIndex >= input.totalRounds;
  const languageLabel = input.language === 'zh-CN'
    ? 'Chinese (中文)'
    : input.language === 'es-ES' ? 'Spanish (espanol)' : 'English';

  const historyText = (input.history || [])
    .slice(-10)
    .map((line) => `${line.speaker} (${line.role}): ${line.text}`)
    .join('\n');

  const agentRoster = agents
    .map((agent) => `- agentId="${agent.id}" name="${agent.name}" role=${agent.role} persona: ${agent.persona}`)
    .join('\n');

  const response = await callDeepSeekJson<DiscussionModelResponse>([
    {
      role: 'system',
      content: [
        'You are scripting one round of a classroom roundtable discussion between AI role agents.',
        `Respond in ${languageLabel}.`,
        'Return strict JSON: {"lines":[{"agentId":"...","text":"..."}]}.',
        'Each listed agent must speak exactly once, in the order given, using its exact agentId.',
        'Each line must be concise (under 60 words), stay in the agent persona, and build on the previous speakers.',
        isFinalRound
          ? 'This is the FINAL round: agents should wrap up, summarize key takeaways, and close the discussion.'
          : 'Advance the discussion with new points, questions, or examples. Do not conclude yet.',
      ].join('\n'),
    },
    {
      role: 'user',
      content: [
        `Classroom topic: ${input.topic}`,
        input.sceneTitle ? `Current scene: ${input.sceneTitle}` : '',
        `Round: ${input.roundIndex} of ${input.totalRounds}`,
        agentRoster ? `Agents (in speaking order):\n${agentRoster}` : 'Agents: none',
        historyText ? `Discussion so far:\n${historyText}` : 'Discussion so far: none',
      ].filter(Boolean).join('\n\n'),
    },
  ], {
    temperature: 0.6,
    maxTokens: 900,
  });

  const lines: DiscussionLine[] = [];
  for (const agent of agents) {
    const match = (response.lines || []).find(
      (line) => line.agentId === agent.id && typeof line.text === 'string' && line.text.trim().length > 0,
    );
    if (match) {
      lines.push({
        agentId: agent.id,
        speaker: agent.name,
        role: agent.role,
        text: match.text!.trim(),
      });
    }
  }

  return { round: input.roundIndex, lines };
}
