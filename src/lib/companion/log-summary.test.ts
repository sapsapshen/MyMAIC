/**
 * 运行日志摘要的语言一致性回归。
 *
 * 背景：日志是 append-only 的，`nudge.planned` 会长期带着"生成时的整句话"
 * 留在里面。用户把页面从 zh-CN 切到 en-US 之后，如果原样渲染，英文面板里
 * 会继续出现中文句子——看起来像"语言没生效"，其实是旧事件。
 *
 * 捕获到的真实场景（生产日志）：
 *   seq=17..21  nudge.planned  lang=zh-CN  继续「AI 课堂」的路线图吧…
 *   seq=22      state.derived  lang=en-US  Continue the "AI 课堂" roadmap…
 * 同一个英文页面里，历史行是中文。规则：生成语言 ≠ 页面语言时只显示标签。
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatLogTime, nudgeKindLabel, summarizeCompanionEvent } from './log-summary.ts';
import { companionCopy } from './copy.ts';
import type { CompanionEvent } from './types.ts';
import type { UiLanguage } from '@/lib/i18n';

const CJK = /[\u4e00-\u9fff]/;

function event(kind: string, payload: Record<string, unknown>, at = 1_791_681_000_000): CompanionEvent {
  return {
    id: `${kind}-1`,
    learnerId: 'usr_test',
    seq: 1,
    at,
    kind,
    source: 'nudge',
    payload,
    hash: 'deadbeef',
  };
}

const ZH_TEXT = '继续「AI 课堂」的路线图吧，下一个节点已经解锁。';
const EN_TEXT = 'Continue the "AI 课堂" roadmap — your next node is unlocked.';

test('nudge.planned renders the sentence when it was generated in the page language', () => {
  const summary = summarizeCompanionEvent(
    event('nudge.planned', { language: 'en-US', kind: 'continue', text: EN_TEXT }),
    { language: 'en-US', copy: companionCopy('en-US') },
  );
  assert.equal(summary, EN_TEXT);
});

test('nudge.planned falls back to a neutral label when the language differs', () => {
  const summary = summarizeCompanionEvent(
    event('nudge.planned', { language: 'zh-CN', kind: 'continue', text: ZH_TEXT }),
    { language: 'en-US', copy: companionCopy('en-US') },
  );
  assert.equal(summary, 'Continue roadmap · zh-CN');
  assert.equal(CJK.test(summary), false, 'English page must not render the Chinese sentence');
});

test('nudge.planned without a language tag never renders the raw text', () => {
  // Legacy events written before the payload carried `language`.
  const summary = summarizeCompanionEvent(
    event('nudge.planned', { kind: 'review', text: ZH_TEXT }),
    { language: 'en-US', copy: companionCopy('en-US') },
  );
  assert.equal(summary, 'Mistake review');
  assert.equal(CJK.test(summary), false);
});

test('an unknown nudge kind degrades to the identifier, not a guessed label', () => {
  const summary = summarizeCompanionEvent(
    event('nudge.planned', { language: 'zh-CN', kind: 'brand-new-kind', text: ZH_TEXT }),
    { language: 'en-US', copy: companionCopy('en-US') },
  );
  assert.equal(summary, 'brand-new-kind · zh-CN');
});

test('nudge kind labels are complete in all three languages', () => {
  const kinds = ['rest', 'returning', 'review', 'practice', 'continue', 'invite'] as const;
  for (const language of ['zh-CN', 'en-US', 'es-ES'] as UiLanguage[]) {
    const copy = companionCopy(language);
    for (const kind of kinds) {
      assert.equal(typeof copy.nudgeKinds[kind], 'string', `${language} missing ${kind}`);
      assert.ok(copy.nudgeKinds[kind].length > 0, `${language} has an empty label for ${kind}`);
    }
  }
  assert.equal(nudgeKindLabel('continue', companionCopy('en-US')), 'Continue roadmap');
});

test('state.derived stays identifier-only so it is language-neutral', () => {
  const summary = summarizeCompanionEvent(
    event('state.derived', { engagement: 'focused', language: 'en-US', nudge: { kind: 'continue' } }),
    { language: 'en-US', copy: companionCopy('en-US') },
  );
  assert.equal(summary, 'focused · en-US · nudge:continue');
  assert.equal(CJK.test(summary), false);
});

test('evolution.accepted without a mean shows the reason instead of "mean=?"', () => {
  const summary = summarizeCompanionEvent(
    event('evolution.accepted', { version: 5, reason: 'snapshot-promoted' }),
    { language: 'en-US', copy: companionCopy('en-US') },
  );
  assert.equal(summary, 'v5 snapshot-promoted');
});

test('the runtime tick line keeps its numeric shape', () => {
  const summary = summarizeCompanionEvent(
    event('runtime.tick', { tickIndex: 7, activeLearners: 1, durMs: 12 }),
    { language: 'zh-CN', copy: companionCopy('zh-CN') },
  );
  assert.equal(summary, '#7 active=1 12ms');
});

test('formatLogTime is zero-padded local time', () => {
  const ms = new Date(2026, 9, 11, 9, 7, 2).getTime();
  assert.equal(formatLogTime(ms), '09:07:02');
});
