/**
 * POST /api/assessment/plans/[id]/observations — 教师登记现场追问结论
 *
 * 口头追问没有学生侧留痕，只能由教师签名记录；记录人写入 recorded_by，
 * 这样机构验收时能区分"学生自述"与"教师观察"两类证据。
 */

import { NextRequest } from 'next/server';
import { createRequestId, jsonError, jsonSuccess } from '@/lib/server/api-utils';
import {
  assessmentObservationBodySchema,
  mapZodIssues,
} from '@/lib/server/api-route-schemas';
import { requireTeacherAccess } from '@/lib/server/assessment-route-auth';
import { recordOralObservation } from '@/modules/assessment';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'assessment-observations', startMs } as const;

  const gate = await requireTeacherAccess(request, requestId, logContext);
  if (gate.failure) {
    return gate.failure;
  }

  const body = await request.json().catch(() => null);
  const parsed = assessmentObservationBodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return jsonError(
      requestId,
      'Invalid observation payload.',
      400,
      'ASSESSMENT_INVALID_PAYLOAD',
      { issues: mapZodIssues(parsed.error.issues) },
      logContext,
    );
  }

  const { id } = await context.params;
  const observation = await recordOralObservation({
    planId: id,
    ownerUserId: gate.session.uid,
    participantRef: parsed.data.participantRef,
    itemId: parsed.data.itemId,
    verdict: parsed.data.verdict,
    note: parsed.data.note ?? '',
  });

  if (!observation) {
    return jsonError(requestId, 'Assessment not found', 404, 'ASSESSMENT_NOT_FOUND', undefined, logContext);
  }

  return jsonSuccess(requestId, { observation }, 201, logContext);
}
