/**
 * Companion Presence — 记录"用户在哪个页面、停留多久"。
 *
 * 来源是前端 `StudyCompanionDock` 定期上报（`POST /api/companion/presence`）。
 * 这层提供三种消费者：
 *   1. `state.ts` 用它判定 engagement（focused / idle / away / returning）
 *   2. 心跳每 tick 落 presence 事件到 ledger，形成"访问时间"轨迹
 *   3. 返回给前端，让角色知道当前页面
 *
 * 写入节流：路由变化或距上次写 ≥ 60s 才落一条事件，避免日志被 dwell 淹没。
 */

import { promises as fs } from 'node:fs';
import { dataPath } from '@/lib/server/runtime-paths';
import path from 'node:path';
import { appendEvent } from './ledger.ts';
import { publish } from '@/modules/companion';
import type { UiLanguage } from '@/lib/i18n';

const PRESENCE_FILE = dataPath('companion', 'presence.json');
const DWELL_EVENT_INTERVAL_MS = 60_000;
/** 重新进入时，与上次活跃间隔超过该阈值即视为"回归"。 */
export const RETURNING_GAP_MS = 30 * 60_000;

export interface PresenceRecord {
  learnerId: string;
  route: string | null;
  visibility: 'visible' | 'hidden' | null;
  /** 前端当前 UI 语言，供心跳生成对应语言的提示文案。 */
  language: UiLanguage;
  firstSeenAt: number;
  lastSeenAt: number;
  enteredAt: number;
  /** 本次进入距上次活跃的空档（毫秒）。首见为 0。 */
  gapMs: number;
}

declare global {
  // eslint-disable-next-line no-var
  var __mymaicCompanionPresence: Map<string, PresenceRecord> | undefined;
}

function store(): Map<string, PresenceRecord> {
  if (!globalThis.__mymaicCompanionPresence) {
    globalThis.__mymaicCompanionPresence = new Map();
  }
  return globalThis.__mymaicCompanionPresence;
}

let persistTimer: ReturnType<typeof setTimeout> | null = null;

function schedulePersist() {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    void persistNow();
  }, 5_000);
  persistTimer.unref?.();
}

async function persistNow(): Promise<void> {
  try {
    await fs.mkdir(path.dirname(PRESENCE_FILE), { recursive: true });
    const snapshot = Object.fromEntries(store().entries());
    await fs.writeFile(PRESENCE_FILE, JSON.stringify(snapshot, null, 2), 'utf-8');
  } catch {
    // 内存态可用即可；持久化失败不影响运行
  }
}

/** 启动时恢复，避免重启丢掉"谁在线"。 */
export async function restorePresence(): Promise<void> {
  try {
    const raw = await fs.readFile(PRESENCE_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Record<string, PresenceRecord>;
    const now = Date.now();
    for (const [key, value] of Object.entries(parsed)) {
      // 只恢复最近 24h 的记录，超期视为离线。
      if (value && typeof value.lastSeenAt === 'number' && now - value.lastSeenAt < 86_400_000) {
        store().set(key, value);
      }
    }
  } catch {
    // 无历史文件
  }
}

export interface RecordPresenceInput {
  learnerId: string;
  route: string | null;
  visibility: 'visible' | 'hidden' | null;
  language?: UiLanguage;
}

export async function recordPresence(input: RecordPresenceInput): Promise<PresenceRecord> {
  const now = Date.now();
  const existing = store().get(input.learnerId);
  const language = input.language ?? existing?.language ?? 'zh-CN';

  const routeChanged = existing ? existing.route !== input.route : true;
  const isNewSession = !existing || now - existing.lastSeenAt >= RETURNING_GAP_MS || routeChanged;

  const record: PresenceRecord = existing
    ? {
        ...existing,
        route: input.route,
        visibility: input.visibility,
        language,
        lastSeenAt: now,
        enteredAt: isNewSession ? now : existing.enteredAt,
        gapMs: isNewSession ? now - existing.lastSeenAt : existing.gapMs,
      }
    : {
        learnerId: input.learnerId,
        route: input.route,
        visibility: input.visibility,
        language,
        firstSeenAt: now,
        lastSeenAt: now,
        enteredAt: now,
        gapMs: 0,
      };

  store().set(input.learnerId, record);
  schedulePersist();

  const sinceLastWrite = existing ? now - existing.lastSeenAt : Number.POSITIVE_INFINITY;
  const shouldLog =
    !existing ||
    routeChanged ||
    input.visibility !== existing.visibility ||
    sinceLastWrite >= DWELL_EVENT_INTERVAL_MS;

  if (shouldLog) {
    const kind =
      !existing || routeChanged
        ? 'presence.enter'
        : input.visibility === 'hidden'
          ? 'presence.leave'
          : 'presence.dwell';

    const event = await appendEvent({
      learnerId: input.learnerId,
      kind,
      source: 'presence',
      payload: {
        route: input.route,
        visibility: input.visibility,
        dwellMs: now - record.enteredAt,
        gapMs: isNewSession ? record.gapMs : 0,
      },
    });
    publish({ learnerId: input.learnerId, event });
  }

  return record;
}

export function getPresence(learnerId: string): PresenceRecord | null {
  return store().get(learnerId) ?? null;
}

/**
 * 页面语言的记忆时长。超过它就不再拿旧语言兜底——与 `restorePresence()`
 * 的 24h 同一口径，避免一个长期运行的进程把几天前的选择当成本次页面语言。
 */
const LANGUAGE_MEMORY_MS = 86_400_000;

/**
 * 该 learner 最近一次上报的页面语言。
 *
 * 这是"用户此刻在看哪种语言"的权威来源：页面语言只存在于浏览器，
 * 而提示文案在服务端生成，所以接口在缺少 `?language=` 时应当先问这里，
 * 再退回会话（账号）语言。否则一个不带参数的客户端——例如部署前就加载好
 * 的旧 bundle——会让英文页面收到账号语言（zh-CN）的提示文案。
 */
export function lastKnownLanguage(learnerId: string, now = Date.now()): UiLanguage | null {
  const record = store().get(learnerId);
  if (!record) return null;
  if (now - record.lastSeenAt > LANGUAGE_MEMORY_MS) return null;
  return record.language;
}

export function listPresence(): PresenceRecord[] {
  return Array.from(store().values());
}

/** 心跳用：找出最近仍活跃（默认 15 分钟内有上报）的 learner。 */
export function listActiveLearners(windowMs = 15 * 60_000): PresenceRecord[] {
  const now = Date.now();
  return listPresence().filter((p) => now - p.lastSeenAt <= windowMs);
}

export function dropPresence(learnerId: string): void {
  store().delete(learnerId);
  schedulePersist();
}
