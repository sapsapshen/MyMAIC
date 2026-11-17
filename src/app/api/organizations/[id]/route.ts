/**
 * GET  /api/organizations/[id] — 机构详情（席位使用情况 + 成员）
 * POST /api/organizations/[id] — { action: 'update', ... } 改额度 / 状态 / 有效期 / 备注
 *
 * 没有走 PATCH：proxy 只放行 GET/POST/DELETE/OPTIONS，改用 POST + action。
 */

import { NextRequest } from 'next/server';
import { createRequestId, jsonError, jsonSuccess } from '@/lib/server/api-utils';
import { mapZodIssues, updateOrganizationBodySchema } from '@/lib/server/api-route-schemas';
import { requireOrganizationAccess } from '@/lib/server/organization-route-auth';
import { getOrganizationDetail, updateOrganizationLimits } from '@/modules/organization';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'organization-detail', startMs } as const;

  const { id } = await context.params;
  const gate = await requireOrganizationAccess(request, requestId, logContext, 'org', id);
  if (gate.failure) {
    return gate.failure;
  }

  const organization = await getOrganizationDetail(id);
  if (!organization) {
    return jsonError(requestId, 'Organization not found', 404, 'ORGANIZATION_NOT_FOUND', undefined, logContext);
  }

  return jsonSuccess(requestId, { organization }, 200, logContext);
}

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'organization-update', startMs } as const;

  const { id } = await context.params;
  const gate = await requireOrganizationAccess(request, requestId, logContext, 'org', id);
  if (gate.failure) {
    return gate.failure;
  }

  const body = await request.json().catch(() => null);
  const parsed = updateOrganizationBodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return jsonError(
      requestId,
      'Invalid organization update payload.',
      400,
      'ORGANIZATION_INVALID_PAYLOAD',
      { issues: mapZodIssues(parsed.error.issues) },
      logContext,
    );
  }

  const organization = await updateOrganizationLimits(id, {
    seatQuota: parsed.data.seatQuota,
    status: parsed.data.status,
    validUntil: parsed.data.validUntil,
    planCode: parsed.data.planCode,
    notes: parsed.data.notes,
  });

  if (!organization) {
    return jsonError(requestId, 'Organization not found', 404, 'ORGANIZATION_NOT_FOUND', undefined, logContext);
  }

  return jsonSuccess(requestId, { organization }, 200, logContext);
}
