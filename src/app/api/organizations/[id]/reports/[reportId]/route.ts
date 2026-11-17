/**
 * POST /api/organizations/[id]/reports/[reportId] — { action: 'issue' }
 *
 * 签发只改状态，不重算数字；重算会退回 draft，避免"签过了"掩盖"算过了"。
 */

import { NextRequest } from 'next/server';
import { createRequestId, jsonError, jsonSuccess } from '@/lib/server/api-utils';
import { requireOrganizationAccess } from '@/lib/server/organization-route-auth';
import { issueAcceptanceReport } from '@/modules/organization';

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string; reportId: string }> },
) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'acceptance-report-issue', startMs } as const;

  const { id, reportId } = await context.params;
  const gate = await requireOrganizationAccess(request, requestId, logContext, 'org', id);
  if (gate.failure) {
    return gate.failure;
  }

  const body = await request.json().catch(() => null);
  const action = (body as { action?: string } | null)?.action;
  if (action !== 'issue') {
    return jsonError(requestId, 'Unsupported report action.', 400, 'ORGANIZATION_INVALID_PAYLOAD', undefined, logContext);
  }

  const report = await issueAcceptanceReport({ orgId: id, reportId });
  if (!report) {
    return jsonError(requestId, 'Acceptance report not found', 404, 'REPORT_NOT_FOUND', undefined, logContext);
  }

  return jsonSuccess(requestId, { report }, 200, logContext);
}
