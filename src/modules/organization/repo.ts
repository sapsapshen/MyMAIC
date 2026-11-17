import { randomUUID } from 'node:crypto';
import { firstRow, query } from '@/modules/kernel';
import type {
  AcceptanceCounters,
  OrganizationStatus,
  OrganizationType,
  SeatRole,
  SeatStatus,
} from './metrics.ts';

interface OrganizationRow {
  id: string;
  name: string;
  org_type: OrganizationType;
  contact_email: string;
  plan_code: string;
  seat_quota: number;
  status: OrganizationStatus;
  valid_from: string | Date;
  valid_until: string | Date | null;
  notes: string;
  created_at: string | Date;
  updated_at: string | Date;
}

interface MemberRow {
  id: string;
  org_id: string;
  user_id: string | null;
  email: string;
  display_name: string;
  role: SeatRole;
  status: SeatStatus;
  assigned_at: string | Date;
  revoked_at: string | Date | null;
}

interface ReportRow {
  id: string;
  org_id: string;
  period_start: string | Date;
  period_end: string | Date;
  verdict: 'pass' | 'conditional' | 'fail';
  metrics: unknown;
  coverage: unknown;
  status: 'draft' | 'issued';
  notes: string;
  issued_by: string;
  created_at: string | Date;
  updated_at: string | Date;
}

function toIso(value: string | Date) {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function nullableIso(value: string | Date | null) {
  return value ? toIso(value) : null;
}

function mapOrganization(row: OrganizationRow) {
  return {
    id: row.id,
    name: row.name,
    orgType: row.org_type,
    contactEmail: row.contact_email,
    planCode: row.plan_code,
    seatQuota: row.seat_quota,
    status: row.status,
    validFrom: toIso(row.valid_from),
    validUntil: nullableIso(row.valid_until),
    notes: row.notes,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function mapMember(row: MemberRow) {
  return {
    id: row.id,
    orgId: row.org_id,
    userId: row.user_id,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
    status: row.status,
    assignedAt: toIso(row.assigned_at),
    revokedAt: nullableIso(row.revoked_at),
  };
}

function mapReport(row: ReportRow) {
  return {
    id: row.id,
    orgId: row.org_id,
    periodStart: toIso(row.period_start),
    periodEnd: toIso(row.period_end),
    verdict: row.verdict,
    metrics: row.metrics,
    coverage: row.coverage,
    status: row.status,
    notes: row.notes,
    issuedBy: row.issued_by,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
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
  const id = `org_${randomUUID()}`;
  await query(
    `
      INSERT INTO organizations(id, name, org_type, contact_email, plan_code, seat_quota, status, valid_from, valid_until, notes)
      VALUES ($1, $2, $3, LOWER($4), $5, $6, $7, $8, $9, $10)
    `,
    [
      id,
      args.name,
      args.orgType,
      args.contactEmail,
      args.planCode,
      args.seatQuota,
      args.status,
      args.validFrom,
      args.validUntil,
      args.notes,
    ],
  );
  return getOrganization(id);
}

export async function getOrganization(orgId: string) {
  const result = await query<OrganizationRow>(
    `
      SELECT id, name, org_type, contact_email, plan_code, seat_quota, status, valid_from, valid_until, notes,
             created_at, updated_at
      FROM organizations
      WHERE id = $1
      LIMIT 1
    `,
    [orgId],
  );
  const row = firstRow(result);
  return row ? mapOrganization(row) : null;
}

export async function listOrganizations(limit = 100) {
  const result = await query<OrganizationRow>(
    `
      SELECT id, name, org_type, contact_email, plan_code, seat_quota, status, valid_from, valid_until, notes,
             created_at, updated_at
      FROM organizations
      ORDER BY updated_at DESC
      LIMIT $1
    `,
    [limit],
  );
  return result.rows.map(mapOrganization);
}

export async function updateOrganization(
  orgId: string,
  patch: { seatQuota?: number; status?: OrganizationStatus; validUntil?: string | null; planCode?: string; notes?: string },
) {
  const result = await query<OrganizationRow>(
    `
      UPDATE organizations
      SET seat_quota = COALESCE($2, seat_quota),
          status = COALESCE($3, status),
          valid_until = COALESCE($4, valid_until),
          plan_code = COALESCE($5, plan_code),
          notes = COALESCE($6, notes),
          updated_at = NOW()
      WHERE id = $1
      RETURNING id, name, org_type, contact_email, plan_code, seat_quota, status, valid_from, valid_until, notes,
                created_at, updated_at
    `,
    [orgId, patch.seatQuota ?? null, patch.status ?? null, patch.validUntil ?? null, patch.planCode ?? null, patch.notes ?? null],
  );
  const row = firstRow(result);
  return row ? mapOrganization(row) : null;
}

export async function listOrganizationMembers(orgId: string) {
  const result = await query<MemberRow>(
    `
      SELECT id, org_id, user_id, email, display_name, role, status, assigned_at, revoked_at
      FROM organization_members
      WHERE org_id = $1
      ORDER BY status ASC, role ASC, assigned_at DESC
    `,
    [orgId],
  );
  return result.rows.map(mapMember);
}

export async function countAssignedSeats(orgId: string) {
  const result = await query<{ count: string | number }>(
    `
      SELECT COUNT(*) AS count
      FROM organization_members
      WHERE org_id = $1 AND status = 'assigned'
    `,
    [orgId],
  );
  return Number(firstRow(result)?.count ?? 0);
}

export async function findOrganizationMemberByEmail(orgId: string, email: string) {
  const result = await query<MemberRow>(
    `
      SELECT id, org_id, user_id, email, display_name, role, status, assigned_at, revoked_at
      FROM organization_members
      WHERE org_id = $1 AND email = LOWER($2)
      LIMIT 1
    `,
    [orgId, email],
  );
  const row = firstRow(result);
  return row ? mapMember(row) : null;
}

export async function assignOrganizationSeat(args: {
  orgId: string;
  email: string;
  displayName: string;
  role: SeatRole;
  assignedBy: string;
}) {
  // 邀请时账号可能还不存在：先按邮箱占位，注册后用 linkSeatToUser 补 user_id。
  const user = await query<{ id: string }>(
    `SELECT id FROM app_users WHERE email = LOWER($1) LIMIT 1`,
    [args.email],
  );
  const userId = firstRow(user)?.id ?? null;
  const id = `orgm_${randomUUID()}`;

  await query(
    `
      INSERT INTO organization_members(id, org_id, user_id, email, display_name, role, status, assigned_by)
      VALUES ($1, $2, $3, LOWER($4), $5, $6, 'assigned', $7)
    `,
    [id, args.orgId, userId, args.email, args.displayName, args.role, args.assignedBy],
  );

  const result = await query<MemberRow>(
    `
      SELECT id, org_id, user_id, email, display_name, role, status, assigned_at, revoked_at
      FROM organization_members
      WHERE id = $1
      LIMIT 1
    `,
    [id],
  );
  const row = firstRow(result);
  return row ? mapMember(row) : null;
}

export async function revokeOrganizationSeat(args: { orgId: string; memberId: string }) {
  const result = await query<MemberRow>(
    `
      UPDATE organization_members
      SET status = 'revoked', revoked_at = NOW()
      WHERE id = $1 AND org_id = $2 AND status = 'assigned'
      RETURNING id, org_id, user_id, email, display_name, role, status, assigned_at, revoked_at
    `,
    [args.memberId, args.orgId],
  );
  const row = firstRow(result);
  return row ? mapMember(row) : null;
}

/** 回流教师复用同一条成员记录，邮箱唯一索引才不会被历史行卡住。 */
export async function reactivateOrganizationSeat(args: { orgId: string; memberId: string; role: SeatRole }) {
  const result = await query<MemberRow>(
    `
      UPDATE organization_members
      SET status = 'assigned', role = $3, revoked_at = NULL
      WHERE id = $1 AND org_id = $2 AND status = 'revoked'
      RETURNING id, org_id, user_id, email, display_name, role, status, assigned_at, revoked_at
    `,
    [args.memberId, args.orgId, args.role],
  );
  const row = firstRow(result);
  return row ? mapMember(row) : null;
}

export async function isOrganizationAdmin(orgId: string, userId: string) {
  const result = await query<{ id: string }>(
    `
      SELECT id
      FROM organization_members
      WHERE org_id = $1 AND user_id = $2 AND role = 'admin' AND status = 'assigned'
      LIMIT 1
    `,
    [orgId, userId],
  );
  return Boolean(firstRow(result));
}

export async function memberOrgIds(userId: string) {
  const result = await query<{ org_id: string }>(
    `
      SELECT DISTINCT org_id
      FROM organization_members
      WHERE user_id = $1 AND status = 'assigned'
    `,
    [userId],
  );
  return result.rows.map((row) => row.org_id);
}

/**
 * 周期内的教学行为计数。
 *
 * 只统计已绑定账号的席位（user_id IS NOT NULL）：邮箱占位的受邀者还没有
 * 任何可核验行为，把他们算进分母会虚增"活跃度不达标"。
 */
export async function collectAcceptanceCounters(args: {
  orgId: string;
  periodStart: string;
  periodEnd: string;
}): Promise<AcceptanceCounters> {
  const memberCte = `
    WITH members AS (
      SELECT user_id
      FROM organization_members
      WHERE org_id = $1 AND status = 'assigned' AND user_id IS NOT NULL
    )
  `;

  const seats = await query<{ teacher_seats: string | number; assigned_seats: string | number }>(
    `
      SELECT
        COUNT(*) FILTER (WHERE role = 'teacher' AND status = 'assigned') AS teacher_seats,
        COUNT(*) FILTER (WHERE status = 'assigned') AS assigned_seats
      FROM organization_members
      WHERE org_id = $1
    `,
    [args.orgId],
  );
  const org = await query<{ seat_quota: number }>(
    `SELECT seat_quota FROM organizations WHERE id = $1 LIMIT 1`,
    [args.orgId],
  );

  const classrooms = await query<{ created: string | number; active_teachers: string | number }>(
    `${memberCte}
     SELECT
       COUNT(*) FILTER (WHERE c.created_at >= $2 AND c.created_at < $3) AS created,
       COUNT(DISTINCT c.owner_user_id) FILTER (
         WHERE c.updated_at >= LEAST($3 - INTERVAL '7 days', $3) AND c.updated_at < $3
       ) AS active_teachers
     FROM classrooms c
     JOIN members m ON m.user_id = c.owner_user_id
    `,
    [args.orgId, args.periodStart, args.periodEnd],
  );

  // 步骤完成度只看每个 (参与者, 步骤) 的最新一稿，旧稿只算修订。
  const assessments = await query<{
    plans: string | number;
    expected: string | number;
    submitted: string | number;
    participants: string | number;
    declared: string | number;
  }>(
    `${memberCte},
     plans AS (
       SELECT p.id, jsonb_array_length(p.items) AS item_count
       FROM assessment_plans p
       JOIN members m ON m.user_id = p.owner_user_id
       WHERE p.created_at >= $2 AND p.created_at < $3
     ),
     latest AS (
       SELECT DISTINCT ON (r.plan_id, r.participant_ref, r.step_index)
         r.plan_id, r.participant_ref, r.step_index, r.ai_declaration
       FROM assessment_responses r
       JOIN plans p ON p.id = r.plan_id
       WHERE r.submitted_at >= $2 AND r.submitted_at < $3
       ORDER BY r.plan_id, r.participant_ref, r.step_index, r.seq DESC
     )
     SELECT
       (SELECT COUNT(*) FROM plans) AS plans,
       COALESCE((SELECT SUM(item_count) FROM plans), 0) AS expected,
       (SELECT COUNT(*) FROM latest) AS submitted,
       COALESCE((SELECT COUNT(DISTINCT (plan_id, participant_ref)) FROM latest), 0) AS participants,
       COALESCE((SELECT COUNT(*) FROM latest WHERE (ai_declaration ->> 'used')::boolean), 0) AS declared
    `,
    [args.orgId, args.periodStart, args.periodEnd],
  );

  const brokenChains = await query<{ count: string | number }>(
    `
      SELECT COUNT(*) AS count
      FROM (
        SELECT r.plan_id, r.participant_ref, r.seq, r.prev_hash, r.hash,
               LAG(r.hash) OVER (PARTITION BY r.plan_id, r.participant_ref ORDER BY r.seq) AS before_hash
        FROM assessment_responses r
        JOIN assessment_plans p ON p.id = r.plan_id
        WHERE p.created_at >= $2 AND p.created_at < $3
          AND p.owner_user_id IN (
            SELECT user_id FROM organization_members
            WHERE org_id = $1 AND status = 'assigned' AND user_id IS NOT NULL
          )
      ) stepped
      WHERE COALESCE(before_hash, '') <> COALESCE(prev_hash, '')
    `,
    [args.orgId, args.periodStart, args.periodEnd],
  );

  const practice = await query<{ count: string | number }>(
    `${memberCte}
     SELECT COUNT(*) AS count
     FROM practice_attempts a
     JOIN members m ON m.user_id = a.learner_id
     WHERE a.created_at >= $2 AND a.created_at < $3
    `,
    [args.orgId, args.periodStart, args.periodEnd],
  );

  return {
    teacherSeats: Number(firstRow(seats)?.teacher_seats ?? 0),
    assignedSeats: Number(firstRow(seats)?.assigned_seats ?? 0),
    seatQuota: Number(firstRow(org)?.seat_quota ?? 0),
    classroomsCreated: Number(classrooms.rows[0]?.created ?? 0),
    activeTeachers: Number(classrooms.rows[0]?.active_teachers ?? 0),
    assessmentPlansCreated: Number(assessments.rows[0]?.plans ?? 0),
    assessmentStepsExpected: Number(assessments.rows[0]?.expected ?? 0),
    assessmentStepsSubmitted: Number(assessments.rows[0]?.submitted ?? 0),
    assessmentParticipants: Number(assessments.rows[0]?.participants ?? 0),
    aiDeclaredSteps: Number(assessments.rows[0]?.declared ?? 0),
    brokenEvidenceChains: Number(firstRow(brokenChains)?.count ?? 0),
    practiceAttempts: Number(firstRow(practice)?.count ?? 0),
    // 视频导出量没有独立表，如实留空由 coverage 标注未埋点。
    videoExports: null,
  };
}

export async function insertAcceptanceReport(args: {
  orgId: string;
  periodStart: string;
  periodEnd: string;
  verdict: 'pass' | 'conditional' | 'fail';
  metrics: unknown;
  coverage: unknown;
  notes: string;
  issuedBy: string;
}) {
  const result = await query<ReportRow>(
    `
      INSERT INTO acceptance_reports(
        id, org_id, period_start, period_end, verdict, metrics, coverage, status, notes, issued_by
      )
      VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, 'draft', $8, $9)
      ON CONFLICT (org_id, period_start, period_end)
      DO UPDATE
      SET verdict = EXCLUDED.verdict,
          metrics = EXCLUDED.metrics,
          coverage = EXCLUDED.coverage,
          notes = EXCLUDED.notes,
          issued_by = EXCLUDED.issued_by,
          -- 已签发的报告被重算后退回草稿，避免"数字变了但结论还签着"。
          status = 'draft',
          updated_at = NOW()
      RETURNING id, org_id, period_start, period_end, verdict, metrics, coverage, status, notes, issued_by,
                created_at, updated_at
    `,
    [
      `accr_${randomUUID()}`,
      args.orgId,
      args.periodStart,
      args.periodEnd,
      args.verdict,
      JSON.stringify(args.metrics),
      JSON.stringify(args.coverage),
      args.notes,
      args.issuedBy,
    ],
  );
  const row = firstRow(result);
  return row ? mapReport(row) : null;
}

export async function issueAcceptanceReport(args: { orgId: string; reportId: string }) {
  const result = await query<ReportRow>(
    `
      UPDATE acceptance_reports
      SET status = 'issued', updated_at = NOW()
      WHERE id = $1 AND org_id = $2
      RETURNING id, org_id, period_start, period_end, verdict, metrics, coverage, status, notes, issued_by,
                created_at, updated_at
    `,
    [args.reportId, args.orgId],
  );
  const row = firstRow(result);
  return row ? mapReport(row) : null;
}

export async function listAcceptanceReports(orgId: string, limit = 20) {
  const result = await query<ReportRow>(
    `
      SELECT id, org_id, period_start, period_end, verdict, metrics, coverage, status, notes, issued_by,
             created_at, updated_at
      FROM acceptance_reports
      WHERE org_id = $1
      ORDER BY period_end DESC
      LIMIT $2
    `,
    [orgId, limit],
  );
  return result.rows.map(mapReport);
}

export async function getAcceptanceReport(orgId: string, reportId: string) {
  const result = await query<ReportRow>(
    `
      SELECT id, org_id, period_start, period_end, verdict, metrics, coverage, status, notes, issued_by,
             created_at, updated_at
      FROM acceptance_reports
      WHERE id = $1 AND org_id = $2
      LIMIT 1
    `,
    [reportId, orgId],
  );
  const row = firstRow(result);
  return row ? mapReport(row) : null;
}
