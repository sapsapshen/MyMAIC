import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  invalidateLearnerProfileSafely,
  resetLearnerProfileMemoryCache,
  type LearnerProfileStore,
} from './learner-profile.ts';

/**
 * P1-2：缓存失效失败必须留痕。
 *
 * 质检的缺陷描述：`recordAttempt` / `recordMisconceptions` 写入后用 `.catch(() => undefined)`
 * 吞掉失效错误，画像是继续吃 60 秒旧缓存，而日志里没有任何痕迹 —— 线上只能看到
 * 「练习做完了但建议没变」，查不出来。
 *
 * 判据：失效抛错时 warn 恰好一次、写入主流程照常返回；把 warn 删掉测试必须变红。
 */

const WARN_TAG = '[learner-profile] invalidate failed';

function failingStore(message = 'snapshot table unavailable'): LearnerProfileStore {
  return {
    async read() {
      return null;
    },
    async write() {
      /* noop */
    },
    async markStale() {
      throw new Error(message);
    },
  };
}

test('P1-2：失效抛错 → warn 恰好一次、错误信息完整、不向写入主流程抛出', async (t) => {
  resetLearnerProfileMemoryCache();
  const warn = t.mock.method(console, 'warn', () => {});

  await assert.doesNotReject(
    () => invalidateLearnerProfileSafely('learner-p12-fail', { store: failingStore() }),
    '失效失败不应把异常抛回写入主流程',
  );

  assert.equal(warn.mock.callCount(), 1, `warn 应恰好被调用 1 次，实际 ${warn.mock.callCount()}`);
  const [tag, detail] = warn.mock.calls[0].arguments as [string, string];
  assert.equal(tag, WARN_TAG);
  assert.equal(detail, 'snapshot table unavailable', 'warn 里要能看出失效失败的原因');
});

test('P1-2：非 Error 抛出也留痕（DB 驱动可能抛字符串）', async (t) => {
  resetLearnerProfileMemoryCache();
  const warn = t.mock.method(console, 'warn', () => {});
  const store: LearnerProfileStore = {
    async read() {
      return null;
    },
    async write() {
      /* noop */
    },
    async markStale() {
      throw 'connection reset';
    },
  };

  await invalidateLearnerProfileSafely('learner-p12-string', { store });
  assert.equal(warn.mock.callCount(), 1);
  assert.equal(warn.mock.calls[0].arguments[1], 'connection reset');
});

test('P1-2：失效成功时 warn 为 0 次（不要为了留痕而制造噪音）', async (t) => {
  resetLearnerProfileMemoryCache();
  const warn = t.mock.method(console, 'warn', () => {});
  const ok: LearnerProfileStore = {
    async read() {
      return null;
    },
    async write() {
      /* noop */
    },
    async markStale() {
      /* ok */
    },
  };

  await invalidateLearnerProfileSafely('learner-p12-ok', { store: ok });
  assert.equal(warn.mock.callCount(), 0);
});

test('P1-2：四处写入入口统一走安全失效（repo 2 + service 2），无裸调、无静默吞错', () => {
  const root = path.resolve(process.cwd());

  const repo = fs.readFileSync(path.join(root, 'src/lib/server/learning-paths-repo.ts'), 'utf8');
  assert.deepEqual(repo.match(/\.catch\(\(\)\s*=>\s*undefined\)/g) ?? [], [], 'repo 写入点仍有静默吞错');
  assert.equal(
    (repo.match(/invalidateLearnerProfileSafely\(/g) ?? []).length,
    2,
    'repo 两处写入点都应走安全失效',
  );
  assert.equal(
    (repo.match(/\[learner-profile\] invalidate failed/g) ?? []).length,
    2,
    'repo 两处写入点的 import 失败分支也应留痕',
  );

  // service 的两处（gradePractice / submitEvidence）原本是裸调 + `.catch(() => undefined)`，
  // 属于 P1-2 漏改：失效失败照样静默。这里把四个入口钉在同一口径上。
  const service = fs.readFileSync(path.join(root, 'src/lib/server/learning-path-service.ts'), 'utf8');
  assert.deepEqual(
    service.match(/\.catch\(\(\)\s*=>\s*undefined\)/g) ?? [],
    [],
    'service 写入点仍有静默吞错',
  );
  assert.equal(
    (service.match(/invalidateLearnerProfileSafely\(/g) ?? []).length,
    2,
    'service 两处（gradePractice / submitEvidence）都应走安全失效',
  );
  assert.equal(
    (service.match(/[^e]invalidateLearnerProfile\(/g) ?? []).length,
    0,
    'service 不应再直接调用裸 invalidateLearnerProfile',
  );
  assert.match(
    service,
    /import \{ invalidateLearnerProfileSafely \} from '@\/lib\/server\/learner-profile'/,
    'service 应导入安全封装而不是裸函数',
  );
});
