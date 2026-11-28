import { randomBytes } from 'node:crypto';
import { NextRequest } from 'next/server';
import { createRequestId, jsonError, jsonSuccess, parseJsonBody } from '@/lib/server/api-utils';
import { getRequestSession } from '@/modules/identity';
import { query } from '@/modules/kernel';

/**
 * Record one classroom quiz result. The dashboard already counts
 * `practice_attempts`, but those rows are tied to a learning-path node; a quiz
 * launched from a classroom has none. Without this table the "practice
 * attempts" number could never move.
 */
export async function POST(request: NextRequest) {
  const requestId = createRequestId();
  const session = await getRequestSession(request);
  if (!session) {
    return jsonError(requestId, 'Please sign in.', 401, 'AUTH_NOT_AUTHENTICATED');
  }
  const body = await parseJsonBody<{
    classroomId?: string;
    score?: number;
    totalPoints?: number;
    percentage?: number;
  }>(request);
  if (!body?.classroomId) {
    return jsonError(requestId, 'Missing classroomId.', 400, 'QUIZ_ATTEMPT_INVALID');
  }
  const score = Number(body.score ?? 0);
  const totalPoints = Number(body.totalPoints ?? 0);
  const percentage = Math.max(0, Math.min(100, Math.round(Number(body.percentage ?? 0))));
  if (!Number.isFinite(score) || !Number.isFinite(totalPoints) || totalPoints <= 0) {
    return jsonError(requestId, 'Invalid score.', 400, 'QUIZ_ATTEMPT_INVALID');
  }

  await query(
    `INSERT INTO classroom_quiz_attempts
       (id, learner_id, classroom_id, score, total_points, percentage)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [`qza_${randomBytes(8).toString('hex')}`, session.uid, body.classroomId.slice(0, 120), score, totalPoints, percentage],
  );

  return jsonSuccess(requestId, { recorded: true }, 201);
}
