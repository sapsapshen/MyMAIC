/**
 * POST /api/organizations — 新建机构合同（仅平台管理员）
 * GET  /api/organizations — 平台管理员看全部；机构管理员只看自己所属机构
 */

import { NextRequest } from 'next/server';
import { createRequestId, jsonError, jsonSuccess } from '@/lib/server/api-utils';
import { createOrganizationBodySchema, mapZodIssues } from '@/lib/server/api-route-schemas';
import { requireOrganizationAccess } from '@/lib/server/organization-route-auth';
import { createOrganization, getOrganizationDetail, listOrganizations, memberOrganizations } from '@/modules/organization';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'organizations-list', startMs } as const;

  const gate = await requireOrganizationAccess(request, requestId, logContext, 'list');
  if (gate.failure) {
    return gate.failure;
  }

  if (gate.session.roles.includes('admin')) {
    const organizations = await listOrganizations();
    const details = await Promise.all(organizations.map((org) => getOrganizationDetail(org.id)));
    return jsonSuccess(requestId, { organizations: details.filter(Boolean) }, 200, logContext);
  }

  const mine = await memberOrganizations(gate.session.uid);
  return jsonSuccess(requestId, { organizations: mine }, 200, logContext);
}

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'organizations-create', startMs } as const;

  // 新建机构合同会动额度与合同条款，只有平台管理员能做。
  const gate = await requireOrganizationAccess(request, requestId, logContext, 'platformAdmin');
  if (gate.failure) {
    return gate.failure;
  }

  const body = await request.json().catch(() => null);
  const parsed = createOrganizationBodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return jsonError(
      requestId,
      'Invalid organization payload.',
      400,
      'ORGANIZATION_INVALID_PAYLOAD',
      { issues: mapZodIssues(parsed.error.issues) },
      logContext,
    );
  }

  const created = await createOrganization({
    name: parsed.data.name,
    orgType: parsed.data.orgType,
    contactEmail: parsed.data.contactEmail,
    planCode: parsed.data.planCode ?? 'org-standard',
    seatQuota: parsed.data.seatQuota,
    status: parsed.data.status ?? 'trial',
    validFrom: parsed.data.validFrom ?? new Date().toISOString(),
    validUntil: parsed.data.validUntil ?? null,
    notes: parsed.data.notes ?? '',
  });

  if (!created) {
    return jsonError(requestId, 'Organization vanished after insert', 500, 'ORGANIZATION_CREATE_FAILED', undefined, logContext);
  }

  const detail = await getOrganizationDetail(created.id);
  return jsonSuccess(requestId, { organization: detail }, 201, logContext);
}
