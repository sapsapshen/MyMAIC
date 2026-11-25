/**
 * A4 运行时断言：13 个生成点各自真的把画像块放进了 system 消息。
 *
 * 为什么单独一个文件：原来的 A4 断言只做源码 grep（数 `withLearnerProfile(` 出现次数、
 * 查 import 行、在调用点附近 grep `.join(`），把「`const systemPrompt = oldPrompt;`」
 * 这种「返回值丢掉」的变异放过去了——那是「改了 11 个文件」级别的证据，不是
 * 「每个点都注入」的证据。质检用这个变异证明它是假绿，判定成立。
 *
 * 这里的做法（零生产代码改动，两个都是仓库既有钩子）：
 *   1. `globalThis.fetch` 打桩——`callDeepSeekChat` 用全局 fetch 发请求，桩里记录
 *      request body（即 messages），并返回符合 chat/completions 形状的响应；
 *   2. `globalThis.__mymaicPgPool` 打桩——`modules/kernel/db.ts` 的 `getPool()` 读这个
 *      全局（`isDatabaseConfigured()` 只判 env），所以画像聚合的 repo 层会真的跑，
 *      只是拿到我们的固定行。这样 `withLearnerProfile` 返回的是**真画像块**。
 *
 * 每条断言三要素（缺一条不算过）：
 *   ① system 含标题字面量 `## What is already established with this learner`
 *   ② 该标题在 system 里出现次数恰好 1（防重复注入）
 *   ③ 该块只在 system 消息里，不在任何 user 消息里
 * `classroom` / `assessment` 两处另有 ④ 块前有空行（`\n\n## What is already established`）。
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { readdirSync, readFileSync, unlinkSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { NextRequest } from 'next/server';
import {
  getLearnerProfileBlock,
  resetLearnerProfileMemoryCache,
  withLearnerProfile,
} from './learner-profile.ts';
import type { CurriculumNode } from '@/lib/learning-path/schema';

const HEADING = '## What is already established with this learner';
const RICH = 'a4-runtime-rich';
const EMPTY = 'a4-runtime-empty';
/** 第二个有画像的 learner：用来证明「拼进 prompt 的是登录者，不是 body 里那个 id」。 */
const OTHER = 'a4-runtime-other';
const SESSION_ID = 'sess_a4_runtime';
const USER_ID = RICH;

// ============================================================
// 桩 1：pg 池（仓库既有全局钩子，getPool() 优先用它）
// ============================================================

const prefsRow: Record<string, unknown> = {
  learner_id: RICH,
  identity_summary: '大三计算机学生，做过两个课程项目',
  existing_skills: ['Python', '基础线性代数'],
  domain_levels: { math: 'intermediate' },
  teaching_style: '先给最小可运行例子，再讲原理',
  effective_methods: ['对比反例', '手推一遍'],
  ineffective_methods: ['先讲抽象定义'],
  example_preference: '真实代码片段',
  available_hours_per_week: 6,
  pace: 'steady',
  common_sticking_points: ['递归终止条件'],
  cross_subject_observations: '概念一多就容易混淆命名',
};

const userRow: Record<string, unknown> = {
  id: USER_ID,
  email: 'a4-runtime@example.test',
  display_name: 'A4 学习者',
  preferred_language: 'zh-CN',
  roles: ['learner'],
  // 带一条权益：/api/tutor 在 entitlements 为空时会先查额度并可能 402，
  // 那是计费逻辑不是本文件被测对象，给它一条权益让请求直达生成路径。
  // 注意 normalizeEntitlements 只认 'teacher' | 'student'，写别的会被过滤成空。
  entitlements: ['teacher'],
};

/** 另一个 learner 的画像：内容与 RICH 明显不同，才能断言「注入的是谁的」。 */
const otherPrefsRow: Record<string, unknown> = {
  ...prefsRow,
  learner_id: OTHER,
  identity_summary: '在职转行学员，零编程基础，晚上学两小时',
  existing_skills: ['Excel'],
  teaching_style: '先讲结论再补背景',
  common_sticking_points: ['找不到报错原因'],
  cross_subject_observations: null,
};

type FakeQueryResult = { rows: Record<string, unknown>[]; rowCount: number };

/**
 * RICH 的 prefs 可写副本：`saveTeachingPrefs` 的 `INSERT ... RETURNING *` 会落到这里。
 * K-12 的运行时用例要证明「写入后画像是新的」，前提是这次写入真的改了库里的行——
 * 否则第 3 步的绿可能只是「新值压根没落库」。
 */
let currentPrefsRow: Record<string, unknown> = { ...prefsRow };

function resetCurrentPrefsRow(): void {
  currentPrefsRow = { ...prefsRow };
}

/**
 * 会话读取故障开关：置 true 时 `user_sessions` 查询抛错。用来验证三个 route 的
 * catch 分支——会话读不出来按匿名处理（仍 200、不注入画像），但必须 warn 留痕。
 */
let sessionReadShouldFail = false;

/** 单源故障开关：置 true 时 prefs 查询抛错（② 用）。 */
let prefsReadShouldFail = false;

/**
 * 查询日志：用来让「空画像对照」自证它真的查过 prefs（0 行），而不是走了缓存。
 * 没有这条日志，「0 行」与「计数器坏了」不可区分。
 */
const fakeQueryLog: Array<{ sql: string; rows: number; params: unknown[] }> = [];

function resetFakeQueryLog(): void {
  fakeQueryLog.length = 0;
}

function fakeQuery(text: string, params: unknown[] = []): FakeQueryResult {
  const sql = String(text).replace(/\s+/g, ' ').toLowerCase();
  const rows: Record<string, unknown>[] = [];

  if (sql.includes('insert into learner_teaching_prefs')) {
    if (prefsReadShouldFail) throw new Error('prefs store unavailable');
    currentPrefsRow = {
      learner_id: params[0],
      identity_summary: params[1],
      existing_skills: params[2],
      domain_levels: params[3],
      teaching_style: params[4],
      effective_methods: params[5],
      ineffective_methods: params[6],
      example_preference: params[7],
      available_hours_per_week: params[8],
      pace: params[9],
      common_sticking_points: params[10],
      cross_subject_observations: params[11],
    };
    rows.push(currentPrefsRow);
  } else if (sql.includes('from learner_teaching_prefs')) {
    if (prefsReadShouldFail) throw new Error('prefs store unavailable');
    if (params[0] === RICH) rows.push(currentPrefsRow);
    else if (params[0] === OTHER) rows.push(otherPrefsRow);
  } else if (sql.includes('from user_sessions')) {
    if (sessionReadShouldFail) throw new Error('session store unavailable');
    // 任意 (sid, uid) 组合都算「会话存在」——鉴权逻辑不是本文件的被测对象，
    // 这里只需要 getRequestSession 能返回一个带 uid 的 claims。
    if (typeof params[0] === 'string' && typeof params[1] === 'string') rows.push({ id: params[0] });
  } else if (sql.includes('from app_users u')) {
    if (typeof params[0] === 'string') rows.push({ ...userRow, id: params[0], email: `${params[0]}@example.test` });
  } else if (sql.includes('from learning_subjects')) {
    // ③ 的观测前提：让 loadGraph 取到「当前学科」，画像块才有 position 段，
    // language 才有可观测差异（没有 position 段时 language 没有任何输出）。
    // 只给 RICH：EMPTY 必须仍然是「什么都不知道」的空画像。
    // 两种查询都要答：listSubjects 按 learner_id 查（params[0]=learnerId），
    // getSubject 按 (id, learner_id) 查（params[0]=subjectId）——少答第二种，
    // loadGraph 会在 getSubject 处拿到 null，position 段就永远不存在。
    if (params[0] === RICH || (params[0] === 'subj_probe' && params[1] === RICH)) {
      rows.push({
        id: 'subj_probe', learner_id: RICH, slug: 'recursion', name: '递归与基线条件', goal: '',
        status: 'in_progress', source: 'manual', source_classroom_id: null, degraded: false,
        created_at: '2026-11-01T00:00:00Z', updated_at: '2026-11-01T00:00:00Z',
      });
    }
  } else if (sql.includes('from curriculum_nodes')) {
    rows.push({
      id: 'node_probe', subject_id: 'subj_probe', ordinal: 0, node_key: 'base-case', title: '基线条件',
      kind: 'concept', objective: '能写出基线条件', problem: '', concepts: [], practice: '',
      pitfalls: [], real_world: '', resources: [], scene_id: null,
    });
  } else if (sql.includes('from node_progress')) {
    if (params[1] === RICH) {
      rows.push({
        id: 'prog_probe', learner_id: params[1], subject_id: 'subj_probe', node_id: 'node_probe',
        status: 'project_verified', mastery: 0.9, notes: '', last_practiced_at: '2026-11-20T00:00:00Z',
      });
    }
  } else if (sql.includes('from practice_attempts')) {
    // project_verified 不是只由 progress 决定：`deriveNodeStatus` 还要求
    // hasVerifiedEvidence（有 evidence_verified 的通过记录）。少了这一行，
    // 节点状态会退化，position 段里就没有 verified 这一行，language 也就没有观测点。
    if (params[1] === RICH) {
      rows.push({ node_id: 'node_probe', tier: 'L3', verdict: 'pass', evidence_verified: true });
    }
  } else if (sql.includes('from practice_attempts') && sql.includes('evidence_verified')) {
    // 只有 L3/L4 + 证据核验过才会被判定 project_verified，进而出现
    // 「已通过项目验证 / Verified by project」这个分语言 label —— ③ 的观测点。
    if (params[1] === RICH) {
      rows.push({ node_id: 'node_probe', tier: 'L4', verdict: 'pass', evidence_verified: true });
    }
  }
  // misconceptions / curriculum_edges / attempts / learner_profile_snapshots 一律空。

  fakeQueryLog.push({ sql, rows: rows.length, params });
  return { rows, rowCount: rows.length };
}

process.env.DATABASE_URL = 'postgres://a4-runtime@127.0.0.1:1/a4_runtime_unused';
process.env.DEEPSEEK_API_KEY = 'a4-runtime-test-key';
process.env.DEEPSEEK_BASE_URL = 'http://127.0.0.1:1/v1';
// 触发 nudge 的模型改写分支（否则走模板，不会发 LLM 请求）
process.env.COMPANION_NUDGE_LLM = '1';

(globalThis as unknown as { __mymaicPgPool?: unknown }).__mymaicPgPool = {
  query: async (text: string, params?: unknown[]) => fakeQuery(text, params),
};

// ============================================================
// 桩 2：fetch（捕获 messages）
// ============================================================

interface CapturedRequest {
  url: string;
  body: {
    messages?: Array<{ role: string; content: string }>;
    [key: string]: unknown;
  };
}

const DDG_HTML = `<!doctype html><html><body>
<a rel="nofollow" class="result__a" href="https://example.test/recursion">递归与基线条件</a>
<a class="result__snippet" href="https://example.test/recursion">递归必须有基线条件，否则调用栈会一直增长直到溢出，这是递归终止性的核心要求。</a>
</body></html>`;

/** 按 system 关键字决定返回哪种 JSON，保证每个生成点都能走完自己那段代码。 */
function replyContentFor(body: CapturedRequest['body']): string {
  const system = (body.messages ?? [])
    .filter((message) => message.role === 'system')
    .map((message) => message.content)
    .join('\n');

  if (system.includes('research planner')) {
    return JSON.stringify({ subtopics: [{ title: '递归基线', query: 'recursion base case' }] });
  }
  if (system.includes('research synthesizer')) {
    return JSON.stringify({
      summary: '基线条件是递归终止的唯一保证。',
      keyTakeaways: ['基线条件先写'],
      suggestedScenes: [{ title: '递归基线', summary: '演示缺失基线的栈溢出' }],
    });
  }
  if (system.includes('diagnostic questions')) {
    return JSON.stringify({
      questions: [
        { question: '递归什么时候停？', options: ['基线条件满足', '栈满', '看运气', '永远不停'], correctAnswer: '基线条件满足', explanation: '基线条件是终止条件。', hint: '想想 n=0' },
      ],
    });
  }
  if (system.includes('spaced repetition')) {
    return JSON.stringify({
      questions: [{ type: 'short-answer', question: '递归的终止条件叫什么？', correctAnswer: '基线条件' }],
    });
  }
  if (system.includes('misconception') || system.includes('misunderstandings')) {
    return JSON.stringify({
      misconceptions: [
        { topic: '递归', question: '递归为什么要有基线条件？', misunderstanding: '认为递归会自动结束', answerSummary: '没有基线条件会无限调用', importance: 'high' },
      ],
    });
  }
  if (system.includes('classroom role agent')) {
    return JSON.stringify({ reply: '先说基线条件，再谈递归。', supportCard: { now: '讲基线条件', next: '写一个 n=0 的例子', sayBack: '基线条件', caregiverNote: '需要先讲终止' } });
  }
  // classroom 计划 / 测评草稿 / PBL / interactive / quiz / nudge 文本：给一份宽形状，
  // 校验失败也只会走各自的兜底分支——请求已经发出，断言只看捕获的 messages。
  return JSON.stringify({
    title: 't',
    items: [],
    roles: [],
    milestones: [],
    description: 'd',
    htmlContent: '<p>x</p>',
    widgets: [],
    questions: [],
    reply: '先写基线条件。',
  });
}

/** 检索桩的两种形态：有结果（真跑综合）/ 零结果（应早退、只调 1 次 LLM）。 */
type SearchMode = 'grounded' | 'empty';

const DDG_EMPTY_HTML = `<!doctype html><html><body><p>No results.</p></body></html>`;

function installFetchStub(options: { search?: SearchMode } = {}): { captured: CapturedRequest[]; restore: () => void } {
  const realFetch = globalThis.fetch;
  const captured: CapturedRequest[] = [];
  const searchMode: SearchMode = options.search ?? 'grounded';

  globalThis.fetch = (async (input: unknown, init?: { body?: unknown }) => {
    const url = typeof input === 'string'
      ? input
      : String((input as { url?: string })?.url ?? input);

    if (url.includes('duckduckgo')) {
      return new Response(searchMode === 'grounded' ? DDG_HTML : DDG_EMPTY_HTML, {
        status: 200,
        headers: { 'content-type': 'text/html' },
      });
    }

    const body = typeof init?.body === 'string'
      ? (JSON.parse(init.body) as CapturedRequest['body'])
      : ({} as CapturedRequest['body']);
    captured.push({ url, body });

    return new Response(
      JSON.stringify({ choices: [{ message: { content: replyContentFor(body) } }] }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  }) as unknown as typeof fetch;

  return { captured, restore: () => { globalThis.fetch = realFetch; } };
}

/** 每个生成点跑一次：重置内存缓存 → 装 fetch 桩 → 执行 → 拆桩。 */
async function withRuntime(
  run: (captured: CapturedRequest[]) => Promise<void>,
  options: { search?: SearchMode } = {},
): Promise<void> {
  const stub = installFetchStub(options);
  resetLearnerProfileMemoryCache();
  try {
    await run(stub.captured);
  } finally {
    stub.restore();
  }
}

// ============================================================
// 断言
// ============================================================

interface LlmMessageLike {
  role: string;
  content: string;
}

function headingCount(text: string): number {
  return text.split(HEADING).length - 1;
}

function assertProfileInMessages(
  messages: LlmMessageLike[],
  label: string,
  options: { blankLine?: boolean } = {},
): void {
  const systems = messages.filter((message) => message.role === 'system');
  assert.equal(systems.length, 1, `${label}: 期望恰好 1 条 system 消息，实际 ${systems.length}`);
  const system = systems[0].content;

  assert.ok(system.includes(HEADING), `${label}: system 里没有画像块标题`);
  assert.equal(headingCount(system), 1, `${label}: 画像标题出现 ${headingCount(system)} 次，应为 1（防重复注入）`);

  if (options.blankLine) {
    assert.ok(system.includes(`\n\n${HEADING}`), `${label}: 画像块前没有空行分隔`);
  }

  for (const message of messages.filter((item) => item.role !== 'system')) {
    assert.ok(!message.content.includes(HEADING), `${label}: 画像块出现在 ${message.role} 消息里`);
  }
}

function assertProfileInCaptured(captured: CapturedRequest[], label: string, index = 0, options: { blankLine?: boolean } = {}): void {
  const request = captured[index];
  assert.ok(request, `${label}: 没有捕获到第 ${index + 1} 个 LLM 请求`);
  assert.ok(Array.isArray(request.body.messages), `${label}: 请求体里没有 messages`);
  assertProfileInMessages(request.body.messages as LlmMessageLike[], label, options);
}

/** deps.llm 注入型生成点用：直接把 messages 记下来。 */
function captureInjectedLlm() {
  const seen: LlmMessageLike[][] = [];
  const llm = {
    async json(messages: LlmMessageLike[]) {
      seen.push(messages);
      return replyContentFor({ messages }) as unknown;
    },
  };
  return { llm, seen };
}

function postJson(url: string, body: unknown, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

/**
 * 签一个真的会话 cookie。P1-4 之后画像只认 `session.uid`，所以凡是「要断言注入」
 * 的 route 都必须先真登录；`user_sessions` / `app_users` 两行由上面的 pg 桩作答。
 */
async function sessionCookieHeader(uid: string = USER_ID): Promise<Record<string, string>> {
  const { serializeSessionClaims } = await import('@/modules/identity/session');
  const cookie = await serializeSessionClaims({
    sid: `${SESSION_ID}_${uid}`,
    uid,
    email: 'a4-runtime@example.test',
    displayName: 'A4 学习者',
    language: 'zh-CN',
    roles: ['learner'],
    entitlements: [],
    exp: Date.now() + 3_600_000,
  } as never);
  return { cookie: `mymaic_session=${cookie}` };
}

// ============================================================
// 1/13 assessment/generate.ts — deps.llm 注入
// ============================================================

test('A4-runtime 1/13 assessment.generateAssessmentPlan：system 含画像块（块前空行）', async () => {
  const { generateAssessmentPlan } = await import('@/modules/assessment/generate');
  resetLearnerProfileMemoryCache();

  const { llm, seen } = captureInjectedLlm();
  await generateAssessmentPlan(
    { kind: 'in_class_process', topic: '递归', language: 'zh-CN', learnerId: RICH },
    { llm: llm as never, env: { DEEPSEEK_API_KEY: 'a4-runtime-test-key' } as unknown as NodeJS.ProcessEnv },
  );

  assert.equal(seen.length, 1, 'assessment: 应发出 1 个 LLM 请求');
  assertProfileInMessages(seen[0], 'assessment.generateAssessmentPlan', { blankLine: true });
});

// ============================================================
// 2/13 generation/classroom.ts — deps.llm 注入
// ============================================================

test('A4-runtime 2/13 classroom.generateClassroom：system 含画像块（块前空行）', async () => {
  const { generateClassroom } = await import('@/modules/generation/classroom');
  resetLearnerProfileMemoryCache();

  const { llm, seen } = captureInjectedLlm();
  await generateClassroom(
    {
      classroomId: 'cls_a4',
      classroomTitle: '递归入门',
      learnerId: RICH,
      draft: {
        requirement: '讲清递归与基线条件',
        language: 'zh-CN',
        webSearch: false,
        includeVoice: false,
        includeVideoSearch: false,
        includeVideoGeneration: false,
      },
    },
    { llm: llm as never, env: { DEEPSEEK_API_KEY: 'a4-runtime-test-key' } as unknown as NodeJS.ProcessEnv },
  );

  assert.ok(seen.length >= 1, 'classroom: 应发出至少 1 个 LLM 请求');
  assertProfileInMessages(seen[0], 'classroom.generateClassroom', { blankLine: true });
});

// ============================================================
// 3/13 app/api/generate/quiz/route.ts
// P1-4 之后画像只认 session.uid：注入断言必须真登录，越权断言必须带伪造 learnerId。
// ============================================================

test('A4-runtime 3/13 POST /api/generate/quiz（登录态）：system 含画像块', async () => {
  const { POST } = await import('@/app/api/generate/quiz/route');
  const cookie = await sessionCookieHeader();
  resetFakeQueryLog();

  await withRuntime(async (captured) => {
    const response = await POST(postJson('http://localhost/api/generate/quiz', {
      topic: '递归', language: 'zh-CN', questionCount: 2,
    }, cookie));
    assert.equal(response.status, 200, 'quiz: 期望 200');
    assertProfileInCaptured(captured, 'POST /api/generate/quiz');

    // ② 的正向对照：RICH 这次必须真查出 1 行。没有这条，EMPTY 那条的「0 行」
    // 可能只是计数器/桩坏了（规则 1.1 的同款陷阱）。
    const prefQueries = fakeQueryLog.filter((q) => q.sql.includes('from learner_teaching_prefs'));
    assert.equal(prefQueries.length, 1, `前置：RICH 应恰好查 1 次 prefs，实际 ${prefQueries.length}`);
    assert.equal(prefQueries[0].rows, 1, '正向对照：RICH 那次应查出 1 行');
  });
});

test('P1-4 回归：quiz 未登录 + body 冒充他人 learnerId → 不注入画像，且仍返回 200', async () => {
  const { POST } = await import('@/app/api/generate/quiz/route');

  await withRuntime(async (captured) => {
    const response = await POST(postJson('http://localhost/api/generate/quiz', {
      topic: '递归', language: 'zh-CN', questionCount: 2, learnerId: RICH,
    }));
    assert.equal(response.status, 200, 'quiz: 越权修复不应把匿名请求变成 401');
    const systems = (captured[0].body.messages ?? []).filter((message) => message.role === 'system');
    assert.equal(headingCount(systems[0].content), 0, 'quiz: 未登录时 body.learnerId 必须被忽略');
  });
});

// ============================================================
// 4/13 app/api/generate/pbl/route.ts
// ============================================================

test('A4-runtime 4/13 POST /api/generate/pbl（登录态）：system 含画像块', async () => {
  const { POST } = await import('@/app/api/generate/pbl/route');
  const cookie = await sessionCookieHeader();

  await withRuntime(async (captured) => {
    const response = await POST(postJson('http://localhost/api/generate/pbl', {
      theme: '算法项目', topic: '递归', language: 'zh-CN',
    }, cookie));
    assert.equal(response.status, 200, 'pbl: 期望 200');
    assertProfileInCaptured(captured, 'POST /api/generate/pbl');
  });
});

test('P1-4 回归：pbl 未登录 + body 冒充他人 learnerId → 不注入画像，且仍返回 200', async () => {
  const { POST } = await import('@/app/api/generate/pbl/route');

  await withRuntime(async (captured) => {
    const response = await POST(postJson('http://localhost/api/generate/pbl', {
      theme: '算法项目', topic: '递归', language: 'zh-CN', learnerId: RICH,
    }));
    assert.equal(response.status, 200, 'pbl: 越权修复不应把匿名请求变成 401');
    const systems = (captured[0].body.messages ?? []).filter((message) => message.role === 'system');
    assert.equal(headingCount(systems[0].content), 0, 'pbl: 未登录时 body.learnerId 必须被忽略');
  });
});

// ============================================================
// 5/13 app/api/generate/interactive/route.ts
// ============================================================

test('A4-runtime 5/13 POST /api/generate/interactive（登录态）：system 含画像块', async () => {
  const { POST } = await import('@/app/api/generate/interactive/route');
  const cookie = await sessionCookieHeader();

  await withRuntime(async (captured) => {
    const response = await POST(postJson('http://localhost/api/generate/interactive', {
      topic: '递归', title: '递归互动', language: 'zh-CN',
    }, cookie));
    assert.equal(response.status, 200, 'interactive: 期望 200');
    assertProfileInCaptured(captured, 'POST /api/generate/interactive');
  });
});

test('P1-4 回归：interactive 未登录 + body 冒充他人 learnerId → 不注入画像，且仍返回 200', async () => {
  const { POST } = await import('@/app/api/generate/interactive/route');

  await withRuntime(async (captured) => {
    const response = await POST(postJson('http://localhost/api/generate/interactive', {
      topic: '递归', title: '递归互动', language: 'zh-CN', learnerId: RICH,
    }));
    assert.equal(response.status, 200, 'interactive: 越权修复不应把匿名请求变成 401');
    const systems = (captured[0].body.messages ?? []).filter((message) => message.role === 'system');
    assert.equal(headingCount(systems[0].content), 0, 'interactive: 未登录时 body.learnerId 必须被忽略');
  });
});

// ============================================================
// 会话读取失败：三个 route 都必须「按匿名处理 + warn 留痕」
// （改造前这三个接口不碰数据库；现在 getRequestSession 会查库，DB 抖动不能让
//  原本可用的匿名生成接口变成 500，但也不能静默——P1-2 的反模式。）
// ============================================================

const SESSION_WARN_TAG = '[learner-profile] session read failed';

test('会话读取失败：quiz 按匿名生成（200 + 无画像块），且 warn 恰好一次', async (t) => {
  // 前置 1：console.warn 没被别的用例 mock 掉（被 mock 过时计数不是本用例的）
  assert.equal(
    (console.warn as unknown as { mock?: unknown }).mock,
    undefined,
    '前置：console.warn 已被上游用例 mock，计数不可信',
  );
  const { POST } = await import('@/app/api/generate/quiz/route');
  const cookie = await sessionCookieHeader();
  const warn = t.mock.method(console, 'warn', () => {});
  sessionReadShouldFail = true;

  try {
    // 前置 2：开关真的会让 user_sessions 查询抛错。不证这一条，
    // 后面 warn 为 0 时你分不清是「留痕坏了」还是「开关没打开」。
    assert.throws(
      () => fakeQuery('select * from user_sessions where id = $1 and user_id = $2', ['sid_probe', 'uid_probe']),
      /session store unavailable/,
      '前置：sessionReadShouldFail 没有生效',
    );
    await withRuntime(async (captured) => {
      const response = await POST(postJson('http://localhost/api/generate/quiz', {
        topic: '递归', language: 'zh-CN', questionCount: 2,
      }, cookie));

      assert.equal(response.status, 200, 'quiz: 会话读不出来时仍应 200（不能 500）');
      const systems = (captured[0].body.messages ?? []).filter((message) => message.role === 'system');
      assert.equal(headingCount(systems[0].content), 0, 'quiz: 会话读不出来时不应注入任何画像');

      const sessionWarns = warn.mock.calls.filter(
        (call) => (call.arguments as unknown[])[0] === SESSION_WARN_TAG,
      );
      assert.equal(sessionWarns.length, 1, `quiz: 会话读取失败应 warn 恰好 1 次，实际 ${sessionWarns.length}`);
      assert.equal(
        (sessionWarns[0].arguments as unknown[])[1],
        'session store unavailable',
        'quiz: warn 里要能看出失败原因',
      );
    });
  } finally {
    sessionReadShouldFail = false;
    resetLearnerProfileMemoryCache();
  }
});

test('会话读取失败：pbl 按匿名生成（200 + 无画像块），且 warn 恰好一次', async (t) => {
  assert.equal(
    (console.warn as unknown as { mock?: unknown }).mock,
    undefined,
    '前置：console.warn 已被上游用例 mock，计数不可信',
  );
  const { POST } = await import('@/app/api/generate/pbl/route');
  const cookie = await sessionCookieHeader();
  const warn = t.mock.method(console, 'warn', () => {});
  sessionReadShouldFail = true;

  try {
    assert.throws(
      () => fakeQuery('select * from user_sessions where id = $1 and user_id = $2', ['sid_probe', 'uid_probe']),
      /session store unavailable/,
      '前置：sessionReadShouldFail 没有生效',
    );
    await withRuntime(async (captured) => {
      const response = await POST(postJson('http://localhost/api/generate/pbl', {
        theme: '算法项目', topic: '递归', language: 'zh-CN',
      }, cookie));

      assert.equal(response.status, 200, 'pbl: 会话读不出来时仍应 200（不能 500）');
      const systems = (captured[0].body.messages ?? []).filter((message) => message.role === 'system');
      assert.equal(headingCount(systems[0].content), 0, 'pbl: 会话读不出来时不应注入任何画像');

      const sessionWarns = warn.mock.calls.filter(
        (call) => (call.arguments as unknown[])[0] === SESSION_WARN_TAG,
      );
      assert.equal(sessionWarns.length, 1, `pbl: 会话读取失败应 warn 恰好 1 次，实际 ${sessionWarns.length}`);
    });
  } finally {
    sessionReadShouldFail = false;
    resetLearnerProfileMemoryCache();
  }
});

test('会话读取失败：interactive 按匿名生成（200 + 无画像块），且 warn 恰好一次', async (t) => {
  assert.equal(
    (console.warn as unknown as { mock?: unknown }).mock,
    undefined,
    '前置：console.warn 已被上游用例 mock，计数不可信',
  );
  const { POST } = await import('@/app/api/generate/interactive/route');
  const cookie = await sessionCookieHeader();
  const warn = t.mock.method(console, 'warn', () => {});
  sessionReadShouldFail = true;

  try {
    assert.throws(
      () => fakeQuery('select * from user_sessions where id = $1 and user_id = $2', ['sid_probe', 'uid_probe']),
      /session store unavailable/,
      '前置：sessionReadShouldFail 没有生效',
    );
    await withRuntime(async (captured) => {
      const response = await POST(postJson('http://localhost/api/generate/interactive', {
        topic: '递归', title: '递归互动', language: 'zh-CN',
      }, cookie));

      assert.equal(response.status, 200, 'interactive: 会话读不出来时仍应 200（不能 500）');
      const systems = (captured[0].body.messages ?? []).filter((message) => message.role === 'system');
      assert.equal(headingCount(systems[0].content), 0, 'interactive: 会话读不出来时不应注入任何画像');

      const sessionWarns = warn.mock.calls.filter(
        (call) => (call.arguments as unknown[])[0] === SESSION_WARN_TAG,
      );
      assert.equal(sessionWarns.length, 1, `interactive: 会话读取失败应 warn 恰好 1 次，实际 ${sessionWarns.length}`);
    });
  } finally {
    sessionReadShouldFail = false;
    resetLearnerProfileMemoryCache();
  }
});

// ============================================================
// ② 聚合单源失败：降级成空是对的，静默不是
// ============================================================

test('② 聚合单源失败：prefs 读不出来 → 仍 200、无画像块、warn 留痕', async (t) => {
  assert.equal(
    (console.warn as unknown as { mock?: unknown }).mock,
    undefined,
    '前置：console.warn 已被上游用例 mock，计数不可信',
  );
  const { POST } = await import('@/app/api/generate/quiz/route');
  const cookie = await sessionCookieHeader(RICH);
  const warn = t.mock.method(console, 'warn', () => {});
  prefsReadShouldFail = true;

  try {
    // 规则 1.1：先证明桩真的生效，否则后面「warn 0 次」分不清是留痕坏了还是开关没开。
    assert.throws(
      () => fakeQuery('select * from learner_teaching_prefs where learner_id = $1 limit 1', [RICH]),
      /prefs store unavailable/,
      '前置：prefsReadShouldFail 没有生效',
    );

    await withRuntime(async (captured) => {
      const response = await POST(postJson('http://localhost/api/generate/quiz', {
        topic: '递归', language: 'zh-CN', questionCount: 2,
      }, cookie));

      assert.equal(response.status, 200, 'prefs 读失败不应 500');
      const systems = (captured[0].body.messages ?? []).filter((message) => message.role === 'system');
      assert.equal(systems.length, 1);
      // prefs 段读失败 → 那一段缺失；position 段仍在（桩给 RICH 喂了课程行），
      // 所以这里断言「prefs 内容不在」，而不是「整块为空」。
      assert.ok(!systems[0].content.includes('大三计算机学生'), 'prefs 读失败时不应出现 prefs 段内容');

      const sourceWarns = warn.mock.calls.filter(
        (call) => (call.arguments as unknown[])[0] === '[learner-profile] source load failed',
      );
      assert.equal(sourceWarns.length, 1, `应恰好 1 次源失败留痕，实际 ${sourceWarns.length}`);
      assert.equal((sourceWarns[0].arguments as unknown[])[1], 'prefs', '留痕里要能看出是哪个源');
      assert.equal((sourceWarns[0].arguments as unknown[])[2], 'prefs store unavailable', '留痕里要能看出原因');
    });
  } finally {
    prefsReadShouldFail = false;
    resetLearnerProfileMemoryCache();
  }
});

// ============================================================
// 6–7/13 app/api/agents/reply/route.ts — 两个调用点（supportMode JSON / 普通对话）
// 鉴权走真实链路：签名 cookie 用仓库自带的 serializeSessionClaims 生成，
// user_sessions / app_users 两张表由 pg 桩作答，不改生产鉴权逻辑。
// ============================================================

async function replyRequest(body: Record<string, unknown>): Promise<NextRequest> {
  return postJson('http://localhost/api/agents/reply', body, await sessionCookieHeader());
}

const replyAgents = [{
  id: 'agent-teacher',
  role: 'teacher',
  name: 'AI Teacher',
  persona: 'Leads the lesson.',
  accentColor: '#4966ff',
}];

test('A4-runtime 6/13 POST /api/agents/reply（supportMode → JSON 调用点）：system 含画像块', async () => {
  const { POST } = await import('@/app/api/agents/reply/route');

  await withRuntime(async (captured) => {
    const response = await POST(await replyRequest({
      message: '我没听懂递归', agents: replyAgents, supportMode: true, language: 'zh-CN',
    }));
    assert.equal(response.status, 200, 'agents/reply(supportMode): 期望 200');
    assertProfileInCaptured(captured, 'POST /api/agents/reply(supportMode JSON)');
  });
});

test('A4-runtime 7/13 POST /api/agents/reply（普通对话 → chat 调用点）：system 含画像块', async () => {
  const { POST } = await import('@/app/api/agents/reply/route');

  await withRuntime(async (captured) => {
    const response = await POST(await replyRequest({
      message: '再讲一次基线条件', agents: replyAgents, language: 'zh-CN',
    }));
    assert.equal(response.status, 200, 'agents/reply(chat): 期望 200');
    assertProfileInCaptured(captured, 'POST /api/agents/reply(chat)');
  });
});

test('A4-runtime 7/13 反向：agents/reply 以 session.uid 为准，body.learnerId 顶不掉它', async () => {
  const { POST } = await import('@/app/api/agents/reply/route');
  // 登录者是 RICH；body 里塞另一个 learner 的 id。
  const cookie = await sessionCookieHeader(RICH);

  await withRuntime(async (captured) => {
    const response = await POST(postJson('http://localhost/api/agents/reply', {
      message: '我没听懂递归', agents: replyAgents, supportMode: true, language: 'zh-CN',
      learnerId: OTHER,
    }, cookie));
    assert.equal(response.status, 200, 'agents/reply(uid 优先): 期望 200');

    const system = (captured[0].body.messages ?? [])
      .filter((message) => message.role === 'system')
      .map((message) => message.content)
      .join('\n');
    // 把 `session.uid || body.learnerId` 改成 `body.learnerId || session.uid` 时，这两条会红。
    assert.ok(
      system.includes('大三计算机学生'),
      'agents/reply: 注入的应是登录者（RICH）的画像',
    );
    assert.ok(
      !system.includes('在职转行学员'),
      'agents/reply: body.learnerId 不能顶掉 session.uid',
    );
  });
});

// ============================================================
// 8/13 lib/server/companion/nudge.ts
// ============================================================

test('A4-runtime 8/13 companion.planNudge：system 含画像块（改写分支真的被调用）', async () => {
  const { planNudge } = await import('@/lib/server/companion/nudge');

  await withRuntime(async (captured) => {
    const result = await planNudge(
      {
        language: 'zh-CN',
        engagement: 'idle',
        sessionMinutes: 12,
        avgSessionMinutes: 40,
        streak: 3,
        gapMs: 0,
        subjectName: '算法',
        currentNodeTitle: '递归',
        weakestNodeTitle: null,
        dueReview: [],
        learnerId: RICH,
      },
      { hash: 'hash_a4', text: '保持一句话。' } as never,
    );

    assert.equal(result.nudge?.generator, 'llm', 'planNudge: 期望走 LLM 改写分支');
    assertProfileInCaptured(captured, 'companion.planNudge');
  });
});

// ============================================================
// 9–10/13 tutor/deep-research-capability.ts — 内部两处（拆子题 / 综合）
//
// 陷阱（质检点出的）：`synthesizeReport` 在 `groundedSubtopics.length === 0` 时
// **提前 return，LLM 根本没被调用**（:250 那个分支）。此时「system 里没有画像」
// 是因为没请求，不是因为注入正确——所以这条断言必须自己建立前提：
//   a) tool-registry 是「import 即注册」，不显式 import 工具，web-search 查不到
//      → findings 空 → 走早退。实测最小进程里 fetch 只被调 1 次；
//      import '@/lib/server/tools/index' 之后才变成 2 次。所以这里显式 import，
//      不依赖别的测试先跑过留下的副作用。
//   b) 断死 fetched === 2（不是 >= 2），并断言综合请求的 user 消息里含我们桩出来的
//      检索片段——两条一起说明「综合阶段真的跑了且用的是非空 findings」。
// ============================================================

const DDG_SNIPPET = '递归必须有基线条件';

test('A4-runtime 9-10/13 runDeepResearch：拆子题与综合两处 system 都含画像块', async () => {
  // 显式注册工具（web-search 必须在场，否则 findings 为空 → 综合早退）
  await import('@/lib/server/tools/index');
  const { runDeepResearch } = await import('@/lib/server/tutor/deep-research-capability');

  await withRuntime(async (captured) => {
    const report = await runDeepResearch({ topic: '递归', depth: 'overview', learnerId: RICH, language: 'zh-CN' });
    // ⚠ `summary` 在早退分支也有值（`localeText.insufficientSummary` 本身非空），
    // 拿它断言等于空转；`keyTakeaways` 只有真综合分支才非空，才承重。
    assert.equal(
      captured.length,
      2,
      `deep-research: 拆子题 + 综合应恰好 2 个 LLM 请求，实际 ${captured.length}（1 个说明综合走了早退）`,
    );

    assert.ok(
      report.keyTakeaways.length > 0,
      `deep-research: 真综合分支应产出 keyTakeaways，实际 ${report.keyTakeaways.length}`,
    );

    const systems = captured.map((request) => (request.body.messages ?? [])
      .filter((message) => message.role === 'system')
      .map((message) => message.content)
      .join('\n'));

    const plannerIndex = systems.findIndex((text) => text.includes('research planner'));
    const synthesizerIndex = systems.findIndex((text) => text.includes('research synthesizer'));
    assert.notEqual(plannerIndex, -1, 'deep-research: 没有捕获到拆子题请求');
    assert.notEqual(synthesizerIndex, -1, 'deep-research: 没有捕获到综合请求');

    // 顺序也要对：拆子题在前、综合在后。只断言「都找得到」时，若某天两段 system
    // 文案调换，两条都还能找到，但流水线其实是反的。
    assert.ok(
      synthesizerIndex > plannerIndex,
      `deep-research: 综合请求应排在拆子题之后，实际 planner=${plannerIndex} synthesizer=${synthesizerIndex}`,
    );

    // 综合阶段的 user 消息里必须带着检索到的片段：证明 findings 非空、
    // 走的是真综合，不是 groundedSubtopics.length === 0 的早退分支。
    const synthesisUser = (captured[synthesizerIndex].body.messages ?? [])
      .filter((message) => message.role === 'user')
      .map((message) => message.content)
      .join('\n');
    assert.ok(
      synthesisUser.includes(DDG_SNIPPET),
      'deep-research: 综合请求里没有检索片段，说明没走到真综合阶段',
    );

    assertProfileInCaptured(captured, 'deep-research(拆子题)', plannerIndex);
    assertProfileInCaptured(captured, 'deep-research(综合)', synthesizerIndex);
  });
});

test('A4-runtime 9-10/13 零结果：检索为空 → 综合早退，只发 1 个 LLM 请求且 keyTakeaways 为空', async () => {
  await import('@/lib/server/tools/index');
  const { runDeepResearch } = await import('@/lib/server/tutor/deep-research-capability');

  await withRuntime(async (captured) => {
    const report = await runDeepResearch({ topic: '递归', depth: 'overview', learnerId: RICH, language: 'zh-CN' });

    // 「什么时候不该调 LLM」也锁住：没有 grounded findings 就不该有综合请求。
    assert.equal(
      captured.length,
      1,
      `deep-research(零结果): 无检索结果时应只发拆子题这 1 个请求，实际 ${captured.length}`,
    );
    assert.equal(
      report.keyTakeaways.length,
      0,
      `deep-research(零结果): 早退分支不该产出 keyTakeaways，实际 ${report.keyTakeaways.length}`,
    );
    // 早退也不影响已发生的注入：那唯一一次拆子题请求仍带画像块。
    assertProfileInCaptured(captured, 'deep-research(零结果·拆子题)', 0);
  }, { search: 'empty' });
});

test('A4-runtime 9-10/13 反向：不带 learnerId 时综合阶段照跑，但两处 system 都没有画像块', async () => {
  await import('@/lib/server/tools/index');
  const { runDeepResearch } = await import('@/lib/server/tutor/deep-research-capability');

  await withRuntime(async (captured) => {
    await runDeepResearch({ topic: '递归', depth: 'overview', language: 'zh-CN' });

    assert.equal(captured.length, 2, 'deep-research(匿名): 综合阶段应照跑（2 个请求）');
    for (const [index, request] of captured.entries()) {
      const system = (request.body.messages ?? [])
        .filter((message) => message.role === 'system')
        .map((message) => message.content)
        .join('\n');
      assert.equal(
        headingCount(system),
        0,
        `deep-research(匿名) 第 ${index + 1} 个请求：没有 learnerId 时不应出现画像块`,
      );
    }
  });
});

// ============================================================
// 11/13 tutor/misconception-ledger-capability.ts
// ============================================================

test('A4-runtime 11/13 extractMisconceptions：system 含画像块', async () => {
  const { extractMisconceptions } = await import('@/lib/server/tutor/misconception-ledger-capability');

  const node: CurriculumNode = {
    id: 'n1',
    subjectId: 'subj_a4',
    ordinal: 0,
    nodeKey: 'recursion',
    title: '递归与基线条件',
    kind: 'concept',
    objective: '能写出带基线条件的递归',
    problem: '',
    concepts: ['递归', '基线条件'],
    practice: '',
    pitfalls: ['漏基线条件'],
    realWorld: '',
    resources: [],
    sceneId: null,
  };

  await withRuntime(async (captured) => {
    const result = await extractMisconceptions({
      learnerId: RICH,
      subjectId: 'subj_a4',
      node,
      tier: 'recall',
      kind: 'concept',
      verdict: 'fail',
      questions: [{
        id: 'q1',
        type: 'short-answer',
        question: '递归靠什么停下？',
        correctAnswer: '基线条件',
        explanation: '没有基线条件会无限递归',
        points: 1,
      }],
      results: [{ questionId: 'q1', verdict: 'fail', answer: '靠栈满', note: '不知道终止条件' }],
      uiLanguage: 'zh-CN',
    } as never);

    assert.equal(captured.length, 1, 'extractMisconceptions: 应发出 1 个 LLM 请求');
    assertProfileInCaptured(captured, 'extractMisconceptions');
    assert.ok(Array.isArray(result.entries), 'extractMisconceptions: 应返回 entries');
  });
});

// ============================================================
// 12/13 tutor/review-quiz-generator.ts
// ============================================================

test('A4-runtime 12/13 generateReviewQuiz：system 含画像块', async () => {
  const { generateReviewQuiz } = await import('@/lib/server/tutor/review-quiz-generator');

  await withRuntime(async (captured) => {
    const quiz = await generateReviewQuiz(RICH, { concept: '递归' });
    assert.ok(quiz, 'generateReviewQuiz: 期望返回 quiz');
    assert.equal(captured.length, 1, 'generateReviewQuiz: 应发出 1 个 LLM 请求');
    assertProfileInCaptured(captured, 'generateReviewQuiz');
  });
});

// ============================================================
// 13/13 tutor/weakness-diagnoser.ts
// ============================================================

test('A4-runtime 13/13 startDiagnosis：system 含画像块', async () => {
  const { startDiagnosis } = await import('@/lib/server/tutor/weakness-diagnoser');

  await withRuntime(async (captured) => {
    const session = await startDiagnosis(RICH, '递归');
    assert.ok(session, 'startDiagnosis: 期望返回 session');
    assert.equal(captured.length, 1, 'startDiagnosis: 应发出 1 个 LLM 请求');
    assertProfileInCaptured(captured, 'startDiagnosis');
  });
});

// ============================================================
// 对照：空画像 learner 走同一个接口时不注入（证明上面的断言不是「永远绿」）
// ============================================================

test('A4-runtime 对照：登录的空画像 learner 请求 /api/generate/quiz 时 system 里没有画像块', async () => {
  const { POST } = await import('@/app/api/generate/quiz/route');
  // 真登录，但该 learner 在库里没有画像数据 → 块为空、标题不出现（A5 的「不注空壳」）。
  const cookie = await sessionCookieHeader(EMPTY);
  resetFakeQueryLog();

  await withRuntime(async (captured) => {
    const response = await POST(postJson('http://localhost/api/generate/quiz', {
      topic: '递归', language: 'zh-CN', questionCount: 2,
    }, cookie));
    assert.equal(response.status, 200, 'quiz(空画像): 期望 200');

    const systems = (captured[0].body.messages ?? []).filter((message) => message.role === 'system');
    assert.equal(systems.length, 1);
    assert.equal(headingCount(systems[0].content), 0, '空画像 learner 不应出现画像块标题');

    // ② 的负向对照自证：EMPTY 必须真的查过一次 prefs 且查出 0 行。
    // 0 次说明走的是缓存（不是「聚合为空」），那样的绿是假的。
    const prefQueries = fakeQueryLog.filter((q) => q.sql.includes('from learner_teaching_prefs'));
    assert.equal(prefQueries.length, 1, '前置：空画像对照必须真的查过一次 prefs');
    assert.equal(prefQueries[0].rows, 0, '前置：EMPTY 那次 prefs 查询应返回 0 行');
  });
});

// ============================================================
// K-12：写入后排到缓存必须真的失效（结构断言只能证明「调用了」）
// ============================================================

test('K-12-runtime：saveTeachingPrefs 之后同一 learner 的画像块换成新身份（缓存真的失效）', async () => {
  const { withLearnerProfile: injectProfile } = await import('./learner-profile.ts');
  const { saveTeachingPrefs, getTeachingPrefs } = await import('./learning-paths-repo.ts');

  resetLearnerProfileMemoryCache();
  resetCurrentPrefsRow();
  try {
    // 前置自证：预热块里必须真的有旧身份（否则第 3 步的绿是「预热没生效」）
    const before = (await injectProfile(['probe'], RICH)).join('\n');
    assert.ok(before.includes('大三计算机学生'), '前置：预热块里应有旧身份');
    assert.ok(!before.includes('PREF_IDENTITY_NEW'), '前置：预热块里不应已有新身份');

    const prefs = await getTeachingPrefs(RICH);
    await saveTeachingPrefs({ ...prefs, identitySummary: 'PREF_IDENTITY_NEW' });

    // 桩自证：写入确实落到了桩里（否则下面读到新身份是真库的功劳，不是失效的功劳）
    assert.equal(currentPrefsRow.identity_summary, 'PREF_IDENTITY_NEW', '前置：桩里的 prefs 行应已更新');

    const after = (await injectProfile(['probe'], RICH)).join('\n');
    assert.ok(after.includes('PREF_IDENTITY_NEW'), '写入后画像块应换成新身份（K-12 失效）');
    assert.ok(!after.includes('大三计算机学生'), '写入后不应再出现旧身份');
  } finally {
    resetCurrentPrefsRow();
    resetLearnerProfileMemoryCache();
  }
});

// ============================================================
// ③ language：先证 position 段存在，再断言两种语言不同
// ============================================================

test('③ language 进了画像块：zh-CN 与 en-US 的 position 段不同', async () => {
  resetLearnerProfileMemoryCache();
  const zh = (await withLearnerProfile(['probe'], RICH, { language: 'zh-CN' })).join('\n');
  // 顺序不能反：先自证 position 段真的在（有观测点），再断言差异。
  assert.ok(zh.includes('递归与基线条件'), '前置：zh-CN 块应含学科名（position 段真的存在）');
  assert.ok(zh.includes('已通过项目验证'), '前置：zh-CN 块应含 project_verified 的中文 label');

  resetLearnerProfileMemoryCache();
  const en = (await withLearnerProfile(['probe'], RICH, { language: 'en-US' })).join('\n');
  assert.ok(en.includes('Verified by project'), '前置：en-US 块应含英文 label');

  assert.notEqual(zh, en, 'language 不同时画像块必须不同（第三参传 {} 会完全相同）');
});

test('③ generateReviewQuiz / startDiagnosis 把 language 传进画像块（en-US 不出现中文 label）', async () => {
  const { generateReviewQuiz } = await import('@/lib/server/tutor/review-quiz-generator');
  const { startDiagnosis } = await import('@/lib/server/tutor/weakness-diagnoser');

  resetLearnerProfileMemoryCache();
  await withRuntime(async (captured) => {
    await generateReviewQuiz(RICH, { concept: '递归', questionCount: 2, language: 'en-US' });
    const system = (captured[0].body.messages ?? [])
      .filter((message) => message.role === 'system')
      .map((message) => message.content)
      .join('\n');
    // 自证「有观测点」用语言无关的东西（节点标题），再用语言相关的 label 断言传递是否生效。
    assert.ok(system.includes('基线条件'), '前置：review-quiz 的 system 里应有 position 段（节点标题）');
    assert.ok(system.includes('Verified by project'), 'generateReviewQuiz：en-US 时应有英文 label');
    assert.ok(!system.includes('已通过项目验证'), 'generateReviewQuiz：en-US 时不应出现中文 label');
  });

  resetLearnerProfileMemoryCache();
  await withRuntime(async (captured) => {
    await startDiagnosis(RICH, '递归', 'en-US');
    const system = (captured[0].body.messages ?? [])
      .filter((message) => message.role === 'system')
      .map((message) => message.content)
      .join('\n');
    assert.ok(system.includes('Verified by project'), '前置：startDiagnosis 的 system 里应有 position 段');
    assert.ok(!system.includes('已通过项目验证'), 'startDiagnosis：en-US 时不应出现中文 label');
  });
});

// ============================================================
// K-13：/api/tutor 一律按会话身份取画像，body 自报 learnerId 顶不掉
// ============================================================
// K-13：/api/tutor 的跨 learner 校验（403）由专属文件覆盖：
//   src/lib/server/tutor-route-k13.runtime.test.ts
// 这里不再重复——同一语义两处断言会让「改了哪边」分不清，也容易一处过一处漏。
// （本文件原先那条「body 自报他人 learnerId 仍 200」的旧断言已随 K-13 修复作废。）
// ============================================================

// ============================================================
// K-12 运行时判据（①）：写偏好之后，同一 learner 的画像块必须换成新身份。
// 结构断言只能证明「调了 invalidateAfterWrite」，这条才证明「失效真的落到缓存上」。
// ============================================================

// ============================================================
// K-18：`standalone-*` 不进画像
//
// `standalone-*` 是前端为「未绑定形态」自造的临时 id（`standalone-<ts>-<rand>`），
// 客户端能随便编一个传进来。`learner_profile_snapshots.learner_id` 没有外键，
// 所以它不只是「读不到东西」——它会用一次空聚合把匿名 id 写进快照表。
//
// 三条断言的分工：
//   1 正向 + 桩自证——短路后管线一次都不碰，且先证明「观察器没坏」；
//   2 快照污染——最坏后果点名断言（去掉短路时，报错会直接指向 snapshots）；
//   3 三处常量一致——注释守不住「两处前缀必须相同」，读文件比对才守得住。
// ============================================================

const K18_STANDALONE = 'standalone-1730000000000-k18abc';

test('K-18 1/3 standalone-* 不进画像：返回 parts 原样，且画像管线一次都没被调用', async () => {
  resetLearnerProfileMemoryCache();
  resetFakeQueryLog();

  // 前置自证（规则 1.1）：同一条代码路径传真 learnerId 时必须真的注入并真的查库。
  // 没有这条，下面那个「0 次查询」也可能是「观察器坏了 / 缓存抢先命中」，
  // 那种绿是空气。
  const control = await withLearnerProfile(['control'], RICH);
  assert.equal(headingCount(control.join('\n')), 1, '前置：真 learnerId 应注入画像块');
  assert.ok(fakeQueryLog.length > 0, `前置：真 learnerId 应产生查询，实际 ${fakeQueryLog.length} 次`);

  resetFakeQueryLog();
  const parts = ['Role.', '', 'Task.'];
  const out = await withLearnerProfile(parts, K18_STANDALONE);
  assert.deepEqual(out, ['Role.', 'Task.'], 'standalone-* 应原样返回（只滤空串），不得追加画像块');

  // `getUnifiedLearnerProfile` 的第一个动作就是 store.read → 必查库。
  // 所以「查询 0 次」是「该函数调用 0 次」的可观测形式：有调用就一定有查询。
  assert.equal(
    fakeQueryLog.length,
    0,
    `standalone-* 不得触碰画像存储，实际 ${fakeQueryLog.length} 次：${JSON.stringify(fakeQueryLog)}`,
  );

  // 同一道门的另一个出口（block-only）同样不读不写。
  const block = await getLearnerProfileBlock(K18_STANDALONE);
  assert.equal(block, '', 'standalone-* 的画像块必须是空串');
  assert.equal(
    fakeQueryLog.length,
    0,
    `getLearnerProfileBlock 也不得触碰画像存储，实际 ${fakeQueryLog.length} 次：${JSON.stringify(fakeQueryLog)}`,
  );
});

test('K-18 2/3 standalone-* 不污染 learner_profile_snapshots（最坏后果点名断言）', async () => {
  resetLearnerProfileMemoryCache();
  resetFakeQueryLog();

  await withLearnerProfile(['probe'], K18_STANDALONE);

  const touches = fakeQueryLog.filter(
    (entry) =>
      entry.sql.includes('learner_profile_snapshots')
      || entry.params.some((param) => param === K18_STANDALONE),
  );
  assert.deepEqual(
    touches,
    [],
    `standalone-* 不得进入 learner_profile_snapshots（去掉短路后这里会出现 INSERT 与快照行）：${JSON.stringify(touches)}`,
  );
});

test('K-18 3/3 standalone 前缀：全仓字面量与常量声明一致，且没有未登记的使用点', () => {
  const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
  const PREFIX = 'standalone-';

  // 允许出现该前缀的源文件（测试文件除外）。新增一处必须在这里登记：
  // 漏登记的后果正是「有人改前缀那天，某处的判定静默失效，而用例全绿」。
  //
  // 为什么不做「统一 import 一处」：`TutorPageClient.tsx` 在本单执行时带着别人的
  // 未提交改动，改它必然夹带；等那一批落地后再统一是更好的第二刀（已报）。
  // 在此之前，让断言覆盖全部字面量出现点 + 新点绊线，比 4 份复刻常量可靠。
  const KNOWN = [
    'src/app/api/tutor/route.ts',         // 常量声明 + 校验豁免
    'src/app/tutor/TutorPageClient.tsx',  // 常量声明 + 生成临时 id
    'src/app/tutor/TutorSessionView.tsx', // 展示判定（裸字面量，没有引用常量）
    'src/lib/server/learner-profile.ts',  // 常量声明 + 画像入口短路
  ];
  const DECL_FILES = [
    'src/app/api/tutor/route.ts',
    'src/app/tutor/TutorPageClient.tsx',
    'src/lib/server/learner-profile.ts',
  ];

  // 值必须逐字等于 'standalone-'：任何一处改成别的前缀，它就从命中表里消失，
  // 下面的集合断言会用「少了一处」报出来——这正是「改一处不改另一处」的可执行形式。
  const literalIn = (text: string): boolean => new RegExp(`(['"])${PREFIX}\\1`).test(text);
  const declIn = (text: string): boolean => new RegExp(`STANDALONE_LEARNER_PREFIX\\s*=\\s*(['"])${PREFIX}\\1`).test(text);

  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) return [];
      const full = `${dir}/${entry.name}`;
      if (entry.isDirectory()) return walk(full);
      if (!/\.(ts|tsx|js|mjs|cjs)$/.test(entry.name)) return [];
      return /\.test\./.test(entry.name) ? [] : [full];
    });

  const literalFiles: string[] = [];
  const declFiles: string[] = [];
  const nonJudging: string[] = [];

  for (const absolute of walk(`${ROOT}src`)) {
    const relative = absolute.slice(ROOT.length).replace(/\\/g, '/');
    const source = readFileSync(absolute, 'utf8');
    let hit = false;
    source.split('\n').forEach((line, index) => {
      if (!literalIn(line)) return;
      hit = true;
      // 每一处都必须是在判断（startsWith）或在声明常量；别的用法说明前缀语义被
      // 另作他用（拼接、写库、URL 参数），需要人看一眼，不能靠集合断言默默通过。
      if (!line.includes('.startsWith(') && !declIn(line)) {
        nonJudging.push(`${relative}:${index + 1}: ${line.trim()}`);
      }
    });
    if (hit) literalFiles.push(relative);
    if (declIn(source)) declFiles.push(relative);
  }

  assert.deepEqual(
    declFiles.sort(),
    DECL_FILES.sort(),
    `常量声明点必须恰好这三个（多一处是复刻，少一处说明该处改用了别的前缀）：${JSON.stringify(declFiles)}`,
  );
  assert.deepEqual(
    literalFiles.sort(),
    [...KNOWN].sort(),
    `前缀出现点与登记表不一致——新增/消失的那一处会在这两个数组的差集里：实际 ${JSON.stringify(literalFiles)}，登记 ${JSON.stringify(KNOWN)}`,
  );
  assert.deepEqual(nonJudging, [], '每一处前缀字面量都必须用于 startsWith 判断或常量声明');
});

// ============================================================
// K-18b：`standalone-*` 不落盘（文件系统那一层）
//
// K-18 只堵了 DB 聚合/快照（`getUnifiedLearnerProfile`）。生产上还找到两个实物文件：
//   profiles/<base64url(learnerId)>.json
//   agent-memories/<base64url(learnerId + ':' + agentId)>.json
// 它们由 `/api/tutor` 的生成链（tutor-bot.ts:943/944）写出，与 DB 完全是两条路径。
// 两处写入点各一道守卫，位置在「唯一写盘点」而不是 getOrCreate：`updateLearnerProfile`
// 会先 getOrCreate 再 save，只挡入口的话写照样落盘。
//
// 判据两条都必须成立：① standalone 不新增文件 ② 同一个入口传真 id 必须真的落文件
// （否则「没新增」也可能只是观察器/写路径坏了——规则 1.1）。
// ============================================================

const K18B_STANDALONE = 'standalone-k18b-1730000000000-abc123';

function listDirSafe(dir: string): string[] {
  try {
    return readdirSync(dir).slice().sort();
  } catch {
    return [];
  }
}

function b64url(text: string): string {
  return Buffer.from(text, 'utf8').toString('base64url');
}

test('K-18b 1/2 standalone-* 不落盘：profiles/ 与 agent-memories/ 均无新增（真 id 对照自证写盘可达）', async () => {
  const { getOrCreateLearnerProfile } = await import('./memory/learner-profile.ts');
  const { getOrCreateAgentMemory } = await import('./memory/agent-memory.ts');
  const { dataPath } = await import('./runtime-paths.ts');

  const profilesDir = dataPath('profiles');
  const memoriesDir = dataPath('agent-memories');
  const controlId = `k18b-control-${process.pid}-${Date.now()}`;
  const controlProfileFile = `${b64url(controlId)}.json`;
  const controlMemoryFile = `${b64url(`${controlId}:tutor-bot`)}.json`;

  try {
    // ---- 前置自证：同一入口传真 id，必须真的写出两个文件 ----
    await getOrCreateLearnerProfile(controlId);
    await getOrCreateAgentMemory(controlId, 'tutor-bot');
    const afterControlP = listDirSafe(profilesDir);
    const afterControlM = listDirSafe(memoriesDir);
    assert.ok(afterControlP.includes(controlProfileFile), `前置：真 id 应写出 profiles/${controlProfileFile}`);
    assert.ok(afterControlM.includes(controlMemoryFile), `前置：真 id 应写出 agent-memories/${controlMemoryFile}`);

    // ---- 被测：standalone id 走同样两个入口，一个文件都不许多 ----
    const created = await getOrCreateLearnerProfile(K18B_STANDALONE);
    assert.equal(created.id, K18B_STANDALONE, '读侧行为不变：仍返回可用的默认对象');
    await getOrCreateAgentMemory(K18B_STANDALONE, 'tutor-bot');

    assert.equal(
      listDirSafe(profilesDir).includes(`${b64url(K18B_STANDALONE)}.json`),
      false,
      'standalone 不得在 profiles/ 产生文件',
    );
    assert.equal(
      listDirSafe(memoriesDir).includes(`${b64url(`${K18B_STANDALONE}:tutor-bot`)}.json`),
      false,
      'standalone 不得在 agent-memories/ 产生文件',
    );
  } finally {
    for (const [dir, name] of [[profilesDir, controlProfileFile], [memoriesDir, controlMemoryFile]] as const) {
      try {
        unlinkSync(`${dir}/${name}`);
      } catch {
        // 对照文件不存在也算清理完成
      }
    }
  }
});

test('K-18b 2/2 standalone-* 沿更新路径也不落盘（updateLearnerProfile / addAgentObservation 都走同一写盘点）', async () => {
  const { updateLearnerProfile } = await import('./memory/learner-profile.ts');
  const { addAgentObservation } = await import('./memory/agent-memory.ts');
  const { dataPath } = await import('./runtime-paths.ts');

  await updateLearnerProfile(K18B_STANDALONE, { memorySummary: 'k18b 不该落盘' });
  await addAgentObservation(K18B_STANDALONE, 'tutor-bot', { category: 'weakness', content: 'k18b 不该落盘' });

  assert.equal(
    listDirSafe(dataPath('profiles')).includes(`${b64url(K18B_STANDALONE)}.json`),
    false,
    'updateLearnerProfile 不得为 standalone 落盘',
  );
  assert.equal(
    listDirSafe(dataPath('agent-memories')).includes(`${b64url(`${K18B_STANDALONE}:tutor-bot`)}.json`),
    false,
    'addAgentObservation 不得为 standalone 落盘',
  );
});

// ============================================================
// K-18c 探针：按「A(standalone) / B(普通 id)」两组分层判据验一遍，
// 并把「匿名 tutor 会话必须仍能落盘、但文件名必须是 sessionId」也锁进断言。
//
// 这一条防的是**过度收紧**：如果在 getSessionPath 那层加守卫，匿名 tutor 就废了。
// 判据要求单独验文件名（base64url 解码后），不是数目录总数——文件名的编码是
// base64url，`find -name 'standalone-*'` 之类永远 0 命中，会得出错误结论。
// ============================================================

test('K-18c 探针：A 三项为 0 / B 两项为 1（前置自证），且 tutor-sessions 文件名是 sessionId 而非 learner id', async () => {
  const { getOrCreateLearnerProfile } = await import('./memory/learner-profile.ts');
  const { getOrCreateAgentMemory } = await import('./memory/agent-memory.ts');
  const { createTutorSession } = await import('./tutor/tutor-bot.ts');
  const { dataPath } = await import('./runtime-paths.ts');

  const A = 'standalone-qa-probe-abc';
  const B = `qa-probe-normal-${process.pid}-${Date.now()}`;
  const profilesDir = dataPath('profiles');
  const memoriesDir = dataPath('agent-memories');
  const tutorDir = dataPath('tutor-sessions');

  const decodeName = (name: string) =>
    Buffer.from(name.replace(/\.json$/, ''), 'base64url').toString('utf8');
  const added = (before: string[], after: string[]) => after.filter((name) => !before.includes(name));
  const snapshotInserts = () =>
    fakeQueryLog.filter((entry) => entry.sql.includes('insert into learner_profile_snapshots')).length;

  resetLearnerProfileMemoryCache();
  try {
    // ---------------- A：standalone 临时 id ----------------
    resetFakeQueryLog();
    const aBeforeP = listDirSafe(profilesDir);
    const aBeforeM = listDirSafe(memoriesDir);

    await withLearnerProfile(['probe'], A);
    await getOrCreateLearnerProfile(A);
    await getOrCreateAgentMemory(A, 'tutor-bot');

    assert.equal(snapshotInserts(), 0, 'A：learner_profile_snapshots 必须是 0 行');
    assert.deepEqual(
      added(aBeforeP, listDirSafe(profilesDir)).filter((name) => decodeName(name).includes('standalone-')),
      [],
      'A：profiles/ 下解码后含 standalone- 的新增必须是 0',
    );
    assert.deepEqual(
      added(aBeforeM, listDirSafe(memoriesDir)).filter((name) => decodeName(name).includes('standalone-')),
      [],
      'A：agent-memories/ 下解码后含 standalone- 的新增必须是 0',
    );

    // ---------------- B：普通 id（前置自证：守卫没把功能挡了） ----------------
    resetFakeQueryLog();
    const bBeforeP = listDirSafe(profilesDir);

    await withLearnerProfile(['probe'], B);
    await getOrCreateLearnerProfile(B);

    assert.equal(snapshotInserts(), 1, 'B（前置自证）：普通 id 必须真的写 1 行快照');
    const bAdded = added(bBeforeP, listDirSafe(profilesDir));
    assert.equal(bAdded.length, 1, 'B（前置自证）：普通 id 必须真的新增 1 个 profiles 文件');
    assert.equal(decodeName(bAdded[0]), B, 'B：新增文件名解码后应等于普通 id 本身');

    // ---------------- tutor-sessions：允许落盘，但文件名必须是 sessionId ----------------
    const sBefore = listDirSafe(tutorDir);
    const session = await createTutorSession(A, { uiLanguage: 'zh-CN' });
    const sAdded = added(sBefore, listDirSafe(tutorDir));

    assert.equal(sAdded.length, 1, '匿名会话必须仍能落盘（在这一层加守卫会让匿名 tutor 报废）');
    assert.equal(decodeName(sAdded[0]), session.sessionId, 'tutor-sessions 文件名解码后必须是 sessionId');
    assert.equal(decodeName(sAdded[0]).includes('standalone-'), false, '文件名不得含 learner id');
    // 内容里 learnerId 仍是 standalone——这是「会话容器允许、画像/记忆不允许」的边界，写明不藏。
    const stored = JSON.parse(readFileSync(`${tutorDir}/${sAdded[0]}`, 'utf8')) as { learnerId: string };
    assert.equal(stored.learnerId, A, '会话内容里的 learnerId 保持原样（会话是匿名学习者自己的）');

    // 清理本用例产物（临时数据目录内）
    for (const [dir, name] of [
      [profilesDir, bAdded[0]],
      [tutorDir, sAdded[0]],
    ] as const) {
      try {
        unlinkSync(`${dir}/${name}`);
      } catch {
        // 已不存在
      }
    }
  } finally {
    resetLearnerProfileMemoryCache();
  }
});

