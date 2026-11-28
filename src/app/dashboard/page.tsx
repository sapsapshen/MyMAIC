'use client';

/**
 * /dashboard — "My Learning" (Phase 3 rewrite)
 *
 * Study-Mate integration. This page previously shipped hardcoded `STATS_DATA`
 * (8 courses, 142h, 3 certificates, 14-day streak) and a fabricated weekly hours
 * chart, and its own copy said so. All of that is gone.
 *
 * What replaced it:
 *   - headline stats computed from `practice_attempts` and `learning_subjects`
 *   - a real 7-day attempt chart, with empty days present rather than omitted
 *   - the prerequisite roadmap as an SVG DAG
 *   - the open misconception ledger
 *
 * Deliberate omission: study *hours*. There is no trustworthy source for it, and
 * inventing one is what the previous version did. Attempt counts are honest and
 * answer the same question ("am I actually working?").
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Award,
  BookOpen,
  CircleAlert,
  Flame,
  Target,
  TrendingUp,
} from 'lucide-react';
import { PlatformNav } from '@/components/platform-nav';
import { SubscribeFooter } from '@/components/subscribe-footer';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';
import { useLearningPath } from '@/lib/hooks/use-learning-path';
import { guidedLearningCopy } from '@/lib/learning-path/copy';
import { nodeKindLabel, nodeStatusLabel } from '@/lib/learning-path/labels';
import type { LedgerInsight } from '@/lib/learning-path/ledger';
import type { Misconception, SubjectSummary } from '@/lib/learning-path/schema';
import type { UiLanguage } from '@/lib/i18n';
import { Roadmap } from '@/components/learning-path/roadmap';
import { listFavorites, type FavoriteClassroom } from '@/lib/favorites';
import styles from './dashboard.module.css';

type Lang = UiLanguage;

// ============================================================
// Copy
// ============================================================

const DASH_COPY: Record<Lang, Record<string, string>> = {
  'zh-CN': {
    kicker: '学习仪表盘',
    welcome: '你的学习进展',
    intro: '以下数据来自你的真实练习记录。',
    subjects: '学科',
    nodes: '知识点',
    mastered: '已掌握',
    attempts: '练习次数',
    streak: '连续天数',
    needsReview: '待复习',
    openMisconceptions: '待订正易错点',
    activity: '本周练习',
    thisWeek: '最近 7 天的练习次数',
    noActivity: '本周还没有练习记录。',
    total: '本周合计',
    roadmap: '学习路径',
    roadmapEmpty: '还没有学习路径。生成一个课堂后会自动创建。',
    createClassroom: '去创建课堂',
    openWorkspace: '打开工作台',
    openCertificate: '查看学习证书',
    ledger: '易错点',
    ledgerEmpty: '暂无易错点记录。',
    attemptsUnit: '次',
    loading: '正在加载…',
    unavailable: '数据库未配置，无法显示学习数据。请先运行 npm run db:migrate。',
    anonymousTitle: '登录后查看你的学习数据',
    anonymousBody: '学习次数、知识点掌握与复习路线都保存在账号里；登录即可继续。',
    anonymousCta: '去登录 / 注册',
    favorites: '收藏的课堂',
    favoritesEmpty: '在课堂右上角点「收藏」，这里会列出你标过的课。',
    dayAvg: '日均',
  },
  'en-US': {
    kicker: 'Learning dashboard',
    anonymousTitle: 'Sign in to see your learning data',
    anonymousBody: 'Practice counts, mastery and review paths live in your account. Sign in to continue.',
    anonymousCta: 'Sign in / create account',
    favorites: 'Saved classrooms',
    favoritesEmpty: 'Use “Save” in the classroom top bar to collect lessons here.',
    welcome: 'Your learning progress',
    intro: 'Every figure below comes from your own practice records.',
    subjects: 'Subjects',
    nodes: 'Knowledge points',
    mastered: 'Mastered',
    attempts: 'Practice attempts',
    streak: 'Day streak',
    needsReview: 'Needs review',
    openMisconceptions: 'Open misconceptions',
    activity: 'This week',
    thisWeek: 'Practice attempts over the last 7 days',
    noActivity: 'No practice recorded this week yet.',
    total: 'Total this week',
    roadmap: 'Learning path',
    roadmapEmpty: 'No learning path yet. One is created automatically when you generate a classroom.',
    createClassroom: 'Create a classroom',
    openWorkspace: 'Open workspace',
    openCertificate: 'View learning certificate',
    ledger: 'Misconceptions',
    ledgerEmpty: 'No misconceptions recorded.',
    attemptsUnit: 'attempts',
    loading: 'Loading…',
    unavailable: 'The database is not configured, so learning data is unavailable. Run npm run db:migrate.',
    dayAvg: 'per day',
  },
  'es-ES': {
    kicker: 'Panel de aprendizaje',
    welcome: 'Tu progreso de aprendizaje',
    intro: 'Todas las cifras provienen de tus propios registros de práctica.',
    subjects: 'Materias',
    nodes: 'Puntos de conocimiento',
    mastered: 'Dominados',
    attempts: 'Intentos de práctica',
    streak: 'Racha de días',
    needsReview: 'Necesita repaso',
    openMisconceptions: 'Misconceptos abiertos',
    activity: 'Esta semana',
    thisWeek: 'Intentos de práctica en los últimos 7 días',
    noActivity: 'Todavía no hay práctica registrada esta semana.',
    total: 'Total esta semana',
    roadmap: 'Ruta de aprendizaje',
    roadmapEmpty: 'Aún no hay ruta de aprendizaje. Se crea automáticamente al generar un aula.',
    createClassroom: 'Crear un aula',
    openWorkspace: 'Abrir espacio de trabajo',
    openCertificate: 'Ver certificado de aprendizaje',
    ledger: 'Misconceptos',
    ledgerEmpty: 'No hay misconceptos registrados.',
    attemptsUnit: 'intentos',
    loading: 'Cargando…',
    unavailable: 'La base de datos no está configurada. Ejecuta npm run db:migrate.',
    dayAvg: 'por día',
  },
};

const DAY_KEYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

/** Localised weekday initials, derived from a YYYY-MM-DD key (avoids TZ drift). */
const DAY_NAMES: Record<Lang, Record<string, string>> = {
  'zh-CN': { Mon: '周一', Tue: '周二', Wed: '周三', Thu: '周四', Fri: '周五', Sat: '周六', Sun: '周日' },
  'en-US': { Mon: 'Mon', Tue: 'Tue', Wed: 'Wed', Thu: 'Thu', Fri: 'Fri', Sat: 'Sat', Sun: 'Sun' },
  'es-ES': { Mon: 'Lun', Tue: 'Mar', Wed: 'Mié', Thu: 'Jue', Fri: 'Vie', Sat: 'Sáb', Sun: 'Dom' },
};

// ============================================================
// API shape
// ============================================================

interface DashboardPayload {
  stats: {
    subjects: number;
    nodes: number;
    mastered: number;
    inProgress: number;
    needsReview: number;
    attempts: number;
    streak: number;
    averageMastery: number;
    openMisconceptions: number;
  };
  subjects: SubjectSummary[];
  weekly: Array<{ day: string; attempts: number; nodesTouched: number; passed: number }>;
  misconceptions: Misconception[];
  insights: LedgerInsight[];
}

type LoadState = 'loading' | 'ready' | 'unavailable' | 'anonymous';

// ============================================================
// Page
// ============================================================

export default function DashboardPage() {
  const { language } = useUiPreferences();
  const t = DASH_COPY[language] ?? DASH_COPY['en-US'];
  const copy = guidedLearningCopy(language);
  const days = DAY_NAMES[language] ?? DAY_NAMES['en-US'];

  const [payload, setPayload] = useState<DashboardPayload | null>(null);
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<FavoriteClassroom[]>([]);

  const { subjects, activeSubjectId, graph, selectSubject } = useLearningPath();

  const load = useCallback(async () => {
    try {
      const response = await fetch(`/api/dashboard?language=${encodeURIComponent(language)}`, {
        cache: 'no-store',
      });

      if (response.status === 401) {
        setLoadState('anonymous');
        return;
      }
      if (response.status === 503) {
        setLoadState('unavailable');
        return;
      }
      if (!response.ok) {
        setLoadState('anonymous');
        return;
      }

      const data = (await response.json()) as DashboardPayload;
      setPayload(data);
      setLoadState('ready');
    } catch {
      setLoadState('anonymous');
    }
    // Course names and misconception topics are user content translated
    // server-side, so the page language is part of the request.
  }, [language]);

  useEffect(() => {
    void load();
  }, [load]);

  // Favourites live in localStorage; reading them after mount avoids a
  // hydration mismatch between the server render and the browser's list.
  useEffect(() => { setFavorites(listFavorites()); }, []);

  const maxAttempts = useMemo(
    () => Math.max(1, ...(payload?.weekly ?? []).map((d) => d.attempts)),
    [payload],
  );

  const weeklyTotal = useMemo(
    () => (payload?.weekly ?? []).reduce((sum, d) => sum + d.attempts, 0),
    [payload],
  );

  const stats = payload?.stats;
  const hasAnyData = Boolean(stats && (stats.subjects > 0 || stats.attempts > 0));

  return (
    <motion.div
      className="dashboard-page ss-page"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.35 }}
    >
      <PlatformNav locale={language} />

      <section className="ss-hero">
        <div className="ss-container">
          <span className="ss-kicker">{t.kicker}</span>
          <h1 className="ss-title">{t.welcome}</h1>
          <p className="ss-lead">{loadState === 'ready' ? t.intro : loadState === 'anonymous' ? t.anonymousBody : t.loading}</p>
          <div className="ss-actions">
            <Link href="/practice" className="ss-btn ss-btn--primary">
              {t.createClassroom}
              <ArrowRight size={16} />
            </Link>
            <Link href="/mentor" className="ss-btn ss-btn--quiet">
              {t.openWorkspace}
            </Link>
            <Link href="/guide#learning-certificate" className="ss-btn ss-btn--quiet">
              {t.openCertificate}
            </Link>
          </div>
        </div>
      </section>

      <section className="ss-section ss-section--tight">
        <div className="ss-container">
          {loadState === 'unavailable' ? (
            <p className={styles.notice} role="status">
              {t.unavailable}
            </p>
          ) : null}

          {loadState === 'anonymous' ? (
            <div className={styles.notice} role="status">
              <strong>{t.anonymousTitle}</strong>
              <p>{t.anonymousBody}</p>
              <Link href="/auth?redirect=%2Fdashboard" className="ss-btn ss-btn--primary">
                {t.anonymousCta}
              </Link>
            </div>
          ) : null}

          {loadState === 'ready' && stats ? (
            <>
              <div className={styles.statGrid}>
                <StatCard icon={<BookOpen size={20} />} value={stats.subjects} label={t.subjects} />
                <StatCard icon={<Target size={20} />} value={stats.nodes} label={t.nodes} />
                <StatCard icon={<Award size={20} />} value={stats.mastered} label={t.mastered} />
                <StatCard icon={<Flame size={20} />} value={stats.streak} label={t.streak} />
                <StatCard icon={<TrendingUp size={20} />} value={stats.attempts} label={t.attempts} />
                <StatCard
                  icon={<CircleAlert size={20} />}
                  value={stats.needsReview + stats.openMisconceptions}
                  label={t.needsReview}
                />
              </div>

              {/* ---------------- Activity ---------------- */}
              <div className={styles.panel}>
                <span className="ss-section-label">{t.activity}</span>
                <h2 className={styles.panelTitle}>{t.thisWeek}</h2>

                {weeklyTotal === 0 ? (
                  <p className={styles.helper}>{t.noActivity}</p>
                ) : (
                  <>
                    <div className={styles.chart} role="img" aria-label={`${t.thisWeek}: ${weeklyTotal}`}>
                      {payload?.weekly.map((entry) => {
                        const weekday = DAY_KEYS[new Date(`${entry.day}T00:00:00Z`).getUTCDay()];
                        const heightPct = (entry.attempts / maxAttempts) * 100;
                        return (
                          <div key={entry.day} className={styles.chartColumn}>
                            <span className={styles.chartValue}>{entry.attempts}</span>
                            <div
                              className={`${styles.chartBar}${entry.passed > 0 ? ` ${styles.chartBarPeak}` : ''}`}
                              style={{ height: `${Math.max(heightPct, entry.attempts > 0 ? 6 : 2)}%` }}
                            />
                            <span className={styles.chartLabel}>{days[weekday]}</span>
                          </div>
                        );
                      })}
                    </div>
                    <div className={styles.panelFooter}>
                      <span>
                        <TrendingUp size={14} />
                        {t.total}: <strong>{weeklyTotal}</strong> {t.attemptsUnit}
                      </span>
                      <span>
                        <Target size={14} />
                        {t.dayAvg}: <strong>{(weeklyTotal / 7).toFixed(1)}</strong>
                      </span>
                    </div>
                  </>
                )}
              </div>

              {/* ---------------- Roadmap ---------------- */}
              <div className={styles.panel}>
                <span className="ss-section-label">{t.roadmap}</span>

                {subjects.length > 1 ? (
                  <label className={styles.subjectPicker}>
                    <span className={styles.helper}>{copy.subjectLabel}</span>
                    <select
                      value={activeSubjectId ?? ''}
                      onChange={(event) => selectSubject(event.target.value || null)}
                    >
                      {subjects.map((subject) => (
                        <option key={subject.id} value={subject.id}>
                          {subject.name}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}

                {!graph || graph.nodes.length === 0 ? (
                  <>
                    <p className={styles.helper}>{t.roadmapEmpty}</p>
                    <Link href="/practice" className="ss-btn ss-btn--quiet">
                      {t.createClassroom}
                    </Link>
                  </>
                ) : (
                  <>
                    {graph.subject.degraded ? (
                      <p className={styles.notice} role="status">
                        <strong>{copy.degradedBadge}.</strong> {copy.degradedBody}
                      </p>
                    ) : null}

                    <Roadmap
                      graph={graph}
                      language={language}
                      selectedNodeId={selectedNodeId}
                      onSelect={(nodeId) =>
                        setSelectedNodeId((current) => (current === nodeId ? null : nodeId))
                      }
                    />

                    <NodeDetail
                      graph={graph}
                      nodeId={selectedNodeId}
                      language={language}
                      copy={copy}
                      blockedNames={graph.blockedBy}
                      titles={new Map(graph.nodes.map((n) => [n.id, n.title]))}
                    />
                  </>
                )}
              </div>

              {/* ---------------- Ledger ---------------- */}
              <div className={styles.panel}>
                <span className="ss-section-label">{t.ledger}</span>

                {payload.insights.length > 0 && payload.insights[0].kind !== 'clean' ? (
                  <ul className={styles.insightList}>
                    {payload.insights.map((insight) => (
                      <li key={`${insight.kind}-${insight.misconceptionIds.join(',')}`}>
                        {insight.message}
                      </li>
                    ))}
                  </ul>
                ) : null}

                {payload.misconceptions.length === 0 ? (
                  <p className={styles.helper}>{t.ledgerEmpty}</p>
                ) : (
                  <ul className={styles.ledgerList}>
                    {payload.misconceptions.map((entry) => (
                      <li key={entry.id} className={styles.ledgerItem}>
                        <div className={styles.ledgerHeader}>
                          <strong>{entry.topic}</strong>
                          <span className={styles.badge}>
                            {entry.occurrenceCount} {copy.occurrenceLabel}
                          </span>
                        </div>
                        <p className={styles.ledgerLine}>{entry.misunderstanding}</p>
                        {entry.answerSummary ? (
                          <p className={styles.helper}>
                            <strong>{copy.answerLabel}:</strong> {entry.answerSummary}
                          </p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          ) : null}

          {loadState === 'ready' && !hasAnyData ? (
            <div className={styles.panel}>
              <p className={styles.helper}>{t.roadmapEmpty}</p>
              <Link href="/practice" className="ss-btn ss-btn--primary">
                {t.createClassroom}
                <ArrowRight size={16} />
              </Link>
            </div>
          ) : null}
        </div>
      </section>

      <section className="ss-section ss-section--tight">
        <div className="ss-container">
          <h2>{t.favorites}</h2>
          {favorites.length === 0 ? (
            <p>{t.favoritesEmpty}</p>
          ) : (
            <ul>
              {favorites.map((item) => (
                <li key={item.id}>
                  <Link href={`/classroom/${encodeURIComponent(item.id)}`}>{item.title || item.id}</Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      <SubscribeFooter locale={language} />
    </motion.div>
  );
}

// ============================================================
// Stat card
// ============================================================

function StatCard({ icon, value, label }: { icon: React.ReactNode; value: number; label: string }) {
  return (
    <article className="ss-card plat-dash-stat">
      <div className={styles.statIcon}>{icon}</div>
      <div className={styles.statValue}>{value.toLocaleString()}</div>
      <div className={styles.statLabel}>{label}</div>
    </article>
  );
}

// ============================================================
// Selected node detail
// ============================================================

function NodeDetail({
  graph,
  nodeId,
  language,
  copy,
  blockedNames,
  titles,
}: {
  graph: NonNullable<ReturnType<typeof useLearningPath>['graph']>;
  nodeId: string | null;
  language: Lang;
  copy: ReturnType<typeof guidedLearningCopy>;
  blockedNames: Record<string, string[]>;
  titles: Map<string, string>;
}) {
  const node = nodeId ? graph.nodes.find((n) => n.id === nodeId) : null;
  if (!node) return null;

  const prerequisites = graph.edges
    .filter((edge) => edge.toNodeId === node.id)
    .map((edge) => titles.get(edge.fromNodeId) ?? '')
    .filter(Boolean);

  const blockers = (blockedNames[node.id] ?? []).map((id) => titles.get(id) ?? id);

  // A node derived from a generated classroom keeps a link back to it, so the
  // roadmap is not a dead end: the learner can re-read the exact scene a concept
  // came from.
  const sourceClassroomId = graph.subject.sourceClassroomId;

  return (
    <div className={styles.detail} aria-live="polite">
      <div className={styles.detailHeader}>
        <h3 className={styles.detailTitle}>{node.title}</h3>
        <span className={styles.badge}>{nodeKindLabel(language, node.kind)}</span>
        <span className={styles.badge}>{nodeStatusLabel(language, node.effectiveStatus)}</span>
      </div>

      {node.objective ? (
        <p className={styles.detailLine}>
          <strong>{copy.objectiveLabel}:</strong> {node.objective}
        </p>
      ) : null}

      {node.problem ? (
        <p className={styles.detailLine}>
          <strong>{copy.problemLabel}:</strong> {node.problem}
        </p>
      ) : null}

      {prerequisites.length > 0 ? (
        <p className={styles.helper}>
          <strong>{copy.prerequisites}:</strong> {prerequisites.join(', ')}
        </p>
      ) : null}

      {blockers.length > 0 ? (
        <p className={styles.helper}>
          <strong>{copy.blockedBy}:</strong> {blockers.join(', ')}
        </p>
      ) : null}

      {node.pitfalls.length > 0 ? (
        <p className={styles.helper}>
          <strong>{copy.pitfallsLabel}:</strong> {node.pitfalls.join('; ')}
        </p>
      ) : null}

      <div className={styles.detailFooter}>
        <Link href="/mentor" className="ss-btn ss-btn--primary">
          {copy.openPractice}
          <ArrowRight size={16} />
        </Link>
        {sourceClassroomId ? (
          <Link
            href={`/classroom/${encodeURIComponent(sourceClassroomId)}`}
            className="ss-btn ss-btn--quiet"
          >
            {copy.openClassroom}
          </Link>
        ) : null}
      </div>
    </div>
  );
}