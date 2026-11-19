import './init-server';
import { NextRequest } from 'next/server';

interface RateLimitBucket {
  count: number;
  windowStartMs: number;
}

export interface ApiLogContext {
  request: Request | NextRequest;
  routeKey: string;
  startMs: number;
  provider?: string;
  mode?: string;
  activeEngine?: string;
  renderEngine?: string;
  [key: string]: unknown;
}

declare global {
  var __mymaicRateLimitStore: Map<string, RateLimitBucket> | undefined;
}

const rateLimitStore = globalThis.__mymaicRateLimitStore ?? new Map<string, RateLimitBucket>();
globalThis.__mymaicRateLimitStore = rateLimitStore;

let lastRateLimitCleanupMs = 0;

function isLocalRuntime() {
  // 生产环境一律不放大限流阈值。PM2+nginx 自托管时 DATABASE_URL 也常指向 127.0.0.1，
  // 光看 DATABASE_URL 会把生产额度悄悄放大 5 倍（K-01）。
  if (process.env.NODE_ENV === 'production') return false;

  const databaseUrl = process.env.DATABASE_URL?.trim().toLowerCase() ?? '';
  return !process.env.VERCEL && (databaseUrl.includes('127.0.0.1') || databaseUrl.includes('localhost') || databaseUrl.includes('/mymaic'));
}

export function createRequestId() {
  return `req_${crypto.randomUUID()}`;
}

export function getClientIp(request: NextRequest) {
  // x-real-ip is set by trusted proxies (Vercel, Cloudflare, nginx)
  const realIp = request.headers.get('x-real-ip');
  if (realIp && realIp.trim().length > 0) {
    return realIp.trim();
  }

  // x-forwarded-for: rightmost entry is added by the closest trusted proxy
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded && forwarded.trim().length > 0) {
    const entries = forwarded.split(',').map((e) => e.trim()).filter(Boolean);
    return entries[entries.length - 1] || 'unknown';
  }

  return 'unknown';
}

function getRateLimitConfigFromEnv(key: string, defaults: { limit: number; windowMs: number }) {
  const normalizedKey = key.toUpperCase().replace(/[^A-Z0-9]/g, '_');
  const limitRaw = process.env[`RATE_LIMIT_${normalizedKey}_LIMIT`];
  const windowRaw = process.env[`RATE_LIMIT_${normalizedKey}_WINDOW_MS`];
  const localMultiplierRaw = process.env.RATE_LIMIT_LOCAL_MULTIPLIER;

  const envLimit = Number(limitRaw);
  const envWindowMs = Number(windowRaw);
  const localMultiplier = Number(localMultiplierRaw);

  const resolvedLimit = Number.isFinite(envLimit) && envLimit > 0 ? envLimit : defaults.limit;
  const resolvedWindowMs = Number.isFinite(envWindowMs) && envWindowMs > 0 ? envWindowMs : defaults.windowMs;
  const boostedLimit = isLocalRuntime()
    ? Math.max(
        resolvedLimit,
        Math.ceil(resolvedLimit * (Number.isFinite(localMultiplier) && localMultiplier > 1 ? localMultiplier : 5)),
      )
    : resolvedLimit;

  return {
    limit: boostedLimit,
    windowMs: resolvedWindowMs,
  };
}

function cleanupRateLimitStore(now: number) {
  if (now - lastRateLimitCleanupMs < 60_000) return;
  lastRateLimitCleanupMs = now;

  for (const [key, bucket] of rateLimitStore.entries()) {
    if (now - bucket.windowStartMs > 10 * 60_000) {
      rateLimitStore.delete(key);
    }
  }
}

function getRequestPath(request: Request | NextRequest) {
  if ('nextUrl' in request) {
    return request.nextUrl.pathname;
  }

  try {
    return new URL(request.url).pathname;
  } catch {
    return 'unknown';
  }
}

function logApiRequest(args: {
  requestId: string;
  routeKey: string;
  request: Request | NextRequest;
  status: number;
  latencyMs: number;
  code?: string;
  provider?: string;
  error?: string;
}) {
  const entry = {
    ts: new Date().toISOString(),
    requestId: args.requestId,
    routeKey: args.routeKey,
    method: args.request.method,
    path: getRequestPath(args.request),
    status: args.status,
    latencyMs: args.latencyMs,
    code: args.code,
    provider: args.provider,
    error: args.error,
  };

  const line = `[api] ${JSON.stringify(entry)}`;
  if (args.status >= 500) {
    console.error(line);
    return;
  }

  if (args.status >= 400) {
    console.warn(line);
    return;
  }

  console.info(line);
}

export function checkRateLimit(options: {
  key: string;
  identifier: string;
  limit: number;
  windowMs: number;
  /** shadow: log the would-be block and keep serving, so a new limit can be sized safely. */
  shadow?: boolean;
}) {
  const now = Date.now();
  cleanupRateLimitStore(now);
  const config = getRateLimitConfigFromEnv(options.key, {
    limit: options.limit,
    windowMs: options.windowMs,
  });
  const bucketKey = `${options.key}:${options.identifier}`;
  const existing = rateLimitStore.get(bucketKey);

  if (!existing || now - existing.windowStartMs >= config.windowMs) {
    rateLimitStore.set(bucketKey, {
      count: 1,
      windowStartMs: now,
    });

    return {
      allowed: true,
      remaining: config.limit - 1,
      retryAfterSec: 0,
    };
  }

  if (existing.count >= config.limit) {
    const retryAfterSec = Math.max(1, Math.ceil((config.windowMs - (now - existing.windowStartMs)) / 1000));
    if (options.shadow) {
      // RATE_LIMIT_MODE=shadow: count the block, log it, serve anyway.
      console.warn('[api][rate-limit][shadow] would_block ' + JSON.stringify({
        key: options.key,
        identifier: options.identifier,
        count: existing.count,
        limit: config.limit,
        windowMs: config.windowMs,
        retryAfterSec,
      }));
      return {
        allowed: true,
        remaining: 0,
        retryAfterSec,
      };
    }
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec,
    };
  }

  existing.count += 1;
  rateLimitStore.set(bucketKey, existing);

  return {
    allowed: true,
    remaining: Math.max(0, config.limit - existing.count),
    retryAfterSec: 0,
  };
}

export function jsonSuccess<T>(
  requestId: string,
  payload: T,
  status = 200,
  context?: ApiLogContext,
) {
  const isObjectPayload = typeof payload === 'object' && payload !== null && !Array.isArray(payload);

  if (context) {
    logApiRequest({
      requestId,
      routeKey: context.routeKey,
      request: context.request,
      status,
      latencyMs: Date.now() - context.startMs,
      provider: context.provider,
    });
  }

  return Response.json(
    isObjectPayload
      ? {
          requestId,
          ...(payload as Record<string, unknown>),
        }
      : {
          requestId,
          data: payload,
        },
    { status },
  );
}

export function jsonError(
  requestId: string,
  message: string,
  status: number,
  code: string,
  extra?: Record<string, unknown>,
  context?: ApiLogContext,
) {
  if (context) {
    logApiRequest({
      requestId,
      routeKey: context.routeKey,
      request: context.request,
      status,
      latencyMs: Date.now() - context.startMs,
      code,
      provider: context.provider,
      error: message,
    });
  }

  return new Response(
    JSON.stringify({
      requestId,
      error: message,
      code,
      ...(extra || {}),
    }),
    {
      status,
      headers: {
        'Content-Type': 'application/json',
      },
    },
  );
}

export async function parseJsonBody<T>(request: NextRequest): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}
