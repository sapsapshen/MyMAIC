import assert from 'node:assert/strict';
import test from 'node:test';
import { processPaymentNotification, type PaymentNotification, type PaymentOrderRecord, type PaymentWebhookRepository } from './webhooks.ts';

/**
 * purchase 埋点的接线测试：只在「这一单真的被激活」时记一次。
 *
 * 这里只测 processPaymentNotification 的调度契约；落库与幂等由
 * scripts/verify-events-db.mjs 在真实 PostgreSQL 上验。
 */

const notification: PaymentNotification = {
  provider: 'alipay',
  externalEventId: 'notify_1',
  externalOrderId: 'ord_1',
  amountMinor: 1990,
  currency: 'CNY',
  paid: true,
  transactionId: 'trade_9',
  raw: {},
};

const order: PaymentOrderRecord = {
  id: 'ord_1',
  userId: 'usr_1',
  provider: 'alipay',
  status: 'pending',
  amountMinor: 1990,
  currency: 'CNY',
  planId: 'pro',
};

type Fake = PaymentWebhookRepository & {
  purchases: Array<{ order: PaymentOrderRecord; notification: PaymentNotification }>;
};

function fakeRepository(overrides: Partial<PaymentWebhookRepository> = {}): Fake {
  const purchases: Fake['purchases'] = [];
  return {
    purchases,
    async recordEvent() {
      return true;
    },
    async markEventProcessed() {},
    async deleteEventRecord() {},
    async findOrder() {
      return { ...order };
    },
    async activateOrder() {
      return true;
    },
    async recordPurchase(orderRecord, paymentNotification) {
      purchases.push({ order: orderRecord, notification: paymentNotification });
    },
    ...overrides,
  } as Fake;
}

test('激活成功 → purchase 恰好记一次，带订单金额与流水号', async () => {
  const repo = fakeRepository();
  const status = await processPaymentNotification(notification, repo);

  assert.equal(status, 'activated');
  assert.equal(repo.purchases.length, 1);
  assert.equal(repo.purchases[0].order.id, 'ord_1');
  assert.equal(repo.purchases[0].order.amountMinor, 1990);
  assert.equal(repo.purchases[0].notification.transactionId, 'trade_9');
});

test('订单已经是 paid → 不重复记 purchase', async () => {
  const repo = fakeRepository({
    async findOrder() {
      return { ...order, status: 'paid' };
    },
  });
  const status = await processPaymentNotification(notification, repo);

  assert.equal(status, 'already-paid');
  assert.equal(repo.purchases.length, 0);
});

test('回调重放（recordEvent 返回 false）→ 不记 purchase', async () => {
  const repo = fakeRepository({
    async recordEvent() {
      return false;
    },
  });
  const status = await processPaymentNotification(notification, repo);

  assert.equal(status, 'duplicate');
  assert.equal(repo.purchases.length, 0);
});

test('未支付回调 → 不记 purchase', async () => {
  const repo = fakeRepository();
  const status = await processPaymentNotification({ ...notification, paid: false }, repo);

  assert.equal(status, 'ignored');
  assert.equal(repo.purchases.length, 0);
});

test('埋点抛异常不得让支付回调失败（权益已发放，回调必须成功）', async () => {
  const marked: string[] = [];
  const repo = fakeRepository({
    async recordPurchase() {
      throw new Error('analytics store down');
    },
    async markEventProcessed() {
      marked.push('processed');
    },
  });

  const status = await processPaymentNotification(notification, repo);

  assert.equal(status, 'activated');
  assert.deepEqual(marked, ['processed'], '埋点失败后仍要把 webhook 事件标成已处理');
});

test('没有实现 recordPurchase 的仓储（旧实现）保持兼容', async () => {
  const repo = fakeRepository();
  delete (repo as { recordPurchase?: unknown }).recordPurchase;

  const status = await processPaymentNotification(notification, repo);
  assert.equal(status, 'activated');
});
