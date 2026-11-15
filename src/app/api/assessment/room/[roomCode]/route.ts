/**
 * 学生侧（凭房间码，不需要账号）。
 *
 * GET  /api/assessment/room/[roomCode]?participant=<自报标签> — 取卷与本人已提交步骤
 * POST /api/assessment/room/[roomCode] — 提交某一步（追加式修订）
 *
 * 房间码就是访问凭据，所以两个方法都按 IP 限速；只有已发布/已收卷的
 * 测评会被取出，草稿不可通过猜码访问。
 */

import { NextRequest } from 'next/server';
import { checkRateLimit, createRequestId, getClientIp, jsonError, jsonSuccess } from '@/lib/server/api-utils';
import { assessmentSubmissionBodySchema, mapZodIssues } from '@/lib/server/api-route-schemas';
import {
  AssessmentSubmissionError,
  isValidRoomCode,
  loadStudentRoom,
  normalizeRoomCode,
  submitStudentStep,
} from '@/modules/assessment';

export const dynamic = 'force-dynamic';

const SUBMISSION_STATUS: Record<AssessmentSubmissionError['code'], number> = {
  PLAN_NOT_FOUND: 404,
  PLAN_CLOSED: 409,
  STEP_NOT_FOUND: 400,
};

export async function GET(request: NextRequest, context: { params: Promise<{ roomCode: string }> }) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'assessment-room-read', startMs } as const;

  const { roomCode } = await context.params;
  const normalized = normalizeRoomCode(roomCode);
  if (!isValidRoomCode(normalized)) {
    return jsonError(requestId, 'Invalid room code', 404, 'ASSESSMENT_ROOM_NOT_FOUND', undefined, logContext);
  }

  const participant = request.nextUrl.searchParams.get('participant')?.trim() ?? '';
  if (!participant || participant.length > 80) {
    return jsonError(
      requestId,
      'participant query is required (1-80 chars)',
      400,
      'ASSESSMENT_PARTICIPANT_REQUIRED',
      undefined,
      logContext,
    );
  }

  const ip = getClientIp(request);
  const rate = checkRateLimit({ key: 'assessment-room-read', identifier: ip, limit: 120, windowMs: 60_000 });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  const room = await loadStudentRoom(normalized, participant);
  if (!room) {
    return jsonError(requestId, 'Assessment room not found', 404, 'ASSESSMENT_ROOM_NOT_FOUND', undefined, logContext);
  }

  return jsonSuccess(requestId, { room }, 200, logContext);
}

export async function POST(request: NextRequest, context: { params: Promise<{ roomCode: string }> }) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'assessment-room-submit', startMs } as const;

  const { roomCode } = await context.params;
  const normalized = normalizeRoomCode(roomCode);
  if (!isValidRoomCode(normalized)) {
    return jsonError(requestId, 'Invalid room code', 404, 'ASSESSMENT_ROOM_NOT_FOUND', undefined, logContext);
  }

  const ip = getClientIp(request);
  const rate = checkRateLimit({ key: 'assessment-room-submit', identifier: ip, limit: 60, windowMs: 60_000 });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  const body = await request.json().catch(() => null);
  const parsed = assessmentSubmissionBodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return jsonError(
      requestId,
      'Invalid submission payload.',
      400,
      'ASSESSMENT_INVALID_PAYLOAD',
      { issues: mapZodIssues(parsed.error.issues) },
      logContext,
    );
  }

  try {
    const result = await submitStudentStep({
      roomCode: normalized,
      participantRef: parsed.data.participantRef,
      stepIndex: parsed.data.stepIndex,
      content: parsed.data.content,
      aiDeclaration: {
        used: parsed.data.aiDeclaration.used,
        tools: parsed.data.aiDeclaration.tools ?? [],
        notes: parsed.data.aiDeclaration.notes ?? '',
      },
    });

    return jsonSuccess(requestId, { submission: result }, 201, logContext);
  } catch (error) {
    if (error instanceof AssessmentSubmissionError) {
      return jsonError(
        requestId,
        error.message,
        SUBMISSION_STATUS[error.code],
        `ASSESSMENT_${error.code}`,
        undefined,
        logContext,
      );
    }
    throw error;
  }
}
