/**
 * POST /api/companion/nudge — 主动请求一次提示（"现在该做什么"）。
 *
 * 与心跳内的自动提示共用 nudge.ts 管线：先载入 PenguinHarness 产出的
 * 进化指令（loadEvolvedGuidance），再按规则模板生成，可选 LLM 改写。
 * 每次生成都写 nudge.planned 事件，使"提示由哪一版进化指令驱动"可回溯。
 *
 * `?language=` 同 state/stream：提示文案按页面语言生成；缺省/非法时先落
 * presence 里的页面语言，再落会话语言。
 */

import { NextRequest } from 'next/server';
import { checkRateLimit, createRequestId, getClientIp, jsonError, jsonSuccess } from '@/lib/server/api-utils';
import { getRequestSession } from '@/modules/identity';
import { ensureCompanionStarted } from '@/lib/server/companion/heartbeat';
import { deriveLearningState } from '@/lib/server/companion/state';
import { lastKnownLanguage } from '@/lib/server/companion/presence';
import { appendEvent } from '@/lib/server/companion/ledger';
import { resolveCompanionLanguage } from '@/lib/companion/language';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'companion-nudge', startMs } as const;

  const ip = getClientIp(request);
  const rate = checkRateLimit({ key: 'companion-nudge', identifier: ip, limit: 60, windowMs: 60_000 });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  const session = await getRequestSession(request);
  if (!session) {
    return jsonError(requestId, 'Authentication required', 401, 'AUTH_REQUIRED', undefined, logContext);
  }

  ensureCompanionStarted();

  const language = resolveCompanionLanguage(
    request.nextUrl.searchParams.get('language'),
    lastKnownLanguage(session.uid) ?? session.language,
  );

  const state = await deriveLearningState(session.uid, { language, emit: true });

  const planned = await appendEvent({
    learnerId: session.uid,
    kind: 'nudge.planned',
    source: 'nudge',
    payload: {
      requestedBy: 'user',
      language,
      kind: state.nudge?.kind ?? null,
      generator: state.nudge?.generator ?? null,
      guidanceHash: state.nudge?.guidanceHash ?? null,
      text: state.nudge?.text ?? null,
    },
  });

  return jsonSuccess(
    requestId,
    { nudge: state.nudge, suggestedAction: state.suggestedAction, eventId: planned.id },
    200,
    logContext,
  );
}
