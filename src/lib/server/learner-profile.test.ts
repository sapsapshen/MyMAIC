import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  getUnifiedLearnerProfile,
  getLearnerProfileTtlMs,
  invalidateLearnerProfile,
  resetLearnerProfileMemoryCache,
  withLearnerProfile,
  type LearnerProfileLoaders,
  type LearnerProfileSources,
  type LearnerProfileStore,
} from './learner-profile.ts';
import { EMPTY_TEACHING_PREFS } from '@/lib/learning-path/schema';
import type { CurriculumGraph, LearnerTeachingPrefs, Misconception } from '@/lib/learning-path/schema';

/**
 * 验收项 A1–A5 + A4 接线断言的单测。
 *
 * 数据库真跑（A6）、全量回归（A7）、端到端（A8）在交付报告里用独立命令给证据，
 * 不混进单测假装覆盖。
 */

// ---------- fixtures ----------

const prefs: LearnerTeachingPrefs = {
  ...EMPTY_TEACHING_PREFS,
  learnerId: 'learner-rich',
  identitySummary: '大三计算机学生，做过两个课程项目',
  existingSkills: ['Python', '基础线性代数'],
  domainLevels: { math: 'intermediate' },
  teachingStyle: '先给最小可运行例子，再讲原理',
  effectiveMethods: ['对比反例', '手推一遍'],
  ineffectiveMethods: ['先讲抽象定义'],
  examplePreference: '真实代码片段',
  availableHoursPerWeek: 6,
  pace: 'steady',
  commonStickingPoints: ['递归终止条件'],
  crossSubjectObservations: '概念一多就容易混淆命名',
};

const misconception: Misconception = {
  id: 'mis_1',
  learnerId: 'learner-rich',
  subjectId: 'subj_learner-rich_algo',
  nodeId: null,
  topic: '递归',
  question: '递归为什么要有基线条件？',
  misunderstanding: '认为递归会自动结束',
  answerSummary: '没有基线条件会无限调用',
  followUp: '举一个必须两个基线条件的例子',
  importance: 'high',
  resolved: false,
  occurrenceCount: 2,
  firstSeenAt: 1_700_000_000_000,
  lastSeenAt: 1_700_000_100_000,
  resolvedAt: null,
};

function graphFixture(): CurriculumGraph {
  const subject = {
    id: 'subj_learner-rich_algo',
    learnerId: 'learner-rich',
    slug: 'algo',
    name: '算法',
    goal: '能独立实现常见算法',
    status: 'in_progress',
    sourceClassroomId: null,
    source: 'manual',
    degraded: false,
    createdAt: 1_700_000_000_000,
    updatedAt: 1_700_000_100_000,
  };

  const node = (id: string, ordinal: number, title: string, status: string) => ({
    id,
    subjectId: 'subj_learner-rich_algo',
    ordinal,
    nodeKey: title,
    title,
    kind: 'concept',
    objective: 'objective',
    problem: '',
    concepts: [],
    practice: '',
    pitfalls: [],
    realWorld: '',
    resources: [],
    sceneId: null,
    effectiveStatus: status,
  });

  return {
    subject,
    nodes: [
      node('n1', 0, '递归与基线条件', 'learning'),
      node('n2', 1, '二叉树遍历', 'not_started'),
    ],
    edges: [],
    order: ['n1', 'n2'],
    depth: 2,
    unlocked: ['n2'],
    blockedBy: {},
  } as unknown as CurriculumGraph;
}

interface Harness {
  loaders: LearnerProfileLoaders;
  store: LearnerProfileStore;
  calls: {
    prefs: number;
    misconceptions: number;
    graph: number;
    read: number;
    write: number;
    stale: number;
  };
}

/**
 * 计数器版 deps：既能造「有画像 / 空画像」两种 learner，也能数清每次读走了哪层。
 * `storeSeed` 用来模拟「进程刚重启、内存空但 DB 快照新鲜」。
 */
function harness(
  options: {
    sources?: Partial<LearnerProfileSources>;
    storeSeed?: { sources: LearnerProfileSources; computedAt: number } | null;
  } = {},
): Harness {
  const calls = { prefs: 0, misconceptions: 0, graph: 0, read: 0, write: 0, stale: 0 };
  let stored = options.storeSeed ?? null;

  const loaders: LearnerProfileLoaders = {
    async loadPrefs() {
      calls.prefs += 1;
      return options.sources?.prefs ?? { ...EMPTY_TEACHING_PREFS, learnerId: 'learner-empty' };
    },
    async loadMisconceptions() {
      calls.misconceptions += 1;
      return options.sources?.misconceptions ?? [];
    },
    async loadGraph() {
      calls.graph += 1;
      return options.sources?.graph ?? null;
    },
  };

  const store: LearnerProfileStore = {
    async read() {
      calls.read += 1;
      return stored;
    },
    async write(_learnerId, sources, computedAt) {
      calls.write += 1;
      stored = { sources, computedAt };
    },
    async markStale() {
      calls.stale += 1;
      stored = null;
    },
  };

  return { loaders, store, calls };
}

function totalLoads(calls: Harness['calls']): number {
  return calls.prefs + calls.misconceptions + calls.graph;
}

// ---------- A1 ----------

test('A1：三源齐全——prefs / misconceptions / graph 同时在画像里，且 block 含三段内容', async () => {
  const h = harness({ sources: { prefs, misconceptions: [misconception], graph: graphFixture() } });
  resetLearnerProfileMemoryCache();
  const profile = await getUnifiedLearnerProfile('learner-rich', {
    now: 1_000,
    ttlMs: 60_000,
    deps: { loaders: h.loaders, store: h.store },
  });

  assert.ok(profile.prefs, 'prefs 缺失');
  assert.deepEqual(profile.misconceptions.map((m) => m.topic), ['递归']);
  assert.ok(profile.graph, 'graph 缺失');
  assert.deepEqual(profile.context.sources, ['prefs', 'ledger', 'position']);
  assert.match(profile.context.block, /What is already established with this learner/);
  assert.match(profile.context.block, /大三计算机学生/);
});

test('A1：learner 无数据时返回空画像，不报错、不注入空壳', async () => {
  const h = harness();
  resetLearnerProfileMemoryCache();
  const profile = await getUnifiedLearnerProfile('learner-empty', {
    now: 2_000,
    ttlMs: 60_000,
    deps: { loaders: h.loaders, store: h.store },
  });

  assert.equal(profile.context.block, '');
  assert.deepEqual(profile.context.sources, []);
  assert.deepEqual(profile.misconceptions, []);
  assert.equal(profile.graph, null);
});

test('A1：加载器异常时降级为空画像，不把异常抛给生成点', async () => {
  const failing: LearnerProfileLoaders = {
    loadPrefs: async () => {
      throw new Error('boom');
    },
    loadMisconceptions: async () => {
      throw new Error('boom');
    },
    loadGraph: async () => {
      throw new Error('boom');
    },
  };
  const h = harness();
  resetLearnerProfileMemoryCache();
  const profile = await getUnifiedLearnerProfile('learner-broken', {
    now: 3_000,
    ttlMs: 60_000,
    deps: { loaders: failing, store: h.store },
  });
  assert.equal(profile.context.block, '');
});

// ---------- A2 ----------

test('A2：连续两次读取只聚合一次（查库 1 次），第二次走内存', async () => {
  const h = harness({ sources: { prefs, misconceptions: [misconception], graph: graphFixture() } });
  resetLearnerProfileMemoryCache();

  const first = await getUnifiedLearnerProfile('learner-rich', {
    now: 10_000,
    ttlMs: 60_000,
    deps: { loaders: h.loaders, store: h.store },
  });
  const second = await getUnifiedLearnerProfile('learner-rich', {
    now: 10_001,
    ttlMs: 60_000,
    deps: { loaders: h.loaders, store: h.store },
  });

  assert.equal(first.origin, 'live');
  assert.equal(second.origin, 'memory');
  assert.equal(totalLoads(h.calls), 3, `期望首轮三源各 1 次，实际 ${JSON.stringify(h.calls)}`);
  assert.equal(h.calls.read, 1, '快照只应被读一次');
});

test('A2：TTL 到期后重新查库', async () => {
  const h = harness({ sources: { prefs, misconceptions: [misconception], graph: graphFixture() } });
  resetLearnerProfileMemoryCache();

  await getUnifiedLearnerProfile('learner-rich', {
    now: 10_000,
    ttlMs: 60_000,
    deps: { loaders: h.loaders, store: h.store },
  });
  const afterTtl = await getUnifiedLearnerProfile('learner-rich', {
    now: 10_000 + 60_001,
    ttlMs: 60_000,
    deps: { loaders: h.loaders, store: h.store },
  });

  assert.equal(afterTtl.origin, 'live');
  assert.equal(h.calls.prefs, 2, `TTL 到期应再聚合一次，实际 prefs=${h.calls.prefs}`);
});

test('A2：内存空但 DB 快照新鲜时走快照，不再聚合（进程重启场景）', async () => {
  const sources: LearnerProfileSources = { prefs, misconceptions: [misconception], graph: graphFixture() };
  const h = harness({ sources, storeSeed: { sources, computedAt: 20_000 } });
  resetLearnerProfileMemoryCache();

  const profile = await getUnifiedLearnerProfile('learner-rich', {
    now: 20_100,
    ttlMs: 60_000,
    deps: { loaders: h.loaders, store: h.store },
  });
  assert.equal(profile.origin, 'snapshot');
  assert.equal(totalLoads(h.calls), 0, '快照命中时不应聚合');
});

test('A2：TTL 可用 env 覆盖，非法值回落默认 60 秒', () => {
  assert.equal(getLearnerProfileTtlMs({ LEARNER_PROFILE_TTL_MS: '5000' } as unknown as NodeJS.ProcessEnv), 5_000);
  assert.equal(getLearnerProfileTtlMs({ LEARNER_PROFILE_TTL_MS: '0' } as unknown as NodeJS.ProcessEnv), 60_000);
  assert.equal(getLearnerProfileTtlMs({} as unknown as NodeJS.ProcessEnv), 60_000);
});

test('A2：空画像同样走缓存——新用户连续两次读取也只查库 1 次', async () => {
  const h = harness();
  resetLearnerProfileMemoryCache();

  await getUnifiedLearnerProfile('learner-cold', { now: 30_000, ttlMs: 60_000, deps: { loaders: h.loaders, store: h.store } });
  const again = await getUnifiedLearnerProfile('learner-cold', {
    now: 30_100,
    ttlMs: 60_000,
    deps: { loaders: h.loaders, store: h.store },
  });

  assert.equal(again.origin, 'memory');
  assert.equal(totalLoads(h.calls), 3);
});

// ---------- A3 ----------

test('A3：invalidateLearnerProfile 后再次获取会重新聚合（内存与快照都失效）', async () => {
  const h = harness({ sources: { prefs, misconceptions: [misconception], graph: graphFixture() } });
  resetLearnerProfileMemoryCache();

  await getUnifiedLearnerProfile('learner-rich', { now: 40_000, ttlMs: 60_000, deps: { loaders: h.loaders, store: h.store } });
  await invalidateLearnerProfile('learner-rich', { store: h.store });
  assert.equal(h.calls.stale, 1, '快照应被标记过期');

  const after = await getUnifiedLearnerProfile('learner-rich', {
    now: 40_001,
    ttlMs: 60_000,
    deps: { loaders: h.loaders, store: h.store },
  });
  assert.equal(after.origin, 'live');
  assert.equal(h.calls.prefs, 2);
});

// ---------- A5 ----------

test('A5：画像为空时 withLearnerProfile 原样返回，不注入空壳', async () => {
  const h = harness();
  resetLearnerProfileMemoryCache();
  const parts = ['Role: you are a tutor.', '', 'Task: generate a quiz.'];
  const out = await withLearnerProfile(parts, 'learner-empty', {
    now: 50_000,
    ttlMs: 60_000,
    deps: { loaders: h.loaders, store: h.store },
  });
  assert.deepEqual(out, ['Role: you are a tutor.', 'Task: generate a quiz.']);
});

test('A5：没有 learnerId 时不查库、原样返回', async () => {
  const h = harness({ sources: { prefs, misconceptions: [misconception], graph: graphFixture() } });
  resetLearnerProfileMemoryCache();
  const out = await withLearnerProfile(['Role.', 'Task.'], null, {
    ttlMs: 60_000,
    deps: { loaders: h.loaders, store: h.store },
  });
  assert.deepEqual(out, ['Role.', 'Task.']);
  assert.equal(totalLoads(h.calls), 0);
});

test('A5：画像有内容时 block 追加在末尾（system prompt 之后）', async () => {
  const h = harness({ sources: { prefs, misconceptions: [misconception], graph: graphFixture() } });
  resetLearnerProfileMemoryCache();
  const out = await withLearnerProfile(['Role.', 'Task.'], 'learner-rich', {
    now: 60_000,
    ttlMs: 60_000,
    deps: { loaders: h.loaders, store: h.store },
  });
  assert.equal(out.length, 3);
  assert.deepEqual(out.slice(0, 2), ['Role.', 'Task.']);
  assert.match(out[2], /What is already established with this learner/);
});

// ---------- A4：分母 = 派单的 11 个文件 / 13 个调用点 ----------

/**
 * 分母按派单固定为 **11 个文件 / 13 个调用点**。
 *
 * nudge.ts 同样注入画像：它记事件时用 SYSTEM_LEARNER='*'，但那只是 companions 事件账本的
 * 收件箱标识；deriveLearningState(learnerId, ...)（state.ts）持有真实 learnerId，
 * planNudge 就在同一作用域被调用，完全能按用户分发。state.ts 已把 learnerId 传入。
 */
/**
 * ⚠ 下面四条 A4 是**结构检查**（源文件里有没有调用/导入/接线），
 * 不作为 A4 通过的依据：它们数得清「改了 11 个文件」，但把
 * `const systemPrompt = oldPrompt;`（丢掉 withLearnerProfile 的返回值）这种
 * 变异放过去。A4 的运行时证据在 `learner-profile.runtime.test.ts`
 * （13 条逐点断言 + 变异反向验证）。
 */
const GENERATION_POINTS: ReadonlyArray<readonly [rel: string, callSites: number]> = [
  ['src/modules/assessment/generate.ts', 1],
  ['src/modules/generation/classroom.ts', 1],
  ['src/app/api/generate/quiz/route.ts', 1],
  ['src/app/api/generate/pbl/route.ts', 1],
  ['src/app/api/generate/interactive/route.ts', 1],
  ['src/app/api/agents/reply/route.ts', 2],
  ['src/lib/server/companion/nudge.ts', 1],
  ['src/lib/server/tutor/deep-research-capability.ts', 2],
  ['src/lib/server/tutor/misconception-ledger-capability.ts', 1],
  ['src/lib/server/tutor/review-quiz-generator.ts', 1],
  ['src/lib/server/tutor/weakness-diagnoser.ts', 1],
];

test('A4：11 个文件、13 个调用点，每处都从画像服务导入并调用', () => {
  const root = path.resolve(process.cwd());
  let totalCallSites = 0;

  for (const [rel, expectedSites] of GENERATION_POINTS) {
    const file = path.join(root, rel);
    assert.ok(fs.existsSync(file), `生成点文件不存在: ${rel}`);
    const source = fs.readFileSync(file, 'utf8');
    const sites = (source.match(/withLearnerProfile\(/g) ?? []).length;
    assert.equal(sites, expectedSites, `${rel} 调用点应为 ${expectedSites} 处，实际 ${sites}`);
    assert.match(source, /from '@\/lib\/server\/learner-profile'/, `${rel} 没有从画像服务导入`);
    totalCallSites += sites;
  }

  assert.equal(totalCallSites, 13, `调用点总数应为 13，实际 ${totalCallSites}`);
  assert.equal(GENERATION_POINTS.length, 11, '生成点分母必须是派单要求的 11 个文件');
});

test('A4：nudge.ts 按真实 learnerId 注入（SYSTEM_LEARNER 只是事件账本标识）', () => {
  const root = path.resolve(process.cwd());
  const nudge = fs.readFileSync(path.join(root, 'src/lib/server/companion/nudge.ts'), 'utf8');
  assert.match(nudge, /withLearnerProfile\(/, 'nudge.ts 应注入画像');
  assert.match(nudge, /input\.learnerId/, 'nudge.ts 应把 learnerId 传给画像服务');
  assert.match(nudge, /learnerId\?:/, 'NudgeInput 应有 learnerId 字段');

  const state = fs.readFileSync(path.join(root, 'src/lib/server/companion/state.ts'), 'utf8');
  const callAt = state.indexOf('planNudge(');
  assert.ok(callAt >= 0, 'state.ts 应调用 planNudge');
  const callBlock = state.slice(callAt, callAt + 1500);
  assert.match(
    callBlock,
    /\blearnerId\s*,/,
    'state.ts 调 planNudge 时必须传 learnerId，否则 nudge 画像永远是空',
  );
});

/**
 * A4 结构断言：每个注入点的结果都必须被拼进消息 content。
 *
 * 「是否真进入 system 消息」由 A8 的运行时 mock 原文验证（拿两次请求实际发给 LLM
 * 的 messages 对比）。这里不做脆弱的源码 role 位置扫描——内联写法下 role 在调用点之前，
 * 往后找会假红；放宽窗口又容易假绿。
 */
test('A4：每处注入的结果都被拼进消息 content，且画像标题字面量固定', () => {
  const root = path.resolve(process.cwd());
  const TITLE = '## What is already established with this learner';

  const promptSource = fs.readFileSync(path.join(root, 'src/lib/learning-path/prompt.ts'), 'utf8');
  assert.ok(promptSource.includes(TITLE), `prompt.ts 缺少画像标题字面量：${TITLE}`);

  const offenders: string[] = [];
  for (const [rel] of GENERATION_POINTS) {
    const source = fs.readFileSync(path.join(root, rel), 'utf8');
    const at = source.indexOf('withLearnerProfile(');
    if (at < 0) {
      offenders.push(`${rel}: 没有注入调用`);
      continue;
    }
    const region = source.slice(Math.max(0, at - 600), at + 3000);
    if (!/\.join\(/.test(region) && !/content:\s*\w+/.test(region)) {
      offenders.push(`${rel}: 画像结果没有被拼进消息 content`);
    }
  }
  assert.deepEqual(offenders, [], `以下生成点注入结果未拼进消息：\n${offenders.join('\n')}`);
});

test('A4：prompt.ts 未被重写 —— buildLearnerContext / injectLearnerContext 仍在原位', () => {
  const root = path.resolve(process.cwd());
  const promptSource = fs.readFileSync(path.join(root, 'src/lib/learning-path/prompt.ts'), 'utf8');
  assert.match(promptSource, /export function buildLearnerContext\(/);
  assert.match(promptSource, /export function injectLearnerContext\(/);
  assert.ok(
    promptSource.includes('## What is already established with this learner'),
    '画像标题字面量变了，A8 的匹配规则需同步更新',
  );
});
