/**
 * GET /api/companion/state — 轮询兜底读取当前 LearningState。
 *
 * SSE（/api/companion/stream）可用时不走这里；不可用时前端每 30s 拉一次。
 *
 * `?language=` 是页面当前 UI 语言：提示文案由服务端按语言生成，而页面语言
 * 只存在于浏览器，所以必须由客户端带上来；缺省/非法时落回会话语言，
 * 保证未传参数的旧调用方行为不变。
 */

import { NextRequest } from 'next/server';
import { createRequestId, jsonSuccess } from '@/lib/server/api-utils';
import { getRequestSession } from '@/lib/server/auth/session';
import { ensureCompanionStarted } from '@/lib/server/companion/heartbeat';
import { deriveLearningState } from '@/lib/server/companion/state';
import { resolveCompanionLanguage } from '@/lib/companion/language';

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

  const language = resolveCompanionLanguage(
    request.nextUrl.searchParams.get('language'),
    session.language,
  );

  const state = await deriveLearningState(session.uid, { language, emit: true });
  return jsonSuccess(requestId, { authenticated: true, state }, 200, logContext);
}
