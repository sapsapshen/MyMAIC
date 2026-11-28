import { NextRequest } from 'next/server';
import { createRequestId, jsonError, jsonSuccess } from '@/lib/server/api-utils';
import { getRequestSession } from '@/modules/identity';
import { firstRow, query } from '@/modules/kernel';

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * Per-class learning insight: one row per member, counting quiz attempts on the
 * classrooms assigned to this class. Before this, the teacher saw only a member
 * count, which is why the report called the class loop incomplete.
 */
export async function GET(request: NextRequest, context: RouteContext) {
  const requestId = createRequestId();
  const session = await getRequestSession(request);
  if (!session) return jsonError(requestId, 'Please sign in.', 401, 'AUTH_NOT_AUTHENTICATED');
  const { id } = await context.params;

  const owned = await query<{ id: string }>(
    `SELECT id FROM classes WHERE id = $1 AND owner_user_id = $2 LIMIT 1`,
    [id, session.uid],
  );
  if (!firstRow(owned)) return jsonError(requestId, 'Class not found.', 404, 'CLASS_NOT_FOUND');

  const result = await query<{
    user_id: string;
    display_name: string | null;
    email: string;
    joined_at: string | Date;
    attempts: string;
    average: string | null;
  }>(
    `SELECT m.user_id,
            u.display_name,
            u.email,
            m.joined_at,
            COUNT(q.id)::text AS attempts,
            COALESCE(AVG(q.percentage), 0)::text AS average
       FROM class_members m
       JOIN app_users u ON u.id = m.user_id
       LEFT JOIN classroom_quiz_attempts q
         ON q.learner_id = m.user_id
        AND q.classroom_id IN (SELECT classroom_id FROM class_assignments WHERE class_id = $1)
      WHERE m.class_id = $1 AND m.role = 'student'
      GROUP BY m.user_id, u.display_name, u.email, m.joined_at
      ORDER BY m.joined_at ASC`,
    [id],
  );

  return jsonSuccess(requestId, {
    members: result.rows.map((row) => ({
      userId: row.user_id,
      name: row.display_name || row.email.split('@')[0],
      email: row.email,
      joinedAt: new Date(row.joined_at).getTime(),
      attempts: Number(row.attempts) || 0,
      average: Math.round(Number(row.average) || 0),
    })),
  }, 200);
}
