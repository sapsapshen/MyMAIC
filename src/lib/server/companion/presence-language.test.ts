/**
 * 兜底语言的回归：缺少 `?language=` 时应当用"用户此刻的页面语言"，
 * 而不是账号语言。
 *
 * 真实故障（生产环境）：账号 `preferred_language = zh-CN`，用户把页面切到
 * en-US 后，浏览器每 20s 上报 presence 时带的是 en-US；但部署前加载好的
 * bundle 调 `/api/companion/nudge` 时不带 `?language=`，服务端落回
 * `session.language`（zh-CN），于是英文页面收到中文提示。
 *
 * 修复：兜底顺序改为 presence 里记的页面语言 → 会话语言。
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lastKnownLanguage, type PresenceRecord } from './presence.ts';
// Relative (not `@/…`): under `node --test` there is no path alias resolver,
// so a runtime `@/` import makes the whole file fail to load.
import { resolveCompanionLanguage } from '../../companion/language.ts';

function seed(records: PresenceRecord[]): void {
  globalThis.__mymaicCompanionPresence = new Map(records.map((r) => [r.learnerId, r]));
}

function record(overrides: Partial<PresenceRecord> = {}): PresenceRecord {
  const now = Date.now();
  return {
    learnerId: 'usr_a',
    route: '/dashboard',
    visibility: 'visible',
    language: 'en-US',
    firstSeenAt: now - 60_000,
    lastSeenAt: now,
    enteredAt: now - 60_000,
    gapMs: 0,
    ...overrides,
  };
}

test('the recorded page language wins over the account language', () => {
  seed([record({ learnerId: 'usr_a', language: 'en-US' })]);
  assert.equal(lastKnownLanguage('usr_a'), 'en-US');

  // This is the exact shape of the bug: no query param, account language zh-CN,
  // page language en-US. The fallback must be en-US.
  const resolved = resolveCompanionLanguage(null, lastKnownLanguage('usr_a') ?? 'zh-CN');
  assert.equal(resolved, 'en-US');
});

test('an explicit query param still beats the recorded page language', () => {
  seed([record({ learnerId: 'usr_a', language: 'en-US' })]);
  const resolved = resolveCompanionLanguage('zh-CN', lastKnownLanguage('usr_a') ?? 'zh-CN');
  assert.equal(resolved, 'zh-CN');
});

test('an unknown learner falls through to the session language', () => {
  seed([]);
  assert.equal(lastKnownLanguage('usr_nobody'), null);
  assert.equal(resolveCompanionLanguage(null, lastKnownLanguage('usr_nobody') ?? 'zh-CN'), 'zh-CN');
});

test('a day-old presence record is not trusted as the current page language', () => {
  const stale = Date.now() - 25 * 60 * 60 * 1000;
  seed([record({ learnerId: 'usr_b', language: 'es-ES', lastSeenAt: stale })]);
  assert.equal(lastKnownLanguage('usr_b'), null);
  assert.equal(lastKnownLanguage('usr_b', stale + 60_000), 'es-ES', 'fresh at the time it was seen');
});
