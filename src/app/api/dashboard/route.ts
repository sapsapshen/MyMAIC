/**
 * /api/dashboard — real learning aggregates (Phase 3).
 *
 * Replaces the hardcoded `STATS_DATA` / `WEEKLY_ACTIVITY` the dashboard used to
 * ship. Those were decorative: the page's own copy admitted they were sample
 * data, and they stayed that way because there was nothing behind them.
 *
 * Every number here is derived from `practice_attempts` and `learning_subjects`,
 * so the dashboard reflects what the learner actually did. The one thing it
 * deliberately does not invent is study *duration* — there is no honest source
 * for it, so it reports attempt counts instead of fabricated hours.
 */

import { NextRequest } from 'next/server';
import { createRequestId, jsonError, jsonSuccess } from '@/lib/server/api-utils';
import { getRequestSession } from '@/lib/server/auth/session';
import {
  countAttempts,
  getPracticeStreak,
  getRecentActivity,
  listMisconceptions,
  summarizeSubjects,
} from '@/lib/server/learning-paths-repo';
import { isDatabaseConfigured } from '@/lib/server/db';
import { deriveLedgerInsights } from '@/lib/learning-path/ledger';
import {
  localizeMisconceptions,
  localizeSubjectSummaries,
  resolveContentLanguage,
} from '@/lib/server/i18n/localize-learning-content';

export const dynamic = 'force-dynamic';

const DAY_MS = 86_400_000;

export async function GET(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'dashboard', startMs } as const;

  const session = await getRequestSession(request);
  if (!session) {
    return jsonError(requestId, 'Authentication required', 401, 'AUTH_REQUIRED', undefined, logContext);
  }

  if (!isDatabaseConfigured()) {
    return jsonError(
      requestId,
      'Dashboard data requires a configured database',
      503,
      'DATABASE_NOT_CONFIGURED',
      undefined,
      logContext,
    );
  }

  try {
    const [summaries, attempts, streak, activity, misconceptions] = await Promise.all([
      summarizeSubjects(session.uid),
      countAttempts(session.uid),
      getPracticeStreak(session.uid),
      getRecentActivity(session.uid, 7),
      listMisconceptions(session.uid, { limit: 50 }),
    ]);

    // Fill the 7-day window so the chart has a slot for days with no activity,
    // rather than silently omitting them and compressing the axis.
    const byDay = new Map(activity.map((entry) => [entry.day, entry]));
    const today = new Date();
    const weekly: Array<{ day: string; attempts: number; nodesTouched: number; passed: number }> = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const date = new Date(today.getTime() - offset * DAY_MS);
      const key = date.toISOString().slice(0, 10);
      weekly.push(byDay.get(key) ?? { day: key, attempts: 0, nodesTouched: 0, passed: 0 });
    }

    // 课程名与错题主题是用户内容，按页面语言翻译后再出网。
    // 数字（nodeCount / mastery …）与枚举标签不受影响。
    const language = resolveContentLanguage(request, session.uid, session.language);
    const [localizedSummaries, localizedMisconceptions] = await Promise.all([
      localizeSubjectSummaries(summaries, language),
      localizeMisconceptions(misconceptions, language),
    ]);

    const totals = localizedSummaries.reduce(
      (acc, summary) => {
        acc.nodes += summary.nodeCount;
        acc.mastered += summary.masteredCount;
        acc.inProgress += summary.inProgressCount;
        acc.needsReview += summary.needsReviewCount;
        return acc;
      },
      { nodes: 0, mastered: 0, inProgress: 0, needsReview: 0 },
    );

    const averageMastery =
      localizedSummaries.length > 0
        ? localizedSummaries.reduce((sum, s) => sum + s.averageMastery, 0) / localizedSummaries.length
        : 0;

    return jsonSuccess(
      requestId,
      {
        stats: {
          subjects: localizedSummaries.length,
          nodes: totals.nodes,
          mastered: totals.mastered,
          inProgress: totals.inProgress,
          needsReview: totals.needsReview,
          attempts,
          streak,
          averageMastery,
          openMisconceptions: localizedMisconceptions.filter((m) => !m.resolved).length,
        },
        subjects: localizedSummaries,
        weekly,
        misconceptions: localizedMisconceptions.slice(0, 8),
        insights: deriveLedgerInsights(localizedMisconceptions),
        configured: true,
      },
      200,
      logContext,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load dashboard';
    return jsonError(requestId, message, 500, 'DASHBOARD_LOAD_FAILED', undefined, logContext);
  }
}