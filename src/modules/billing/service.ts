import { createSign, randomUUID } from 'node:crypto';
import { firstRow, query, withTransaction } from '@/modules/kernel';
import { getCreditPackById, grantCreditsForOrder } from './credits.ts';
import type {
  BillingPlanSummary,
  CheckoutIntentResult,
  PaymentOrderSummary,
  PaymentProviderId,
  SubscriptionSummary,
  WorkspaceAudience,
} from '@/lib/account';

export const BILLING_PLAN_FALLBACKS: BillingPlanSummary[] = [
  {
    id: 'plan_teacher_lite_fallback',
    code: 'teacher-lite-monthly',
    audience: 'teacher',
    intervalUnit: 'month',
    currency: 'CNY',
    amountMinor: 9900,
    name: 'Teacher Lite',
    description: 'Non-customized monthly plan for certified teachers; no implementation or custom support included.',
    active: true,
  },
  {
    id: 'plan_teacher_fallback',
    code: 'teacher-monthly',
    audience: 'teacher',
    intervalUnit: 'month',
    currency: 'CNY',
    amountMinor: 19900,
    name: 'Teacher Pro',
    description: 'Full access for AI teaching, mentoring, and lesson generation, including custom support.',
    active: true,
  },
  {
    id: 'plan_student_fallback',
    code: 'student-monthly',
    audience: 'student',
    intervalUnit: 'month',
    currency: 'CNY',
    amountMinor: 4900,
    name: 'Student Plus',
    description: 'Practice, explore, and join guided AI learning workflows.',
    active: true,
  },
];

interface BillingPlanRow {
  id: string;
  code: string;
  audience: WorkspaceAudience;
  interval_unit: 'month';
  currency: string;
  amount_minor: number;
  name: string;
  description: string;
  active: boolean;
}

interface SubscriptionRow {
  id: string;
  provider: PaymentProviderId;
  status: 'active' | 'past_due' | 'canceled' | 'incomplete';
  current_period_start: Date;
  current_period_end: Date;
  cancel_at_period_end: boolean;
  plan_id: string;
  code: string;
  audience: WorkspaceAudience;
  interval_unit: 'month';
  currency: string;
  amount_minor: number;
  name: string;
  description: string;
  active: boolean;
}

interface OrderRow {
  id: string;
  provider: PaymentProviderId;
  status: 'pending' | 'paid' | 'failed' | 'canceled';
  amount_minor: number;
  currency: string;
  checkout_url: string | null;
  created_at: Date;
}

interface ProviderCheckoutResult {
  externalOrderId: string | null;
  checkoutUrl: string | null;
  providerReference: string | null;
  qrContent?: string | null;
  displayMode: 'redirect' | 'qr';
  status: 'pending' | 'paid';
  autoActivate: boolean;
  message?: string;
}

function mapPlan(row: BillingPlanRow): BillingPlanSummary {
  return {
    id: row.id,
    code: row.code,
    audience: row.audience,
    intervalUnit: row.interval_unit,
    currency: row.currency,
    amountMinor: row.amount_minor,
    name: row.name,
    description: row.description,
    active: row.active,
  };
}

export async function listBillingPlans() {
  try {
    const result = await query<BillingPlanRow>(
      `
        SELECT id, code, audience, interval_unit, currency, amount_minor, name, description, active
        FROM billing_plans
        WHERE active = TRUE
        ORDER BY amount_minor DESC
      `,
    );

    if (result.rows.length > 0) {
      return result.rows.map(mapPlan);
    }
  } catch (error) {
    if (process.env.NODE_ENV === 'production') {
      throw error;
    }
  }

  return BILLING_PLAN_FALLBACKS;
}

export async function getPlanByAudience(audience: WorkspaceAudience) {
  try {
    const result = await query<BillingPlanRow>(
      `
        SELECT id, code, audience, interval_unit, currency, amount_minor, name, description, active
        FROM billing_plans
        WHERE audience = $1 AND active = TRUE
        ORDER BY (code = 'teacher-monthly') DESC, amount_minor DESC
        LIMIT 1
      `,
      [audience],
    );

    const row = firstRow(result);
    if (row) {
      return mapPlan(row);
    }
  } catch (error) {
    if (process.env.NODE_ENV === 'production') {
      throw error;
    }
  }

  // 两档教师套餐并存时，默认仍走含定制支持的 ¥199 方案。
  return BILLING_PLAN_FALLBACKS
    .filter((plan) => plan.audience === audience)
    .sort((a, b) => Number(b.code === 'teacher-monthly') - Number(a.code === 'teacher-monthly') || b.amountMinor - a.amountMinor)[0] ?? null;
}

/** 明确选定套餐（教师轻量版 / 教师完整版 / 学生版）。 */
export async function getPlanByCode(code: string): Promise<BillingPlanSummary | null> {
  try {
    const result = await query<BillingPlanRow>(
      `
        SELECT id, code, audience, interval_unit, currency, amount_minor, name, description, active
        FROM billing_plans
        WHERE code = $1 AND active = TRUE
        LIMIT 1
      `,
      [code],
    );
    const row = firstRow(result);
    if (row) {
      return mapPlan(row);
    }
  } catch (error) {
    if (process.env.NODE_ENV === 'production') {
      throw error;
    }
  }

  return BILLING_PLAN_FALLBACKS.find((plan) => plan.code === code && plan.active) ?? null;
}

/**
 * 读取当前用户自己的订单状态（支付结果轮询用）。
 * 严格限定 user_id：订单 id 是页面可见的，不能让别人拿着 id 探测他人订单。
 */
export async function getOrderForUser(
  orderId: string,
  userId: string,
): Promise<PaymentOrderSummary | null> {
  try {
    const result = await query<OrderRow>(
      `
        SELECT id, provider, status, amount_minor, currency, checkout_url, created_at
        FROM payment_orders
        WHERE id = $1 AND user_id = $2
        LIMIT 1
      `,
      [orderId, userId],
    );

    const row = firstRow(result);
    if (!row) {
      return null;
    }

    return {
      id: row.id,
      provider: row.provider,
      status: row.status,
      amountMinor: row.amount_minor,
      currency: row.currency,
      checkoutUrl: row.checkout_url,
      createdAt: row.created_at.toISOString(),
    };
  } catch (error) {
    if (process.env.NODE_ENV === 'production') {
      throw error;
    }
    return null;
  }
}

export async function listUserSubscriptions(userId: string): Promise<SubscriptionSummary[]> {
  const result = await query<SubscriptionRow>(
    `
      SELECT
        s.id,
        s.provider,
        s.status,
        s.current_period_start,
        s.current_period_end,
        s.cancel_at_period_end,
        p.id AS plan_id,
        p.code,
        p.audience,
        p.interval_unit,
        p.currency,
        p.amount_minor,
        p.name,
        p.description,
        p.active
      FROM billing_subscriptions s
      INNER JOIN billing_plans p ON p.id = s.plan_id
      WHERE s.user_id = $1
      ORDER BY s.created_at DESC
    `,
    [userId],
  );

  return result.rows.map((row: SubscriptionRow) => ({
    id: row.id,
    provider: row.provider,
    status: row.status,
    currentPeriodStart: row.current_period_start.toISOString(),
    currentPeriodEnd: row.current_period_end.toISOString(),
    cancelAtPeriodEnd: row.cancel_at_period_end,
    plan: mapPlan(row),
  }));
}

export async function listRecentOrders(userId: string): Promise<PaymentOrderSummary[]> {
  const result = await query<OrderRow>(
    `
      SELECT id, provider, status, amount_minor, currency, checkout_url, created_at
      FROM payment_orders
      WHERE user_id = $1
      ORDER BY created_at DESC
      LIMIT 10
    `,
    [userId],
  );

  return result.rows.map((row: OrderRow) => ({
    id: row.id,
    provider: row.provider,
    status: row.status,
    amountMinor: row.amount_minor,
    currency: row.currency,
    checkoutUrl: row.checkout_url,
    createdAt: row.created_at.toISOString(),
  }));
}

function getBaseUrl() {
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl) {
    return appUrl.replace(/\/$/, '');
  }

  if (process.env.NODE_ENV !== 'production') {
    return 'http://localhost:3002';
  }

  throw new Error('APP_URL is required in production');
}

function isManagedCheckoutEnabled() {
  return process.env.NODE_ENV !== 'production' && process.env.ALLOW_MANAGED_CHECKOUT === 'true';
}

function normalizePem(value: string | undefined) {
  return value?.replace(/\\n/g, '\n').trim() ?? '';
}

function createRsaSignature(content: string, privateKeyPem: string) {
  const signer = createSign('RSA-SHA256');
  signer.update(content, 'utf8');
  signer.end();
  return signer.sign(privateKeyPem, 'base64');
}

function getProviderConfigurationError(provider: PaymentProviderId) {
  switch (provider) {
    case 'alipay':
      return 'Alipay QR checkout requires ALIPAY_APP_ID, ALIPAY_PRIVATE_KEY, and a public notify URL via APP_URL or ALIPAY_NOTIFY_URL.';
    case 'wechat':
      return 'WeChat QR checkout requires WECHAT_PAY_APP_ID, WECHAT_PAY_MERCHANT_ID, WECHAT_PAY_MERCHANT_SERIAL, WECHAT_PAY_PRIVATE_KEY, and a public notify URL via APP_URL or WECHAT_PAY_NOTIFY_URL.';
    default:
      return 'PayPal checkout requires PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET.';
  }
}

async function createPaypalCheckout(orderId: string, plan: BillingPlanSummary): Promise<ProviderCheckoutResult | null> {
  const clientId = process.env.PAYPAL_CLIENT_ID?.trim();
  const clientSecret = process.env.PAYPAL_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return null;
  }

  const baseUrl = process.env.PAYPAL_ENV === 'live'
    ? 'https://api-m.paypal.com'
    : 'https://api-m.sandbox.paypal.com';

  const tokenResponse = await fetch(`${baseUrl}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });

  if (!tokenResponse.ok) {
    throw new Error('Failed to authenticate with PayPal');
  }

  const tokenPayload = await tokenResponse.json() as { access_token: string };
  const purchaseAmount = (plan.amountMinor / 100).toFixed(2);
  const appBaseUrl = getBaseUrl();
  const orderResponse = await fetch(`${baseUrl}/v2/checkout/orders`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${tokenPayload.access_token}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify({
      intent: 'CAPTURE',
      purchase_units: [
        {
          reference_id: orderId,
          amount: {
            currency_code: plan.currency,
            value: purchaseAmount,
          },
          description: plan.name,
        },
      ],
      application_context: {
        return_url: `${appBaseUrl}/pricing?provider=paypal&status=success&orderId=${encodeURIComponent(orderId)}`,
        cancel_url: `${appBaseUrl}/pricing?provider=paypal&status=cancel&orderId=${encodeURIComponent(orderId)}`,
        user_action: 'PAY_NOW',
      },
    }),
  });

  if (!orderResponse.ok) {
    throw new Error('Failed to create PayPal order');
  }

  const orderPayload = await orderResponse.json() as { id?: string; links?: Array<{ rel: string; href: string }> };
  const approval = orderPayload.links?.find((link) => link.rel === 'approve')?.href ?? null;
  return {
    externalOrderId: orderPayload.id ?? null,
    checkoutUrl: approval,
    providerReference: orderPayload.id ?? null,
    displayMode: 'redirect',
    status: 'pending' as const,
    autoActivate: false,
    message: 'PayPal checkout created. Access refreshes after the provider confirms payment.',
  };
}

async function createAlipayCheckout(orderId: string, plan: BillingPlanSummary): Promise<ProviderCheckoutResult | null> {
  const appId = process.env.ALIPAY_APP_ID?.trim();
  const privateKeyPem = normalizePem(process.env.ALIPAY_PRIVATE_KEY);
  if (!appId || !privateKeyPem) {
    return null;
  }

  const gateway = process.env.ALIPAY_GATEWAY?.trim() || 'https://openapi-sandbox.dl.alipaydev.com/gateway.do';
  const notifyUrl = process.env.ALIPAY_NOTIFY_URL?.trim() || `${getBaseUrl()}/api/billing/providers/alipay/webhook`;
  const bizContent = JSON.stringify({
    out_trade_no: orderId,
    total_amount: (plan.amountMinor / 100).toFixed(2),
    subject: plan.name,
    timeout_express: '30m',
  });
  const params = new URLSearchParams({
    app_id: appId,
    method: 'alipay.trade.precreate',
    charset: 'utf-8',
    format: 'JSON',
    sign_type: 'RSA2',
    timestamp: new Date().toISOString().slice(0, 19).replace('T', ' '),
    version: '1.0',
    notify_url: notifyUrl,
    biz_content: bizContent,
  });

  const signingContent = [...params.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}=${value}`)
    .join('&');
  const signature = createRsaSignature(signingContent, privateKeyPem);
  params.set('sign', signature);

  const response = await fetch(gateway, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params.toString(),
  });

  if (!response.ok) {
    throw new Error('Failed to create Alipay QR checkout.');
  }

  const payload = await response.json() as {
    alipay_trade_precreate_response?: {
      code?: string;
      msg?: string;
      sub_msg?: string;
      out_trade_no?: string;
      qr_code?: string;
    };
  };
  const qrResponse = payload.alipay_trade_precreate_response;

  if (qrResponse?.code !== '10000' || !qrResponse.qr_code) {
    throw new Error(qrResponse?.sub_msg || qrResponse?.msg || 'Alipay did not return a QR code.');
  }

  return {
    externalOrderId: qrResponse.out_trade_no ?? orderId,
    checkoutUrl: null,
    providerReference: qrResponse.out_trade_no ?? orderId,
    qrContent: qrResponse.qr_code,
    displayMode: 'qr',
    status: 'pending' as const,
    autoActivate: false,
    message: 'Alipay QR created. Subscription access refreshes after the payment callback is verified.',
  };
}

async function createWechatCheckout(orderId: string, plan: BillingPlanSummary): Promise<ProviderCheckoutResult | null> {
  const appId = process.env.WECHAT_PAY_APP_ID?.trim();
  const merchantId = process.env.WECHAT_PAY_MERCHANT_ID?.trim();
  const merchantSerial = process.env.WECHAT_PAY_MERCHANT_SERIAL?.trim();
  const privateKeyPem = normalizePem(process.env.WECHAT_PAY_PRIVATE_KEY);
  if (!appId || !merchantId || !merchantSerial || !privateKeyPem) {
    return null;
  }

  const apiPath = '/v3/pay/transactions/native';
  const notifyUrl = process.env.WECHAT_PAY_NOTIFY_URL?.trim() || `${getBaseUrl()}/api/billing/providers/wechat/webhook`;
  const body = JSON.stringify({
    appid: appId,
    mchid: merchantId,
    description: plan.name,
    out_trade_no: orderId,
    notify_url: notifyUrl,
    amount: {
      total: plan.amountMinor,
      currency: plan.currency,
    },
  });
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const nonce = randomUUID().replace(/-/g, '');
  const signingPayload = `POST\n${apiPath}\n${timestamp}\n${nonce}\n${body}\n`;
  const signature = createRsaSignature(signingPayload, privateKeyPem);
  const authorization = `WECHATPAY2-SHA256-RSA2048 mchid="${merchantId}",nonce_str="${nonce}",signature="${signature}",timestamp="${timestamp}",serial_no="${merchantSerial}"`;

  const response = await fetch(`https://api.mch.weixin.qq.com${apiPath}`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      Authorization: authorization,
      'Content-Type': 'application/json',
      'User-Agent': 'my-maic-duo/1.0',
    },
    body,
  });

  if (!response.ok) {
    const errorBody = await response.text().catch(() => '');
    throw new Error(errorBody || 'Failed to create WeChat Pay QR checkout.');
  }

  const payload = await response.json() as { code_url?: string; prepay_id?: string };
  if (!payload.code_url) {
    throw new Error('WeChat Pay did not return a QR code URL.');
  }

  return {
    externalOrderId: payload.prepay_id ?? orderId,
    checkoutUrl: null,
    providerReference: payload.prepay_id ?? `wechat:${merchantId}:${orderId}`,
    qrContent: payload.code_url,
    displayMode: 'qr',
    status: 'pending' as const,
    autoActivate: false,
    message: 'WeChat Pay QR created. Subscription access refreshes after the payment callback is verified.',
  };
}

function createManagedCheckout(orderId: string, provider: PaymentProviderId): ProviderCheckoutResult {
  const baseUrl = getBaseUrl();
  return {
    externalOrderId: orderId,
    checkoutUrl: `${baseUrl}/pricing?provider=${provider}&status=success&orderId=${encodeURIComponent(orderId)}&mode=managed`,
    providerReference: `managed:${provider}:${orderId}`,
    displayMode: 'redirect',
    status: 'paid' as const,
    autoActivate: true,
    message: 'Managed checkout completed and subscription activated.',
  };
}

export async function activateSubscriptionForOrder(userId: string, orderId: string, planId: string, provider: PaymentProviderId) {
  const now = new Date();
  const nextMonth = new Date(now);
  nextMonth.setMonth(nextMonth.getMonth() + 1);
  const subscriptionId = `sub_${randomUUID()}`;

  return withTransaction(async (client) => {
    const updated = await client.query(
      `
        UPDATE payment_orders
        SET status = 'paid', paid_at = NOW(), updated_at = NOW()
        WHERE id = $1 AND user_id = $2 AND status <> 'paid'
      `,
      [orderId, userId],
    );

    if ((updated.rowCount ?? 0) === 0) {
      return false;
    }

    await client.query(
      `
        UPDATE billing_subscriptions
        SET status = 'canceled', canceled_at = NOW(), updated_at = NOW()
        WHERE user_id = $1
          AND plan_id = $2
          AND status IN ('active', 'past_due', 'incomplete')
      `,
      [userId, planId],
    );

    await client.query(
      `
        INSERT INTO billing_subscriptions(
          id, user_id, plan_id, provider, status, current_period_start, current_period_end
        )
        VALUES ($1, $2, $3, $4, 'active', $5, $6)
      `,
      [subscriptionId, userId, planId, provider, now, nextMonth],
    );

    return true;
  });
}

export async function ensureOrderPaid(orderId: string, userId: string) {
  const result = await query<{
    id: string;
    provider: PaymentProviderId;
    status: 'pending' | 'paid' | 'failed' | 'canceled';
    audience: WorkspaceAudience;
  }>(
    `
      SELECT o.id, o.provider, o.status, p.audience
      FROM payment_orders o
      INNER JOIN billing_plans p ON p.id = o.plan_id
      WHERE o.id = $1 AND o.user_id = $2
      LIMIT 1
    `,
    [orderId, userId],
  );

  return firstRow(result);
}

export async function createCheckoutIntent(args: {
  userId: string;
  audience?: WorkspaceAudience;
  provider: PaymentProviderId;
  packId?: string;
  /** 同一 audience 下有多档套餐（如教师 ¥99 / ¥199）时按 code 精确选择。 */
  planCode?: string;
}): Promise<CheckoutIntentResult> {
  // 两条商品线：订阅（audience）或预付额度包（packId）。
  // 额度包被包装成 plan 形状复用同一套支付通道，避免给三个 provider 各写一份。
  const pack = args.packId ? await getCreditPackById(args.packId) : null;
  if (args.packId && !pack) {
    throw new Error(`Unknown credit pack ${args.packId}`);
  }

  let plan: BillingPlanSummary;
  if (pack) {
    plan = {
      id: pack.id,
      code: pack.code,
      audience: 'teacher',
      intervalUnit: 'month',
      currency: pack.currency,
      amountMinor: pack.amountMinor,
      name: pack.name,
      description: pack.description,
      active: true,
    };
  } else {
    const resolved = args.planCode
      ? await getPlanByCode(args.planCode)
      : args.audience ? await getPlanByAudience(args.audience) : null;
    if (!resolved) {
      throw new Error(`No active plan configured for audience ${args.audience ?? 'unknown'}`);
    }
    plan = resolved;
  }

  const orderId = `ord_${randomUUID()}`;
  let providerResult: ProviderCheckoutResult | null = null;
  if (args.provider === 'paypal') {
    providerResult = await createPaypalCheckout(orderId, plan);
  } else if (args.provider === 'alipay') {
    providerResult = await createAlipayCheckout(orderId, plan);
  } else if (args.provider === 'wechat') {
    providerResult = await createWechatCheckout(orderId, plan);
  }

  if (!providerResult) {
    if (!isManagedCheckoutEnabled()) {
      throw new Error(getProviderConfigurationError(args.provider));
    }

    providerResult = createManagedCheckout(orderId, args.provider);
  }

  await query(
    `
      INSERT INTO payment_orders(
        id, user_id, plan_id, pack_id, credit_units, provider, status, amount_minor, currency, checkout_url, external_order_id, provider_reference, metadata
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb)
    `,
    [
      orderId,
      args.userId,
      pack ? null : plan.id,
      pack ? pack.id : null,
      pack ? pack.credits : null,
      args.provider,
      providerResult.status,
      plan.amountMinor,
      plan.currency,
      providerResult.checkoutUrl,
      providerResult.externalOrderId,
      providerResult.providerReference,
      JSON.stringify({
        audience: args.audience ?? null,
        packId: pack ? pack.id : null,
        managed: providerResult.autoActivate,
        displayMode: providerResult.displayMode,
      }),
    ],
  );

  if (providerResult.autoActivate) {
    if (pack) {
      await grantCreditsForOrder({ userId: args.userId, orderId, packId: pack.id, provider: args.provider });
    } else {
      await activateSubscriptionForOrder(args.userId, orderId, plan.id, args.provider);
    }
  }

  return {
    orderId,
    provider: args.provider,
    checkoutUrl: providerResult.checkoutUrl,
    status: providerResult.status,
    message: providerResult.message || (providerResult.autoActivate ? 'Managed checkout completed and subscription activated.' : 'Checkout created successfully.'),
    displayMode: providerResult.displayMode,
    qrContent: providerResult.qrContent ?? null,
    providerReference: providerResult.providerReference,
  };
}
