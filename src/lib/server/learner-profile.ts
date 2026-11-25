/**
 * Learner profile service — one aggregate, two cache layers.
 *
 * Background: `buildLearnerContext()` (lib/learning-path/prompt.ts) already knows
 * how to turn prefs + misconception ledger + curriculum position into a prompt
 * block, but production only called it from the tutor bot. Every other AI surface
 * re-asked the learner things the platform already knew, or generated generic
 * content for everyone.
 *
 * This module is the missing middle: it aggregates the three sources once, caches
 * the aggregate (memory + DB snapshot), and hands every generation point the same
 * `withLearnerProfile()` helper.
 *
 * Design (fixed by the task):
 *   memory Map (TTL, `LEARNER_PROFILE_TTL_MS`, default 60s)
 *     → DB snapshot `learner_profile_snapshots` (fresh within TTL, not invalidated)
 *       → live aggregation (backfills both layers)
 *   Invalidation on learning-behaviour writes: drop memory entry + mark snapshot stale.
 *
 * Note: `learner_profile_snapshots` is deliberately NOT `companion_state_snapshots`
 * (that table exists but is unused, and its semantics are different).
 *
 * Existing `@/lib/server/memory` `getOrCreateLearnerProfile()` is a different,
 * lightweight memory record (name/goal/preferences typed in by the learner). Do
 * not merge the two: this one is derived from behaviour, that one is provided by
 * the learner and is the input to `learner_teaching_prefs`.
 */

import { isDatabaseConfigured, query } from '@/modules/kernel';
import { buildLearnerContext, type LearnerContext } from '@/lib/learning-path/prompt';
import type {
  CurriculumGraph,
  LearnerTeachingPrefs,
  Misconception,
} from '@/lib/learning-path/schema';
import type { UiLanguage } from '@/lib/i18n/index';
import {
  getCurriculumGraph,
  getTeachingPrefs,
  listMisconceptions,
  listSubjects,
} from './learning-paths-repo';

export const LEARNER_PROFILE_DEFAULT_TTL_MS = 60_000;
export const LEARNER_PROFILE_SNAPSHOT_VERSION = 1;

/**
 * 未绑定形态下前端生成的一次性学习者标识前缀（`standalone-<ts>-<rand>`）。
 *
 * 这个 id 由客户端自己随机造出来，库里没有它的画像材料；拿它去读画像只会得到一次
 * 空聚合，然后被写进 `learner_profile_snapshots`（该表 learner_id 无外键），
 * 等于用匿名 id 污染快照表。所以画像入口一律短路成 null。
 *
 * 必须与 `src/app/api/tutor/route.ts`、`src/app/tutor/TutorPageClient.tsx` 的
 * 同名常量一致。注释守不住这件事——K-18 的一致性用例直接读三个文件比对字面量。
 */
const STANDALONE_LEARNER_PREFIX = 'standalone-';

/**
 * `standalone-*` 不是画像持有者：它没有也永远不会有画像材料。
 *
 * 导出是给文件层的两个写盘点用的（`memory/learner-profile.ts` 的 `saveLearnerProfile`、
 * `memory/agent-memory.ts` 的 `saveAgentMemory`）：一次性 id 不落盘，否则每次刷新
 * 都留一份永不回收的垃圾文件。判定只此一处，别在别处再写一遍 startsWith。
 */
export function isStandaloneLearnerId(learnerId: string | null | undefined): boolean {
  return Boolean(learnerId && learnerId.startsWith(STANDALONE_LEARNER_PREFIX));
}

/** Effective TTL: env override wins, invalid values fall back to the default. */
export function getLearnerProfileTtlMs(env: NodeJS.ProcessEnv = process.env): number {
  const raw = Number(env.LEARNER_PROFILE_TTL_MS);
  return Number.isFinite(raw) && raw > 0 ? raw : LEARNER_PROFILE_DEFAULT_TTL_MS;
}

/** The stored part of a profile: everything needed to rebuild the prompt block. */
export interface LearnerProfileSources {
  prefs: LearnerTeachingPrefs | null;
  misconceptions: Misconception[];
  graph: CurriculumGraph | null;
}

export interface UnifiedLearnerProfile extends LearnerProfileSources {
  learnerId: string;
  /** Prompt block + which sources contributed. Empty block when nothing is known. */
  context: LearnerContext;
  /** Epoch ms of the aggregation that produced this payload. */
  computedAt: number;
  /** Where this particular response came from — useful in logs and tests. */
  origin: 'memory' | 'snapshot' | 'live';
}

export interface LearnerProfileLoaders {
  loadPrefs(learnerId: string): Promise<LearnerTeachingPrefs>;
  loadMisconceptions(learnerId: string): Promise<Misconception[]>;
  loadGraph(learnerId: string): Promise<CurriculumGraph | null>;
}

export interface LearnerProfileStore {
  read(learnerId: string): Promise<{ sources: LearnerProfileSources; computedAt: number } | null>;
  write(learnerId: string, sources: LearnerProfileSources, computedAt: number): Promise<void>;
  markStale(learnerId: string): Promise<void>;
}

export interface LearnerProfileDeps {
  loaders: LearnerProfileLoaders;
  store: LearnerProfileStore;
  now(): number;
  ttlMs: number;
  language: UiLanguage;
}

export interface GetLearnerProfileOptions {
  /** UI 语言；不接受任意字符串是为了不让调用方各自猜默认值（非三语一律按 zh-CN）。 */
  language?: string;
  now?: number;
  ttlMs?: number;
  /** Test seam: replace any/all collaborators. Production never passes this. */
  deps?: Partial<LearnerProfileDeps>;
}

/** 画像 block 里的「课程位置」段是分语言的；不在三语之内时按中文，与模板兜底一致。 */
function normalizeLanguage(language: string | undefined): UiLanguage {
  return language === 'en-US' || language === 'es-ES' ? language : 'zh-CN';
}

// ============================================================
// Default collaborators
// ============================================================

const DEFAULT_LOADERS: LearnerProfileLoaders = {
  loadPrefs: (learnerId) => getTeachingPrefs(learnerId),
  loadMisconceptions: (learnerId) => listMisconceptions(learnerId, { limit: 20 }),
  /**
   * Curriculum position needs a subject. The graph is per subject by design, so
   * take the learner's most recently touched subject (listSubjects is ordered by
   * updated_at desc) — that is what a tutor would consider "current".
   */
  async loadGraph(learnerId) {
    if (!isDatabaseConfigured()) return null;
    const subjects = await listSubjects(learnerId);
    const subject = subjects[0];
    if (!subject) return null;
    return getCurriculumGraph(subject.id, learnerId);
  },
};

const DEFAULT_STORE: LearnerProfileStore = {
  async read(learnerId) {
    if (!isDatabaseConfigured()) return null;
    const result = await query<{ payload: LearnerProfileSources; computed_at: Date | string }>(
      `SELECT payload, computed_at
         FROM learner_profile_snapshots
        WHERE learner_id = $1
          AND invalidated_at IS NULL
        LIMIT 1`,
      [learnerId],
    );
    const row = result.rows[0];
    if (!row) return null;
    const computedAt =
      row.computed_at instanceof Date ? row.computed_at.getTime() : Date.parse(String(row.computed_at));
    return Number.isFinite(computedAt) ? { sources: row.payload, computedAt } : null;
  },

  async write(learnerId, sources, computedAt) {
    if (!isDatabaseConfigured()) return;
    await query(
      `INSERT INTO learner_profile_snapshots
         (learner_id, payload, computed_at, version, invalidated_at)
       VALUES ($1, $2::jsonb, to_timestamp($3 / 1000.0), $4, NULL)
       ON CONFLICT (learner_id) DO UPDATE
         SET payload = EXCLUDED.payload,
             computed_at = EXCLUDED.computed_at,
             version = EXCLUDED.version,
             invalidated_at = NULL`,
      [learnerId, JSON.stringify(sources), computedAt, LEARNER_PROFILE_SNAPSHOT_VERSION],
    );
  },

  async markStale(learnerId) {
    if (!isDatabaseConfigured()) return;
    await query(
      `UPDATE learner_profile_snapshots
          SET invalidated_at = NOW()
        WHERE learner_id = $1
          AND invalidated_at IS NULL`,
      [learnerId],
    );
  },
};

// ============================================================
// Memory layer
// ============================================================

interface MemoryEntry {
  sources: LearnerProfileSources;
  computedAt: number;
}

const memoryCache = new Map<string, MemoryEntry>();

/** Test-only: drop the in-process layer. */
export function resetLearnerProfileMemoryCache(): void {
  memoryCache.clear();
}

function memoryKey(learnerId: string): string {
  return learnerId;
}

// ============================================================
// Read path
// ============================================================

function buildProfile(
  learnerId: string,
  sources: LearnerProfileSources,
  computedAt: number,
  origin: UnifiedLearnerProfile['origin'],
  language: UiLanguage,
): UnifiedLearnerProfile {
  return {
    learnerId,
    ...sources,
    context: buildLearnerContext({
      prefs: sources.prefs,
      misconceptions: sources.misconceptions,
      graph: sources.graph,
      language,
    }),
    computedAt,
    origin,
  };
}

type ProfileSource = 'prefs' | 'misconceptions' | 'graph';

/**
 * 三源各自的读失败留痕。降级成空是对的，静默不是。
 *
 * tag 与「整体失败」分开：单源失败意味着 block 少一段，整体失败意味着 block 整段缺失，
 * 运维按 tag 过滤时这是两种完全不同的故障。
 */
function warnSourceFailure(source: ProfileSource, err: unknown): void {
  console.warn(
    '[learner-profile] source load failed',
    source,
    err instanceof Error ? err.message : err,
  );
}

async function aggregate(learnerId: string, loaders: LearnerProfileLoaders): Promise<LearnerProfileSources> {
  // Reads never throw: a degraded database must not take down a generation call.
  // 但「降级」必须留痕：否则「查库失败」与「查到了空」在输出上完全一样（规则 1.3 不可证伪）。
  const [prefs, misconceptions, graph] = await Promise.all([
    loaders.loadPrefs(learnerId).catch((err: unknown) => {
      warnSourceFailure('prefs', err);
      return null;
    }),
    loaders.loadMisconceptions(learnerId).catch((err: unknown) => {
      warnSourceFailure('misconceptions', err);
      return [] as Misconception[];
    }),
    loaders.loadGraph(learnerId).catch((err: unknown) => {
      warnSourceFailure('graph', err);
      return null;
    }),
  ]);
  return { prefs, misconceptions, graph };
}

export async function getUnifiedLearnerProfile(
  learnerId: string,
  options: GetLearnerProfileOptions = {},
): Promise<UnifiedLearnerProfile> {
  const language: UiLanguage = normalizeLanguage(options.language);
  const now = options.now ?? Date.now();
  const deps = options.deps ?? {};
  const loaders = deps.loaders ?? DEFAULT_LOADERS;
  const store = deps.store ?? DEFAULT_STORE;
  const ttlMs = options.ttlMs ?? deps.ttlMs ?? getLearnerProfileTtlMs();

  // 1) memory
  const hit = memoryCache.get(memoryKey(learnerId));
  if (hit && now - hit.computedAt < ttlMs) {
    return buildProfile(learnerId, hit.sources, hit.computedAt, 'memory', language);
  }

  // 2) DB snapshot
  const snapshot = await store.read(learnerId);
  if (snapshot && now - snapshot.computedAt < ttlMs) {
    memoryCache.set(memoryKey(learnerId), snapshot);
    return buildProfile(learnerId, snapshot.sources, snapshot.computedAt, 'snapshot', language);
  }

  // 3) live aggregation, backfilling both layers
  const sources = await aggregate(learnerId, loaders);
  const entry: MemoryEntry = { sources, computedAt: now };
  memoryCache.set(memoryKey(learnerId), entry);
  await store.write(learnerId, sources, now);
  return buildProfile(learnerId, sources, now, 'live', language);
}

/**
 * Drop the cached aggregate for one learner.
 *
 * Call this from every write that changes what a generation point would see:
 * practice attempts, misconception upserts/resolutions, node progress, prefs.
 * Both layers are invalidated; the next read re-aggregates.
 */
export async function invalidateLearnerProfile(
  learnerId: string,
  deps: { store?: LearnerProfileStore } = {},
): Promise<void> {
  memoryCache.delete(memoryKey(learnerId));
  await (deps.store ?? DEFAULT_STORE).markStale(learnerId);
}

/**
 * Invalidate, but never let a *failing* invalidation break the caller's write flow.
 *
 * The write has already succeeded at this point; what a failed invalidation costs is
 * cache freshness (up to one TTL of stale profile), not data. So it must not throw.
 * It must not be silent either: swallowing the error without a trace means production
 * shows "practice saved but the next suggestion never changed" with nothing in the log
 * to explain it. The warn below is the only evidence an operator gets, so keep it.
 */
export async function invalidateLearnerProfileSafely(
  learnerId: string,
  deps: { store?: LearnerProfileStore } = {},
): Promise<void> {
  try {
    await invalidateLearnerProfile(learnerId, deps);
  } catch (err) {
    warnInvalidateFailure(err);
  }
}

/** The single place the invalidation failure becomes visible. Exported so it can be tested. */
export function warnInvalidateFailure(err: unknown): void {
  console.warn(
    '[learner-profile] invalidate failed',
    err instanceof Error ? err.message : err,
  );
}

/** 聚合整体失败（store 读写抛错、build 抛错）的唯一留痕点。两个注入口共用，别各写一套。 */
export function warnAggregateFailure(err: unknown): void {
  console.warn('[learner-profile] aggregate failed', err instanceof Error ? err.message : err);
}

// 三个 tag 的分工（按 tag 过滤日志时用）：
//   [learner-profile] invalidate failed   — 失效失败（写入主流程照常）
//   [learner-profile] source load failed  — 单源降级（block 少一段），第二参是源名
//   [learner-profile] aggregate failed    — 整体失败（block 整段缺失）

// ============================================================
// Injection helper (the single door all generation points use)
// ============================================================

/**
 * Append the learner block to a prompt's parts array.
 *
 * No learner id, no profile, or an empty block all return the parts unchanged —
 * `injectLearnerContext`'s existing "nothing known → empty string" contract
 * (A5) is preserved, so a cold learner never gets an empty shell section.
 */
export async function withLearnerProfile(
  parts: readonly string[],
  learnerId: string | null | undefined,
  options: GetLearnerProfileOptions = {},
): Promise<string[]> {
  const base = parts.filter(Boolean);
  // K-18：`standalone-*` 一律按「没有 learnerId」处理，走下面既有的早退分支。
  // 短路在这里而不是在各调用点，13 个注入点自动受益，也不用改签名。
  const profileLearnerId = isStandaloneLearnerId(learnerId) ? null : learnerId;
  if (!profileLearnerId) return base;
  const profile = await getUnifiedLearnerProfile(profileLearnerId, options).catch((err: unknown) => {
    warnAggregateFailure(err);
    return null;
  });
  if (!profile?.context.block) return base;
  return [...base, profile.context.block];
}

/** Block-only convenience, for callers that assemble messages themselves. */
export async function getLearnerProfileBlock(
  learnerId: string | null | undefined,
  options: GetLearnerProfileOptions = {},
): Promise<string> {
  // 同一个门，同一口径：`standalone-*` 不读也不写画像（K-18）。
  const profileLearnerId = isStandaloneLearnerId(learnerId) ? null : learnerId;
  if (!profileLearnerId) return '';
  const profile = await getUnifiedLearnerProfile(profileLearnerId, options).catch((err: unknown) => {
    warnAggregateFailure(err);
    return null;
  });
  return profile?.context.block ?? '';
}
