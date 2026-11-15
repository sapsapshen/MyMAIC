import type { NextRequest } from 'next/server';
import { hasPaidTeacherAccess } from '@/lib/account';
import { jsonError, type ApiLogContext } from './api-utils';
import { getRequestSession, type SessionCookieClaims } from '@/modules/identity';

type TeacherGate = { session: SessionCookieClaims; failure: null } | { session: null; failure: Response };

/**
 * 测评相关路由共用的教师门禁。
 *
 * 角色门禁必须叠加付费权益：注册时每个人都会同时拿到 teacher 与
 * student 角色，只看角色等于对所有人放行。
 */
export async function requireTeacherAccess(
  request: NextRequest,
  requestId: string,
  logContext: ApiLogContext,
): Promise<TeacherGate> {
  const session = await getRequestSession(request);
  if (!session) {
    return {
      session: null,
      failure: jsonError(requestId, 'Authentication required', 401, 'AUTH_REQUIRED', undefined, logContext),
    };
  }

  if (!hasPaidTeacherAccess(session)) {
    return {
      session: null,
      failure: jsonError(
        requestId,
        'Teacher subscription required to design assessments.',
        403,
        'AUTH_TEACHER_REQUIRED',
        undefined,
        logContext,
      ),
    };
  }

  return { session, failure: null };
}
