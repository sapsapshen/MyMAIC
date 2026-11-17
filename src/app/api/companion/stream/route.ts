/**
 * GET /api/companion/stream — SSE：把状态与日志实时推给右下角角色。
 *
 * 事件类型：
 *   event: state   当前 LearningState
 *   event: log     一条 CompanionEvent（含 evolution.* 进化事件）
 *   event: ready   建立连接（首帧）
 *   注释帧 ": ping" 每 25s 保活
 *
 * 反代注意：nginx 需 proxy_buffering off（见 nginx-mymaic.conf），
 * 这里同时下发 X-Accel-Buffering: no 作为兜底。
 *
 * `?language=` 是页面当前 UI 语言：首帧状态（含 nudge.text）按它生成。
 * 页面切语言时前端会带着新值重连，因此不需要在流内再传语言。
 * 缺省/非法时先落 presence 里的页面语言，再落会话语言（同 state 路由）。
 *
 * 自进化事件（`source === 'evolution'` / 系统级 learnerId `*`）只推给拥有
 * 教师权限的会话：订阅系统通道这一步就跳过，学生账号连事件都收不到。
 */

import { NextRequest } from 'next/server';
import { getRequestSession } from '@/modules/identity';
import { ensureCompanionStarted } from '@/lib/server/companion/heartbeat';
import { subscribe } from '@/modules/companion';
import { deriveLearningState } from '@/lib/server/companion/state';
import { lastKnownLanguage } from '@/lib/server/companion/presence';
import { SYSTEM_LEARNER } from '@/lib/server/companion/ledger';
import { resolveCompanionLanguage } from '@/lib/companion/language';
import { canViewInternalDiagnostics } from '@/lib/account';
import type { CompanionBusMessage } from '@/modules/companion';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const PING_INTERVAL_MS = 25_000;

function sseFrame(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

export async function GET(request: NextRequest) {
  const session = await getRequestSession(request);
  if (!session) {
    return new Response('event: error\ndata: {"code":"AUTH_REQUIRED"}\n\n', {
      status: 401,
      headers: { 'Content-Type': 'text/event-stream' },
    });
  }

  ensureCompanionStarted();

  const learnerId = session.uid;
  const canViewDiagnostics = canViewInternalDiagnostics(session);
  const language = resolveCompanionLanguage(
    request.nextUrl.searchParams.get('language'),
    lastKnownLanguage(learnerId) ?? session.language,
  );
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;

      const send = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true;
        }
      };

      const handle = (message: CompanionBusMessage) => {
        if (message.state) send(sseFrame('state', message.state));
        if (!message.event) return;
        // 个人通道理论上不含进化事件；仍然过一道闸，避免将来写错通道时泄漏。
        if (!canViewDiagnostics && message.event.source === 'evolution') return;
        send(sseFrame('log', message.event));
      };

      // 只推本 learner 的状态；进化事件走系统通道，且仅教师权限订阅。
      const unsubscribeLearner = subscribe(learnerId, handle);
      const unsubscribeSystem = canViewDiagnostics
        ? subscribe(SYSTEM_LEARNER, (message) => {
            if (message.event?.source === 'evolution') send(sseFrame('log', message.event));
          })
        : () => {};

      const ping = setInterval(() => send(': ping\n\n'), PING_INTERVAL_MS);
      ping.unref?.();

      const cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(ping);
        unsubscribeLearner();
        unsubscribeSystem();
        try {
          controller.close();
        } catch {
          // 已关闭
        }
      };

      request.signal.addEventListener('abort', cleanup);

      send(sseFrame('ready', { learnerId, at: Date.now(), diagnostics: canViewDiagnostics }));

      try {
        const state = await deriveLearningState(learnerId, { language, emit: true });
        send(sseFrame('state', state));
      } catch {
        // 首帧状态失败不致命
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
