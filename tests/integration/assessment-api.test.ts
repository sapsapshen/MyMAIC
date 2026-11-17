import assert from 'node:assert/strict';
import test from 'node:test';
import { NextRequest } from 'next/server';
import { GET as listPlans, POST as createPlan } from '@/app/api/assessment/plans/route';
import { POST as setPlanStatus } from '@/app/api/assessment/plans/[id]/route';
import { GET as readEvidence } from '@/app/api/assessment/plans/[id]/evidence/route';
import { POST as recordObservation } from '@/app/api/assessment/plans/[id]/observations/route';
import { GET as joinRoom, POST as submitRoom } from '@/app/api/assessment/room/[roomCode]/route';
import { createAssessmentBodySchema } from '@/lib/server/api-route-schemas';

const BASE_URL = 'http://localhost:8881';

function request(path: string, method: string, body?: unknown): NextRequest {
  return new NextRequest(`${BASE_URL}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function params<T extends Record<string, string>>(value: T) {
  return { params: Promise.resolve(value) as Promise<T> };
}

async function code(response: Response) {
  const payload = (await response.json().catch(() => null)) as { code?: string } | null;
  return payload?.code ?? null;
}

test('教师端测评接口一律要求登录', async () => {
  const routes = await Promise.all([
    listPlans(request('/api/assessment/plans', 'GET')),
    createPlan(request('/api/assessment/plans', 'POST')),
    setPlanStatus(request('/api/assessment/plans/x', 'POST'), params({ id: 'x' })),
    readEvidence(request('/api/assessment/plans/x/evidence', 'GET'), params({ id: 'x' })),
    recordObservation(request('/api/assessment/plans/x/observations', 'POST'), params({ id: 'x' })),
  ]);

  for (const response of routes) {
    assert.equal(response.status, 401);
    assert.equal(await code(response), 'AUTH_REQUIRED');
  }
});

test('房间码校验在读库之前就完成', async () => {
  // 草稿不可猜码访问；错码与缺身份都必须在触库前被挡掉。
  const badCode = await joinRoom(request('/api/assessment/room/BA1D', 'GET'), params({ roomCode: 'BA1D' }));
  assert.equal(badCode.status, 404);
  assert.equal(await code(badCode), 'ASSESSMENT_ROOM_NOT_FOUND');

  const noParticipant = await joinRoom(request('/api/assessment/room/ABCDEF', 'GET'), params({ roomCode: 'ABCDEF' }));
  assert.equal(noParticipant.status, 400);
  assert.equal(await code(noParticipant), 'ASSESSMENT_PARTICIPANT_REQUIRED');
});

test('学生提交缺少必填字段时返回结构化 issue', async () => {
  const response = await submitRoom(
    request('/api/assessment/room/ABCDEF', 'POST', { participantRef: 'S1' }),
    params({ roomCode: 'ABCDEF' }),
  );

  assert.equal(response.status, 400);
  const payload = (await response.json()) as { code?: string; issues?: Array<{ path: string }> };
  assert.equal(payload.code, 'ASSESSMENT_INVALID_PAYLOAD');
  assert.ok((payload.issues ?? []).some((issue) => issue.path === 'stepIndex'));
  assert.ok((payload.issues ?? []).some((issue) => issue.path === 'content'));
});

test('出题契约：主题必填、时长有边界', () => {
  const missing = createAssessmentBodySchema.safeParse({ kind: 'in_class_process' });
  assert.equal(missing.success, false);
  assert.ok(missing.error.issues.some((issue) => issue.path.join('.') === 'topic'));

  const oversized = createAssessmentBodySchema.safeParse({
    kind: 'draft_chain',
    topic: 'x'.repeat(300),
    durationMinutes: 600,
  });
  assert.equal(oversized.success, false);
  const paths = oversized.error.issues.map((issue) => issue.path.join('.'));
  assert.ok(paths.includes('topic'));
  assert.ok(paths.includes('durationMinutes'));
});
