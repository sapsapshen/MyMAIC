import { NextRequest } from 'next/server';
import { createRequestId, jsonSuccess } from '@/lib/server/api-utils';
import { listCreditPacks } from '@/modules/billing';

export const runtime = 'nodejs';

/**
 * 额度包商品列表。公开可读：定价页要在未登录状态就能显示「单节课 ¥19.9」，
 * 否则用户连要不要注册都判断不了。
 */
export async function GET(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'billing-packs', startMs } as const;

  const packs = await listCreditPacks();
  return jsonSuccess(requestId, { packs }, 200, logContext);
}
