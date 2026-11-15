import assert from 'node:assert/strict';
import test from 'node:test';
import { NextRequest } from 'next/server';
import {
  GET as listOrganizations,
  POST as createOrganization,
} from '@/app/api/organizations/route';
import { GET as readOrganization } from '@/app/api/organizations/[id]/route';
import { GET as listMembers, POST as assignMember } from '@/app/api/organizations/[id]/members/route';
import { DELETE as revokeMember } from '@/app/api/organizations/[id]/members/[memberId]/route';
import { GET as listReports, POST as generateReport } from '@/app/api/organizations/[id]/reports/route';
import { POST as issueReport } from '@/app/api/organizations/[id]/reports/[reportId]/route';
import {
  acceptanceReportBodySchema,
  assignSeatBodySchema,
  createOrganizationBodySchema,
  updateOrganizationBodySchema,
} from '@/lib/server/api-route-schemas';

const BASE_URL = 'http://localhost:8881';

function request(path: string, method: string, body?: unknown): NextRequest {
  return new NextRequest(`${BASE_URL}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function codeOf(response: Response) {
  const payload = (await response.json().catch(() => null)) as { code?: string } | null;
  return payload?.code ?? null;
}

test('机构后台的所有接口都先要求登录', async () => {
  const responses = await Promise.all([
    listOrganizations(request('/api/organizations', 'GET')),
    createOrganization(request('/api/organizations', 'POST')),
    readOrganization(request('/api/organizations/org_1', 'GET'), { params: Promise.resolve({ id: 'org_1' }) }),
    listMembers(request('/api/organizations/org_1/members', 'GET'), { params: Promise.resolve({ id: 'org_1' }) }),
    assignMember(request('/api/organizations/org_1/members', 'POST'), { params: Promise.resolve({ id: 'org_1' }) }),
    revokeMember(request('/api/organizations/org_1/members/orgm_1', 'DELETE'), {
      params: Promise.resolve({ id: 'org_1', memberId: 'orgm_1' }),
    }),
    listReports(request('/api/organizations/org_1/reports', 'GET'), { params: Promise.resolve({ id: 'org_1' }) }),
    generateReport(request('/api/organizations/org_1/reports', 'POST'), { params: Promise.resolve({ id: 'org_1' }) }),
    issueReport(request('/api/organizations/org_1/reports/accr_1', 'POST'), {
      params: Promise.resolve({ id: 'org_1', reportId: 'accr_1' }),
    }),
  ]);

  for (const response of responses) {
    assert.equal(response.status, 401);
    assert.equal(await codeOf(response), 'AUTH_REQUIRED');
  }
});

test('建机构契约：名称、邮箱与额度都有边界', () => {
  const missing = createOrganizationBodySchema.safeParse({ orgType: 'school', seatQuota: 10 });
  assert.equal(missing.success, false);
  const paths = missing.error.issues.map((issue) => issue.path.join('.'));
  assert.ok(paths.includes('name'));
  assert.ok(paths.includes('contactEmail'));

  const oversized = createOrganizationBodySchema.safeParse({
    name: 'x',
    orgType: 'school',
    contactEmail: 'not-an-email',
    seatQuota: 99999,
  });
  assert.equal(oversized.success, false);
});

test('席位契约：角色必须是三选一，邮箱必须合法', () => {
  assert.equal(assignSeatBodySchema.safeParse({ email: 'a@b.co', role: 'teacher' }).success, true);
  assert.equal(assignSeatBodySchema.safeParse({ email: 'a@b.co', role: 'auditor' }).success, false);
  assert.equal(assignSeatBodySchema.safeParse({ email: 'nope', role: 'student' }).success, false);
});

test('改额度契约：负数与超额都挡掉，并且只认 update 动作', () => {
  assert.equal(updateOrganizationBodySchema.safeParse({ action: 'update', seatQuota: -1 }).success, false);
  assert.equal(updateOrganizationBodySchema.safeParse({ action: 'update', seatQuota: 50000 }).success, false);
  assert.equal(updateOrganizationBodySchema.safeParse({ action: 'freeze' }).success, false);
  assert.equal(updateOrganizationBodySchema.safeParse({ action: 'update', validUntil: null }).success, true);
});

test('验收报告契约：周期必须是可解析日期字符串', () => {
  assert.equal(
    acceptanceReportBodySchema.safeParse({
      periodStart: '2026-10-01',
      periodEnd: '2026-11-01T00:00:00.000Z',
    }).success,
    true,
  );
  assert.equal(
    acceptanceReportBodySchema.safeParse({ periodStart: 'October', periodEnd: '2026-11-01' }).success,
    false,
  );
});
