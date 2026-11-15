/**
 * GET  /api/assessment/plans/[id] — 取自己的一份测评（含题目与房间码）
 * POST /api/assessment/plans/[id] — { action: 'publish' | 'close' }
 *
 * publish 之后学生才能凭房间码作答；close 只停止新提交，已生成的证据链保留。
 */

import { NextRequest } from 'next/server';
import { createRequestId, jsonError, jsonSuccess } from '@/lib/server/api-utils';
import {
  assessmentRoomStatusBodySchema,
  mapZodIssues,
} from '@/lib/server/api-route-schemas';
import { requireTeacherAccess } from '@/lib/server/assessment-route-auth';
import { closeAssessment, loadOwnedAssessment, publishAssessment } from '@/modules/assessment';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'assessment-plan-detail', startMs } as const;

  const gate = await requireTeacherAccess(request, requestId, logContext);
  if (gate.failure) {
    return gate.failure;
  }

  const { id } = await context.params;
  const plan = await loadOwnedAssessment(id, gate.session.uid);
  if (!plan) {
    return jsonError(requestId, 'Assessment not found', 404, 'ASSESSMENT_NOT_FOUND', undefined, logContext);
  }

  return jsonSuccess(requestId, { plan }, 200, logContext);
}

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'assessment-plan-status', startMs } as const;

  const gate = await requireTeacherAccess(request, requestId, logContext);
  if (gate.failure) {
    return gate.failure;
  }

  const body = await request.json().catch(() => null);
  const parsed = assessmentRoomStatusBodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return jsonError(
      requestId,
      'Invalid assessment status payload.',
      400,
      'ASSESSMENT_INVALID_PAYLOAD',
      { issues: mapZodIssues(parsed.error.issues) },
      logContext,
    );
  }

  const { id } = await context.params;
  const plan = parsed.data.action === 'publish'
    ? await publishAssessment(id, gate.session.uid)
    : await closeAssessment(id, gate.session.uid);

  if (!plan) {
    return jsonError(requestId, 'Assessment not found', 404, 'ASSESSMENT_NOT_FOUND', undefined, logContext);
  }

  return jsonSuccess(requestId, { plan }, 200, logContext);
}
