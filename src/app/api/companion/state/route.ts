/**
 * GET /api/companion/state — 轮询兜底读取当前 LearningState。
 *
 * SSE（/api/companion/stream）可用时不走这里；不可用时前端每 30s 拉一次。
 */

import { NextRequest } from 'next/server';
import { createRequestId, jsonSuccess } from '@/lib/server/api-utils';
import { getRequestSession } from '@/lib/server/auth/session';
import { ensureCompanionStarted } from '@/lib/server/companion/heartbeat';
import { deriveLearningState } from '@/lib/server/companion/state';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'companion-state', startMs } as const;

  ensureCompanionStarted();

  const session = await getRequestSession(request);
  if (!session) {
    return jsonSuccess(requestId, { authenticated: false, state: null }, 200, logContext);
  }

  const state = await deriveLearningState(session.uid, { language: session.language, emit: true });
  return jsonSuccess(requestId, { authenticated: true, state }, 200, logContext);
}
