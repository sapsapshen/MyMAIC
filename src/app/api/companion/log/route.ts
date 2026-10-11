/**
 * GET /api/companion/log?tail=8 — 运行日志尾部（角色展开抽屉用）。
 *
 * 合并两路：
 *   * 本 learner 的事件（presence / state / nudge …）
 *   * 系统级事件（evolution.* 自进化阶段与内容）
 * 按时间倒序返回，因此 UI 上能直接看到"进化阶段 + 进化内容"。
 */

import { NextRequest } from 'next/server';
import { createRequestId, jsonError, jsonSuccess } from '@/lib/server/api-utils';
import { getRequestSession } from '@/lib/server/auth/session';
import { tailLedger, tailSystemLedger } from '@/lib/server/companion/ledger';
import { readEvolutionState } from '@/lib/server/companion/evolution-watch';
import { companionHeartbeatRunning } from '@/lib/server/companion/heartbeat';
import type { CompanionEvent } from '@/lib/companion/types';

export const dynamic = 'force-dynamic';

const MAX_TAIL = 50;

export async function GET(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'companion-log', startMs } as const;

  const session = await getRequestSession(request);
  if (!session) {
    return jsonError(requestId, 'Authentication required', 401, 'AUTH_REQUIRED', undefined, logContext);
  }

  const tailParam = Number(request.nextUrl.searchParams.get('tail') ?? '8');
  const tail = Number.isFinite(tailParam) ? Math.max(1, Math.min(MAX_TAIL, Math.trunc(tailParam))) : 8;

  const [own, system] = await Promise.all([tailLedger(session.uid, tail), tailSystemLedger(tail)]);

  const merged = [...own, ...system]
    .sort((a, b) => b.at - a.at || (a.learnerId === b.learnerId ? 0 : a.learnerId === '*' ? -1 : 1))
    .slice(0, tail);

  const evolution = await readEvolutionState();

  return jsonSuccess(
    requestId,
    {
      events: merged as CompanionEvent[],
      heartbeatRunning: companionHeartbeatRunning(),
      evolution: {
        agentId: 'study-companion',
        version: evolution.version,
        bestMean: evolution.bestMean,
        rounds: evolution.scoreboardLines,
        agentHash: evolution.agentHash,
      },
    },
    200,
    logContext,
  );
}
