/**
 * GET  /api/organizations/[id]/reports — 历史验收报告
 * POST /api/organizations/[id]/reports — 按周期重算并落一份草稿
 *
 * 重算总是把 status 退回 draft：数字变了而结论还签着，是验收环节最容易
 * 出的事故。签发走单独的 [reportId] 接口。
 */

import { NextRequest } from 'next/server';
import { createRequestId, jsonError, jsonSuccess } from '@/lib/server/api-utils';
import { acceptanceReportBodySchema, mapZodIssues } from '@/lib/server/api-route-schemas';
import { requireOrganizationAccess } from '@/lib/server/organization-route-auth';
import {
  OrganizationAccessError,
  generateAcceptanceReport,
  listAcceptanceReports,
} from '@/modules/organization';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'acceptance-reports-list', startMs } as const;

  const { id } = await context.params;
  const gate = await requireOrganizationAccess(request, requestId, logContext, 'org', id);
  if (gate.failure) {
    return gate.failure;
  }

  const reports = await listAcceptanceReports(id);
  return jsonSuccess(requestId, { reports }, 200, logContext);
}

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'acceptance-reports-generate', startMs } as const;

  const { id } = await context.params;
  const gate = await requireOrganizationAccess(request, requestId, logContext, 'org', id);
  if (gate.failure) {
    return gate.failure;
  }

  const body = await request.json().catch(() => null);
  const parsed = acceptanceReportBodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return jsonError(
      requestId,
      'Invalid acceptance report payload.',
      400,
      'ORGANIZATION_INVALID_PAYLOAD',
      { issues: mapZodIssues(parsed.error.issues) },
      logContext,
    );
  }

  try {
    const result = await generateAcceptanceReport({
      orgId: id,
      periodStart: parsed.data.periodStart,
      periodEnd: parsed.data.periodEnd,
      notes: parsed.data.notes ?? '',
      issuedBy: gate.session.uid,
    });

    if (!result) {
      return jsonError(requestId, 'Organization not found', 404, 'ORGANIZATION_NOT_FOUND', undefined, logContext);
    }

    return jsonSuccess(requestId, { report: result.report, metrics: result.metrics }, 201, logContext);
  } catch (error) {
    if (error instanceof OrganizationAccessError) {
      return jsonError(requestId, error.message, 400, 'ACCEPTANCE_PERIOD_INVALID', undefined, logContext);
    }
    throw error;
  }
}
