import { NextRequest, NextResponse } from 'next/server';
import {
  EVENTS_MAX_BODY_BYTES,
  recordClientEvent,
  validateClientEvent,
} from '@/modules/analytics';
import { getRequestSession } from '@/modules/identity';
import { checkRateLimit, createRequestId, getClientIp, jsonError } from '@/lib/server/api-utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/events —— 客户端埋点入口（GA4 口径的三个动作）。
 *
 * 契约：contracts/api.md「POST /api/events」；验收：qa/run.mjs EV-01..EV-09。
 * 红线：purchase 不走这里（客户端直送 400），只能由支付回调在服务端写入。
 * 匿名可上报：没有会话时用客户端 anon_id；有会话时以服务端会话里的 user_id 为准。
 */
export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'analytics-events-post', startMs } as const;

  const contentType = (request.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('application/json')) {
    return jsonError(
      requestId,
      'Content-Type must be application/json.',
      415,
      'EVENTS_UNSUPPORTED_CONTENT_TYPE',
      { 'Content-Type': '只接受 application/json' },
      logContext,
    );
  }

  const declaredLength = Number(request.headers.get('content-length') ?? '0');
  if (Number.isFinite(declaredLength) && declaredLength > EVENTS_MAX_BODY_BYTES) {
    return jsonError(
      requestId,
      'Event payload too large.',
      413,
      'EVENTS_PAYLOAD_TOO_LARGE',
      { body: `请求体最大 ${EVENTS_MAX_BODY_BYTES} 字节` },
      logContext,
    );
  }

  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return jsonError(requestId, 'Unable to read request body.', 400, 'EVENTS_INVALID_PAYLOAD', {}, logContext);
  }

  // Content-Length 可以缺失（chunked），读完再按真实字节数兜一次。
  if (Buffer.byteLength(raw, 'utf8') > EVENTS_MAX_BODY_BYTES) {
    return jsonError(
      requestId,
      'Event payload too large.',
      413,
      'EVENTS_PAYLOAD_TOO_LARGE',
      { body: `请求体最大 ${EVENTS_MAX_BODY_BYTES} 字节` },
      logContext,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return jsonError(requestId, 'Malformed JSON body.', 400, 'EVENTS_INVALID_JSON', {}, logContext);
  }

  const validated = validateClientEvent(parsed);
  if (!validated.ok) {
    return jsonError(
      requestId,
      validated.message,
      validated.status,
      validated.code,
      validated.details,
      logContext,
    );
  }

  const event = validated.value;

  // 登录态以服务端会话为准：客户端自报的 user_id 在有会话时会被覆盖。
  let sessionUserId: string | null = null;
  try {
    const session = await getRequestSession(request);
    sessionUserId = session?.uid ?? null;
  } catch {
    // 会话解析失败按未登录处理：埋点不能因为鉴权组件异常而 500。
    sessionUserId = null;
  }

  const effectiveEvent = sessionUserId ? { ...event, userId: sessionUserId } : event;

  // 匿名/已登录都要限流，标识优先用账号，其次 anon_id，最后退回 IP。
  const rate = checkRateLimit({
    key: 'analytics-events',
    identifier: effectiveEvent.userId || effectiveEvent.anonId || getClientIp(request),
    limit: 120,
    windowMs: 60_000,
  });
  if (!rate.allowed) {
    return jsonError(
      requestId,
      'Too many analytics events.',
      429,
      'RATE_LIMIT_EXCEEDED',
      { retryAfterSec: `请 ${rate.retryAfterSec} 秒后再试` },
      logContext,
    );
  }

  try {
    const recorded = await recordClientEvent(effectiveEvent);
    return NextResponse.json(
      {
        requestId,
        accepted: true,
        duplicate: !recorded.inserted,
        id: recorded.inserted ? recorded.id : null,
      },
      { status: 202 },
    );
  } catch (error) {
    // 存储失败要显式报出来：客户端按约定静默忽略，但运维能在日志里看到。
    console.error(
      `[api][analytics-events] store failed ${JSON.stringify({
        requestId,
        message: error instanceof Error ? error.message : String(error),
      })}`,
    );
    return jsonError(requestId, 'Event store unavailable.', 503, 'EVENTS_STORE_UNAVAILABLE', {}, logContext);
  }
}

/** 事件不可公开读取：只写不读，读接口一律 405。 */
export async function GET(request: NextRequest) {
  const requestId = createRequestId();
  return jsonError(
    requestId,
    'Method Not Allowed. Events are write-only from the client.',
    405,
    'EVENTS_METHOD_NOT_ALLOWED',
    {},
    { request, routeKey: 'analytics-events-get', startMs: Date.now() },
  );
}
