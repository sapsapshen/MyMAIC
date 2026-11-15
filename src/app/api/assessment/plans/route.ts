/**
 * POST /api/assessment/plans — 生成一份 AI 抗性测评（草稿）
 * GET  /api/assessment/plans — 当前教师自己的测评列表
 *
 * 教师门禁叠加付费权益：注册即双角色，只看角色等于对所有人放行。
 */

import { NextRequest } from 'next/server';
import { checkRateLimit, createRequestId, getClientIp, jsonError, jsonSuccess } from '@/lib/server/api-utils';
import {
  createAssessmentBodySchema,
  mapZodIssues,
} from '@/lib/server/api-route-schemas';
import { requireTeacherAccess } from '@/lib/server/assessment-route-auth';
import { createAssessment, listOwnedAssessments } from '@/modules/assessment';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'assessment-plans-list', startMs } as const;

  const gate = await requireTeacherAccess(request, requestId, logContext);
  if (gate.failure) {
    return gate.failure;
  }

  const plans = await listOwnedAssessments(gate.session.uid);
  return jsonSuccess(requestId, { plans }, 200, logContext);
}

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'assessment-plans-create', startMs } as const;

  const gate = await requireTeacherAccess(request, requestId, logContext);
  if (gate.failure) {
    return gate.failure;
  }

  const ip = getClientIp(request);
  const rate = checkRateLimit({ key: 'assessment-plans-create', identifier: ip, limit: 20, windowMs: 60_000 });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  const body = await request.json().catch(() => null);
  const parsed = createAssessmentBodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return jsonError(
      requestId,
      'Invalid assessment payload.',
      400,
      'ASSESSMENT_INVALID_PAYLOAD',
      { issues: mapZodIssues(parsed.error.issues) },
      logContext,
    );
  }

  const plan = await createAssessment({
    ownerUserId: gate.session.uid,
    kind: parsed.data.kind,
    topic: parsed.data.topic,
    outline: parsed.data.outline,
    subject: parsed.data.subject,
    durationMinutes: parsed.data.durationMinutes,
    aiPolicy: parsed.data.aiPolicy,
    language: parsed.data.language ?? gate.session.language,
    classroomId: parsed.data.classroomId ?? null,
  });

  return jsonSuccess(requestId, { plan }, 201, logContext);
}
