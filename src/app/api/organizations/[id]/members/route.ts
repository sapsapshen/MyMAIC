/**
 * GET  /api/organizations/[id]/members — 成员与席位状态
 * POST /api/organizations/[id]/members — 分配席位（邮箱可先于账号存在）
 */

import { NextRequest } from 'next/server';
import { createRequestId, jsonError, jsonSuccess } from '@/lib/server/api-utils';
import { assignSeatBodySchema, mapZodIssues } from '@/lib/server/api-route-schemas';
import { requireOrganizationAccess } from '@/lib/server/organization-route-auth';
import { SeatLimitError, assignSeat, getOrganizationDetail } from '@/modules/organization';

export const dynamic = 'force-dynamic';

const SEAT_STATUS: Record<SeatLimitError['code'], number> = {
  SEAT_LIMIT_REACHED: 409,
  SEAT_ALREADY_ASSIGNED: 409,
  MEMBER_NOT_FOUND: 404,
};

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'organization-members-list', startMs } as const;

  const { id } = await context.params;
  const gate = await requireOrganizationAccess(request, requestId, logContext, 'org', id);
  if (gate.failure) {
    return gate.failure;
  }

  const organization = await getOrganizationDetail(id);
  if (!organization) {
    return jsonError(requestId, 'Organization not found', 404, 'ORGANIZATION_NOT_FOUND', undefined, logContext);
  }

  return jsonSuccess(requestId, { members: organization.members, seats: organization.seats }, 200, logContext);
}

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'organization-members-assign', startMs } as const;

  const { id } = await context.params;
  const gate = await requireOrganizationAccess(request, requestId, logContext, 'org', id);
  if (gate.failure) {
    return gate.failure;
  }

  const body = await request.json().catch(() => null);
  const parsed = assignSeatBodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return jsonError(
      requestId,
      'Invalid seat payload.',
      400,
      'ORGANIZATION_INVALID_PAYLOAD',
      { issues: mapZodIssues(parsed.error.issues) },
      logContext,
    );
  }

  try {
    const result = await assignSeat({
      orgId: id,
      email: parsed.data.email,
      displayName: parsed.data.displayName ?? '',
      role: parsed.data.role,
      assignedBy: gate.session.uid,
    });

    return jsonSuccess(requestId, { member: result.member, seats: result.seats }, 201, logContext);
  } catch (error) {
    if (error instanceof SeatLimitError) {
      return jsonError(
        requestId,
        error.message,
        SEAT_STATUS[error.code],
        error.code,
        undefined,
        logContext,
      );
    }
    throw error;
  }
}
