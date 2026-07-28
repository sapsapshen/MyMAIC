import { NextRequest } from 'next/server';
import { checkRateLimit, createRequestId, getClientIp, jsonError, jsonSuccess, parseJsonBody } from '@/lib/server/api-utils';
import { runDiscussionRound } from '@/lib/server/discussion-runtime';
import type { ClassroomChatMessage, GeneratedAgent } from '@/lib/types';

interface DiscussionRoundRequest {
  classroomId: string;
  topic: string;
  sceneTitle?: string;
  roundIndex: number;
  totalRounds: number;
  agents: GeneratedAgent[];
  history?: ClassroomChatMessage[];
  language: 'zh-CN' | 'en-US' | 'es-ES';
}

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'agents-discussion-round', startMs } as const;

  const ip = getClientIp(request);
  const rate = checkRateLimit({ key: 'agents-discussion-round', identifier: ip, limit: 60, windowMs: 60_000 });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  const body = await parseJsonBody<DiscussionRoundRequest>(request);
  if (!body?.classroomId || !Array.isArray(body.agents) || body.agents.length === 0) {
    return jsonError(requestId, 'Missing discussion round payload', 400, 'MISSING_DISCUSSION_PAYLOAD', undefined, logContext);
  }

  const roundIndex = Math.max(1, Math.floor(Number(body.roundIndex) || 1));
  const totalRounds = Math.max(roundIndex, Math.min(20, Math.floor(Number(body.totalRounds) || roundIndex)));

  const result = await runDiscussionRound({
    classroomId: body.classroomId,
    topic: body.topic || 'classroom topic',
    sceneTitle: body.sceneTitle,
    roundIndex,
    totalRounds,
    agents: body.agents,
    history: body.history,
    language: body.language || 'zh-CN',
  });

  return jsonSuccess(requestId, result, 200, logContext);
}
