/**
 * 心跳闸门回归：并发启动只能产生一个循环。
 *
 * 线上症状（部署账本）：同一 pid、同一秒写下两组 runtime.resume + runtime.boot，
 * 且 runtime.tick 稳定 4 次/分钟——间隔配置是 30s，所以是同一进程里跑了两条
 * setInterval。原因是启动判定只看了 timer，而 timer 是在引导流程（含多个 await）
 * 末尾才建立的；`init-server.ts` 的启动钩子与第一个 `/api/companion/*` 请求
 * 恰好都在这个窗口内调用。
 */

import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  attachHeartbeatTimer,
  claimHeartbeatStart,
  companionHeartbeatAllowed,
  heartbeatIsRunning,
  releaseHeartbeatStart,
  resetHeartbeatStartFlags,
} from './start-gate.ts';

afterEach(() => {
  resetHeartbeatStartFlags();
});

test('two synchronous claims admit exactly one starter', () => {
  resetHeartbeatStartFlags();

  assert.equal(claimHeartbeatStart(), true, 'first caller wins');
  assert.equal(claimHeartbeatStart(), false, 'second caller must lose the race');
  assert.equal(claimHeartbeatStart(), false, 'and so must the third');
  assert.equal(heartbeatIsRunning(), true, 'a claimed bootstrap counts as running');
});

test('the gate keeps a held timer from being restarted', () => {
  resetHeartbeatStartFlags();
  attachHeartbeatTimer(setInterval(() => {}, 1 << 30));

  assert.equal(claimHeartbeatStart(), false);
  resetHeartbeatStartFlags();
  assert.equal(heartbeatIsRunning(), false, 'reset clears the timer too');
});

test('a failed bootstrap releases the gate so a later call can retry', () => {
  resetHeartbeatStartFlags();
  assert.equal(claimHeartbeatStart(), true);

  releaseHeartbeatStart();
  assert.equal(heartbeatIsRunning(), false);
  assert.equal(claimHeartbeatStart(), true, 'the retry is admitted');
});

test('releasing after the timer exists does not re-open the gate', () => {
  resetHeartbeatStartFlags();
  assert.equal(claimHeartbeatStart(), true);
  attachHeartbeatTimer(setInterval(() => {}, 1 << 30));

  releaseHeartbeatStart();
  assert.equal(claimHeartbeatStart(), false, 'still only one loop');
});

test('COMPANION_HEARTBEAT_DISABLED=1 forbids starting', () => {
  assert.equal(companionHeartbeatAllowed({ COMPANION_HEARTBEAT_DISABLED: '1' }), false);
  assert.equal(companionHeartbeatAllowed({}), true);
});

test('the production build phase never starts a heartbeat', () => {
  assert.equal(companionHeartbeatAllowed({ NEXT_PHASE: 'phase-production-build' }), false);
  assert.equal(companionHeartbeatAllowed({ NEXT_PHASE: 'phase-production-server' }), true);
});
