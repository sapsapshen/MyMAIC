import { NextRequest } from 'next/server';
import { processPaymentNotification } from '@/modules/billing';
import { parsePaypalWebhookEvent, verifyPaypalWebhookSignature } from '@/modules/billing/paypal';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const body = await request.text();

  let verified = false;
  try {
    verified = await verifyPaypalWebhookSignature(request.headers, body);
  } catch (error) {
    console.error('[paypal-webhook] verification call failed', {
      message: error instanceof Error ? error.message : String(error),
    });
  }

  if (!verified) {
    return Response.json({ ok: false, error: 'Invalid webhook signature' }, { status: 401 });
  }

  try {
    const notification = parsePaypalWebhookEvent(body);
    if (!notification) {
      return Response.json({ ok: true, ignored: true });
    }

    const status = await processPaymentNotification(notification);
    return Response.json({ ok: true, status });
  } catch (error) {
    console.error('[paypal-webhook] processing failed', {
      message: error instanceof Error ? error.message : String(error),
    });
    return Response.json({ ok: false }, { status: 500 });
  }
}
