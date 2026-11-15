/**
 * GET /api/assessment/plans/[id]/evidence — 过程证据报告（教师本人）
 *
 * 报告是纯函数从追加流水推导出来的：同一批行永远得到同一结论，
 * 机构验收争议时可以逐行回放。
 */

import { NextRequest } from 'next/server';
import { createRequestId, jsonError, jsonSuccess } from '@/lib/server/api-utils';
import { requireTeacherAccess } from '@/lib/server/assessment-route-auth';
import { loadEvidenceReport } from '@/modules/assessment';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'assessment-evidence', startMs } as const;

  const gate = await requireTeacherAccess(request, requestId, logContext);
  if (gate.failure) {
    return gate.failure;
  }

  const { id } = await context.params;
  const result = await loadEvidenceReport(id, gate.session.uid);
  if (!result) {
    return jsonError(requestId, 'Assessment not found', 404, 'ASSESSMENT_NOT_FOUND', undefined, logContext);
  }

  return jsonSuccess(requestId, { plan: result.plan, report: result.report }, 200, logContext);
}
