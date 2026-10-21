import { NextRequest } from 'next/server';
import { createRequestId, jsonError, jsonSuccess, parseJsonBody } from '@/lib/server/api-utils';
import { getRequestSession } from '@/modules/identity';
import { capturePaypalOrder } from '@/modules/billing/paypal';
import { PaymentValidationError } from '@/modules/billing';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'billing-paypal-capture', startMs } as const;
  const session = await getRequestSession(request);
  if (!session) {
    return jsonError(requestId, 'Sign in to confirm a payment.', 401, 'AUTH_REQUIRED', undefined, logContext);
  }

  const body = await parseJsonBody<{ orderId?: string }>(request);
  if (!body?.orderId || typeof body.orderId !== 'string') {
    return jsonError(requestId, 'orderId is required.', 400, 'PAYPAL_ORDER_ID_REQUIRED', undefined, logContext);
  }

  try {
    const result = await capturePaypalOrder(session.uid, body.orderId);
    return jsonSuccess(requestId, result, 200, logContext);
  } catch (error) {
    const status = error instanceof PaymentValidationError && error.code === 'PAYPAL_ORDER_NOT_FOUND' ? 404 : 502;
    return jsonError(
      requestId,
      error instanceof Error ? error.message : 'PayPal capture failed.',
      status,
      error instanceof PaymentValidationError ? error.code : 'PAYPAL_CAPTURE_FAILED',
      undefined,
      logContext,
    );
  }
}
