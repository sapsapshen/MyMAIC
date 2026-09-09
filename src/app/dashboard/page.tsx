'use client';

import Link from 'next/link';
import { motion } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  Clock,
  Award,
  Flame,
  TrendingUp,
  Target,
} from 'lucide-react';
import { PlatformNav } from '@/components/platform-nav';
import { SubscribeFooter } from '@/components/subscribe-footer';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';

type Lang = 'zh-CN' | 'en-US' | 'es-ES';

const DASH_COPY: Record<Lang, Record<string, string>> = {
  'zh-CN': {
    kicker: '学习仪表盘',
    welcome: '你的学习进展',
    streak: '以下课程、时长与连续天数为示例数据，展示仪表盘如何汇总你的课堂进展。',
    coursesEnrolled: '已报名课程',
    learningHours: '学习时长',
    certificates: '证书',
    dayStreak: '连续天数',
    activity: '本周活动',
    thisWeek: '把时间花在可回到的课堂路径上',
    totalThisWeek: '本周总计',
    weeklyGoal: '每周目标',
    primary: '继续创建课堂',
    secondary: '打开工作台',
  },
  'en-US': {
    kicker: 'Learning dashboard',
    welcome: 'Your learning progress',
    streak: 'The courses, hours, and streak below are sample data showing how the dashboard summarizes your classroom progress.',
    coursesEnrolled: 'Courses enrolled',
    learningHours: 'Learning hours',
    certificates: 'Certificates',
    dayStreak: 'Day streak',
    activity: 'This week',
    thisWeek: 'Spend time on classroom paths you can return to',
    totalThisWeek: 'Total this week',
    weeklyGoal: 'Weekly goal',
    primary: 'Create a classroom',
    secondary: 'Open workspace',
  },
  'es-ES': {
    kicker: 'Panel de aprendizaje',
    welcome: 'Tu progreso de aprendizaje',
    streak: 'Los cursos, horas y racha siguientes son datos de ejemplo que muestran como el panel resume el progreso de tus aulas.',
    coursesEnrolled: 'Cursos inscritos',
    learningHours: 'Horas de estudio',
    certificates: 'Certificados',
    dayStreak: 'Racha de días',
    activity: 'Esta semana',
    thisWeek: 'Invierte tiempo en rutas de aula a las que puedas volver',
    totalThisWeek: 'Total esta semana',
    weeklyGoal: 'Meta semanal',
    primary: 'Crear un aula',
    secondary: 'Abrir espacio de trabajo',
  },
};

const STATS_DATA = [
  { icon: <BookOpen size={20} />, value: '8', labelKey: 'coursesEnrolled' },
  { icon: <Clock size={20} />, value: '142h', labelKey: 'learningHours' },
  { icon: <Award size={20} />, value: '3', labelKey: 'certificates' },
  { icon: <Flame size={20} />, value: '14', labelKey: 'dayStreak' },
];

const WEEKLY_ACTIVITY: { dayKey: string; hours: number }[] = [
  { dayKey: 'Mon', hours: 2.5 },
  { dayKey: 'Tue', hours: 1.8 },
  { dayKey: 'Wed', hours: 3.2 },
  { dayKey: 'Thu', hours: 0.5 },
  { dayKey: 'Fri', hours: 2.1 },
  { dayKey: 'Sat', hours: 4.0 },
  { dayKey: 'Sun', hours: 1.5 },
];

const DAY_NAMES: Record<Lang, Record<string, string>> = {
  'zh-CN': { Mon: '周一', Tue: '周二', Wed: '周三', Thu: '周四', Fri: '周五', Sat: '周六', Sun: '周日' },
  'en-US': { Mon: 'Mon', Tue: 'Tue', Wed: 'Wed', Thu: 'Thu', Fri: 'Fri', Sat: 'Sat', Sun: 'Sun' },
  'es-ES': { Mon: 'Lun', Tue: 'Mar', Wed: 'Mié', Thu: 'Jue', Fri: 'Vie', Sat: 'Sáb', Sun: 'Dom' },
};

export default function DashboardPage() {
  const { language } = useUiPreferences();
  const t = DASH_COPY[language] ?? DASH_COPY['en-US'];
  const days = DAY_NAMES[language] ?? DAY_NAMES['en-US'];
  const maxHours = Math.max(...WEEKLY_ACTIVITY.map((d) => d.hours));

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
          <p className="ss-lead">{t.streak}</p>
          <div className="ss-actions">
            <Link href="/practice" className="ss-btn ss-btn--primary">
              {t.primary}
              <ArrowRight size={16} />
            </Link>
            <Link href="/mentor" className="ss-btn ss-btn--quiet">
              {t.secondary}
            </Link>
          </div>
        </div>
      </section>

      <section className="ss-section ss-section--tight">
        <div className="ss-container">
          <div className="ss-grid-2" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', marginBottom: 28 }}>
            {STATS_DATA.map((stat) => (
              <article className="ss-card plat-dash-stat" key={stat.labelKey}>
                <div style={{ display: 'inline-flex', marginBottom: 14, color: 'var(--ss-coral)' }}>
                  {stat.icon}
                </div>
                <div style={{ fontSize: '1.8rem', fontWeight: 750, letterSpacing: '-0.04em' }}>{stat.value}</div>
                <div style={{ marginTop: 6, color: 'var(--ss-muted)', fontSize: 13 }}>
                  {t[stat.labelKey as keyof typeof t]}
                </div>
              </article>
            ))}
          </div>

          <div className="ss-panel" style={{ padding: 28 }}>
            <span className="ss-section-label">{t.activity}</span>
            <h2 style={{ fontSize: '1.35rem', margin: '0 0 22px' }}>{t.thisWeek}</h2>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, height: 160 }}>
              {WEEKLY_ACTIVITY.map((day) => (
                <div
                  key={day.dayKey}
                  style={{
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'flex-end',
                    height: '100%',
                    gap: 8,
                  }}
                >
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--ss-ink)' }}>{day.hours}h</span>
                  <div
                    className={`plat-dash-bar${day.hours >= 3 ? ' plat-dash-bar--peak' : ''}`}
                    style={{
                      width: '100%',
                      maxWidth: 44,
                      height: `${(day.hours / maxHours) * 100}%`,
                      minHeight: 8,
                      borderRadius: 6,
                    }}
                  />
                  <span style={{ fontSize: 12, color: 'var(--ss-muted)', fontWeight: 600 }}>
                    {days[day.dayKey]}
                  </span>
                </div>
              ))}
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: 16,
                flexWrap: 'wrap',
                marginTop: 18,
                paddingTop: 16,
                borderTop: '1px solid var(--ss-line)',
                fontSize: 14,
                color: 'var(--ss-muted)',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <TrendingUp size={14} style={{ color: 'var(--ss-mint)' }} />
                {t.totalThisWeek}: <strong style={{ color: 'var(--ss-ink)' }}>15.6h</strong>
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Target size={14} style={{ color: 'var(--ss-coral)' }} />
                {t.weeklyGoal}: 20h
              </span>
            </div>
          </div>
        </div>
      </section>

      <SubscribeFooter locale={language} />
    </motion.div>
  );
}
