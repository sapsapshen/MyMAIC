/**
 * GET /api/companion/state — 轮询兜底读取当前 LearningState。
 *
 * SSE（/api/companion/stream）可用时不走这里；不可用时前端每 30s 拉一次。
 *
 * `?language=` 是页面当前 UI 语言：提示文案由服务端按语言生成，而页面语言
 * 只存在于浏览器，所以必须由客户端带上来。缺省/非法时的兜底顺序：
 *   1. presence 里记的最近一次页面语言（用户此刻实际在看什么）
 *   2. 会话（账号）语言
 * 先问 presence 而不是直接落会话语言，是因为账号语言与页面语言可以不同——
 * 一个部署前就加载好的旧 bundle 不会带 `?language=`，只用会话语言兜底会让
 * 英文页面收到中文提示。
 */

import { NextRequest } from 'next/server';
import { createRequestId, jsonSuccess } from '@/lib/server/api-utils';
import { getRequestSession } from '@/modules/identity';
import { ensureCompanionStarted } from '@/lib/server/companion/heartbeat';
import { deriveLearningState } from '@/lib/server/companion/state';
import { lastKnownLanguage } from '@/lib/server/companion/presence';
import { resolveCompanionLanguage } from '@/lib/companion/language';
import { canViewInternalDiagnostics } from '@/lib/account';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'companion-state', startMs } as const;

  ensureCompanionStarted();

  const session = await getRequestSession(request);
  if (!session) {
    return jsonSuccess(requestId, { authenticated: false, diagnostics: false, state: null }, 200, logContext);
  }

  const language = resolveCompanionLanguage(
    request.nextUrl.searchParams.get('language'),
    lastKnownLanguage(session.uid) ?? session.language,
  );

  const state = await deriveLearningState(session.uid, { language, emit: true });
  return jsonSuccess(
    requestId,
    { authenticated: true, diagnostics: canViewInternalDiagnostics(session), state },
    200,
    logContext,
  );
}
