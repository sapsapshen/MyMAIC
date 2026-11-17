import { evaluateAcceptance, type AcceptanceMetrics, type OrganizationStatus, type OrganizationType, type SeatRole } from './metrics.ts';
import * as repo from './repo.ts';
import { SeatLimitError, countByRole, evaluateSeatAssignment, normalizeSeatEmail, seatUtilization } from './seats.ts';

export class OrganizationAccessError extends Error {
  code: 'ORG_NOT_FOUND' | 'PERIOD_INVALID';

  constructor(code: OrganizationAccessError['code'], message: string) {
    super(message);
    this.name = 'OrganizationAccessError';
    this.code = code;
  }
}

export interface SeatSummary {
  quota: number;
  assigned: number;
  remaining: number;
  utilization: number;
  byRole: Record<SeatRole, number>;
}

export interface OrganizationDetail {
  org: NonNullable<Awaited<ReturnType<typeof repo.getOrganization>>>;
  members: Awaited<ReturnType<typeof repo.listOrganizationMembers>>;
  seats: SeatSummary;
}

export type OrganizationReport = NonNullable<Awaited<ReturnType<typeof repo.insertAcceptanceReport>>>;

async function seatSummary(orgId: string): Promise<SeatSummary | null> {
  const detail = await getOrganizationDetail(orgId);
  return detail?.seats ?? null;
}

export async function getOrganizationDetail(orgId: string): Promise<OrganizationDetail | null> {
  const org = await repo.getOrganization(orgId);
  if (!org) {
    return null;
  }

  const members = await repo.listOrganizationMembers(orgId);
  const assigned = members.filter((member) => member.status === 'assigned');

  return {
    org,
    members,
    seats: {
      quota: org.seatQuota,
      assigned: assigned.length,
      remaining: Math.max(0, org.seatQuota - assigned.length),
      utilization: seatUtilization(assigned.length, org.seatQuota),
      byRole: countByRole(assigned),
    },
  };
}

export async function createOrganization(args: {
  name: string;
  orgType: OrganizationType;
  contactEmail: string;
  planCode: string;
  seatQuota: number;
  status: OrganizationStatus;
  validFrom: string;
  validUntil: string | null;
  notes: string;
}) {
  return repo.createOrganization(args);
}

export async function updateOrganizationLimits(orgId: string, patch: {
  seatQuota?: number;
  status?: OrganizationStatus;
  validUntil?: string | null;
  planCode?: string;
  notes?: string;
}) {
  const org = await repo.getOrganization(orgId);
  if (!org) {
    return null;
  }
  return repo.updateOrganization(orgId, patch);
}

export async function assignSeat(args: {
  orgId: string;
  email: string;
  displayName: string;
  role: SeatRole;
  assignedBy: string;
}) {
  const org = await repo.getOrganization(args.orgId);
  if (!org) {
    throw new SeatLimitError('MEMBER_NOT_FOUND', 'organization not found');
  }

  const email = normalizeSeatEmail(args.email);
  const existing = await repo.findOrganizationMemberByEmail(args.orgId, email);
  const assignedCount = await repo.countAssignedSeats(args.orgId);

  evaluateSeatAssignment({
    seatQuota: org.seatQuota,
    assignedCount,
    alreadyAssigned: Boolean(existing && existing.status === 'assigned'),
  });

  if (existing && existing.status === 'revoked') {
    const revived = await repo.reactivateOrganizationSeat({
      orgId: args.orgId,
      memberId: existing.id,
      role: args.role,
    });
    return { member: revived, seats: await seatSummary(args.orgId) };
  }

  const member = await repo.assignOrganizationSeat({
    orgId: args.orgId,
    email,
    displayName: args.displayName,
    role: args.role,
    assignedBy: args.assignedBy,
  });

  return { member, seats: await seatSummary(args.orgId) };
}

export async function revokeSeat(args: { orgId: string; memberId: string }) {
  const member = await repo.revokeOrganizationSeat(args);
  return { member, seats: await seatSummary(args.orgId) };
}

/** 全局管理员或有席位的机构管理员都能管席位；其他账号一律拒绝。 */
export async function canManageOrganization(subject: { uid: string; roles: string[] }, orgId: string) {
  if (subject.roles.includes('admin')) {
    return true;
  }
  return repo.isOrganizationAdmin(orgId, subject.uid);
}

export async function generateAcceptanceReport(args: {
  orgId: string;
  periodStart: string;
  periodEnd: string;
  notes: string;
  issuedBy: string;
}): Promise<{ report: OrganizationReport; metrics: AcceptanceMetrics } | null> {
  const start = Date.parse(args.periodStart);
  const end = Date.parse(args.periodEnd);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    throw new OrganizationAccessError('PERIOD_INVALID', 'report period must be a valid range');
  }

  const org = await repo.getOrganization(args.orgId);
  if (!org) {
    return null;
  }

  const counters = await repo.collectAcceptanceCounters({
    orgId: args.orgId,
    periodStart: new Date(start).toISOString(),
    periodEnd: new Date(end).toISOString(),
  });
  const metrics = evaluateAcceptance({
    counters,
    periodStart: new Date(start).toISOString(),
    periodEnd: new Date(end).toISOString(),
  });

  const report = await repo.insertAcceptanceReport({
    orgId: args.orgId,
    periodStart: metrics.generatedFrom.periodStart,
    periodEnd: metrics.generatedFrom.periodEnd,
    verdict: metrics.verdict.verdict,
    metrics,
    coverage: metrics.coverage,
    notes: args.notes,
    issuedBy: args.issuedBy,
  });

  if (!report) {
    return null;
  }
  return { report, metrics };
}

export async function issueAcceptanceReport(args: { orgId: string; reportId: string }) {
  return repo.issueAcceptanceReport(args);
}

export async function listAcceptanceReports(orgId: string) {
  return repo.listAcceptanceReports(orgId);
}

export async function listOrganizations(limit?: number) {
  return repo.listOrganizations(limit);
}

export async function memberOrganizations(userId: string) {
  const orgIds = await repo.memberOrgIds(userId);
  const details = await Promise.all(orgIds.map((orgId) => getOrganizationDetail(orgId)));
  return details.filter((detail): detail is OrganizationDetail => detail !== null);
}
