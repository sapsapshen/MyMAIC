import { grantCreditsForOrder } from './credits.ts';
import { createDecipheriv, createVerify, randomUUID } from 'node:crypto';
import type { PaymentProviderId } from '@/lib/account';
import { query } from '@/modules/kernel';
import { activateSubscriptionForOrder } from './service.ts';
import { recordPurchaseEvent } from '@/modules/analytics';

export interface PaymentNotification {
  provider: PaymentProviderId;
  externalEventId: string;
  externalOrderId: string;
  amountMinor: number;
  currency: string;
  paid: boolean;
  paidAt?: Date;
  transactionId?: string;
  raw: unknown;
}

export interface PaymentOrderRecord {
  id: string;
  userId: string;
  provider: PaymentProviderId;
  status: 'pending' | 'paid' | 'failed' | 'canceled';
  amountMinor: number;
  currency: string;
  /** 订阅订单的 plan；额度包订单为 null。 */
  planId: string | null;
  /** 额度包订单的包 id；订阅订单不填。 */
  packId?: string | null;
  /** 该订单发放的额度数量；订阅订单不填。 */
  creditUnits?: number | null;
}

export interface PaymentWebhookRepository {
  recordEvent(notification: PaymentNotification): Promise<boolean>;
  markEventProcessed(notification: PaymentNotification): Promise<void>;
  deleteEventRecord(notification: PaymentNotification): Promise<void>;
  findOrder(provider: PaymentProviderId, reference: string): Promise<PaymentOrderRecord | null>;
  activateOrder(order: PaymentOrderRecord, notification: PaymentNotification): Promise<boolean>;
  /**
   * 支付成功后的 purchase 埋点。只有真正激活了订单才调用；
   * 实现必须自己吞掉异常——埋点失败不能让支付回调失败。
   */
  recordPurchase?(order: PaymentOrderRecord, notification: PaymentNotification): Promise<void>;
}

export type PaymentProcessStatus = 'activated' | 'already-paid' | 'duplicate' | 'ignored';

export class PaymentValidationError extends Error {
  code: string;

  constructor(message: string, code: string) {
    super(message);
    this.name = 'PaymentValidationError';
    this.code = code;
  }
}

function eventRowId(notification: PaymentNotification) {
  return `whe_${notification.provider}_${randomUUID()}`;
}

export const databaseWebhookRepository: PaymentWebhookRepository = {
  async recordEvent(notification) {
    const result = await query(
      `
        INSERT INTO payment_webhook_events(id, provider, external_event_id, payload)
        VALUES ($1, $2, $3, $4::jsonb)
        ON CONFLICT (provider, external_event_id) DO NOTHING
        RETURNING id
      `,
      [eventRowId(notification), notification.provider, notification.externalEventId, JSON.stringify(notification.raw)],
    );
    return (result.rowCount ?? 0) > 0;
  },

  async markEventProcessed(notification) {
    await query(
      `
        UPDATE payment_webhook_events
        SET processed_at = NOW()
        WHERE provider = $1 AND external_event_id = $2
      `,
      [notification.provider, notification.externalEventId],
    );
  },

  async deleteEventRecord(notification) {
    await query(
      `
        DELETE FROM payment_webhook_events
        WHERE provider = $1 AND external_event_id = $2 AND processed_at IS NULL
      `,
      [notification.provider, notification.externalEventId],
    );
  },

  async findOrder(provider, reference) {
    const result = await query<{
      id: string;
      user_id: string;
      provider: PaymentProviderId;
      status: PaymentOrderRecord['status'];
      amount_minor: number;
      currency: string;
      plan_id: string | null;
      pack_id: string | null;
      credit_units: number | null;
    }>(
      `
        SELECT id, user_id, provider, status, amount_minor, currency, plan_id, pack_id, credit_units
        FROM payment_orders
        WHERE provider = $1
          AND (id = $2 OR external_order_id = $2 OR provider_reference = $2)
        ORDER BY (id = $2) DESC
        LIMIT 1
      `,
      [provider, reference],
    );

    const row = result.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      userId: row.user_id,
      provider: row.provider,
      status: row.status,
      amountMinor: row.amount_minor,
      currency: row.currency,
      planId: row.plan_id,
      packId: row.pack_id,
      creditUnits: row.credit_units,
    };
  },

  async recordPurchase(order, notification) {
    await recordPurchaseEvent({
      userId: order.userId,
      orderId: order.id,
      amountMinor: order.amountMinor,
      currency: order.currency,
      provider: notification.provider,
      transactionId: notification.transactionId ?? null,
    });
  },

  async activateOrder(order, notification) {
    // 额度包订单：发券，不建订阅。订阅订单：建订阅，权益由订阅实时派生。
    if (order.packId) {
      return grantCreditsForOrder({
        userId: order.userId,
        orderId: order.id,
        packId: order.packId,
        provider: notification.provider,
      });
    }

    if (!order.planId) {
      throw new PaymentValidationError(
        `Order ${order.id} has neither a plan nor a credit pack.`,
        'PAYMENT_ORDER_HAS_NO_PRODUCT',
      );
    }

    return activateSubscriptionForOrder(order.userId, order.id, order.planId, notification.provider);
  },
};

export function validateNotificationAgainstOrder(
  notification: PaymentNotification,
  order: PaymentOrderRecord,
): void {
  if (notification.provider !== order.provider) {
    throw new PaymentValidationError('Payment provider does not match the order.', 'PAYMENT_PROVIDER_MISMATCH');
  }
  if (notification.amountMinor !== order.amountMinor) {
    throw new PaymentValidationError(
      `Payment amount ${notification.amountMinor} does not match the order amount ${order.amountMinor}.`,
      'PAYMENT_AMOUNT_MISMATCH',
    );
  }
  if (notification.currency.trim().toUpperCase() !== order.currency.trim().toUpperCase()) {
    throw new PaymentValidationError('Payment currency does not match the order.', 'PAYMENT_CURRENCY_MISMATCH');
  }
}

export async function processPaymentNotification(
  notification: PaymentNotification,
  repository: PaymentWebhookRepository = databaseWebhookRepository,
): Promise<PaymentProcessStatus> {
  if (!notification.externalEventId) {
    throw new PaymentValidationError('Payment notification is missing an event id.', 'PAYMENT_EVENT_ID_MISSING');
  }

  const recorded = await repository.recordEvent(notification);
  if (!recorded) {
    return 'duplicate';
  }

  try {
    if (!notification.paid) {
      await repository.markEventProcessed(notification);
      return 'ignored';
    }

    const order = await repository.findOrder(notification.provider, notification.externalOrderId);
    if (!order) {
      throw new PaymentValidationError(
        `No order found for provider reference ${notification.externalOrderId}.`,
        'PAYMENT_ORDER_NOT_FOUND',
      );
    }

    validateNotificationAgainstOrder(notification, order);

    if (order.status === 'paid') {
      await repository.markEventProcessed(notification);
      return 'already-paid';
    }

    const activated = await repository.activateOrder(order, notification);
    if (activated) {
      try {
        await repository.recordPurchase?.(order, notification);
      } catch (error) {
        // 钱已经到账、权益已经发放：埋点失败只记日志，回调仍然算成功。
        console.error('[billing][purchase-event] failed', {
          orderId: order.id,
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }
    await repository.markEventProcessed(notification);
    return activated ? 'activated' : 'already-paid';
  } catch (error) {
    if (error instanceof PaymentValidationError) {
      await repository.markEventProcessed(notification);
      throw error;
    }

    await repository.deleteEventRecord(notification).catch(() => undefined);
    throw error;
  }
}

export function buildAlipaySignContent(params: URLSearchParams | Record<string, string>): string {
  const entries = params instanceof URLSearchParams
    ? [...params.entries()]
    : Object.entries(params);

  return entries
    .filter(([key, value]) => key !== 'sign' && key !== 'sign_type' && value !== '')
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}=${value}`)
    .join('&');
}

export function verifyAlipaySignature(
  params: URLSearchParams | Record<string, string>,
  publicKeyPem: string,
): boolean {
  const get = (key: string) => (params instanceof URLSearchParams ? params.get(key) : params[key]) ?? '';
  const signature = get('sign');
  if (!signature || !publicKeyPem.trim()) {
    return false;
  }

  try {
    const verifier = createVerify('RSA-SHA256');
    verifier.update(buildAlipaySignContent(params), 'utf8');
    return verifier.verify(publicKeyPem, signature, 'base64');
  } catch {
    return false;
  }
}

export function parseAlipayNotification(params: URLSearchParams | Record<string, string>): PaymentNotification {
  const get = (key: string) => (params instanceof URLSearchParams ? params.get(key) : params[key]) ?? '';
  const tradeStatus = get('trade_status');
  const paid = tradeStatus === 'TRADE_SUCCESS' || tradeStatus === 'TRADE_FINISHED';
  const totalAmount = Number(get('total_amount'));
  const outTradeNo = get('out_trade_no');

  if (!outTradeNo) {
    throw new PaymentValidationError('Alipay notification is missing out_trade_no.', 'ALIPAY_ORDER_ID_MISSING');
  }
  if (!Number.isFinite(totalAmount) || totalAmount < 0) {
    throw new PaymentValidationError('Alipay notification has an invalid total_amount.', 'ALIPAY_AMOUNT_INVALID');
  }

  const notifyId = get('notify_id');
  const tradeNo = get('trade_no');
  const paymentTime = get('gmt_payment');

  return {
    provider: 'alipay',
    externalEventId: notifyId || `${outTradeNo}:${tradeNo || tradeStatus}`,
    externalOrderId: outTradeNo,
    amountMinor: Math.round(totalAmount * 100),
    currency: 'CNY',
    paid,
    paidAt: paymentTime ? new Date(paymentTime.replace(' ', 'T')) : undefined,
    transactionId: tradeNo || undefined,
    raw: params instanceof URLSearchParams ? Object.fromEntries(params.entries()) : params,
  };
}

export interface WechatSignatureInput {
  timestamp: string;
  nonce: string;
  body: string;
  signature: string;
  publicKeyPem: string;
}

export function verifyWechatPaySignature(input: WechatSignatureInput): boolean {
  if (!input.signature || !input.publicKeyPem.trim()) {
    return false;
  }

  try {
    const message = `${input.timestamp}\n${input.nonce}\n${input.body}\n`;
    const verifier = createVerify('RSA-SHA256');
    verifier.update(message, 'utf8');
    return verifier.verify(input.publicKeyPem, input.signature, 'base64');
  } catch {
    return false;
  }
}

export interface WechatResource {
  algorithm: string;
  ciphertext: string;
  nonce: string;
  associated_data?: string;
}

export function decryptWechatPayResource(resource: WechatResource, apiV3Key: string): string {
  const key = Buffer.from(apiV3Key, 'utf8');
  if (key.length !== 32) {
    throw new PaymentValidationError('WECHAT_PAY_API_V3_KEY must be exactly 32 bytes.', 'WECHAT_API_KEY_INVALID');
  }
  if (resource.algorithm !== 'AEAD_AES_256_GCM') {
    throw new PaymentValidationError(`Unsupported WeChat resource algorithm: ${resource.algorithm}`, 'WECHAT_ALGORITHM_UNSUPPORTED');
  }

  const payload = Buffer.from(resource.ciphertext, 'base64');
  if (payload.length <= 16) {
    throw new PaymentValidationError('WeChat resource ciphertext is too short.', 'WECHAT_CIPHERTEXT_INVALID');
  }

  const authTag = payload.subarray(payload.length - 16);
  const ciphertext = payload.subarray(0, payload.length - 16);
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(resource.nonce, 'utf8'));
  decipher.setAuthTag(authTag);
  decipher.setAAD(Buffer.from(resource.associated_data ?? '', 'utf8'));

  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}

export interface WechatNotificationEnvelope {
  id: string;
  event_type: string;
  resource_type?: string;
  resource: WechatResource;
}

export function parseWechatNotification(
  envelope: WechatNotificationEnvelope,
  apiV3Key: string,
): PaymentNotification {
  const decrypted = JSON.parse(decryptWechatPayResource(envelope.resource, apiV3Key)) as {
    out_trade_no?: string;
    transaction_id?: string;
    trade_state?: string;
    success_time?: string;
    amount?: { total?: number; currency?: string };
  };

  if (!decrypted.out_trade_no) {
    throw new PaymentValidationError('WeChat notification is missing out_trade_no.', 'WECHAT_ORDER_ID_MISSING');
  }
  if (!envelope.id) {
    throw new PaymentValidationError('WeChat notification is missing an event id.', 'WECHAT_EVENT_ID_MISSING');
  }

  return {
    provider: 'wechat',
    externalEventId: envelope.id,
    externalOrderId: decrypted.out_trade_no,
    amountMinor: Number(decrypted.amount?.total ?? -1),
    currency: decrypted.amount?.currency ?? 'CNY',
    paid: decrypted.trade_state === 'SUCCESS',
    paidAt: decrypted.success_time ? new Date(decrypted.success_time) : undefined,
    transactionId: decrypted.transaction_id,
    raw: { envelope, transaction: decrypted },
  };
}

export function buildPaypalCaptureNotification(input: {
  captureId: string;
  orderId: string;
  amountMinor: number;
  currency: string;
  paidAt?: Date;
  raw?: unknown;
}): PaymentNotification {
  return {
    provider: 'paypal',
    externalEventId: input.captureId,
    externalOrderId: input.orderId,
    amountMinor: input.amountMinor,
    currency: input.currency,
    paid: true,
    paidAt: input.paidAt,
    transactionId: input.captureId,
    raw: input.raw ?? input,
  };
}
