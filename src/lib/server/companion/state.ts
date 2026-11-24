/**
 * Companion State — 由「用户访问时间 + 当下日志 + 学习数据」实时推导 LearningState。
 *
 * 输入三路：
 *   1. presence（访问时间、路由、停留、空档）  ← presence.ts
 *   2. learning-path 数据（掌握度、错题账本、练习节奏、连击）← learning-paths-repo
 *   3. learner-profile（平均单次时长）           ← memory/learner-profile（只读）
 *
 * 是纯规则引擎：不依赖 LLM，结果确定、可单测。提示文案再交给 nudge.ts。
 */

import { getPresence, RETURNING_GAP_MS } from './presence.ts';
import { injectGuidance, planNudge } from './nudge.ts';
import { appendEvent } from './ledger.ts';
import { publish } from '@/modules/companion';
import {
  getCurriculumGraph,
  getPracticeStreak,
  getRecentActivity,
  listMisconceptions,
  listSubjects,
} from '@/lib/server/learning-paths-repo';
import { getLearnerProfile } from '@/lib/server/memory/learner-profile';
import { localizeContents } from '@/lib/server/i18n/content-translation';
import { readEvolutionState } from './evolution-watch.ts';
import type {
  CompanionDueReview,
  CompanionEngagement,
  CompanionPresenceState,
  CompanionSuggestedAction,
  LearningState,
} from '@/lib/companion/types';
import type { UiLanguage } from '@/lib/i18n';

const FOCUSED_WINDOW_MS = 120_000;   // ≤2 分钟内有上报 → 仍在场
const IDLE_WINDOW_MS = 10 * 60_000;  // ≤10 分钟 → 空闲
const DEFAULT_AVG_SESSION_MIN = 25;

/** 上次快照（仅内存）：内容不变则不重复落库 / 不发 SSE。 */
const lastSnapshot = new Map<string, string>();

function computeEngagement(args: {
  deltaMs: number;
  sessionMs: number;
  gapMs: number;
}): { engagement: CompanionEngagement; presence: CompanionPresenceState } {
  const { deltaMs, sessionMs, gapMs } = args;

  if (deltaMs <= FOCUSED_WINDOW_MS) {
    // 刚回来（空档 ≥ 30 分钟且本次停留尚短）标记为 returning，让伴侣致意一次。
    if (gapMs >= RETURNING_GAP_MS && sessionMs < 3 * 60_000) {
      return { engagement: 'returning', presence: 'online' };
    }
    return { engagement: 'focused', presence: 'online' };
  }
  if (deltaMs <= IDLE_WINDOW_MS) return { engagement: 'idle', presence: 'idle' };
  if (deltaMs <= 60 * 60_000) return { engagement: 'away', presence: 'away' };
  return { engagement: 'offline', presence: 'offline' };
}

function computeMomentum(recent: Array<{ attempts: number }>, streak: number): number {
  if (recent.length === 0) return 0;
  const recentWindow = recent.slice(-3).reduce((sum, d) => sum + d.attempts, 0);
  const priorWindow = recent.slice(0, Math.max(0, recent.length - 3)).reduce((sum, d) => sum + d.attempts, 0);
  const base = priorWindow === 0 ? (recentWindow > 0 ? 40 : 0) : Math.round(((recentWindow - priorWindow) / priorWindow) * 60);
  const streakBonus = Math.min(30, streak * 6);
  return Math.max(-100, Math.min(100, base + streakBonus));
}

export interface DeriveOptions {
  language: UiLanguage;
  /** 是否允许写 state.derived 事件与 SSE（心跳中为 true）。 */
  emit?: boolean;
}

export async function deriveLearningState(
  learnerId: string,
  options: DeriveOptions = { language: 'zh-CN', emit: true },
): Promise<LearningState> {
  const now = Date.now();
  const presence = getPresence(learnerId);

  const deltaMs = presence ? now - presence.lastSeenAt : Number.POSITIVE_INFINITY;
  const sessionMs = presence ? now - presence.enteredAt : 0;
  const { engagement, presence: presenceState } = computeEngagement({
    deltaMs,
    sessionMs,
    gapMs: presence?.gapMs ?? 0,
  });

  // ---- 学习数据 ----
  const subjects = await listSubjects(learnerId);
  const activeSubject = subjects[0] ?? null;

  let nodeId: string | null = null;
  let nodeTitle: string | null = null;
  let weakestNodeId: string | null = null;
  let weakestNodeTitle: string | null = null;

  if (activeSubject) {
    const graph = await getCurriculumGraph(activeSubject.id, learnerId);
    if (graph && graph.nodes.length > 0) {
      // 当前节点：最近练习过的；否则第一个已解锁且未掌握的。
      const practiced = graph.nodes
        .filter((n) => n.progress?.lastPracticedAt)
        .sort((a, b) => (b.progress?.lastPracticedAt ?? 0) - (a.progress?.lastPracticedAt ?? 0));
      const unlockedUnmastered = graph.order
        .map((id) => graph.nodes.find((n) => n.id === id) ?? null)
        .filter((n): n is NonNullable<typeof n> => n !== null)
        .filter((n) => graph.unlocked.includes(n.id) && n.effectiveStatus !== 'project_verified');

      const current = practiced[0] ?? unlockedUnmastered[0] ?? null;
      nodeId = current?.id ?? null;
      nodeTitle = current?.title ?? null;

      // 最薄弱：有进度记录的节点里掌握度最低的。
      const withProgress = graph.nodes
        .filter((n) => n.progress != null)
        .sort((a, b) => a.effectiveMastery - b.effectiveMastery);
      if (withProgress.length > 0) {
        weakestNodeId = withProgress[0].id;
        weakestNodeTitle = withProgress[0].title;
      }
    }
  }

  const misconceptions = await listMisconceptions(learnerId, { limit: 20 });
  const dueReview: CompanionDueReview[] = misconceptions
    .filter((m) => !m.resolved)
    .slice(0, 5)
    .map((m) => ({
      id: m.id,
      topic: m.topic,
      importance: m.importance,
      occurrenceCount: m.occurrenceCount,
    }));

  const streak = await getPracticeStreak(learnerId);
  const recent = await getRecentActivity(learnerId, 7);
  const momentum = computeMomentum(recent, streak);

  let avgSessionMinutes = DEFAULT_AVG_SESSION_MIN;
  try {
    const profile = await getLearnerProfile(learnerId);
    if (profile?.avgSessionDurationMin && profile.avgSessionDurationMin > 0) {
      avgSessionMinutes = profile.avgSessionDurationMin;
    }
  } catch {
    // 无 profile 时用默认
  }

  const sessionMinutes = Math.max(0, Math.round(sessionMs / 60_000));

  // ---- 内容本地化（用户内容按页面语言翻译）----
  //
  // 课程名 / 节点名 / 错题主题由课堂生成写库，只留下生成时的语言。英文或西语
  // 页面直接渲染就是中英夹杂，所以在组装 state 之前按页面语言翻译一次。
  // 命中缓存时近乎零开销；失败回退原文，绝不影响状态推导。
  const localized = await localizeContents(
    [activeSubject?.name, nodeTitle, weakestNodeTitle, ...dueReview.map((d) => d.topic)],
    options.language,
  );
  const localizedSubjectName = localized[0] || null;
  const localizedNodeTitle = localized[1] || null;
  const localizedWeakestNodeTitle = localized[2] || null;
  const localizedDueReview: CompanionDueReview[] = dueReview.map((item, index) => {
    const topic = localized[3 + index];
    return topic ? { ...item, topic } : item;
  });

  // ---- 进化指令注入（写 inject 事件）----
  const evolution = await readEvolutionState();
  const guidance = await injectGuidance(evolution.version || 1);

  // ---- 提示 ----
  const { nudge, suppressedReason } = await planNudge(
    {
      language: options.language,
      engagement,
      sessionMinutes,
      avgSessionMinutes,
      streak,
      gapMs: presence?.gapMs ?? 0,
      subjectName: localizedSubjectName,
      currentNodeTitle: localizedNodeTitle,
      weakestNodeTitle: localizedWeakestNodeTitle,
      dueReview: localizedDueReview,
      // 提醒语要贴着这个 learner 的画像；deriveLearningState 作用域内持有真实 learnerId。
      learnerId,
    },
    guidance,
  );

  // ---- 建议动作 ----
  let suggestedAction: CompanionSuggestedAction;
  if (localizedDueReview.length > 0) {
    suggestedAction = { kind: 'review', nodeId: weakestNodeId, label: localizedDueReview[0].topic };
  } else if (nudge?.kind === 'rest') {
    suggestedAction = { kind: 'rest', nodeId: null, label: '' };
  } else if (weakestNodeId) {
    suggestedAction = { kind: 'practice', nodeId: weakestNodeId, label: localizedWeakestNodeTitle ?? '' };
  } else if (activeSubject) {
    suggestedAction = { kind: 'explore', nodeId, label: localizedSubjectName ?? '' };
  } else {
    suggestedAction = { kind: 'explore', nodeId: null, label: '' };
  }

  const state: LearningState = {
    learnerId,
    at: now,
    engagement,
    presence: {
      route: presence?.route ?? null,
      visibility: presence?.visibility ?? null,
      lastSeenAt: presence?.lastSeenAt ?? null,
      dwellMs: sessionMs,
    },
    subjectId: activeSubject?.id ?? null,
    subjectName: localizedSubjectName,
    nodeId,
    nodeTitle: localizedNodeTitle,
    weakestNodeId,
    weakestNodeTitle: localizedWeakestNodeTitle,
    dueReview: localizedDueReview,
    momentum,
    sessionMinutes,
    streak,
    suggestedAction,
    nudge,
  };

  // 记录 presenceState 供调用方（SSE / 心跳）使用
  (state as LearningState & { presenceState?: CompanionPresenceState }).presenceState = presenceState;

  if (options.emit !== false) {
    const fingerprint = JSON.stringify({
      language: options.language,
      engagement,
      nodeId,
      weakestNodeId,
      due: localizedDueReview.map((d) => d.id),
      momentum,
      nudge: nudge?.text ?? null,
    });

    if (lastSnapshot.get(learnerId) !== fingerprint) {
      lastSnapshot.set(learnerId, fingerprint);
      const event = await appendEvent({
        learnerId,
        kind: 'state.derived',
        source: 'signal',
        payload: {
          language: options.language,
          engagement,
          subjectId: state.subjectId,
          nodeId,
          weakestNodeId,
          dueReview: localizedDueReview.map((d) => ({ id: d.id, topic: d.topic, importance: d.importance })),
          momentum,
          sessionMinutes,
          suggestedAction,
          nudge: nudge ? { kind: nudge.kind, text: nudge.text, generator: nudge.generator } : null,
          suppressedReason,
        },
      });
      publish({ learnerId, state, event });
    } else {
      publish({ learnerId, state });
    }
  }

  return state;
}

/** 测试用：清空快照缓存。 */
export function resetStateCache() {
  lastSnapshot.clear();
}

/** 供 API 层读取当前在线状态（不触发落库）。 */
export function peekEngagement(learnerId: string): CompanionEngagement {
  const presence = getPresence(learnerId);
  if (!presence) return 'offline';
  const now = Date.now();
  const delta = now - presence.lastSeenAt;
  const { engagement } = computeEngagement({
    deltaMs: delta,
    sessionMs: now - presence.enteredAt,
    gapMs: presence.gapMs,
  });
  return engagement;
}
