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
  // 规则 1.3：console.warn 是进程级共享资源。这里主动制造一条无关日志，
  // 「恰好 1 次」必须只数我们自己的 tag，否则这条判据在并发/换顺序下不可证伪。
  console.warn('[companion] ledger db mirror failed', 'unrelated noise');

  await assert.doesNotReject(
    () => invalidateLearnerProfileSafely('learner-p12-fail', { store: failingStore() }),
    '失效失败不应把异常抛回写入主流程',
  );

  const ours = warn.mock.calls.filter((call) => (call.arguments as unknown[])[0] === WARN_TAG);
  assert.equal(
    ours.length,
    1,
    `warn 应恰好 1 次，实际 ${ours.length}（全部：${warn.mock.calls.length}）`,
  );
  const [tag, detail] = ours[0].arguments as [string, string];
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
  const ours = warn.mock.calls.filter((call) => (call.arguments as unknown[])[0] === WARN_TAG);
  assert.equal(ours.length, 1, `warn 应恰好 1 次，实际 ${ours.length}（全部：${warn.mock.calls.length}）`);
  assert.equal(ours[0].arguments[1], 'connection reset');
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
  const ours = warn.mock.calls.filter((call) => (call.arguments as unknown[])[0] === WARN_TAG);
  assert.equal(ours.length, 0, `成功时不应留痕，实际 ${ours.length} 条（全部：${warn.mock.calls.length}）`);
});

test('P1-2 + K-12：写入入口统一走安全失效（repo 8 处 + service 2 处），无裸调、无静默吞错', () => {
  const root = path.resolve(process.cwd());

  const repo = fs.readFileSync(path.join(root, 'src/lib/server/learning-paths-repo.ts'), 'utf8');

  // 规则 1.2②档自证：先证明「静默吞错」这个正则在样本上确实能命中。
  // 否则下面的「命中 0 处」可能只是正则写错了，而不是代码变干净了。
  const silentSample = 'x().catch(() => undefined);';
  assert.equal(
    (silentSample.match(/\.catch\(\(\)\s*=>\s*undefined\)/g) ?? []).length,
    1,
    '前置：静默吞错正则失效，下面的 0 处不可信',
  );

  assert.deepEqual(repo.match(/\.catch\(\(\)\s*=>\s*undefined\)/g) ?? [], [], 'repo 写入点仍有静默吞错');

  // K-12：失效点从「数个数」改成「按函数名切片」。计数从 4 变 11 时
  // 「数字对了、位置错了」是看不见的 —— 只有逐函数名断言才锁得住哪个函数挂了、哪个漏了。
  const WRITE_PATHS = [
    'ensureSubject',
    'updateSubjectStatus',
    'saveCurriculum',
    'upsertNodeProgress',
    'resolveMisconception',
    'saveTeachingPrefs',
    'recordAttempt',
    'recordMisconceptions',
  ] as const;

  function functionBody(source: string, name: string): string {
    const start = source.indexOf(`export async function ${name}`);
    assert.notEqual(start, -1, `repo 里找不到 ${name}`);
    const next = source.indexOf('\nexport ', start + 1);
    return source.slice(start, next === -1 ? source.length : next);
  }

  for (const name of WRITE_PATHS) {
    const body = functionBody(repo, name);
    assert.equal(
      (body.match(/invalidateAfterWrite\(/g) ?? []).length,
      1,
      `${name} 写入后应失效画像缓存（K-12）`,
    );
  }

  // bootstrapSubjectFromClassroom 不单列：它的写路径是 ensureSubject + saveCurriculum，
  // 两者已在名单内，重复失效只会连做三次 UPDATE。
  assert.equal(
    (functionBody(repo, 'bootstrapSubjectFromClassroom').match(/invalidateAfterWrite\(/g) ?? []).length,
    0,
    'bootstrapSubjectFromClassroom 不应单独失效（由 ensureSubject + saveCurriculum 覆盖）',
  );

  // 单一口径：全文件只在 helper 里出现一次安全失效与一次留痕。
  assert.equal(
    (repo.match(/m\.invalidateLearnerProfileSafely\(/g) ?? []).length,
    1,
    'repo 只应有 helper 一处安全失效调用',
  );
  assert.equal(
    (repo.match(/\[learner-profile\] invalidate failed/g) ?? []).length,
    1,
    'repo 只应有 helper 一处留痕',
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
