/**
 * 心跳启动闸门 —— 保证同一进程内只有一个常驻循环。
 *
 * 为什么单独成一个模块：`heartbeat.ts` 会连带 import `state.ts` / `nudge.ts`，
 * 它们用了 `@/…` 运行期导入，而 `node --test` 没有路径别名解析器，所以整个
 * `heartbeat.ts` 在测试里加载不了。把这段**判定逻辑**（零依赖）独立出来，
 * 才能让它被真正断言，而不是只能靠线上观察。
 *
 * 为什么闸门必须是**同步**的：`startCompanionHeartbeat()` 的引导流程里有多个
 * await（读状态文件、恢复 presence、写 resume/boot 事件），而 timer 要到流程
 * 末尾才建立。只判断 timer 的话，引导窗口内的第二次调用会一路通过，于是两个
 * setInterval 同时跑，每个 tick 被记两遍。
 *
 * 这不是理论竞态——生产环境恰好有两个调用方：`init-server.ts` 的启动钩子，
 * 以及第一个 `/api/companion/*` 请求，而请求几乎总落在引导窗口里。部署账本里
 * 留下了痕迹：同一 pid、同一秒的两组 runtime.resume + runtime.boot，以及
 * 4 次/分钟的 runtime.tick（间隔配置是 30s）。此外每个 tick 都会把活跃
 * learner 的状态推导跑两遍，日志因此多出一倍噪声，`tickIndex` 也不再与
 * 时间间隔一一对应。
 */

declare global {
  // eslint-disable-next-line no-var
  var __mymaicCompanionTimer: ReturnType<typeof setInterval> | undefined;
  // eslint-disable-next-line no-var
  var __mymaicCompanionStarting: boolean | undefined;
}

/** 是否允许启动心跳（构建期与显式关闭除外）。 */
export function companionHeartbeatAllowed(
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (typeof process === 'undefined') return false;
  if (env.NEXT_PHASE === 'phase-production-build') return false;
  if (env.COMPANION_HEARTBEAT_DISABLED === '1') return false;
  return true;
}

/**
 * 抢占启动权。返回 true 表示由本次调用负责启动。
 * 同步返回，因此只要在第一个 await 之前调用，窗口内的并发调用就必然只有一个赢。
 */
export function claimHeartbeatStart(): boolean {
  if (globalThis.__mymaicCompanionTimer || globalThis.__mymaicCompanionStarting) return false;
  globalThis.__mymaicCompanionStarting = true;
  return true;
}

/** 引导失败时放开闸门让下次调用重试；timer 已建立时保持不放。 */
export function releaseHeartbeatStart(): void {
  if (!globalThis.__mymaicCompanionTimer) globalThis.__mymaicCompanionStarting = false;
}

/** 引导成功：登记定时器。 */
export function attachHeartbeatTimer(timer: ReturnType<typeof setInterval>): void {
  globalThis.__mymaicCompanionTimer = timer;
}

export function heartbeatIsRunning(): boolean {
  return Boolean(globalThis.__mymaicCompanionTimer || globalThis.__mymaicCompanionStarting);
}

/** 仅供测试：清空全部启动标记（会清掉定时器）。 */
export function resetHeartbeatStartFlags(): void {
  if (globalThis.__mymaicCompanionTimer) clearInterval(globalThis.__mymaicCompanionTimer);
  globalThis.__mymaicCompanionTimer = undefined;
  globalThis.__mymaicCompanionStarting = undefined;
}
