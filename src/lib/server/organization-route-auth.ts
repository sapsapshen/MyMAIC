import type { NextRequest } from 'next/server';
import { isAdminSubject } from '@/lib/account';
import { jsonError, type ApiLogContext } from './api-utils';
import { getRequestSession, type SessionCookieClaims } from '@/modules/identity';
import { canManageOrganization } from '@/modules/organization';

type OrgGate = { session: SessionCookieClaims; failure: null } | { session: null; failure: Response };

/**
 * 机构后台的三种访问范围。
 *
 * - list：任何登录者都能读"自己所属机构"，平台管理员读全部。机构成员里
 *   大部分是普通教师，他们也需要看到自己的席位。
 * - platformAdmin：新建机构合同 = 动合同与额度，只有平台管理员。
 * - org：改某个机构的席位与验收报告，平台管理员或该机构的席位管理员。
 *   机构管理员来自席位表而不是角色表：学校自己指定的管理员不该拿到平台级
 *   admin 角色，但他必须能给自己机构分配席位、发验收报告。
 */
export async function requireOrganizationAccess(
  request: NextRequest,
  requestId: string,
  logContext: ApiLogContext,
  scope: 'list' | 'platformAdmin' | 'org' = 'org',
  orgId?: string,
): Promise<OrgGate> {
  const session = await getRequestSession(request);
  if (!session) {
    return {
      session: null,
      failure: jsonError(requestId, 'Authentication required', 401, 'AUTH_REQUIRED', undefined, logContext),
    };
  }

  if (scope === 'list') {
    return { session, failure: null };
  }

  if (isAdminSubject(session)) {
    return { session, failure: null };
  }

  if (scope === 'org' && orgId && (await canManageOrganization({ uid: session.uid, roles: session.roles }, orgId))) {
    return { session, failure: null };
  }

  return {
    session: null,
    failure: jsonError(
      requestId,
      scope === 'org' ? 'Organization administrator access required.' : 'Administrator access required.',
      403,
      scope === 'org' ? 'AUTH_ORG_ADMIN_REQUIRED' : 'AUTH_ADMIN_REQUIRED',
      undefined,
      logContext,
    ),
  };
}
