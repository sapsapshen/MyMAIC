import { NextRequest } from 'next/server';
import {
  parseAlipayNotification,
  processPaymentNotification,
  verifyAlipaySignature,
} from '@/modules/billing';

export const runtime = 'nodejs';

function normalizePem(value: string | undefined) {
  return value?.replace(/\\n/g, '\n').trim() ?? '';
}

function plain(status: number, body: 'success' | 'failure') {
  return new Response(body, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}

export async function POST(request: NextRequest) {
  const publicKey = normalizePem(process.env.ALIPAY_PUBLIC_KEY);
  if (!publicKey) {
    console.error('[alipay-webhook] ALIPAY_PUBLIC_KEY is not configured');
    return plain(500, 'failure');
  }

  const body = await request.text();
  const params = new URLSearchParams(body);

  if (!verifyAlipaySignature(params, publicKey)) {
    console.warn('[alipay-webhook] signature verification failed');
    return plain(400, 'failure');
  }

  try {
    const notification = parseAlipayNotification(params);
    const result = await processPaymentNotification(notification);
    console.info('[alipay-webhook] processed', {
      orderId: notification.externalOrderId,
      eventId: notification.externalEventId,
      result,
    });
    return plain(200, 'success');
  } catch (error) {
    console.error('[alipay-webhook] processing failed', {
      message: error instanceof Error ? error.message : String(error),
    });
    return plain(500, 'failure');
  }
}
