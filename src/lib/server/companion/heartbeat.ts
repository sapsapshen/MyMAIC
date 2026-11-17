/**
 * Companion Heartbeat — 常驻循环，让 Study-Mate 变成一个"一直工作的 agent"。
 *
 * 生命周期：
 *   startCompanionHeartbeat()
 *     ├─ restorePresence()          恢复"谁在线"
 *     ├─ 读取上次心跳时间 → 若存在空档，写 runtime.resume（含 downtimeMs）
 *     ├─ 写 runtime.boot
 *     └─ setInterval(TICK_MS)
 *          ├─ 对每个活跃 learner: deriveLearningState() → 写 state.derived / 发 SSE
 *          ├─ checkEvolution()        扫描 PenguinHarness 产物 → 写 evolution.*
 *          └─ 写 runtime.tick（系统级，间隔固定 → 日志有洞即可见）
 *
 * 安全约束：
 *   * 单例（globalThis 守卫），避免 Next dev 热重载重复启动
 *   * 构建期不启动（NEXT_PHASE=phase-production-build）
 *   * timer.unref()，不阻止进程退出
 *   * COMPANION_HEARTBEAT_DISABLED=1 可整体关闭（测试用）
 */

import { promises as fs } from 'node:fs';
import { dataPath } from '@/lib/server/runtime-paths';
import path from 'node:path';
import { appendEvent, SYSTEM_LEARNER, tailLedger } from './ledger.ts';
import { checkEvolution } from './evolution-watch.ts';
import { deriveLearningState } from './state.ts';
import { listActiveLearners, restorePresence } from './presence.ts';
import {
  attachHeartbeatTimer,
  claimHeartbeatStart,
  companionHeartbeatAllowed,
  heartbeatIsRunning,
  releaseHeartbeatStart,
} from './start-gate.ts';

const STATE_FILE = dataPath('companion', 'heartbeat.json');

const DEFAULT_TICK_MS = Number(process.env.COMPANION_TICK_MS ?? 30_000);

interface HeartbeatState {
  startedAt: number;
  lastTickAt: number;
  tickIndex: number;
}

declare global {
  // eslint-disable-next-line no-var
  var __mymaicCompanionTickIndex: number | undefined;
  // eslint-disable-next-line no-var
  var __mymaicCompanionStartedAt: number | undefined;
}

async function readHeartbeatState(): Promise<HeartbeatState | null> {
  try {
    const raw = await fs.readFile(STATE_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as HeartbeatState;
    return typeof parsed.lastTickAt === 'number' ? parsed : null;
  } catch {
    return null;
  }
}

async function writeHeartbeatState(state: HeartbeatState): Promise<void> {
  try {
    await fs.mkdir(path.dirname(STATE_FILE), { recursive: true });
    await fs.writeFile(STATE_FILE, JSON.stringify(state), 'utf-8');
  } catch {
    // 状态文件失败不影响循环
  }
}

async function tick(tickIndex: number): Promise<void> {
  const startedMs = Date.now();

  try {
    // 1. 活跃 learner 的状态推导（含 SSE 扇出）
    const active = listActiveLearners();
    for (const record of active) {
      try {
        await deriveLearningState(record.learnerId, { language: record.language ?? 'zh-CN', emit: true });
      } catch (error) {
        await appendEvent({
          learnerId: record.learnerId,
          kind: 'runtime.error',
          source: 'runtime',
          payload: { where: 'deriveLearningState', message: error instanceof Error ? error.message : String(error) },
        });
      }
    }

    // 2. PenguinHarness 进化观察（无变化则静默）
    await checkEvolution();

    // 3. 心跳本身（间隔固定 → 有洞即可见）
    await appendEvent({
      learnerId: SYSTEM_LEARNER,
      kind: 'runtime.tick',
      source: 'heartbeat',
      payload: {
        tickIndex,
        activeLearners: active.length,
        durMs: Date.now() - startedMs,
      },
    });
  } catch (error) {
    console.warn('[companion] tick failed', error instanceof Error ? error.message : error);
  }

  await writeHeartbeatState({
    startedAt: globalThis.__mymaicCompanionStartedAt ?? startedMs,
    lastTickAt: Date.now(),
    tickIndex,
  });
}

export function startCompanionHeartbeat(): void {
  // 顺序很重要：先做环境判定，再同步抢占启动权，最后才进入有 await 的引导。
  if (!companionHeartbeatAllowed()) return;
  if (!claimHeartbeatStart()) return;

  const tickMs = Number.isFinite(DEFAULT_TICK_MS) && DEFAULT_TICK_MS >= 5_000 ? DEFAULT_TICK_MS : 30_000;

  void (async () => {
    try {
      const previous = await readHeartbeatState();
      const now = Date.now();
      globalThis.__mymaicCompanionStartedAt = now;

      await restorePresence();

      // 检测断档并显式记录
      if (previous && previous.lastTickAt > 0) {
        const downtimeMs = now - previous.lastTickAt;
        if (downtimeMs > tickMs * 2) {
          await appendEvent({
            learnerId: SYSTEM_LEARNER,
            kind: 'runtime.resume',
            source: 'runtime',
            payload: {
              lastTickAt: previous.lastTickAt,
              downtimeMs,
              missedTicks: Math.max(0, Math.round(downtimeMs / tickMs) - 1),
              previousTickIndex: previous.tickIndex,
            },
          });
        }
      }

      // 兜底：若 chain/state 文件丢失但日志仍在，用日志尾部补出"上一条时间"。
      const tail = await tailLedger(SYSTEM_LEARNER, 1);
      await appendEvent({
        learnerId: SYSTEM_LEARNER,
        kind: 'runtime.boot',
        source: 'runtime',
        payload: {
          pid: process.pid,
          nodeVersion: process.version,
          tickMs,
          lastEventAt: tail[0]?.at ?? null,
        },
      });

      let index = previous?.tickIndex ?? 0;
      globalThis.__mymaicCompanionTickIndex = index;

      // 立即跑一次，避免等待首个间隔
      index += 1;
      globalThis.__mymaicCompanionTickIndex = index;
      await tick(index);

      const timer = setInterval(() => {
        const next = (globalThis.__mymaicCompanionTickIndex ?? 0) + 1;
        globalThis.__mymaicCompanionTickIndex = next;
        void tick(next);
      }, tickMs);
      timer.unref?.();
      attachHeartbeatTimer(timer);

      console.info(`[companion] heartbeat started (pid=${process.pid}, tick=${tickMs}ms)`);
    } catch (error) {
      // 引导失败时放开闸门，让下一次调用重试，而不是让 agent 静默地永远不启动。
      releaseHeartbeatStart();
      console.warn(
        '[companion] heartbeat bootstrap failed',
        error instanceof Error ? error.message : error,
      );
    }
  })();
}

/** 幂等启动（API 路由与 init-server 都可调用）。 */
export function ensureCompanionStarted(): void {
  startCompanionHeartbeat();
}

export function companionHeartbeatRunning(): boolean {
  return heartbeatIsRunning();
}
