/**
 * GET /api/companion/log?tail=8 — 运行日志尾部（角色展开抽屉用）。
 *
 * 合并两路：
 *   * 本 learner 的事件（presence / state / nudge …）
 *   * 系统级事件（evolution.* 自进化阶段与内容）
 * 按时间倒序返回，因此 UI 上能直接看到"进化阶段 + 进化内容"。
 *
 * **自进化是教师侧的内部观测面**：没有教师权限（也没有 admin）的账号既不合并
 * 系统级事件，也不返回 `evolution`（版本 / 最佳分 / 轮次）。前端同样会隐藏这
 * 两块，但真正的闸门在这里 —— 只藏 UI 等于把信息留在响应体里。
 */

import { NextRequest } from 'next/server';
import { createRequestId, jsonError, jsonSuccess } from '@/lib/server/api-utils';
import { getRequestSession } from '@/modules/identity';
import { tailLedger, tailSystemLedger } from '@/lib/server/companion/ledger';
import { readEvolutionState } from '@/lib/server/companion/evolution-watch';
import { companionHeartbeatRunning } from '@/lib/server/companion/heartbeat';
import { filterCompanionEventsForViewer } from '@/lib/companion/visibility';
import { canViewInternalDiagnostics } from '@/lib/account';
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

  const canViewDiagnostics = canViewInternalDiagnostics(session);

  const tailParam = Number(request.nextUrl.searchParams.get('tail') ?? '8');
  const tail = Number.isFinite(tailParam) ? Math.max(1, Math.min(MAX_TAIL, Math.trunc(tailParam))) : 8;

  const [own, system] = await Promise.all([
    tailLedger(session.uid, tail),
    canViewDiagnostics ? tailSystemLedger(tail) : Promise.resolve([] as CompanionEvent[]),
  ]);

  const merged = filterCompanionEventsForViewer([...own, ...system], canViewDiagnostics)
    .sort((a, b) => b.at - a.at || (a.learnerId === b.learnerId ? 0 : a.learnerId === '*' ? -1 : 1))
    .slice(0, tail);

  const evolution = canViewDiagnostics ? await readEvolutionState() : null;

  return jsonSuccess(
    requestId,
    {
      events: merged,
      /** 前端据此决定是否渲染「自进化 / 运行日志」两块。 */
      diagnostics: canViewDiagnostics,
      heartbeatRunning: companionHeartbeatRunning(),
      evolution: evolution
        ? {
            agentId: 'study-companion',
            version: evolution.version,
            bestMean: evolution.bestMean,
            rounds: evolution.scoreboardLines,
            agentHash: evolution.agentHash,
          }
        : null,
    },
    200,
    logContext,
  );
}
