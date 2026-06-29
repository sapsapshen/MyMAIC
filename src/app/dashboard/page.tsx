'use client';

import { motion } from 'motion/react';
import {
  BookOpen, Clock, Award, Flame,
  TrendingUp, Target,
} from 'lucide-react';
import { PlatformNav } from '@/components/platform-nav';
import { SubscribeFooter } from '@/components/subscribe-footer';
import { AmbientImageCarousel } from '@/components/ambient-image-carousel';
import { ShinyText } from '@/components/rb-effects';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';

type Lang = 'zh-CN' | 'en-US' | 'es-ES';

const DASH_HERO_CAROUSEL = [
  { src: '/images/campus/Mansueto Reading Room.jpg', alt: 'University library reading room' },
  { src: '/images/campus/20161004_campus_3773.jpg', alt: 'University campus walkway' },
  { src: '/images/campus/chicago-usa-april-scenic-view-university-campus-featuring-gothic-architecture-pathways-trees-line-grassy-area-385212043.webp', alt: 'Gothic university campus' },
  { src: '/images/campus/images.jpg', alt: 'Campus academic atmosphere' },
];

const DASH_COPY: Record<Lang, Record<string, string>> = {
  'zh-CN': {
    welcome: '欢迎回来！',
    streak: '你已连续学习 14 天，继续保持！',
    coursesEnrolled: '已报名课程',
    learningHours: '学习时长',
    certificates: '证书',
    dayStreak: '连续天数',
    activity: '学习活动',
    thisWeek: '本周',
    totalThisWeek: '本周总计',
    weeklyGoal: '每周目标',
  },
  'en-US': {
    welcome: 'Welcome back, Student!',
    streak: "You're on a 14-day streak. Keep it up!",
    coursesEnrolled: 'Courses Enrolled',
    learningHours: 'Learning Hours',
    certificates: 'Certificates',
    dayStreak: 'Day Streak',
    activity: 'Activity',
    thisWeek: 'This Week',
    totalThisWeek: 'Total this week',
    weeklyGoal: 'Weekly goal',
  },
  'es-ES': {
    welcome: '¡Bienvenido de nuevo!',
    streak: '¡Llevas 14 días seguidos! ¡Sigue así!',
    coursesEnrolled: 'Cursos Inscritos',
    learningHours: 'Horas de Estudio',
    certificates: 'Certificados',
    dayStreak: 'Racha de Días',
    activity: 'Actividad',
    thisWeek: 'Esta Semana',
    totalThisWeek: 'Total esta semana',
    weeklyGoal: 'Meta semanal',
  },
};


const STATS_DATA = [
  { icon: <BookOpen size={22} />, value: '8', labelKey: 'coursesEnrolled', color: '#e94560', bg: '#fef2f4' },
  { icon: <Clock size={22} />, value: '142h', labelKey: 'learningHours', color: '#3b82f6', bg: '#eff6ff' },
  { icon: <Award size={22} />, value: '3', labelKey: 'certificates', color: '#22c55e', bg: '#f0fdf4' },
  { icon: <Flame size={22} />, value: '14', labelKey: 'dayStreak', color: '#f5a623', bg: '#fffbeb' },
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
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4 }}
    >
      <PlatformNav locale={language} />

      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.1 }}
        style={{
          background: 'var(--plat-brand)',
          color: 'var(--plat-hero-ink, #fff)',
          padding: '40px 0 32px',
          position: 'relative',
          overflow: 'hidden',
          isolation: 'isolate',
        }}
      >
        <AmbientImageCarousel images={DASH_HERO_CAROUSEL} asBackground overlay="scrim" />
        <div aria-hidden="true" style={{
          position: 'absolute', inset: 0, zIndex: 0,
          background: 'linear-gradient(110deg, rgba(5,29,58,0.78) 0%, rgba(7,41,77,0.4) 60%, rgba(7,41,77,0.2) 100%)',
        }} />
        <div style={{ maxWidth: 'var(--plat-max-width)', margin: '0 auto', padding: '0 24px', position: 'relative', zIndex: 1 }} className="drx-reveal">
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '8px' }}>
            <div style={{
              width: '52px',
              height: '52px',
              borderRadius: 'var(--plat-radius-full)',
              background: 'linear-gradient(135deg, var(--plat-accent), var(--plat-gold))',
              display: 'grid',
              placeItems: 'center',
              fontSize: '1.3rem',
              fontWeight: 700,
              color: 'var(--plat-hero-ink, #fff)',
            }}>
              M
            </div>
            <div>
              <h1 style={{
                fontFamily: 'var(--plat-font-display)',
                fontSize: 'clamp(1.5rem, 2.5vw, 2rem)',
                fontWeight: 800,
                margin: 0,
                letterSpacing: '-0.02em',
              }}>
                <ShinyText>{t.welcome}</ShinyText>
              </h1>
              <p style={{ margin: 0, opacity: 0.7, fontSize: '0.9rem' }}>
                {t.streak}
              </p>
            </div>
          </div>
        </div>
      </motion.section>

      <section className="plat-section" style={{ paddingTop: '32px' }}>
        <div className="plat-section__inner">
          {/* Stats */}
          <motion.div
            className="plat-dash-stats"
            style={{ marginBottom: '40px' }}
            initial="hidden"
            animate="visible"
            variants={{
              hidden: {},
              visible: { transition: { staggerChildren: 0.08 } },
            }}
          >
            {STATS_DATA.map((stat, i) => (
              <motion.div
                key={i}
                className="plat-dash-stat drexel-hover-lift"
                variants={{
                  hidden: { opacity: 0, y: 16 },
                  visible: { opacity: 1, y: 0 },
                }}
                transition={{ duration: 0.35 }}
              >
                <div className="plat-dash-stat__icon" style={{ background: stat.bg, color: stat.color }}>
                  {stat.icon}
                </div>
                <div className="plat-dash-stat__value">{stat.value}</div>
                <div className="plat-dash-stat__label">{t[stat.labelKey as keyof typeof t]}</div>
              </motion.div>
            ))}
          </motion.div>

          {/* Weekly Activity */}
          <motion.div
            style={{ marginBottom: '48px' }}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.3 }}
          >
            <div className="plat-section__header" style={{ marginBottom: '24px' }}>
              <div className="plat-section__title-group">
                <p className="plat-section__eyebrow">{t.activity}</p>
                <h2 className="plat-section__title" style={{ fontSize: '1.4rem' }}>{t.thisWeek}</h2>
              </div>
            </div>
            <div style={{
              padding: '28px',
              borderRadius: 'var(--plat-radius-lg)',
              border: '1px solid var(--plat-border)',
              background: '#fff',
            }}>
              <div style={{
                display: 'flex',
                alignItems: 'flex-end',
                gap: '12px',
                height: '160px',
              }}>
                {WEEKLY_ACTIVITY.map((day) => (
                  <div
                    key={day.dayKey}
                    style={{
                      flex: 1,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '8px',
                    }}
                  >
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--plat-brand)' }}>
                      {day.hours}h
                    </span>
                    <div style={{
                      width: '100%',
                      maxWidth: '48px',
                      height: `${(day.hours / maxHours) * 100}%`,
                      borderRadius: 'var(--plat-radius-sm)',
                      background: day.hours >= 3
                        ? 'linear-gradient(180deg, var(--plat-accent), var(--plat-gold))'
                        : 'var(--plat-surface-alt)',
                      transition: 'height 350ms ease',
                      minHeight: '8px',
                    }} />
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>
                      {days[day.dayKey]}
                    </span>
                  </div>
                ))}
              </div>
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                marginTop: '16px',
                paddingTop: '16px',
                borderTop: '1px solid var(--plat-border)',
                fontSize: '0.85rem',
                color: 'var(--text-secondary)',
              }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <TrendingUp size={14} style={{ color: 'var(--plat-green)' }} />
                  {t.totalThisWeek}: <strong style={{ color: 'var(--plat-brand)' }}>15.6h</strong>
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Target size={14} style={{ color: 'var(--plat-accent)' }} />
                  {t.weeklyGoal}: 20h
                </span>
              </div>
            </div>
          </motion.div>

        </div>
      </section>

      <SubscribeFooter locale={language} />
    </motion.div>
  );
}
