import { NextRequest } from 'next/server';
import {
  parseWechatNotification,
  processPaymentNotification,
  verifyWechatPaySignature,
  type WechatNotificationEnvelope,
} from '@/modules/billing';

export const runtime = 'nodejs';

function normalizePem(value: string | undefined) {
  return value?.replace(/\\n/g, '\n').trim() ?? '';
}

function failure(status: number, message: string) {
  return Response.json({ code: 'FAIL', message }, { status });
}

export async function POST(request: NextRequest) {
  const publicKey = normalizePem(process.env.WECHAT_PAY_PLATFORM_PUBLIC_KEY);
  const apiV3Key = process.env.WECHAT_PAY_API_V3_KEY?.trim() ?? '';
  if (!publicKey || apiV3Key.length !== 32) {
    console.error('[wechat-webhook] WECHAT_PAY_PLATFORM_PUBLIC_KEY or WECHAT_PAY_API_V3_KEY is not configured');
    return failure(500, 'WeChat Pay is not configured');
  }

  const timestamp = request.headers.get('wechatpay-timestamp') ?? '';
  const nonce = request.headers.get('wechatpay-nonce') ?? '';
  const signature = request.headers.get('wechatpay-signature') ?? '';
  const serial = request.headers.get('wechatpay-serial') ?? '';
  const expectedSerial = process.env.WECHAT_PAY_PLATFORM_SERIAL?.trim();
  const body = await request.text();

  if (expectedSerial && serial !== expectedSerial) {
    console.warn('[wechat-webhook] platform certificate serial mismatch', { serial, expectedSerial });
    return failure(401, 'Certificate serial mismatch');
  }

  if (!verifyWechatPaySignature({ timestamp, nonce, body, signature, publicKeyPem: publicKey })) {
    console.warn('[wechat-webhook] signature verification failed');
    return failure(401, 'Invalid signature');
  }

  let envelope: WechatNotificationEnvelope;
  try {
    envelope = JSON.parse(body) as WechatNotificationEnvelope;
  } catch {
    return failure(400, 'Invalid JSON body');
  }

  try {
    const notification = parseWechatNotification(envelope, apiV3Key);
    const result = await processPaymentNotification(notification);
    console.info('[wechat-webhook] processed', {
      orderId: notification.externalOrderId,
      eventId: notification.externalEventId,
      result,
    });
    return Response.json({ code: 'SUCCESS', message: 'OK' });
  } catch (error) {
    console.error('[wechat-webhook] processing failed', {
      message: error instanceof Error ? error.message : String(error),
    });
    return failure(500, 'Notification processing failed');
  }
}
