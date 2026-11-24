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
import { NextRequest } from 'next/server';
import { resetLearnerProfileMemoryCache } from './learner-profile.ts';
import type { CurriculumNode } from '@/lib/learning-path/schema';

const HEADING = '## What is already established with this learner';
const RICH = 'a4-runtime-rich';
const EMPTY = 'a4-runtime-empty';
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
  entitlements: [],
};

type FakeQueryResult = { rows: Record<string, unknown>[]; rowCount: number };

function fakeQuery(text: string, params: unknown[] = []): FakeQueryResult {
  const sql = String(text).replace(/\s+/g, ' ').toLowerCase();
  const rows: Record<string, unknown>[] = [];

  if (sql.includes('from learner_teaching_prefs')) {
    if (params[0] === RICH) rows.push(prefsRow);
  } else if (sql.includes('from user_sessions')) {
    if (params[0] === SESSION_ID && params[1] === USER_ID) rows.push({ id: SESSION_ID });
  } else if (sql.includes('from app_users u')) {
    if (params[0] === USER_ID) rows.push(userRow);
  }
  // misconceptions / learning_subjects / curriculum_* / learner_profile_snapshots 一律空：
  // prefs 一段就足以让 `buildLearnerContext` 产出非空 block 和标题字面量。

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

function installFetchStub(): { captured: CapturedRequest[]; restore: () => void } {
  const realFetch = globalThis.fetch;
  const captured: CapturedRequest[] = [];

  globalThis.fetch = (async (input: unknown, init?: { body?: unknown }) => {
    const url = typeof input === 'string'
      ? input
      : String((input as { url?: string })?.url ?? input);

    if (url.includes('duckduckgo')) {
      return new Response(DDG_HTML, { status: 200, headers: { 'content-type': 'text/html' } });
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
async function withRuntime(run: (captured: CapturedRequest[]) => Promise<void>): Promise<void> {
  const stub = installFetchStub();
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
// ============================================================

test('A4-runtime 3/13 POST /api/generate/quiz：system 含画像块', async () => {
  const { POST } = await import('@/app/api/generate/quiz/route');

  await withRuntime(async (captured) => {
    const response = await POST(postJson('http://localhost/api/generate/quiz', {
      topic: '递归', language: 'zh-CN', questionCount: 2, learnerId: RICH,
    }));
    assert.equal(response.status, 200, 'quiz: 期望 200');
    assertProfileInCaptured(captured, 'POST /api/generate/quiz');
  });
});

// ============================================================
// 4/13 app/api/generate/pbl/route.ts
// ============================================================

test('A4-runtime 4/13 POST /api/generate/pbl：system 含画像块', async () => {
  const { POST } = await import('@/app/api/generate/pbl/route');

  await withRuntime(async (captured) => {
    const response = await POST(postJson('http://localhost/api/generate/pbl', {
      theme: '算法项目', topic: '递归', language: 'zh-CN', learnerId: RICH,
    }));
    assert.equal(response.status, 200, 'pbl: 期望 200');
    assertProfileInCaptured(captured, 'POST /api/generate/pbl');
  });
});

// ============================================================
// 5/13 app/api/generate/interactive/route.ts
// ============================================================

test('A4-runtime 5/13 POST /api/generate/interactive：system 含画像块', async () => {
  const { POST } = await import('@/app/api/generate/interactive/route');

  await withRuntime(async (captured) => {
    const response = await POST(postJson('http://localhost/api/generate/interactive', {
      topic: '递归', title: '递归互动', language: 'zh-CN', learnerId: RICH,
    }));
    assert.equal(response.status, 200, 'interactive: 期望 200');
    assertProfileInCaptured(captured, 'POST /api/generate/interactive');
  });
});

// ============================================================
// 6–7/13 app/api/agents/reply/route.ts — 两个调用点（supportMode JSON / 普通对话）
// 鉴权走真实链路：签名 cookie 用仓库自带的 serializeSessionClaims 生成，
// user_sessions / app_users 两张表由 pg 桩作答，不改生产鉴权逻辑。
// ============================================================

async function replyRequest(body: Record<string, unknown>): Promise<NextRequest> {
  const { serializeSessionClaims } = await import('@/modules/identity/session');
  const cookie = await serializeSessionClaims({
    sid: SESSION_ID,
    uid: USER_ID,
    email: 'a4-runtime@example.test',
    displayName: 'A4 学习者',
    language: 'zh-CN',
    roles: ['learner'],
    entitlements: [],
    exp: Date.now() + 3_600_000,
  } as never);

  return postJson('http://localhost/api/agents/reply', body, {
    cookie: `mymaic_session=${cookie}`,
  });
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
// ============================================================

test('A4-runtime 9-10/13 runDeepResearch：拆子题与综合两处 system 都含画像块', async () => {
  const { runDeepResearch } = await import('@/lib/server/tutor/deep-research-capability');

  await withRuntime(async (captured) => {
    const report = await runDeepResearch({ topic: '递归', depth: 'overview', learnerId: RICH, language: 'zh-CN' });
    assert.ok(report.summary.length > 0, 'deep-research: 应产出 summary');

    assert.ok(captured.length >= 2, `deep-research: 期望至少 2 个 LLM 请求，实际 ${captured.length}`);
    const systems = captured.map((request) => (request.body.messages ?? [])
      .filter((message) => message.role === 'system')
      .map((message) => message.content)
      .join('\n'));

    const plannerIndex = systems.findIndex((text) => text.includes('research planner'));
    const synthesizerIndex = systems.findIndex((text) => text.includes('research synthesizer'));
    assert.notEqual(plannerIndex, -1, 'deep-research: 没有捕获到拆子题请求');
    assert.notEqual(synthesizerIndex, -1, 'deep-research: 没有捕获到综合请求');

    assertProfileInCaptured(captured, 'deep-research(拆子题)', plannerIndex);
    assertProfileInCaptured(captured, 'deep-research(综合)', synthesizerIndex);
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

test('A4-runtime 对照：空画像 learner 请求 /api/generate/quiz 时 system 里没有画像块', async () => {
  const { POST } = await import('@/app/api/generate/quiz/route');

  await withRuntime(async (captured) => {
    const response = await POST(postJson('http://localhost/api/generate/quiz', {
      topic: '递归', language: 'zh-CN', questionCount: 2, learnerId: EMPTY,
    }));
    assert.equal(response.status, 200, 'quiz(空画像): 期望 200');

    const systems = (captured[0].body.messages ?? []).filter((message) => message.role === 'system');
    assert.equal(systems.length, 1);
    assert.equal(headingCount(systems[0].content), 0, '空画像 learner 不应出现画像块标题');
  });
});
