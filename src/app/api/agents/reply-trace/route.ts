import { NextRequest } from 'next/server';
import { checkRateLimit, createRequestId, getClientIp, jsonError, jsonSuccess, parseJsonBody } from '@/lib/server/api-utils';
import { runClassroomTraceReply } from '@/lib/server/classroom-trace-runtime';
import type { ClassroomChatMessage, GeneratedAgent } from '@/lib/types';

interface AgentTraceReplyRequest {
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
  knowledgeBaseId?: string;
}

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'agents-reply-trace', startMs, provider: 'deepseek' } as const;
  const ip = getClientIp(request);
  const rate = checkRateLimit({ key: 'agents-reply-trace', identifier: ip, limit: 30, windowMs: 60_000 });

  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  const body = await parseJsonBody<AgentTraceReplyRequest>(request);
  if (!body?.classroomId || !body?.message || !Array.isArray(body.agents)) {
    return jsonError(requestId, 'Missing traced agent payload', 400, 'MISSING_AGENT_TRACE_PAYLOAD', undefined, logContext);
  }

  const learnerId = request.headers.get('x-learner-id') || undefined;

  const payload = await runClassroomTraceReply({
    classroomId: body.classroomId,
    message: body.message,
    sceneId: body.sceneId,
    sceneTitle: body.sceneTitle,
    sceneSummary: body.sceneSummary,
    sceneBeats: body.sceneBeats,
    classroomTitle: body.classroomTitle,
    supportMode: body.supportMode,
    learnerState: body.learnerState,
    agents: body.agents,
    history: body.history,
    learnerId: learnerId || body.classroomId,
    knowledgeBaseId: body.knowledgeBaseId,
  });

  console.info(
    `[agents-reply-trace] ${JSON.stringify({
      requestId,
      turnId: payload.turnId,
      runCount: payload.runs.length,
      totalEvents: payload.runs.reduce((sum, run) => sum + run.events.length, 0),
      totalLatencyMs: Date.now() - startMs,
    })}`,
  );

  return jsonSuccess(requestId, payload, 200, logContext);
}