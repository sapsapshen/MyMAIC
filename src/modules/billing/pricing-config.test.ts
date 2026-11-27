/** 定价配置的纯数据守卫：不依赖数据库，CI 离线可跑。 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { CREDIT_PACK_FALLBACKS } from './credits.ts';
import { BILLING_PLAN_FALLBACKS } from './service.ts';

test('credit packs: ¥19.9/1, ¥79/12, ¥199/20; five-lessons retired', () => {
  const active = CREDIT_PACK_FALLBACKS.filter((pack) => pack.active !== false);
  assert.deepEqual(
    active.map((pack) => [pack.code, pack.amountMinor, pack.credits]),
    [
      ['single-lesson', 1990, 1],
      ['twelve-lessons', 7900, 12],
      ['twenty-lessons', 19900, 20],
    ],
  );
  const retired = CREDIT_PACK_FALLBACKS.find((pack) => pack.code === 'five-lessons');
  assert.equal(retired?.active, false, 'five-lessons must stay for historical orders but be inactive');
});

test('teacher plans: ¥99 Lite and ¥199 Pro coexist; student stays ¥49', () => {
  const byCode = new Map(BILLING_PLAN_FALLBACKS.map((plan) => [plan.code, plan]));
  assert.equal(byCode.get('teacher-lite-monthly')?.amountMinor, 9900);
  assert.equal(byCode.get('teacher-monthly')?.amountMinor, 19900);
  assert.equal(byCode.get('student-monthly')?.amountMinor, 4900);
  assert.match(byCode.get('teacher-lite-monthly')?.description ?? '', /Non-customized/i);
  assert.match(byCode.get('teacher-monthly')?.description ?? '', /custom support/i);
});
