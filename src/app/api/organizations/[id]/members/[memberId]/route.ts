/**
 * DELETE /api/organizations/[id]/members/[memberId] — 收回席位
 *
 * 收回是软删除（status='revoked'）：历史课堂与测评证据还挂在这个账号上，
 * 硬删成员行会让上一周期的验收报告无法复算。
 */

import { NextRequest } from 'next/server';
import { createRequestId, jsonError, jsonSuccess } from '@/lib/server/api-utils';
import { requireOrganizationAccess } from '@/lib/server/organization-route-auth';
import { revokeSeat } from '@/modules/organization';

export const dynamic = 'force-dynamic';

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string; memberId: string }> },
) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'organization-members-revoke', startMs } as const;

  const { id, memberId } = await context.params;
  const gate = await requireOrganizationAccess(request, requestId, logContext, 'org', id);
  if (gate.failure) {
    return gate.failure;
  }

  const result = await revokeSeat({ orgId: id, memberId });
  if (!result.member) {
    return jsonError(requestId, 'Seat not found', 404, 'SEAT_NOT_FOUND', undefined, logContext);
  }

  return jsonSuccess(requestId, { member: result.member, seats: result.seats }, 200, logContext);
}
