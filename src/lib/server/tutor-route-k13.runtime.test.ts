/**
 * K-13 回归：`/api/tutor` POST 的画像来源必须是会话身份（`claims.uid`），
 * 不能是 body 自报的 `learnerId`。
 *
 * 缺陷形态（HEAD `4505c5e`）：鉴权用 `claims.uid`、计费按 `claims.uid`，
 * 但 `generateReviewQuiz(data.learnerId, …)` / `startDiagnosis(data.learnerId, …)`
 * 用 body —— 登录用户 A 花自己的额度，读 B 的画像（技能/误区/教学偏好）。
 *
 * 本文件的三条：
 *   1. 跨 learner 请求必须 403（`LEARNER_MISMATCH`），不被静默改写；
 *   2. 跨 learner 请求的 LLM messages 里不得出现 B 的身份标记（越权读取的正面证据）；
 *   3. 正向对照：body learnerId == claims.uid → 200 且块里是 A 的身份（证明功能没被砍）。
 *
 * 报告顺序要求「改前先红」：修之前本文件必须红在「status 200 + B 标记出现」。
 */

import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { NextRequest } from 'next/server';

// 必须在动态 import 应用代码之前设置：runtime-paths 在模块加载时就算 DATA_DIR。
process.env.MYMAIC_DATA_DIR = path.join(os.tmpdir(), `mymaic-k13-${process.pid}`);
process.env.DATABASE_URL = 'postgres://k13@127.0.0.1:1/k13_unused';
process.env.DEEPSEEK_API_KEY = 'k13-test-key';
process.env.DEEPSEEK_BASE_URL = 'http://127.0.0.1:1/v1';

const LEARNER_A = 'k13-learner-a';
const LEARNER_B = 'k13-learner-b';
const MARKER_A = 'K13_IDENTITY_A';
const MARKER_B = 'K13_IDENTITY_B';

// ---------- pg 桩：只为会话、用户、两个 learner 的 prefs 作答 ----------

const prefsRow = (learnerId: string, identitySummary: string) => ({
  learner_id: learnerId,
  identity_summary: identitySummary,
  existing_skills: ['Python'],
  domain_levels: {},
  teaching_style: '先给例子',
  effective_methods: [],
  ineffective_methods: [],
  example_preference: null,
  available_hours_per_week: 4,
  pace: 'steady',
  common_sticking_points: [],
  cross_subject_observations: null,
});

function fakeQuery(text: string, params: unknown[] = []) {
  const sql = String(text).replace(/\s+/g, ' ').toLowerCase();
  const rows: Record<string, unknown>[] = [];

  if (sql.includes('from learner_teaching_prefs')) {
    if (params[0] === LEARNER_A) rows.push(prefsRow(LEARNER_A, MARKER_A));
    else if (params[0] === LEARNER_B) rows.push(prefsRow(LEARNER_B, MARKER_B));
  } else if (sql.includes('from user_sessions')) {
    if (typeof params[0] === 'string' && typeof params[1] === 'string') rows.push({ id: params[0] });
  } else if (sql.includes('from app_users u')) {
    if (typeof params[0] === 'string') {
      rows.push({
        id: params[0],
        email: 'k13@example.test',
        display_name: 'K13',
        preferred_language: 'zh-CN',
        roles: ['learner'],
        // 必须是 normalizeEntitlements 的白名单值（teacher | student）——
        // 自造一个 'lesson' 会被过滤成 []，正向对照就会先撞 402 而不是 200。
        entitlements: ['student'],
      });
    }
  }

  return { rows, rowCount: rows.length };
}

(globalThis as unknown as { __mymaicPgPool?: unknown }).__mymaicPgPool = {
  query: async (text: string, params?: unknown[]) => fakeQuery(text, params),
};

// ---------- LLM 桩：记录 messages ----------

interface CapturedMessage {
  role: string;
  content: string;
}

const captured: Array<{ messages: CapturedMessage[] }> = [];

function installFetchStub(): () => void {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (_input: unknown, init?: { body?: unknown }) => {
    const raw = typeof init?.body === 'string' ? init.body : '{}';
    const body = JSON.parse(raw) as { messages?: CapturedMessage[] };
    captured.push({ messages: body.messages ?? [] });
    return new Response(
      JSON.stringify({ choices: [{ message: { content: '{"questions":[]}' } }] }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  }) as unknown as typeof fetch;
  return () => { globalThis.fetch = realFetch; };
}

async function tutorRequest(body: unknown, cookie?: string): Promise<NextRequest> {
  return new NextRequest('http://localhost/api/tutor', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(body),
  });
}

async function cookieFor(uid: string): Promise<string> {
  const { serializeSessionClaims } = await import('@/modules/identity/session');
  const value = await serializeSessionClaims({
    sid: `sess_${uid}`,
    uid,
    email: 'k13@example.test',
    displayName: 'K13',
    language: 'zh-CN',
    roles: ['learner'],
    entitlements: ['student'],
    exp: Date.now() + 3_600_000,
  } as never);
  return `mymaic_session=${value}`;
}

function allSystemText(): string {
  return captured
    .map((entry) => entry.messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n'))
    .join('\n');
}

// ============================================================
// 1. 跨 learner 的请求必须被拒绝（修之前这里是 200）
// ============================================================

test('K-13：cookie=A + body.learnerId=B 必须 403，不得用 A 的额度读 B 的画像', async () => {
  const restore = installFetchStub();
  try {
    const { POST } = await import('@/app/api/tutor/route');
    const cookie = await cookieFor(LEARNER_A);
    captured.length = 0;

    const response = await POST(await tutorRequest({
      action: 'generate-quiz',
      learnerId: LEARNER_B,
      concept: '递归',
      questionCount: 2,
    }, cookie));

    const leakedB = allSystemText().includes(MARKER_B);
    assert.equal(
      response.status,
      403,
      `K-13：跨 learner 请求必须 403 拒绝；实际 status=${response.status}，LLM 请求数=${captured.length}，system 里含 B 身份标记=${leakedB}`,
    );
  } finally {
    restore();
  }
});

// ============================================================
// 2. 越权读取的正面证据：B 的身份标记不得出现在任何 system 里
// ============================================================

test('K-13：跨 learner 请求不得把 B 的身份拼进 system', async () => {
  const restore = installFetchStub();
  try {
    const { POST } = await import('@/app/api/tutor/route');
    const cookie = await cookieFor(LEARNER_A);
    captured.length = 0;

    await POST(await tutorRequest({
      action: 'generate-quiz',
      learnerId: LEARNER_B,
      concept: '递归',
      questionCount: 2,
    }, cookie));

    const system = allSystemText();
    assert.equal(
      system.includes(MARKER_B),
      false,
      `K-13：B 的身份不应出现在 system 里；实际 ${system.includes(MARKER_B) ? `出现（LLM 请求数=${captured.length}）` : '未出现'}`,
    );
    assert.equal(
      system.includes(MARKER_A),
      false,
      'K-13：被拒绝的跨 learner 请求也不应继续用 A 的身份生成（应直接 403）',
    );
  } finally {
    restore();
  }
});

// ============================================================
// 3. 正向对照：body learnerId == claims.uid → 200 且是 A 的身份
// ============================================================

test('K-13 正向对照：cookie=A + body.learnerId=A → 200，块里是 A 的身份', async () => {
  const restore = installFetchStub();
  try {
    const { POST } = await import('@/app/api/tutor/route');
    const cookie = await cookieFor(LEARNER_A);
    captured.length = 0;

    const response = await POST(await tutorRequest({
      action: 'generate-quiz',
      learnerId: LEARNER_A,
      concept: '递归',
      questionCount: 2,
    }, cookie));

    assert.equal(response.status, 200, `K-13 正向对照：本人请求应 200，实际 ${response.status}`);

    const system = allSystemText();
    assert.ok(system.includes(MARKER_A), '前置：本人请求的 system 里应有 A 的身份标记（桩自证）');
    assert.equal(system.includes(MARKER_B), false, '正向对照：A 的请求不应出现 B 的身份');
  } finally {
    restore();
  }
});

// ============================================================
// 4. standalone-* 豁免必须在整条链路上一致
//
// 豁免允许 `standalone-*` 通过校验；如果下游却把它改写成 claims.uid，
// 豁免就成了「放行但不认账」——前端拿到的 session 与它声明的 learner 不是同一个人。
// ============================================================

test('K-14 standalone 一致性：create-session 透传 standalone id，不强制改写成 uid', async () => {
  const restore = installFetchStub();
  try {
    const { POST } = await import('@/app/api/tutor/route');
    const cookie = await cookieFor(LEARNER_A);
    captured.length = 0;
    const standaloneId = 'standalone-1730000000000-abc123';

    const response = await POST(await tutorRequest({
      action: 'create-session',
      learnerId: standaloneId,
    }, cookie));

    assert.equal(response.status, 201, `standalone 用户应能建会话；实际 ${response.status}`);
    const payload = (await response.json()) as { session?: { learnerId?: string } };
    const sessionLearnerId = payload.session?.learnerId;

    // 桩自证：会话确实建出来了，否则下面比对的是 undefined === undefined
    assert.equal(typeof sessionLearnerId, 'string', '前置：响应里应有 session.learnerId');
    assert.equal(
      sessionLearnerId,
      standaloneId,
      `豁免放行后下游必须认这个 id；实际 session.learnerId=${sessionLearnerId}（被改写成 uid 说明豁免只是表面放行）`,
    );
    assert.notEqual(sessionLearnerId, LEARNER_A, 'standalone 用户不应被静默改写成登录 uid');
  } finally {
    restore();
  }
});

test('K-14 对照：create-session 用本人 uid 时，会话 learner 就是本人', async () => {
  const restore = installFetchStub();
  try {
    const { POST } = await import('@/app/api/tutor/route');
    const cookie = await cookieFor(LEARNER_A);
    captured.length = 0;

    const response = await POST(await tutorRequest({
      action: 'create-session',
      learnerId: LEARNER_A,
    }, cookie));

    assert.equal(response.status, 201, `本人 create-session 应 201，实际 ${response.status}`);
    const payload = (await response.json()) as { session?: { learnerId?: string } };
    assert.equal(payload.session?.learnerId, LEARNER_A, '本人建会话的 learner 应是本人 uid');
  } finally {
    restore();
  }
});

test('K-14：create-session 也不得不经校验——body 里填 B 必须 403', async () => {
  const restore = installFetchStub();
  try {
    const { POST } = await import('@/app/api/tutor/route');
    const cookie = await cookieFor(LEARNER_A);
    captured.length = 0;

    const response = await POST(await tutorRequest({
      action: 'create-session',
      learnerId: LEARNER_B,
    }, cookie));

    assert.equal(response.status, 403, `跨 learner 建会话必须 403，实际 ${response.status}`);
  } finally {
    restore();
  }
});
