/**
 * K-18 补强：`standalone-*` 不落盘，记忆走有界进程内 Map。
 *
 * 为什么单独一个文件：这一组测的是「文件系统那两个写盘点」与 Map 的接管关系，
 * 与被测对象（memory/learner-profile.ts / memory/agent-memory.ts）同目录，
 * 放进 learner-profile.runtime.test.ts 会被那个文件的 pg/fetch 桩牵着走。
 *
 * 四条用例的分工（缺一条都会让「绿」失去意义）：
 *   1/4 正向·生成链入口   —— getOrCreate* 这两条 tutor-bot.ts:943/944 真正调的入口不产文件
 *   2/4 Map 自证         —— save 之后同进程内读得回，且读写是深拷贝
 *                           （只说「0 个文件」在三种情况下都成立：Map 接管了 / 守卫直接 return
 *                            什么都没发生 / 根本没人调写函数；这条把第一种与后两种分开）
 *   3/4 正向·更新路径     —— updateLearnerProfile / addAgentObservation 走同一写盘点，同样不产文件
 *   4/4 硬上限           —— 201 条后最老的一条读不回来，证明 200 是真上限不是个数字
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { readdirSync, unlinkSync } from 'node:fs';
import { dataPath } from '@/lib/server/runtime-paths';
import {
  STANDALONE_MEMORY_MAX_ENTRIES,
  readStandaloneMemory,
  resetStandaloneMemoryCache,
  standaloneMemorySize,
  writeStandaloneMemory,
} from './standalone-memory-cache';
import {
  getLearnerProfile,
  getOrCreateLearnerProfile,
  saveLearnerProfile,
  updateLearnerProfile,
} from './learner-profile';
import { addAgentObservation, getAgentMemory, getOrCreateAgentMemory } from './agent-memory';

const STANDALONE = 'standalone-1730000000000-k18map';
const CONTROL = `k18map-control-${process.pid}-${Date.now()}`;

function listDirSafe(dir: string): string[] {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
}

/** 文件名是 base64url，解码后才能判断「是不是 standalone 的产物」。 */
function decodeName(name: string): string {
  try {
    return Buffer.from(name.replace(/\.json$/, ''), 'base64url').toString('utf8');
  } catch {
    return name;
  }
}

function standaloneFiles(dir: string): string[] {
  return listDirSafe(dir).filter((name) => decodeName(name).includes('standalone-'));
}

/**
 * 清掉数据目录里遗留的 standalone 产物（只在测试的临时数据目录里跑）。
 *
 * 为什么需要：断言写成「前后计数不变」时，前一条用例留下的文件会让后一条失去分辨力
 * （变异后仍可能前后相等）。断言改成「目录里一个都没有」+ 先清场，每条用例才各自独立。
 */
function cleanStandaloneFiles(dirs: string[]): void {
  for (const dir of dirs) {
    for (const name of standaloneFiles(dir)) {
      try {
        unlinkSync(`${dir}/${name}`);
      } catch {
        // 文件已被删掉也算清理完成
      }
    }
  }
}

test('K-18map 1/4 standalone-* 走生成链入口不产文件（真 id 对照自证写盘可达）', async () => {
  resetStandaloneMemoryCache();
  const profilesDir = dataPath('profiles');
  const memoriesDir = dataPath('agent-memories');
  cleanStandaloneFiles([profilesDir, memoriesDir]);
  const controlProfileFile = `${Buffer.from(CONTROL, 'utf8').toString('base64url')}.json`;
  const controlMemoryFile = `${Buffer.from(`${CONTROL}:tutor-bot`, 'utf8').toString('base64url')}.json`;
  try {
    // 前置自证（规则 1.1）：同一批入口传真 id 必须真的落盘，
    // 否则下面「没有 standalone 文件」也可能只是写路径/观察器坏了。
    await getOrCreateLearnerProfile(CONTROL);
    await getOrCreateAgentMemory(CONTROL, 'tutor-bot');
    assert.ok(
      listDirSafe(profilesDir).includes(controlProfileFile),
      `前置：真 id 应写出 profiles/${controlProfileFile}`,
    );
    assert.ok(
      listDirSafe(memoriesDir).includes(controlMemoryFile),
      `前置：真 id 应写出 agent-memories/${controlMemoryFile}`,
    );

    // 被测：tutor-bot.ts:943/944 调的就是这两个入口
    await getOrCreateLearnerProfile(STANDALONE);
    await getOrCreateAgentMemory(STANDALONE, 'tutor-bot');

    assert.deepEqual(
      standaloneFiles(profilesDir),
      [],
      `profiles/ 不得出现 standalone 文件，实际 ${JSON.stringify(standaloneFiles(profilesDir))}`,
    );
    assert.deepEqual(
      standaloneFiles(memoriesDir),
      [],
      `agent-memories/ 不得出现 standalone 文件，实际 ${JSON.stringify(standaloneFiles(memoriesDir))}`,
    );
  } finally {
    for (const [dir, name] of [
      [profilesDir, controlProfileFile],
      [memoriesDir, controlMemoryFile],
    ] as const) {
      try {
        unlinkSync(`${dir}/${name}`);
      } catch {
        // 对照文件不存在也算清理完成
      }
    }
  }
});

test('K-18map 2/4 Map 接管写读：同进程内读得回刚写的内容，且读写是深拷贝', async () => {
  resetStandaloneMemoryCache();

  // 画像：save → read
  const created = await getOrCreateLearnerProfile(STANDALONE);
  await saveLearnerProfile({ ...created, memorySummary: 'MAP_SELF_PROOF' });
  const readBack = await getLearnerProfile(STANDALONE);
  assert.equal(readBack?.memorySummary, 'MAP_SELF_PROOF', 'save 的内容必须能从 Map 读回');
  assert.equal(standaloneMemorySize(), 1, `Map 应恰好接管 1 条，实际 ${standaloneMemorySize()}`);

  // 深拷贝：改返回值不影响缓存（与「读文件」语义一致）
  readBack!.memorySummary = 'MUTATED_BY_CALLER';
  const readAgain = await getLearnerProfile(STANDALONE);
  assert.equal(readAgain?.memorySummary, 'MAP_SELF_PROOF', '调用方改返回值不得污染缓存');

  // agent 记忆走同一条链：addAgentObservation → Map → getAgentMemory
  await addAgentObservation(STANDALONE, 'tutor-bot', {
    category: 'strength',
    content: 'OBS_SELF_PROOF',
  });
  const memory = await getAgentMemory(STANDALONE, 'tutor-bot');
  assert.equal(
    memory?.observations.at(-1)?.content,
    'OBS_SELF_PROOF',
    'addAgentObservation 的内容必须能从 Map 读回',
  );
  memory!.observations.push({ timestamp: 0, category: 'strength', content: 'PUSHED_BY_CALLER' });
  const memoryAgain = await getAgentMemory(STANDALONE, 'tutor-bot');
  assert.equal(
    memoryAgain?.observations.some((item) => item.content === 'PUSHED_BY_CALLER'),
    false,
    '调用方 push 进返回值不得污染缓存',
  );

  resetStandaloneMemoryCache();
});

test('K-18map 3/4 standalone-* 沿更新路径也不产文件（update / observe 都走同一写盘点）', async () => {
  resetStandaloneMemoryCache();
  const profilesDir = dataPath('profiles');
  const memoriesDir = dataPath('agent-memories');
  cleanStandaloneFiles([profilesDir, memoriesDir]);

  await updateLearnerProfile(STANDALONE, { memorySummary: 'k18map 更新路径不该落盘' });
  await addAgentObservation(STANDALONE, 'tutor-bot', {
    category: 'weakness',
    content: 'k18map 更新路径不该落盘',
  });

  assert.deepEqual(
    standaloneFiles(profilesDir),
    [],
    `updateLearnerProfile 不得为 standalone 落盘，实际 ${JSON.stringify(standaloneFiles(profilesDir))}`,
  );
  assert.deepEqual(
    standaloneFiles(memoriesDir),
    [],
    `addAgentObservation 不得为 standalone 落盘，实际 ${JSON.stringify(standaloneFiles(memoriesDir))}`,
  );

  resetStandaloneMemoryCache();
});

test('K-18map 4/4 硬上限 200：写 201 条后最老的一条读不回来', () => {
  resetStandaloneMemoryCache();
  for (let index = 0; index <= STANDALONE_MEMORY_MAX_ENTRIES; index += 1) {
    writeStandaloneMemory(`standalone-cap-${index}`, { index });
  }

  assert.equal(
    standaloneMemorySize(),
    STANDALONE_MEMORY_MAX_ENTRIES,
    `Map 条数必须被上限截住，实际 ${standaloneMemorySize()}`,
  );
  assert.equal(readStandaloneMemory('standalone-cap-0'), null, '最老的一条必须已被淘汰');
  assert.deepEqual(
    readStandaloneMemory<{ index: number }>(`standalone-cap-${STANDALONE_MEMORY_MAX_ENTRIES}`),
    { index: STANDALONE_MEMORY_MAX_ENTRIES },
    '最新一条必须还在（证明淘汰的是最老，不是最新）',
  );

  resetStandaloneMemoryCache();
});
