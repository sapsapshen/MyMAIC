import { NextRequest } from 'next/server';
import { createRequestId, jsonSuccess } from '@/lib/server/api-utils';

export async function POST(request: NextRequest) {
  const requestId = createRequestId();
  const payload = await request.text().catch(() => '');
  console.info('[billing/alipay/webhook]', payload.slice(0, 500));
  return jsonSuccess(requestId, { ok: true }, 200, {
    request,
    routeKey: 'billing-alipay-webhook',
    startMs: Date.now(),
    provider: 'alipay',
  });
}