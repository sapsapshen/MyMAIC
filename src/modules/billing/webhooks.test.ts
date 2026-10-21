import assert from 'node:assert/strict';
import { createCipheriv, createSign, generateKeyPairSync } from 'node:crypto';
import test from 'node:test';
import {
  PaymentValidationError,
  buildAlipaySignContent,
  buildPaypalCaptureNotification,
  decryptWechatPayResource,
  parseAlipayNotification,
  parseWechatNotification,
  processPaymentNotification,
  validateNotificationAgainstOrder,
  verifyAlipaySignature,
  verifyWechatPaySignature,
  type PaymentNotification,
  type PaymentOrderRecord,
  type PaymentWebhookRepository,
} from './webhooks.ts';
import { parsePaypalWebhookEvent } from './paypal.ts';

const { publicKey, privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

function signRsa(content: string): string {
  const signer = createSign('RSA-SHA256');
  signer.update(content, 'utf8');
  return signer.sign(privateKey, 'base64');
}

function alipayParams(overrides: Record<string, string> = {}): Record<string, string> {
  return {
    out_trade_no: 'ord_1',
    trade_no: 'trade_9',
    trade_status: 'TRADE_SUCCESS',
    total_amount: '19.90',
    notify_id: 'notify_1',
    gmt_payment: '2026-10-21 10:00:00',
    sign_type: 'RSA2',
    ...overrides,
  };
}

function signedAlipayParams(overrides: Record<string, string> = {}): Record<string, string> {
  const params = alipayParams(overrides);
  return { ...params, sign: signRsa(buildAlipaySignContent(params)) };
}

function notification(overrides: Partial<PaymentNotification> = {}): PaymentNotification {
  return {
    provider: 'alipay',
    externalEventId: 'notify_1',
    externalOrderId: 'ord_1',
    amountMinor: 1990,
    currency: 'CNY',
    paid: true,
    raw: {},
    ...overrides,
  };
}

function order(overrides: Partial<PaymentOrderRecord> = {}): PaymentOrderRecord {
  return {
    id: 'ord_1',
    userId: 'usr_1',
    provider: 'alipay',
    status: 'pending',
    amountMinor: 1990,
    currency: 'CNY',
    planId: 'pro',
    ...overrides,
  };
}

function repository(overrides: Partial<PaymentWebhookRepository> = {}): PaymentWebhookRepository & {
  calls: string[];
} {
  const calls: string[] = [];
  return {
    calls,
    async recordEvent() {
      calls.push('recordEvent');
      return true;
    },
    async markEventProcessed() {
      calls.push('markEventProcessed');
    },
    async deleteEventRecord() {
      calls.push('deleteEventRecord');
    },
    async findOrder() {
      calls.push('findOrder');
      return order();
    },
    async activateOrder() {
      calls.push('activateOrder');
      return true;
    },
    ...overrides,
  };
}

test('Alipay sign content excludes sign and sign_type and sorts keys', () => {
  assert.equal(
    buildAlipaySignContent({ b: '2', sign: 'x', sign_type: 'RSA2', a: '1', empty: '' }),
    'a=1&b=2',
  );
});

test('Alipay RSA2 signatures verify and tampering fails', () => {
  const params = signedAlipayParams();
  assert.equal(verifyAlipaySignature(params, publicKey), true);
  assert.equal(verifyAlipaySignature({ ...params, total_amount: '0.01' }, publicKey), false);
  assert.equal(verifyAlipaySignature(params, ''), false);
});

test('parseAlipayNotification converts yuan to minor units', () => {
  const parsed = parseAlipayNotification(signedAlipayParams());
  assert.equal(parsed.provider, 'alipay');
  assert.equal(parsed.externalOrderId, 'ord_1');
  assert.equal(parsed.amountMinor, 1990);
  assert.equal(parsed.currency, 'CNY');
  assert.equal(parsed.paid, true);
  assert.equal(parsed.externalEventId, 'notify_1');
});

test('parseAlipayNotification rejects missing order ids and invalid amounts', () => {
  assert.throws(() => parseAlipayNotification(alipayParams({ out_trade_no: '' })), /out_trade_no/);
  assert.throws(() => parseAlipayNotification(alipayParams({ total_amount: 'abc' })), /total_amount/);
});

test('WeChat Pay RSA signatures verify and tampering fails', () => {
  const body = '{"id":"evt_1"}';
  const timestamp = '1710000000';
  const nonce = 'nonce';
  const signature = signRsa(`${timestamp}\n${nonce}\n${body}\n`);

  assert.equal(verifyWechatPaySignature({ timestamp, nonce, body, signature, publicKeyPem: publicKey }), true);
  assert.equal(verifyWechatPaySignature({ timestamp, nonce, body: '{}', signature, publicKeyPem: publicKey }), false);
});

test('WeChat resource decryption round-trips AES-256-GCM', () => {
  const key = '0123456789abcdef0123456789abcdef';
  const nonce = 'abcdefghijkl';
  const plaintext = JSON.stringify({ out_trade_no: 'ord_wx', amount: { total: 990, currency: 'CNY' } });
  const cipher = createCipheriv('aes-256-gcm', Buffer.from(key), Buffer.from(nonce));
  cipher.setAAD(Buffer.from('transaction'));
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const ciphertext = Buffer.concat([encrypted, cipher.getAuthTag()]).toString('base64');

  assert.equal(
    decryptWechatPayResource({ algorithm: 'AEAD_AES_256_GCM', ciphertext, nonce, associated_data: 'transaction' }, key),
    plaintext,
  );
  assert.throws(
    () => decryptWechatPayResource({ algorithm: 'AEAD_AES_256_GCM', ciphertext, nonce, associated_data: 'transaction' }, 'short'),
    /32 bytes/,
  );
});

test('parseWechatNotification unwraps the encrypted transaction', () => {
  const key = '0123456789abcdef0123456789abcdef';
  const nonce = 'abcdefghijkl';
  const plaintext = JSON.stringify({
    out_trade_no: 'ord_wx',
    transaction_id: 'tx_1',
    trade_state: 'SUCCESS',
    success_time: '2026-10-21T10:00:00+08:00',
    amount: { total: 990, currency: 'CNY' },
  });
  const cipher = createCipheriv('aes-256-gcm', Buffer.from(key), Buffer.from(nonce));
  cipher.setAAD(Buffer.from('transaction'));
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const ciphertext = Buffer.concat([encrypted, cipher.getAuthTag()]).toString('base64');

  const parsed = parseWechatNotification({
    id: 'evt_wx',
    event_type: 'TRANSACTION.SUCCESS',
    resource: { algorithm: 'AEAD_AES_256_GCM', ciphertext, nonce, associated_data: 'transaction' },
  }, key);

  assert.equal(parsed.provider, 'wechat');
  assert.equal(parsed.externalEventId, 'evt_wx');
  assert.equal(parsed.externalOrderId, 'ord_wx');
  assert.equal(parsed.amountMinor, 990);
  assert.equal(parsed.paid, true);
});

test('validateNotificationAgainstOrder enforces provider, amount and currency', () => {
  assert.doesNotThrow(() => validateNotificationAgainstOrder(notification(), order()));
  assert.throws(() => validateNotificationAgainstOrder(notification({ provider: 'wechat' }), order()), /provider/);
  assert.throws(() => validateNotificationAgainstOrder(notification({ amountMinor: 1 }), order()), /amount/);
  assert.throws(() => validateNotificationAgainstOrder(notification({ currency: 'USD' }), order()), /currency/);
});

test('duplicate webhook events are ignored before touching the order', async () => {
  const repo = repository({
    async recordEvent() {
      repo.calls.push('recordEvent');
      return false;
    },
  });
  assert.equal(await processPaymentNotification(notification(), repo), 'duplicate');
  assert.deepEqual(repo.calls, ['recordEvent']);
});

test('unpaid notifications are recorded and ignored', async () => {
  const repo = repository();
  assert.equal(await processPaymentNotification(notification({ paid: false }), repo), 'ignored');
  assert.deepEqual(repo.calls, ['recordEvent', 'markEventProcessed']);
});

test('unknown orders fail after the event is marked processed', async () => {
  const repo = repository({ async findOrder() { return null; } });
  await assert.rejects(
    () => processPaymentNotification(notification(), repo),
    (error) => error instanceof PaymentValidationError && error.code === 'PAYMENT_ORDER_NOT_FOUND',
  );
  assert.ok(repo.calls.includes('markEventProcessed'));
  assert.ok(!repo.calls.includes('deleteEventRecord'));
});

test('already-paid orders short-circuit activation', async () => {
  const repo = repository({ async findOrder() { return order({ status: 'paid' }); } });
  assert.equal(await processPaymentNotification(notification(), repo), 'already-paid');
  assert.ok(!repo.calls.includes('activateOrder'));
});

test('a losing activation race reports already-paid', async () => {
  const repo = repository({ async activateOrder() { return false; } });
  assert.equal(await processPaymentNotification(notification(), repo), 'already-paid');
});

test('successful payment activates the order exactly once', async () => {
  const repo = repository();
  assert.equal(await processPaymentNotification(notification(), repo), 'activated');
  assert.deepEqual(repo.calls, [
    'recordEvent',
    'findOrder',
    'activateOrder',
    'markEventProcessed',
  ]);
});

test('transient repository errors release the event record for retry', async () => {
  const repo = repository({
    async findOrder() {
      throw new Error('connection reset');
    },
  });
  await assert.rejects(() => processPaymentNotification(notification(), repo), /connection reset/);
  assert.ok(repo.calls.includes('deleteEventRecord'));
  assert.ok(!repo.calls.includes('markEventProcessed'));
});

test('PayPal webhook events map capture resources to notifications', () => {
  const parsed = parsePaypalWebhookEvent(JSON.stringify({
    id: 'WH-1',
    event_type: 'PAYMENT.CAPTURE.COMPLETED',
    resource: {
      id: 'CAP-1',
      amount: { value: '12.34', currency_code: 'USD' },
      supplementary_data: { related_ids: { order_id: 'ord_paypal' } },
    },
  }));

  assert.equal(parsed?.provider, 'paypal');
  assert.equal(parsed?.externalEventId, 'CAP-1');
  assert.equal(parsed?.externalOrderId, 'ord_paypal');
  assert.equal(parsed?.amountMinor, 1234);
  assert.equal(parsed?.currency, 'USD');

  assert.equal(parsePaypalWebhookEvent(JSON.stringify({ id: 'WH-2', event_type: 'OTHER', resource: { id: 'CAP' } })), null);
});

test('buildPaypalCaptureNotification uses the capture id as event id', () => {
  const built = buildPaypalCaptureNotification({
    captureId: 'CAP-9',
    orderId: 'ord_9',
    amountMinor: 500,
    currency: 'USD',
  });
  assert.deepEqual(
    { provider: built.provider, eventId: built.externalEventId, orderId: built.externalOrderId, paid: built.paid },
    { provider: 'paypal', eventId: 'CAP-9', orderId: 'ord_9', paid: true },
  );
});
