import { NextRequest } from 'next/server';
import { createRequestId, jsonError, jsonSuccess } from '@/lib/server/api-utils';
import { listBillingPlans } from '@/lib/server/billing/service';

export async function GET(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'billing-plans', startMs } as const;

  try {
    return jsonSuccess(requestId, { plans: await listBillingPlans() }, 200, logContext);
  } catch (error) {
    return jsonError(
      requestId,
      error instanceof Error ? error.message : 'Failed to load plans.',
      500,
      'BILLING_PLANS_FAILED',
      undefined,
      logContext,
    );
  }
}