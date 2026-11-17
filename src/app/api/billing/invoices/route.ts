/**
 * 数电票开票申请。
 *
 * GET  /api/billing/invoices — 本人申请列表（定价页「我的发票」区块用）
 * POST /api/billing/invoices — 提交申请（必须是本人已支付订单，一单一申请）
 */

import { NextRequest } from 'next/server';
import { createRequestId, jsonError, jsonSuccess } from '@/lib/server/api-utils';
import { getRequestSession } from '@/modules/identity';
import { createInvoiceRequest, InvoiceRequestError, listInvoiceRequests } from '@/modules/billing';

export const dynamic = 'force-dynamic';

const ERROR_STATUS: Record<InvoiceRequestError['code'], number> = {
  ORDER_NOT_FOUND: 404,
  ORDER_NOT_PAID: 409,
  INVOICE_EXISTS: 409,
  INVALID_FIELDS: 400,
};

export async function GET(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'billing-invoices', startMs } as const;

  const session = await getRequestSession(request);
  if (!session) {
    return jsonError(requestId, 'Authentication required', 401, 'AUTH_REQUIRED', undefined, logContext);
  }

  const invoices = await listInvoiceRequests(session.uid);
  return jsonSuccess(requestId, { invoices }, 200, logContext);
}

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'billing-invoices-create', startMs } as const;

  const session = await getRequestSession(request);
  if (!session) {
    return jsonError(requestId, 'Authentication required', 401, 'AUTH_REQUIRED', undefined, logContext);
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object') {
    return jsonError(requestId, 'Invalid request body', 400, 'INVALID_BODY', undefined, logContext);
  }

  try {
    const invoice = await createInvoiceRequest(session.uid, {
      orderId: String(body.orderId ?? ''),
      titleType: body.titleType === 'personal' ? 'personal' : 'company',
      buyerTitle: String(body.buyerTitle ?? ''),
      taxId: body.taxId == null ? null : String(body.taxId),
      email: String(body.email ?? ''),
      remark: body.remark == null ? null : String(body.remark),
    });
    return jsonSuccess(requestId, { invoice }, 200, logContext);
  } catch (error) {
    if (error instanceof InvoiceRequestError) {
      return jsonError(
        requestId,
        error.message,
        ERROR_STATUS[error.code],
        error.code,
        error.issues ? { issues: error.issues } : undefined,
        logContext,
      );
    }
    throw error;
  }
}
