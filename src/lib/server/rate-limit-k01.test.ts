import assert from 'node:assert/strict';
import test from 'node:test';
import { checkRateLimit } from '@/lib/server/api-utils';

/**
 * K-01 回归：生产环境不得放大限流阈值。
 *
 * 背景：`isLocalRuntime()` 原先只看 `VERCEL` 与 `DATABASE_URL`，而生产是 PM2+nginx 自托管，
 * `DATABASE_URL` 指向本机，于是生产也被 ×5（auth-login 10→50、agents-reply 40→200）。
 *
 * 这里不碰内部函数，只从 `checkRateLimit` 的返回值反推生效阈值：
 * 桶首次创建时返回 `remaining = limit - 1`，所以 remaining+1 就是本轮真正使用的上限。
 */

const LOCAL_DSN = 'postgresql://postgres:postgres@127.0.0.1:5432/mymaic';

function withEnv<T>(patch: Record<string, string | undefined>, run: () => T): T {
  const saved: Record<string, string | undefined> = {};
  for (const key of Object.keys(patch)) {
    saved[key] = process.env[key];
    const value = patch[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    return run();
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

function effectiveLimit(key: string, limit: number): number {
  const result = checkRateLimit({ key, identifier: 'k01-probe', limit, windowMs: 60_000 });
  return result.remaining + 1;
}

test('K-01：NODE_ENV=production 时倍数为 1（即使 DATABASE_URL 指向本机）', () => {
  const limit = withEnv(
    { NODE_ENV: 'production', DATABASE_URL: LOCAL_DSN, VERCEL: undefined, RATE_LIMIT_LOCAL_MULTIPLIER: undefined },
    () => effectiveLimit('k01-prod', 10),
  );
  assert.equal(limit, 10, `生产环境生效上限应为 10，实际 ${limit}`);
});

test('K-01：非 production 时行为与原来一致（本地仍 ×5）', () => {
  const limit = withEnv(
    { NODE_ENV: 'development', DATABASE_URL: LOCAL_DSN, VERCEL: undefined, RATE_LIMIT_LOCAL_MULTIPLIER: undefined },
    () => effectiveLimit('k01-dev', 10),
  );
  assert.equal(limit, 50, `开发环境生效上限应为 10×5=50，实际 ${limit}`);
});

test('K-01：production 下的 agents-reply（40）也不再放大', () => {
  const limit = withEnv(
    { NODE_ENV: 'production', DATABASE_URL: LOCAL_DSN, VERCEL: undefined, RATE_LIMIT_LOCAL_MULTIPLIER: undefined },
    () => effectiveLimit('k01-agents', 40),
  );
  assert.equal(limit, 40, `生产环境生效上限应为 40，实际 ${limit}`);
});

test('K-01：生产环境仍尊重显式配置的额度', () => {
  const limit = withEnv(
    {
      NODE_ENV: 'production',
      DATABASE_URL: LOCAL_DSN,
      VERCEL: undefined,
      RATE_LIMIT_K01_ENV_LIMIT: '7',
      RATE_LIMIT_LOCAL_MULTIPLIER: undefined,
    },
    () => effectiveLimit('k01-env', 10),
  );
  assert.equal(limit, 7, `显式配置应优先生效（7），实际 ${limit}`);
});
