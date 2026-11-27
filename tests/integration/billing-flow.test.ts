import assert from 'node:assert/strict';
import { createCipheriv, generateKeyPairSync, sign as rsaSign } from 'node:crypto';
import test from 'node:test';
import {
  buildAlipaySignContent,
  parseAlipayNotification,
  parseWechatNotification,
  processPaymentNotification,
  CREDIT_PACK_FALLBACKS,
  BILLING_PLAN_FALLBACKS,
  verifyAlipaySignature,
  verifyWechatPaySignature,
  PaymentValidationError,
  type PaymentOrderRecord,
  type PaymentWebhookRepository,
  type WechatNotificationEnvelope,
} from '@/modules/billing';
import type { PaymentProviderId } from '@/lib/account';

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const publicKeyPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();

function sign(content: string): string {
  return rsaSign('RSA-SHA256', Buffer.from(content, 'utf8'), privateKey).toString('base64');
}

function alipayParams(overrides: Record<string, string> = {}): Record<string, string> {
  const params: Record<string, string> = {
    app_id: '2021000000000000',
    out_trade_no: 'ord_integration_1',
    trade_no: '2026102100001',
    trade_status: 'TRADE_SUCCESS',
    total_amount: '99.00',
    notify_id: 'notify-integration-1',
    gmt_payment: '2026-10-21 09:30:00',
    sign_type: 'RSA2',
    ...overrides,
  };
  params.sign = sign(buildAlipaySignContent(params));
  return params;
}

function makeOrder(provider: PaymentProviderId, overrides: Partial<PaymentOrderRecord> = {}): PaymentOrderRecord {
  return {
    id: provider === 'alipay' ? 'ord_integration_1' : 'ord_wx_integration_1',
    userId: 'teacher-integration',
    provider,
    status: 'pending',
    amountMinor: 9_900,
    currency: 'CNY',
    planId: 'teacher-pro',
    ...overrides,
  };
}

function memoryRepository(initialOrder: PaymentOrderRecord) {
  let order = initialOrder;
  const events = new Set<string>();
  const processed = new Set<string>();
  const key = (provider: PaymentProviderId, eventId: string) => `${provider}:${eventId}`;
  let activations = 0;

  const repository: PaymentWebhookRepository = {
    async recordEvent(notification) {
      const id = key(notification.provider, notification.externalEventId);
      if (events.has(id)) return false;
      events.add(id);
      return true;
    },
    async markEventProcessed(notification) {
      processed.add(key(notification.provider, notification.externalEventId));
    },
    async deleteEventRecord(notification) {
      const id = key(notification.provider, notification.externalEventId);
      events.delete(id);
      processed.delete(id);
    },
    async findOrder(provider, reference) {
      if (provider !== order.provider) return null;
      return reference === order.id ? order : null;
    },
    async activateOrder(target) {
      if (order.status === 'paid') return false;
      order = { ...target, status: 'paid' };
      activations += 1;
      return true;
    },
  };

  return {
    repository,
    getOrder: () => order,
    activations: () => activations,
    eventCount: () => events.size,
    processedCount: () => processed.size,
  };
}

test('published pack and plan prices match the current price sheet', () => {
  const activePacks = CREDIT_PACK_FALLBACKS.filter((pack) => pack.active !== false);
  assert.deepEqual(
    activePacks.map((pack) => [pack.code, pack.amountMinor]),
    [['single-lesson', 1990], ['twelve-lessons', 7900], ['twenty-lessons', 19900]],
  );
  assert.equal(CREDIT_PACK_FALLBACKS.find((pack) => pack.code === 'five-lessons')?.active, false);
  assert.equal(BILLING_PLAN_FALLBACKS.find((plan) => plan.code === 'teacher-lite-monthly')?.amountMinor, 9900);
  assert.equal(BILLING_PLAN_FALLBACKS.find((plan) => plan.code === 'teacher-monthly')?.amountMinor, 19900);
  assert.equal(BILLING_PLAN_FALLBACKS.find((plan) => plan.code === 'student-monthly')?.amountMinor, 4900);
});

test('signed Alipay callback activates the order exactly once', async () => {
  const params = alipayParams();
  assert.equal(verifyAlipaySignature(params, publicKeyPem), true);
  assert.equal(verifyAlipaySignature({ ...params, total_amount: '0.01' }, publicKeyPem), false);

  const notification = parseAlipayNotification(params);
  assert.equal(notification.provider, 'alipay');
  assert.equal(notification.externalEventId, 'notify-integration-1');
  assert.equal(notification.amountMinor, 9_900);
  assert.equal(notification.currency, 'CNY');
  assert.equal(notification.paid, true);

  const store = memoryRepository(makeOrder('alipay'));
  assert.equal(await processPaymentNotification(notification, store.repository), 'activated');
  assert.equal(store.getOrder().status, 'paid');
  assert.equal(store.activations(), 1);
  assert.equal(store.processedCount(), 1);

  assert.equal(await processPaymentNotification(notification, store.repository), 'duplicate');
  assert.equal(store.activations(), 1);

  const secondNotification = parseAlipayNotification(alipayParams({ notify_id: 'notify-integration-2' }));
  assert.equal(await processPaymentNotification(secondNotification, store.repository), 'already-paid');
  assert.equal(store.activations(), 1);
  assert.equal(store.eventCount(), 2);
});

test('amount mismatch is rejected, consumed, and leaves the order pending', async () => {
  const notification = parseAlipayNotification(alipayParams({
    notify_id: 'notify-amount-mismatch',
    total_amount: '1.00',
  }));
  const store = memoryRepository(makeOrder('alipay'));

  await assert.rejects(
    () => processPaymentNotification(notification, store.repository),
    (error: unknown) => error instanceof PaymentValidationError && error.code === 'PAYMENT_AMOUNT_MISMATCH',
  );
  assert.equal(store.getOrder().status, 'pending');
  assert.equal(store.activations(), 0);
  assert.equal(store.processedCount(), 1);
  assert.equal(await processPaymentNotification(notification, store.repository), 'duplicate');
});

test('an unpaid callback is recorded and ignored', async () => {
  const notification = parseAlipayNotification(alipayParams({
    notify_id: 'notify-unpaid',
    trade_status: 'WAIT_BUYER_PAY',
  }));
  assert.equal(notification.paid, false);

  const store = memoryRepository(makeOrder('alipay'));
  assert.equal(await processPaymentNotification(notification, store.repository), 'ignored');
  assert.equal(store.getOrder().status, 'pending');
  assert.equal(store.activations(), 0);
  assert.equal(store.processedCount(), 1);
});

test('a WeChat Pay notification is signature-verified, decrypted, and activated', async () => {
  const apiV3Key = '0123456789abcdef0123456789abcdef';
  const nonce = 'abcdefghijkl';
  const associatedData = 'transaction';
  const transaction = {
    out_trade_no: 'ord_wx_integration_1',
    transaction_id: '4200002000202610210000000001',
    trade_state: 'SUCCESS',
    success_time: '2026-10-21T09:30:00+08:00',
    amount: { total: 9_900, currency: 'CNY' },
  };

  const cipher = createCipheriv('aes-256-gcm', Buffer.from(apiV3Key, 'utf8'), Buffer.from(nonce, 'utf8'));
  cipher.setAAD(Buffer.from(associatedData, 'utf8'));
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(transaction), 'utf8'),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString('base64');

  const envelope: WechatNotificationEnvelope = {
    id: 'evt-wx-integration-1',
    event_type: 'TRANSACTION.SUCCESS',
    resource_type: 'encrypt-resource',
    resource: {
      algorithm: 'AEAD_AES_256_GCM',
      ciphertext,
      nonce,
      associated_data: associatedData,
    },
  };
  const body = JSON.stringify(envelope);
  const timestamp = '1750000000';
  const headerNonce = 'header-nonce-1';
  const signature = sign(`${timestamp}\n${headerNonce}\n${body}\n`);

  assert.equal(verifyWechatPaySignature({ timestamp, nonce: headerNonce, body, signature, publicKeyPem }), true);
  assert.equal(verifyWechatPaySignature({ timestamp, nonce: headerNonce, body: `${body} `, signature, publicKeyPem }), false);

  const notification = parseWechatNotification(envelope, apiV3Key);
  assert.equal(notification.provider, 'wechat');
  assert.equal(notification.externalEventId, 'evt-wx-integration-1');
  assert.equal(notification.externalOrderId, 'ord_wx_integration_1');
  assert.equal(notification.amountMinor, 9_900);
  assert.equal(notification.paid, true);
  assert.equal(notification.transactionId, '4200002000202610210000000001');

  const store = memoryRepository(makeOrder('wechat'));
  assert.equal(await processPaymentNotification(notification, store.repository), 'activated');
  assert.equal(store.getOrder().status, 'paid');
  assert.equal(store.activations(), 1);
});
