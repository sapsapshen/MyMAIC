'use client';

import Link from 'next/link';
import { motion } from 'motion/react';
import {
  BookOpen, Clock, Award, Flame, ChevronRight, Play, Star,
  TrendingUp, Target, Users,
} from 'lucide-react';
import { PlatformNav } from '@/components/platform-nav';
import { PlatformFooter } from '@/components/platform-footer';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';
import { MOCK_COURSES } from '@/lib/mock-courses';
import { CategoryIcon } from '@/components/category-icon';

type Lang = 'zh-CN' | 'en-US' | 'es-ES';

const DASH_COPY: Record<Lang, Record<string, string>> = {
  'zh-CN': {
    welcome: '欢迎回来！',
    streak: '你已连续学习 14 天，继续保持！',
    coursesEnrolled: '已报名课程',
    learningHours: '学习时长',
    certificates: '证书',
    dayStreak: '连续天数',
    resume: '继续学习',
    continueLearning: '继续学习',
    myCourses: '我的课程',
    complete: '完成',
    next: '下一节',
    activity: '学习活动',
    thisWeek: '本周',
    totalThisWeek: '本周总计',
    weeklyGoal: '每周目标',
    forYou: '为你推荐',
    recommendedCourses: '推荐课程',
    browseAll: '浏览全部',
    enroll: '报名',
  },
  'en-US': {
    welcome: 'Welcome back, Student!',
    streak: "You're on a 14-day streak. Keep it up!",
    coursesEnrolled: 'Courses Enrolled',
    learningHours: 'Learning Hours',
    certificates: 'Certificates',
    dayStreak: 'Day Streak',
    resume: 'Resume',
    continueLearning: 'Continue Learning',
    myCourses: 'My Courses',
    complete: 'complete',
    next: 'Next',
    activity: 'Activity',
    thisWeek: 'This Week',
    totalThisWeek: 'Total this week',
    weeklyGoal: 'Weekly goal',
    forYou: 'For You',
    recommendedCourses: 'Recommended Courses',
    browseAll: 'Browse All',
    enroll: 'Enroll',
  },
  'es-ES': {
    welcome: '¡Bienvenido de nuevo!',
    streak: '¡Llevas 14 días seguidos! ¡Sigue así!',
    coursesEnrolled: 'Cursos Inscritos',
    learningHours: 'Horas de Estudio',
    certificates: 'Certificados',
    dayStreak: 'Racha de Días',
    resume: 'Continuar',
    continueLearning: 'Continuar Aprendiendo',
    myCourses: 'Mis Cursos',
    complete: 'completado',
    next: 'Siguiente',
    activity: 'Actividad',
    thisWeek: 'Esta Semana',
    totalThisWeek: 'Total esta semana',
    weeklyGoal: 'Meta semanal',
    forYou: 'Para Ti',
    recommendedCourses: 'Cursos Recomendados',
    browseAll: 'Ver Todos',
    enroll: 'Inscribirse',
  },
};

// Mock learning progress data
const MY_COURSES = [
  { course: MOCK_COURSES[0], progress: 68, lastLesson: 'Multi-Head Attention', lastAccessed: '2 hours ago' },
  { course: MOCK_COURSES[3], progress: 42, lastLesson: 'App Router Basics', lastAccessed: '1 day ago' },
  { course: MOCK_COURSES[1], progress: 15, lastLesson: 'What are Diffusion Models?', lastAccessed: '3 days ago' },
];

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
          background: 'linear-gradient(135deg, var(--plat-brand), var(--plat-brand-light))',
          color: 'var(--plat-hero-ink, #fff)',
          padding: '48px 0 40px',
        }}
      >
        <div style={{ maxWidth: 'var(--plat-max-width)', margin: '0 auto', padding: '0 24px' }}>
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
                {t.welcome}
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
                className="plat-dash-stat"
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

          {/* Continue Learning */}
          <div style={{ marginBottom: '48px' }}>
            <div className="plat-section__header" style={{ marginBottom: '24px' }}>
              <div className="plat-section__title-group">
                <p className="plat-section__eyebrow">{t.resume}</p>
                <h2 className="plat-section__title" style={{ fontSize: '1.4rem' }}>{t.continueLearning}</h2>
              </div>
              <Link href="/courses" className="plat-section__link">
                {t.myCourses} <ChevronRight size={16} />
              </Link>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {MY_COURSES.map(({ course, progress, lastLesson, lastAccessed }) => (
                <Link
                  key={course.id}
                  href={`/courses/${course.id}`}
                  className="plat-dash-progress-card"
                >
                  <div className="plat-dash-progress-card__media" />
                  <div className="plat-dash-progress-card__body">
                    <h3 className="plat-dash-progress-card__title">{course.title}</h3>
                    <div className="plat-dash-progress-card__bar">
                      <div className="plat-dash-progress-card__fill" style={{ width: `${progress}%` }} />
                    </div>
                    <div className="plat-dash-progress-card__meta">
                      <span>{progress}% {t.complete} · {t.next}: {lastLesson}</span>
                      <span>{lastAccessed}</span>
                    </div>
                  </div>
                  <button style={{
                    width: '42px',
                    height: '42px',
                    borderRadius: 'var(--plat-radius-full)',
                    background: 'var(--plat-accent)',
                    color: '#fff',
                    border: 'none',
                    display: 'grid',
                    placeItems: 'center',
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}>
                    <Play size={18} fill="currentColor" />
                  </button>
                </Link>
              ))}
            </div>
          </div>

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

          {/* Recommended Courses */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.4 }}
          >
            <div className="plat-section__header" style={{ marginBottom: '24px' }}>
              <div className="plat-section__title-group">
                <p className="plat-section__eyebrow">{t.forYou}</p>
                <h2 className="plat-section__title" style={{ fontSize: '1.4rem' }}>{t.recommendedCourses}</h2>
              </div>
              <Link href="/courses" className="plat-section__link">
                {t.browseAll} <ChevronRight size={16} />
              </Link>
            </div>
            <div className="plat-course-grid">
              {MOCK_COURSES.slice(4, 8).map((course) => (
                <Link key={course.id} href={`/courses/${course.id}`} className="plat-course-card">
                  <div className="plat-course-card__media">
                    {course.badge && <span className="plat-course-card__badge">{course.badge}</span>}
                  </div>
                  <div className="plat-course-card__body">
                    <span className="plat-course-card__category"><CategoryIcon categoryId={course.category} size={12} /> {course.category}</span>
                    <h3 className="plat-course-card__title">{course.title}</h3>
                    <p className="plat-course-card__desc">{course.description}</p>
                    <div className="plat-course-card__meta">
                      <span className="plat-course-card__rating">
                        <Star size={14} fill="currentColor" />
                        {course.rating.toFixed(1)}
                      </span>
                      <span className="plat-course-card__meta-item"><Users size={12} /> {course.studentCount.toLocaleString()}</span>
                      <span className="plat-course-card__meta-item"><Clock size={12} /> {course.duration}</span>
                    </div>
                  </div>
                  <div className="plat-course-card__footer">
                    <span className="plat-course-card__price">${course.price}</span>
                    <span className="plat-course-card__cta">{t.enroll}</span>
                  </div>
                </Link>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      <PlatformFooter locale={language} />
    </motion.div>
  );
}
