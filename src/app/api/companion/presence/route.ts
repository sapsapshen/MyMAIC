/**
 * POST /api/companion/presence — 前端上报"当前在哪个页面、是否可见、语言"。
 *
 * learnerId 一律由会话 cookie 推导，客户端不可伪造（承 use-learning-path 约定）。
 * 未登录用户返回轻量结果，不写个体日志。
 */

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  checkRateLimit,
  createRequestId,
  getClientIp,
  jsonError,
  jsonSuccess,
  parseJsonBody,
} from '@/lib/server/api-utils';
import { getRequestSession } from '@/modules/identity';
import { ensureCompanionStarted } from '@/lib/server/companion/heartbeat';
import { recordPresence } from '@/lib/server/companion/presence';
import { deriveLearningState } from '@/lib/server/companion/state';
import { canViewInternalDiagnostics } from '@/lib/account';

export const dynamic = 'force-dynamic';

const presenceSchema = z.object({
  route: z.string().trim().max(300).nullable().optional(),
  visibility: z.enum(['visible', 'hidden']).nullable().optional(),
  language: z.enum(['zh-CN', 'en-US', 'es-ES']).optional(),
});

/**
 * GET 不写任何状态。显式返回带 Allow 的 405，而不是让框架给出空体，
 * 这样探针和前端调试时能直接看到“这里只接受 POST”。
 */
export function GET() {
  return NextResponse.json(
    {
      code: 'METHOD_NOT_ALLOWED',
      message: 'Use POST /api/companion/presence to report presence.',
    },
    { status: 405, headers: { Allow: 'POST' } },
  );
}

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'companion-presence', startMs } as const;

  const ip = getClientIp(request);
  // 前端每 20s 上报一次；给足余量并兼顾多标签页。
  const rate = checkRateLimit({ key: 'companion-presence', identifier: ip, limit: 240, windowMs: 60_000 });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  const body = await parseJsonBody<unknown>(request);
  const parsed = presenceSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return jsonError(requestId, 'Invalid payload', 400, 'COMPANION_INVALID_PAYLOAD', {
      issues: parsed.error.issues,
    }, logContext);
  }

  // 首个请求即启动常驻循环（除构建期/显式关闭外幂等）。
  ensureCompanionStarted();

  const session = await getRequestSession(request);
  if (!session) {
    return jsonSuccess(
      requestId,
      { ok: true, authenticated: false, diagnostics: false, state: null },
      200,
      logContext,
    );
  }

  const record = await recordPresence({
    learnerId: session.uid,
    route: parsed.data.route ?? null,
    visibility: parsed.data.visibility ?? null,
    language: parsed.data.language ?? session.language,
  });

  // recordPresence 已经做过合并（本次上报 → 上次记录 → 会话语言），
  // 这里直接用它，避免 body 缺 language 时又跳回账号语言。
  const state = await deriveLearningState(session.uid, {
    language: record.language,
    emit: true,
  });

  return jsonSuccess(
    requestId,
    { ok: true, authenticated: true, diagnostics: canViewInternalDiagnostics(session), state },
    200,
    logContext,
  );
}
