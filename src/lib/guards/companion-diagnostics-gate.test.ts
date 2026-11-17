/**
 * Companion diagnostics gate guard.
 *
 * 「自进化（PenguinHarness）+ 运行日志」是内部观测面：版本号、最佳分、评估轮次、
 * 逐条 tick 日志。它必须只出现在拥有教师权限（或 admin）的账号下，学生账号隐藏。
 *
 * 这个约束很容易被无声地破坏：删掉抽屉里的 `canViewDiagnostics ?` 判断，界面照常构建、
 * 类型照常通过，只是所有人都又能看见了。而只改前端也不够 —— 数据仍会从
 * `/api/companion/log` 与 SSE 流出，打开 devtools 就能读到。所以两处都要守：
 *
 *   1. 前端：两块内容必须整体落在 `canViewDiagnostics` 门内
 *   2. 服务端：系统级账本与 `readEvolutionState()` 的调用必须被
 *      `canViewDiagnostics` 短路，SSE 不得无条件订阅系统通道
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const SRC = join(HERE, '..', '..');

const PANEL = join(SRC, 'components', 'companion', 'companion-panel.tsx');
const DOCK = join(SRC, 'components', 'companion', 'study-companion-dock.tsx');
const HOOK = join(SRC, 'lib', 'hooks', 'use-companion.ts');
const LOG_ROUTE = join(SRC, 'app', 'api', 'companion', 'log', 'route.ts');
const STREAM_ROUTE = join(SRC, 'app', 'api', 'companion', 'stream', 'route.ts');

function read(file: string): string {
  return readFileSync(file, 'utf8');
}

/** 统计某字符串出现次数，出现 0 次也算失败（用断言消息说清原因）。 */
function count(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

test('panel renders evolution and log blocks only inside the canViewDiagnostics gate', () => {
  const source = read(PANEL);

  const gate = source.indexOf('{canViewDiagnostics ? (');
  assert.notEqual(gate, -1, 'companion-panel.tsx 里找不到 `{canViewDiagnostics ? (` 门，自进化内容会漏给学生账号');

  for (const key of ['copy.evolutionTitle', 'copy.logTitle']) {
    const at = source.indexOf(key);
    assert.notEqual(at, -1, `companion-panel.tsx 缺少 ${key}`);
    assert.ok(
      at > gate,
      `${key} 出现在 canViewDiagnostics 门之前（index ${at} <= ${gate}），无权限账号也会看到自进化区块`,
    );
    assert.equal(count(source, key), 1, `${key} 应只出现一次（门内），实际 ${count(source, key)} 次`);
  }
});

test('panel takes an explicit canViewDiagnostics prop instead of inferring it', () => {
  const source = read(PANEL);
  assert.match(
    source,
    /canViewDiagnostics:\s*boolean/,
    'CompanionPanelProps 必须声明 canViewDiagnostics: boolean',
  );
});

test('dock forwards canViewDiagnostics from the hook and the hook defaults to false', () => {
  const dock = read(DOCK);
  assert.match(
    dock,
    /canViewDiagnostics=\{canViewDiagnostics\}/,
    'dock 必须把 canViewDiagnostics 透传给 CompanionPanel',
  );
  assert.match(dock, /\bcanViewDiagnostics,/, 'dock 必须从 useCompanion 解构出 canViewDiagnostics');

  const hook = read(HOOK);
  assert.match(
    hook,
    /const\s*\[canViewDiagnostics,\s*setCanViewDiagnostics\]\s*=\s*useState\(false\)/,
    'canViewDiagnostics 默认值必须是 false：服务端确认前不渲染，宁可不闪也不误显',
  );
});

test('log route never reads the system ledger or evolution state without teacher access', () => {
  const source = read(LOG_ROUTE);
  assert.match(
    source,
    /canViewInternalDiagnostics\(session\)/,
    'log 路由必须用 canViewInternalDiagnostics(session) 判定（教师权限，不是裸角色）',
  );

  assert.match(
    source,
    /canViewDiagnostics\s*\?\s*tailSystemLedger\(/,
    'tailSystemLedger 必须被 canViewDiagnostics 短路，否则系统级事件会发给所有账号',
  );
  assert.match(
    source,
    /canViewDiagnostics\s*\?\s*await\s+readEvolutionState\(\)/,
    'readEvolutionState 必须被 canViewDiagnostics 短路，否则版本/最佳分会泄漏',
  );

  assert.doesNotMatch(
    source,
    /=\s*await\s+readEvolutionState\(\)/,
    'readEvolutionState() 不能无条件 await —— 它必须挂在 canViewDiagnostics 后面',
  );
});

test('stream route only subscribes to the system channel with teacher access', () => {
  const source = read(STREAM_ROUTE);
  assert.match(
    source,
    /canViewInternalDiagnostics\(session\)/,
    'stream 路由必须用 canViewInternalDiagnostics(session) 判定',
  );
  assert.match(
    source,
    /canViewDiagnostics\s*\?\s*subscribe\(SYSTEM_LEARNER/,
    'SSE 不得无条件订阅系统通道，否则进化事件会实时推给学生账号',
  );
});

test('every companion entry point reports the diagnostics flag back to the client', () => {
  for (const route of [LOG_ROUTE, STREAM_ROUTE, join(SRC, 'app', 'api', 'companion', 'state', 'route.ts'), join(SRC, 'app', 'api', 'companion', 'presence', 'route.ts')]) {
    assert.match(
      read(route),
      /diagnostics/,
      `${route} 必须把 diagnostics 判定结果回传客户端`,
    );
  }
});
