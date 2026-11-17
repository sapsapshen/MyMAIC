/**
 * Companion Ledger — 显式、持久、不间断的运行日志。
 *
 * 设计（对齐「显式 / 持久 / 不间断」三条要求）：
 *
 *  1. **文件即真相**（承 PenguinHarness §0/§8）：每条事件 append 成一行 JSON 到
 *     `data/companion/ledger/<key>/<YYYY-MM-DD>.jsonl`。append-only，永不重写。
 *  2. **DB 是镜像**：同一条也写进 `companion_events`，供状态推导与 UI 查询。
 *     DB 不可用（本地无 Postgres）不影响日志本身 —— 文件照写。
 *  3. **不间断可证明**：
 *       - `seq` 在每个 learner 内单调 +1（chain state 文件跨重启保留）
 *       - 每行带 `prev_hash`，形成哈希链，缺行/篡改可检出
 *       - 每 TICK 写 heartbeat，间隔固定 → 有洞即见
 *  4. **串行化**：同一 learner 的 append 走 promise 队列，避免并发分配出重复 seq。
 */

import { createHash, randomUUID } from 'node:crypto';
import { dataPath } from '@/lib/server/runtime-paths';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { CompanionEvent, CompanionEventSource } from '@/lib/companion/types';

const ROOT_DIR = dataPath('companion');
const LEDGER_DIR = path.join(ROOT_DIR, 'ledger');
const CHAIN_DIR = path.join(ROOT_DIR, 'chain');

export const SYSTEM_LEARNER = '*';

interface ChainState {
  seq: number;
  hash: string;
}

interface AppendInput {
  learnerId: string;
  kind: string;
  source: CompanionEventSource;
  payload?: Record<string, unknown>;
  phase?: string | null;
  runId?: string | null;
  /** 覆盖时间戳（用于回放 / 测试）；默认 now。 */
  at?: number;
}

// 每 learner 的写队列 + chain 缓存
const chainCache = new Map<string, ChainState>();
const writeQueues = new Map<string, Promise<unknown>>();

function storageKey(learnerId: string): string {
  return Buffer.from(learnerId, 'utf8').toString('base64url');
}

function dayKey(at: number): string {
  return new Date(at).toISOString().slice(0, 10);
}

function ledgerFile(learnerId: string, at: number): string {
  return path.join(LEDGER_DIR, storageKey(learnerId), `${dayKey(at)}.jsonl`);
}

function chainFile(learnerId: string): string {
  return path.join(CHAIN_DIR, `${storageKey(learnerId)}.json`);
}

/** 稳定序列化：对象 key 排序，保证 hash 可复现。 */
function canonical(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value ?? null);
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`;
}

function computeHash(args: {
  prevHash: string | null;
  seq: number;
  at: number;
  kind: string;
  payload: Record<string, unknown>;
}): string {
  const material = [
    args.prevHash ?? '',
    String(args.seq),
    String(args.at),
    args.kind,
    canonical(args.payload),
  ].join('|');
  return createHash('sha256').update(material).digest('hex');
}

async function readChain(learnerId: string): Promise<ChainState> {
  const cached = chainCache.get(learnerId);
  if (cached) return cached;
  try {
    const raw = await fs.readFile(chainFile(learnerId), 'utf-8');
    const parsed = JSON.parse(raw) as ChainState;
    if (typeof parsed.seq === 'number' && typeof parsed.hash === 'string') {
      chainCache.set(learnerId, parsed);
      return parsed;
    }
  } catch {
    // 无 chain 文件 = 全新 learner
  }
  const fresh: ChainState = { seq: 0, hash: '' };
  chainCache.set(learnerId, fresh);
  return fresh;
}

async function writeChain(learnerId: string, state: ChainState): Promise<void> {
  chainCache.set(learnerId, state);
  await fs.mkdir(CHAIN_DIR, { recursive: true });
  await fs.writeFile(chainFile(learnerId), JSON.stringify(state), 'utf-8');
}

async function persistToDatabase(event: CompanionEvent): Promise<void> {
  // 惰性引入：ledger 是"文件即真相"层，不该因为 DB 模块（pg pool）而让
  // 依赖图变重，也让本模块可以被纯文件单测直接 import。
  let db: typeof import('@/modules/kernel');
  try {
    db = await import('@/modules/kernel');
  } catch {
    return;
  }
  if (!db.isDatabaseConfigured()) return;
  try {
    await db.query(
      `INSERT INTO companion_events
         (id, learner_id, seq, at, kind, phase, source, payload, prev_hash, hash, run_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11)
       ON CONFLICT (id) DO NOTHING`,
      [
        event.id,
        event.learnerId,
        event.seq,
        new Date(event.at),
        event.kind,
        event.phase ?? null,
        event.source,
        JSON.stringify(event.payload ?? {}),
        event.prevHash ?? null,
        event.hash,
        event.runId ?? null,
      ],
    );
  } catch (error) {
    // 镜像失败不阻断日志：文件是唯一真相。
    console.warn('[companion] ledger db mirror failed', error instanceof Error ? error.message : error);
  }
}

/** 单次 append（内部调用，已在队列中执行时使用）。 */
async function appendInner(input: AppendInput): Promise<CompanionEvent> {
  const at = input.at ?? Date.now();
  const chain = await readChain(input.learnerId);
  const seq = chain.seq + 1;
  const payload = input.payload ?? {};
  const hash = computeHash({ prevHash: chain.hash || null, seq, at, kind: input.kind, payload });

  const event: CompanionEvent = {
    id: `evt_${randomUUID()}`,
    learnerId: input.learnerId,
    seq,
    at,
    kind: input.kind,
    phase: input.phase ?? null,
    source: input.source,
    payload,
    prevHash: chain.hash || null,
    hash,
    runId: input.runId ?? null,
  };

  const file = ledgerFile(input.learnerId, at);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.appendFile(file, `${JSON.stringify(event)}\n`, 'utf-8');

  await writeChain(input.learnerId, { seq, hash });
  await persistToDatabase(event);

  return event;
}

/**
 * 追加一条事件。同一 learner 串行执行，跨 learner 并行。
 */
export function appendEvent(input: AppendInput): Promise<CompanionEvent> {
  const prev = writeQueues.get(input.learnerId) ?? Promise.resolve();
  const next = prev.then(
    () => appendInner(input),
    () => appendInner(input),
  );
  // 保持队列不因单次失败而断链
  writeQueues.set(
    input.learnerId,
    next.catch(() => undefined),
  );
  return next;
}

/** 读取某 learner 的日志尾部（从最近若干天文件中回溯）。 */
export async function tailLedger(learnerId: string, limit = 8): Promise<CompanionEvent[]> {
  const dir = path.join(LEDGER_DIR, storageKey(learnerId));
  let files: string[];
  try {
    files = (await fs.readdir(dir)).filter((f) => f.endsWith('.jsonl')).sort().reverse();
  } catch {
    return [];
  }

  const collected: CompanionEvent[] = [];
  for (const file of files) {
    if (collected.length >= limit) break;
    try {
      const raw = await fs.readFile(path.join(dir, file), 'utf-8');
      const lines = raw.split('\n').filter(Boolean);
      for (let i = lines.length - 1; i >= 0 && collected.length < limit; i -= 1) {
        try {
          collected.push(JSON.parse(lines[i]) as CompanionEvent);
        } catch {
          // 跳过损坏行（不应发生）
        }
      }
    } catch {
      // 文件不可读则继续更早的
    }
  }
  return collected;
}

/**
 * 读取系统级（learnerId='*'）事件尾部，主要用于把 evolution.* 事件
 * 混入任意用户的日志视图。
 */
export function tailSystemLedger(limit = 8): Promise<CompanionEvent[]> {
  return tailLedger(SYSTEM_LEARNER, limit);
}

export interface ChainVerifyResult {
  ok: boolean;
  totalEvents: number;
  firstSeq: number | null;
  lastSeq: number | null;
  gaps: Array<{ expected: number; got: number }>;
  brokenLinks: Array<{ seq: number }>;
}

/**
 * 校验某 learner 的哈希链 + seq 连续性。
 * 用于「不间断」的自动化证据（scripts/companion-verify-log.mjs）。
 */
export async function verifyChain(learnerId: string): Promise<ChainVerifyResult> {
  const dir = path.join(LEDGER_DIR, storageKey(learnerId));
  const result: ChainVerifyResult = {
    ok: true,
    totalEvents: 0,
    firstSeq: null,
    lastSeq: null,
    gaps: [],
    brokenLinks: [],
  };

  let files: string[];
  try {
    files = (await fs.readdir(dir)).filter((f) => f.endsWith('.jsonl')).sort();
  } catch {
    return result;
  }

  let prevHash: string | null = null;
  let expectedSeq: number | null = null;

  for (const file of files) {
    let raw: string;
    try {
      raw = await fs.readFile(path.join(dir, file), 'utf-8');
    } catch {
      continue;
    }
    for (const line of raw.split('\n')) {
      if (!line) continue;
      let event: CompanionEvent;
      try {
        event = JSON.parse(line) as CompanionEvent;
      } catch {
        continue;
      }
      result.totalEvents += 1;
      if (result.firstSeq === null) result.firstSeq = event.seq;
      result.lastSeq = event.seq;

      if (expectedSeq !== null && event.seq !== expectedSeq) {
        result.gaps.push({ expected: expectedSeq, got: event.seq });
        result.ok = false;
      }
      expectedSeq = event.seq + 1;

      if ((event.prevHash ?? null) !== (prevHash ?? null)) {
        result.brokenLinks.push({ seq: event.seq });
        result.ok = false;
      }
      prevHash = event.hash;
    }
  }

  return result;
}

/** 测试用：清空内存缓存（chain / 队列）。 */
export function resetLedgerCaches() {
  chainCache.clear();
  writeQueues.clear();
}

/** 让调用方能定位日志目录（CLI 脚本 / 文档）。 */
export function ledgerRootDir(): string {
  return LEDGER_DIR;
}

export { canonical as canonicalJson };
