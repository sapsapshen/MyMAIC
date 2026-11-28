import { NextRequest } from 'next/server';
import { createRequestId, jsonError, jsonSuccess } from '@/lib/server/api-utils';
import { firstRow, query } from '@/modules/kernel';
import type { ClassroomPayload } from '@/lib/types';

interface RouteContext {
  params: Promise<{ token: string }>;
}

/**
 * Public, read-only classroom payload behind a share token.
 * No session: the token is the capability, and the response deliberately omits
 * learner data, videos and any owner-only fields.
 */
export async function GET(_request: NextRequest, context: RouteContext) {
  const requestId = createRequestId();
  const { token } = await context.params;
  if (!/^shr_[a-f0-9]{36}$/.test(token)) {
    return jsonError(requestId, 'Not found.', 404, 'SHARE_NOT_FOUND');
  }
  const result = await query<{ payload: ClassroomPayload; author: string | null }>(
    `SELECT c.payload, u.display_name AS author
       FROM classrooms c
       JOIN app_users u ON u.id = c.owner_user_id
      WHERE c.share_token = $1
      LIMIT 1`,
    [token],
  );
  const row = firstRow(result);
  if (!row) return jsonError(requestId, 'Not found.', 404, 'SHARE_NOT_FOUND');

  const classroom = row.payload;
  return jsonSuccess(requestId, {
    classroom: {
      id: classroom.id,
      title: classroom.title,
      subject: classroom.subject,
      updatedAt: classroom.updatedAt,
      agents: classroom.agents,
      scenes: (classroom.scenes ?? []).map((scene) => ({
        id: scene.id,
        title: scene.title,
        summary: scene.summary,
        beats: scene.beats,
        
      })),
    },
    author: row.author || '',
  }, 200);
}
