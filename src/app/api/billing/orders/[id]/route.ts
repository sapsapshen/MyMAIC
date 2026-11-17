/**
 * GET  /api/billing/orders/[id] — 当前用户自己的订单状态（支付结果轮询）。
 *
 * 定价页扫码后每几秒打一次；订单 id 虽是 UUID，仍严格校验归属，防止探测。
 */

import { NextRequest } from 'next/server';
import { createRequestId, jsonError, jsonSuccess } from '@/lib/server/api-utils';
import { getRequestSession } from '@/modules/identity';
import { getOrderForUser } from '@/modules/billing';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'billing-order-status', startMs } as const;

  const session = await getRequestSession(request);
  if (!session) {
    return jsonError(requestId, 'Authentication required', 401, 'AUTH_REQUIRED', undefined, logContext);
  }

  const { id } = await context.params;
  if (!id || typeof id !== 'string') {
    return jsonError(requestId, 'Invalid order id', 400, 'INVALID_ORDER_ID', undefined, logContext);
  }

  const order = await getOrderForUser(id, session.uid);
  if (!order) {
    return jsonError(requestId, 'Order not found', 404, 'ORDER_NOT_FOUND', undefined, logContext);
  }

  return jsonSuccess(requestId, { order }, 200, logContext);
}
