import { NextRequest, NextResponse } from 'next/server';
import { createRequestId, jsonError, parseJsonBody } from '@/lib/server/api-utils';
import { checkoutBodySchema, mapZodIssues, type CheckoutBody } from '@/lib/server/api-route-schemas';
import { createCheckoutIntent } from '@/modules/billing';
import { buildAuthSessionView } from '@/modules/identity';
import { attachSessionCookie, getRequestSession, refreshSession } from '@/modules/identity';

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'billing-checkout', startMs } as const;
  const claims = await getRequestSession(request);

  if (!claims) {
    return jsonError(requestId, 'Please sign in before starting checkout.', 401, 'AUTH_NOT_AUTHENTICATED', undefined, logContext);
  }

  const body = await parseJsonBody<CheckoutBody>(request);
  const parsed = checkoutBodySchema.safeParse(body ?? {});

  if (!parsed.success) {
    return jsonError(
      requestId,
      'Invalid checkout payload.',
      400,
      'BILLING_CHECKOUT_INVALID_PAYLOAD',
      { issues: mapZodIssues(parsed.error.issues) },
      logContext,
    );
  }

  try {
    const checkout = await createCheckoutIntent({
      userId: claims.uid,
      audience: parsed.data.audience,
      provider: parsed.data.provider,
      packId: parsed.data.packId,
      planCode: parsed.data.planCode,
    });
    const refreshedClaims = await refreshSession(claims.sid, claims.uid);
    const response = NextResponse.json(
      {
        requestId,
        checkout,
        session: await buildAuthSessionView(refreshedClaims),
      },
      { status: 200 },
    );
    await attachSessionCookie(response, refreshedClaims);
    return response;
  } catch (error) {
    // Provider configuration errors used to travel to the browser verbatim, so
    // the pricing page printed "ALIPAY_APP_ID" to a teacher trying to pay. The
    // details belong in the server log; the client gets one actionable code.
    const detail = error instanceof Error ? error.message : 'Failed to create checkout.';
    const unavailable = /ALIPAY_|WECHAT_PAY_|PAYPAL_|APP_URL|notify URL|private key/i.test(detail);
    console.error('[billing-checkout]', requestId, detail);
    return jsonError(
      requestId,
      unavailable
        ? 'The payment channel is not available right now. Please try again later.'
        : 'Failed to create checkout.',
      unavailable ? 503 : 500,
      unavailable ? 'BILLING_PROVIDER_UNAVAILABLE' : 'BILLING_CHECKOUT_FAILED',
      undefined,
      logContext,
    );
  }
}