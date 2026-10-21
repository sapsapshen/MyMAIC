import { query } from '@/modules/kernel';
import {
  buildPaypalCaptureNotification,
  PaymentValidationError,
  processPaymentNotification,
  type PaymentProcessStatus,
} from './webhooks.ts';

interface PaypalOrderRecord {
  id: string;
  user_id: string;
  status: string;
  provider: string;
  external_order_id: string | null;
  amount_minor: number;
  currency: string;
}

interface PaypalCapture {
  id?: string;
  status?: string;
  amount?: { currency_code?: string; value?: string };
}

interface PaypalOrderPayload {
  id?: string;
  status?: string;
  purchase_units?: Array<{
    reference_id?: string;
    payments?: { captures?: PaypalCapture[] };
  }>;
}

function getPaypalBaseUrl() {
  return process.env.PAYPAL_ENV === 'live'
    ? 'https://api-m.paypal.com'
    : 'https://api-m.sandbox.paypal.com';
}

async function getPaypalAccessToken(fetchImpl: typeof fetch = fetch): Promise<string> {
  const clientId = process.env.PAYPAL_CLIENT_ID?.trim();
  const clientSecret = process.env.PAYPAL_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new PaymentValidationError('PayPal is not configured.', 'PAYPAL_NOT_CONFIGURED');
  }

  const response = await fetchImpl(`${getPaypalBaseUrl()}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error(`PayPal authentication failed (${response.status}).`);
  }

  const payload = await response.json() as { access_token?: string };
  if (!payload.access_token) {
    throw new Error('PayPal authentication returned no access token.');
  }
  return payload.access_token;
}

async function findUserPaypalOrder(userId: string, orderId: string): Promise<PaypalOrderRecord | null> {
  const result = await query<PaypalOrderRecord>(
    `
      SELECT id, user_id, status, provider, external_order_id, amount_minor, currency
      FROM payment_orders
      WHERE id = $1 AND user_id = $2 AND provider = 'paypal'
      LIMIT 1
    `,
    [orderId, userId],
  );
  return result.rows[0] ?? null;
}

function extractCapture(payload: PaypalOrderPayload): PaypalCapture | null {
  for (const unit of payload.purchase_units ?? []) {
    const capture = unit.payments?.captures?.[0];
    if (capture?.id) return capture;
  }
  return null;
}

function captureToMinorUnits(value: string | undefined): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new PaymentValidationError('PayPal capture returned an invalid amount.', 'PAYPAL_AMOUNT_INVALID');
  }
  return Math.round(parsed * 100);
}

export async function capturePaypalOrder(
  userId: string,
  orderId: string,
  options?: { fetchImpl?: typeof fetch },
): Promise<{ status: PaymentProcessStatus; captureId: string }> {
  const order = await findUserPaypalOrder(userId, orderId);
  if (!order) {
    throw new PaymentValidationError('PayPal order not found for this account.', 'PAYPAL_ORDER_NOT_FOUND');
  }

  if (order.status === 'paid') {
    return { status: 'already-paid', captureId: 'already-paid' };
  }

  const externalOrderId = order.external_order_id;
  if (!externalOrderId) {
    throw new PaymentValidationError('PayPal order has no provider reference.', 'PAYPAL_REFERENCE_MISSING');
  }

  const fetchImpl = options?.fetchImpl ?? fetch;
  const accessToken = await getPaypalAccessToken(fetchImpl);
  let payload = await fetchImpl(`${getPaypalBaseUrl()}/v2/checkout/orders/${encodeURIComponent(externalOrderId)}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: 'no-store',
  }).then(async (response) => {
    if (!response.ok) {
      throw new Error(`PayPal order lookup failed (${response.status}).`);
    }
    return response.json() as Promise<PaypalOrderPayload>;
  });

  if (payload.status !== 'COMPLETED') {
    const captureResponse = await fetchImpl(`${getPaypalBaseUrl()}/v2/checkout/orders/${encodeURIComponent(externalOrderId)}/capture`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      },
      body: '{}',
      cache: 'no-store',
    });

    const capturePayload = await captureResponse.json().catch(() => ({})) as PaypalOrderPayload & { name?: string; message?: string };
    if (!captureResponse.ok && capturePayload.name !== 'ORDER_ALREADY_CAPTURED') {
      throw new Error(capturePayload.message || `PayPal capture failed (${captureResponse.status}).`);
    }
    payload = capturePayload;
  }

  let capture = extractCapture(payload);
  if (!capture?.id) {
    const refreshed = await fetchImpl(`${getPaypalBaseUrl()}/v2/checkout/orders/${encodeURIComponent(externalOrderId)}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    }).then((response) => (response.ok ? response.json() as Promise<PaypalOrderPayload> : null));
    capture = refreshed ? extractCapture(refreshed) : null;
  }

  if (!capture?.id || capture.status !== 'COMPLETED') {
    throw new Error('PayPal capture did not complete.');
  }

  const notification = buildPaypalCaptureNotification({
    captureId: capture.id,
    orderId,
    amountMinor: captureToMinorUnits(capture.amount?.value),
    currency: capture.amount?.currency_code ?? order.currency,
    raw: payload,
  });

  const status = await processPaymentNotification(notification);
  return { status, captureId: capture.id };
}

export async function verifyPaypalWebhookSignature(
  headers: Headers,
  body: string,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  const webhookId = process.env.PAYPAL_WEBHOOK_ID?.trim();
  if (!webhookId) {
    return false;
  }

  const accessToken = await getPaypalAccessToken(fetchImpl);
  const response = await fetchImpl(`${getPaypalBaseUrl()}/v1/notifications/verify-webhook-signature`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      auth_algo: headers.get('paypal-auth-algo'),
      cert_url: headers.get('paypal-cert-url'),
      transmission_id: headers.get('paypal-transmission-id'),
      transmission_sig: headers.get('paypal-transmission-sig'),
      transmission_time: headers.get('paypal-transmission-time'),
      webhook_id: webhookId,
      webhook_event: JSON.parse(body),
    }),
    cache: 'no-store',
  });

  if (!response.ok) {
    return false;
  }

  const payload = await response.json() as { verification_status?: string };
  return payload.verification_status === 'SUCCESS';
}

export function parsePaypalWebhookEvent(body: string) {
  const event = JSON.parse(body) as {
    id?: string;
    event_type?: string;
    resource?: {
      id?: string;
      status?: string;
      amount?: { value?: string; currency_code?: string },
      supplementary_data?: { related_ids?: { order_id?: string } },
      custom_id?: string;
    };
  };

  if (!event.id || event.event_type !== 'PAYMENT.CAPTURE.COMPLETED' || !event.resource?.id) {
    return null;
  }

  const orderReference = event.resource.custom_id || event.resource.supplementary_data?.related_ids?.order_id;
  if (!orderReference) {
    return null;
  }

  return buildPaypalCaptureNotification({
    captureId: event.resource.id,
    orderId: orderReference,
    amountMinor: captureToMinorUnits(event.resource.amount?.value),
    currency: event.resource.amount?.currency_code ?? 'USD',
    raw: event,
  });
}
