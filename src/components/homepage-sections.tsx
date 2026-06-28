'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  Star, Users, Clock, BookOpen, ChevronDown, ChevronRight,
  Sparkles, ArrowRight, Play, GraduationCap, Award, Zap,
} from 'lucide-react';
import {
  MOCK_COURSES, MOCK_CATEGORIES, MOCK_TESTIMONIALS,
  MOCK_INSTRUCTORS, MOCK_LEARNING_PATHS, FAQ_DATA,
} from '@/lib/mock-courses';
import { ScrollReveal } from '@/components/scroll-reveal';
import { CategoryIcon } from '@/components/category-icon';

interface HomepageSectionsProps {
  locale: 'zh-CN' | 'en-US' | 'es-ES';
}

const HOME_COPY: Record<string, Record<string, string>> = {
  'zh-CN': {
    heroBadge: 'AI 原生互动教学平台',
    heroTitle: '用 AI 重新定义',
    heroTitleAccent: '学习体验',
    heroSubtitle: '多智能体课堂系统，为你打造沉浸式、个性化的学习旅程。互动式 AI 教师、智能助手与学习伙伴，让每一堂课都充满深度。',
    ctaPrimary: '免费开始学习',
    ctaSecondary: '观看演示',
    statStudents: '学员',
    statCourses: '精品课程',
    statRating: '好评率',
    featuredTitle: '热门课程',
    featuredSubtitle: '由顶尖讲师精心打造的 AI 互动课堂',
    viewAll: '查看全部',
    categoriesTitle: '课程分类',
    categoriesSubtitle: '找到适合你的学习方向',
    instructorsTitle: '顶尖讲师',
    instructorsSubtitle: '来自业界一线的专家学者',
    testimonialsTitle: '学员评价',
    testimonialsSubtitle: '听听他们怎么说',
    pathsTitle: '学习路径',
    pathsSubtitle: '系统化学习，从入门到精通',
    faqTitle: '常见问题',
    faqSubtitle: '找到你的答案',
    howItWorksTitle: '如何运作',
    howItWorksSubtitle: '三步开启 AI 课堂',
    howStep1Title: '描述你的需求',
    howStep1Desc: '告诉我们你想学什么，AI 会自动设计课堂结构。',
    howStep2Title: 'AI 生成课堂',
    howStep2Desc: '多智能体系统自动生成教师、学生和课程内容。',
    howStep3Title: '沉浸式学习',
    howStep3Desc: '在互动课堂中学习、提问、讨论和实践。',
    coursesCount: '门课程',
    instructorStudents: '学员',
    instructorCourses: '门课程',
    pathCourses: '门课程',
    pathHours: '小时',
  },
  'en-US': {
    heroBadge: 'AI-Native Interactive Learning',
    heroTitle: 'Redefine Your',
    heroTitleAccent: 'Learning Experience',
    heroSubtitle: 'Multi-agent AI classrooms deliver immersive, personalized learning. Interactive teachers, smart assistants, and study partners make every lesson deep and engaging.',
    ctaPrimary: 'Start Learning Free',
    ctaSecondary: 'Watch Demo',
    statStudents: 'Students',
    statCourses: 'Courses',
    statRating: 'Satisfaction',
    featuredTitle: 'Featured Courses',
    featuredSubtitle: 'Expertly crafted AI interactive classrooms by top instructors',
    viewAll: 'View All',
    categoriesTitle: 'Browse Categories',
    categoriesSubtitle: 'Find your learning path',
    instructorsTitle: 'Top Instructors',
    instructorsSubtitle: 'Learn from industry experts',
    testimonialsTitle: 'Student Reviews',
    testimonialsSubtitle: 'See what our learners say',
    pathsTitle: 'Learning Paths',
    pathsSubtitle: 'Structured learning from beginner to expert',
    faqTitle: 'Frequently Asked Questions',
    faqSubtitle: 'Find your answers',
    howItWorksTitle: 'How It Works',
    howItWorksSubtitle: 'Start an AI classroom in 3 steps',
    howStep1Title: 'Describe Your Goal',
    howStep1Desc: 'Tell us what you want to learn. AI designs the classroom structure.',
    howStep2Title: 'AI Generates Classroom',
    howStep2Desc: 'Multi-agent system creates teachers, students, and content.',
    howStep3Title: 'Immersive Learning',
    howStep3Desc: 'Learn, ask questions, discuss, and practice in interactive sessions.',
    coursesCount: 'courses',
    instructorStudents: 'students',
    instructorCourses: 'courses',
    pathCourses: 'courses',
    pathHours: 'hours',
  },
  'es-ES': {
    heroBadge: 'Aprendizaje Interactivo con IA',
    heroTitle: 'Redefine Tu',
    heroTitleAccent: 'Experiencia de Aprendizaje',
    heroSubtitle: 'Aulas multi-agente con IA para un aprendizaje inmersivo y personalizado.',
    ctaPrimary: 'Empezar Gratis',
    ctaSecondary: 'Ver Demo',
    statStudents: 'Estudiantes',
    statCourses: 'Cursos',
    statRating: 'Satisfaccion',
    featuredTitle: 'Cursos Destacados',
    featuredSubtitle: 'Aulas interactivas creadas por expertos',
    viewAll: 'Ver Todos',
    categoriesTitle: 'Categorias',
    categoriesSubtitle: 'Encuentra tu camino',
    instructorsTitle: 'Instructores',
    instructorsSubtitle: 'Aprende de los mejores',
    testimonialsTitle: 'Opiniones',
    testimonialsSubtitle: 'Lo que dicen nuestros estudiantes',
    pathsTitle: 'Rutas de Aprendizaje',
    pathsSubtitle: 'Aprendizaje estructurado',
    faqTitle: 'Preguntas Frecuentes',
    faqSubtitle: 'Encuentra respuestas',
    howItWorksTitle: 'Como Funciona',
    howItWorksSubtitle: '3 pasos para empezar',
    howStep1Title: 'Describe tu meta',
    howStep1Desc: 'Dinos que quieres aprender.',
    howStep2Title: 'IA genera el aula',
    howStep2Desc: 'Sistema multi-agente crea todo.',
    howStep3Title: 'Aprendizaje inmersivo',
    howStep3Desc: 'Aprende en sesiones interactivas.',
    coursesCount: 'cursos',
    instructorStudents: 'estudiantes',
    instructorCourses: 'cursos',
    pathCourses: 'cursos',
    pathHours: 'horas',
  },
};

function StarRating({ rating }: { rating: number }) {
  return (
    <span className="plat-course-card__rating">
      <Star size={14} fill="currentColor" />
      {rating.toFixed(1)}
    </span>
  );
}

/* ============================================================
   Hero Section
   ============================================================ */
function HeroSection({ c }: { c: Record<string, string> }) {
  return (
    <section className="plat-hero">
      <div className="plat-hero__inner">
        <div className="plat-hero__content">
          <span className="plat-hero__badge"><Sparkles size={14} style={{ marginRight: 4 }} />{c.heroBadge}</span>
          <h1 className="plat-hero__title">
            {c.heroTitle} <span>{c.heroTitleAccent}</span>
          </h1>
          <p className="plat-hero__subtitle">{c.heroSubtitle}</p>
          <div className="plat-hero__actions">
            <Link href="/courses" className="plat-hero__cta-primary">
              <Zap size={18} />
              {c.ctaPrimary}
            </Link>
            <Link href="/explore" className="plat-hero__cta-secondary">
              <Play size={18} />
              {c.ctaSecondary}
            </Link>
          </div>
          <div className="plat-hero__stats">
            <div className="plat-hero__stat">
              <span className="plat-hero__stat-value">50K+</span>
              <span className="plat-hero__stat-label">{c.statStudents}</span>
            </div>
            <div className="plat-hero__stat">
              <span className="plat-hero__stat-value">200+</span>
              <span className="plat-hero__stat-label">{c.statCourses}</span>
            </div>
            <div className="plat-hero__stat">
              <span className="plat-hero__stat-value">98%</span>
              <span className="plat-hero__stat-label">{c.statRating}</span>
            </div>
          </div>
        </div>
        <div className="plat-hero__visual">
          <div className="plat-hero__card-stack">
            <div className="plat-hero__floating-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                <GraduationCap size={20} />
                <strong style={{ fontSize: '0.85rem' }}>AI Classroom</strong>
              </div>
              <span style={{ fontSize: '0.78rem', opacity: 0.7 }}>Multi-agent interactive session</span>
            </div>
            <div className="plat-hero__floating-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                <Award size={20} />
                <strong style={{ fontSize: '0.85rem' }}>Certified</strong>
              </div>
              <span style={{ fontSize: '0.78rem', opacity: 0.7 }}>Earn verifiable certificates</span>
            </div>
            <div className="plat-hero__floating-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                <Sparkles size={20} />
                <strong style={{ fontSize: '0.85rem' }}>Personalized</strong>
              </div>
              <span style={{ fontSize: '0.78rem', opacity: 0.7 }}>Adaptive learning paths</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ============================================================
   How It Works Section
   ============================================================ */
function HowItWorksSection({ c }: { c: Record<string, string> }) {
  const steps = [
    { icon: <BookOpen size={28} />, title: c.howStep1Title, desc: c.howStep1Desc },
    { icon: <Sparkles size={28} />, title: c.howStep2Title, desc: c.howStep2Desc },
    { icon: <GraduationCap size={28} />, title: c.howStep3Title, desc: c.howStep3Desc },
  ];

  return (
    <section className="plat-section">
      <div className="plat-section__inner">
        <div className="plat-section__header" style={{ justifyContent: 'center', textAlign: 'center', flexDirection: 'column', alignItems: 'center' }}>
          <div className="plat-section__title-group" style={{ alignItems: 'center' }}>
            <p className="plat-section__eyebrow">How It Works</p>
            <h2 className="plat-section__title">{c.howItWorksTitle}</h2>
            <p className="plat-section__subtitle">{c.howItWorksSubtitle}</p>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '24px' }}>
          {steps.map((step, i) => (
            <div key={i} className="how-step-card" style={{
              padding: '36px 28px',
              borderRadius: 'var(--plat-radius-lg)',
              border: '1px solid var(--plat-border)',
              background: 'var(--plat-surface-card, #fff)',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '16px',
            }}>
              <div style={{
                width: '64px',
                height: '64px',
                display: 'grid',
                placeItems: 'center',
                borderRadius: 'var(--plat-radius-md)',
                background: 'var(--plat-accent-soft)',
                color: 'var(--plat-accent)',
              }}>
                {step.icon}
              </div>
              <div style={{
                fontFamily: 'var(--plat-font-display)',
                fontSize: '0.72rem',
                fontWeight: 700,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                color: 'var(--plat-accent)',
              }}>
                Step {i + 1}
              </div>
              <h3 style={{
                margin: 0,
                fontFamily: 'var(--plat-font-display)',
                fontSize: '1.15rem',
                fontWeight: 700,
                color: 'var(--plat-heading)',
              }}>
                {step.title}
              </h3>
              <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--plat-text)', lineHeight: 1.6 }}>
                {step.desc}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ============================================================
   Featured Courses Section
   ============================================================ */
function FeaturedCoursesSection({ c }: { c: Record<string, string> }) {
  const featured = MOCK_COURSES.slice(0, 4);

  return (
    <section className="plat-section plat-section--alt">
      <div className="plat-section__inner">
        <div className="plat-section__header">
          <div className="plat-section__title-group">
            <p className="plat-section__eyebrow">Top Picks</p>
            <h2 className="plat-section__title">{c.featuredTitle}</h2>
            <p className="plat-section__subtitle">{c.featuredSubtitle}</p>
          </div>
          <Link href="/courses" className="plat-section__link">
            {c.viewAll} <ChevronRight size={16} />
          </Link>
        </div>
        <div className="plat-course-grid">
          {featured.map((course) => (
            <Link key={course.id} href={`/courses/${course.id}`} className="plat-course-card">
              <div className="plat-course-card__media">
                {course.badge && <span className="plat-course-card__badge">{course.badge}</span>}
                <button className="plat-course-card__bookmark" aria-label="Bookmark" onClick={(e) => e.preventDefault()}>
                  <BookOpen size={14} />
                </button>
              </div>
              <div className="plat-course-card__body">
                <span className="plat-course-card__category"><CategoryIcon categoryId={course.category} size={12} /> {course.category}</span>
                <h3 className="plat-course-card__title">{course.title}</h3>
                <p className="plat-course-card__desc">{course.description}</p>
                <div className="plat-course-card__instructor">
                  <span className="plat-course-card__instructor-avatar">{course.instructor.avatar}</span>
                  <span>{course.instructor.name}</span>
                </div>
                <div className="plat-course-card__meta">
                  <StarRating rating={course.rating} />
                  <span className="plat-course-card__meta-item">({course.reviewCount.toLocaleString()})</span>
                  <span className="plat-course-card__meta-item"><Users size={12} /> {course.studentCount.toLocaleString()}</span>
                  <span className="plat-course-card__meta-item"><Clock size={12} /> {course.duration}</span>
                </div>
              </div>
              <div className="plat-course-card__footer">
                <span className="plat-course-card__price">
                  ${course.price}
                  {course.originalPrice && <span className="plat-course-card__price-original">${course.originalPrice}</span>}
                </span>
                <span className="plat-course-card__cta">Enroll</span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ============================================================
   Categories Section
   ============================================================ */
function CategoriesSection({ c }: { c: Record<string, string> }) {
  return (
    <section className="plat-section">
      <div className="plat-section__inner">
        <div className="plat-section__header" style={{ justifyContent: 'center', textAlign: 'center', flexDirection: 'column', alignItems: 'center' }}>
          <div className="plat-section__title-group" style={{ alignItems: 'center' }}>
            <p className="plat-section__eyebrow">Explore</p>
            <h2 className="plat-section__title">{c.categoriesTitle}</h2>
            <p className="plat-section__subtitle">{c.categoriesSubtitle}</p>
          </div>
        </div>
        <div className="plat-category-grid">
          {MOCK_CATEGORIES.map((cat) => (
            <Link key={cat.id} href={`/courses?category=${cat.id}`} className="plat-category-card">
              <div className="plat-category-card__icon" style={{ background: `${cat.color}14` }}>
                <CategoryIcon categoryId={cat.id} size={22} style={{ color: cat.color }} />
              </div>
              <span className="plat-category-card__label">{cat.label}</span>
              <span className="plat-category-card__count">{cat.count} {c.coursesCount}</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ============================================================
   Instructors Section
   ============================================================ */
function InstructorsSection({ c }: { c: Record<string, string> }) {
  return (
    <section className="plat-section plat-section--alt">
      <div className="plat-section__inner">
        <div className="plat-section__header" style={{ justifyContent: 'center', textAlign: 'center', flexDirection: 'column', alignItems: 'center' }}>
          <div className="plat-section__title-group" style={{ alignItems: 'center' }}>
            <p className="plat-section__eyebrow">Experts</p>
            <h2 className="plat-section__title">{c.instructorsTitle}</h2>
            <p className="plat-section__subtitle">{c.instructorsSubtitle}</p>
          </div>
        </div>
        <div className="plat-instructor-grid">
          {MOCK_INSTRUCTORS.map((inst) => (
            <div key={inst.id} className="plat-instructor-card">
              <div className="plat-instructor-card__avatar">{inst.avatar}</div>
              <h3 className="plat-instructor-card__name">{inst.name}</h3>
              <p className="plat-instructor-card__title">{inst.title}</p>
              <div className="plat-instructor-card__stats">
                <span><Star size={12} style={{ color: 'var(--plat-gold)' }} fill="currentColor" /> {inst.rating}</span>
                <span>{inst.students.toLocaleString()} {c.instructorStudents}</span>
                <span>{inst.courses} {c.instructorCourses}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ============================================================
   Learning Paths Section
   ============================================================ */
function LearningPathsSection({ c }: { c: Record<string, string> }) {
  return (
    <section className="plat-section plat-section--dark">
      <div className="plat-section__inner">
        <div className="plat-section__header" style={{ justifyContent: 'center', textAlign: 'center', flexDirection: 'column', alignItems: 'center' }}>
          <div className="plat-section__title-group" style={{ alignItems: 'center' }}>
            <p className="plat-section__eyebrow" style={{ color: 'var(--plat-gold)' }}>Structured Learning</p>
            <h2 className="plat-section__title">{c.pathsTitle}</h2>
            <p className="plat-section__subtitle" style={{ color: 'rgba(255,255,255,0.6)' }}>{c.pathsSubtitle}</p>
          </div>
        </div>
        <div className="plat-path-grid">
          {MOCK_LEARNING_PATHS.map((path) => (
            <Link key={path.id} href="/courses" className="plat-path-card">
              <div className="plat-path-card__step">{path.step}</div>
              <h3 className="plat-path-card__title">{path.title}</h3>
              <p className="plat-path-card__desc">{path.desc}</p>
              <div className="plat-path-card__meta">
                <span><BookOpen size={14} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 4 }} />{path.courses} {c.pathCourses}</span>
                <span><Clock size={14} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 4 }} />{path.hours} {c.pathHours}</span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ============================================================
   Testimonials Section
   ============================================================ */
function TestimonialsSection({ c }: { c: Record<string, string> }) {
  return (
    <section className="plat-section">
      <div className="plat-section__inner">
        <div className="plat-section__header" style={{ justifyContent: 'center', textAlign: 'center', flexDirection: 'column', alignItems: 'center' }}>
          <div className="plat-section__title-group" style={{ alignItems: 'center' }}>
            <p className="plat-section__eyebrow">Reviews</p>
            <h2 className="plat-section__title">{c.testimonialsTitle}</h2>
            <p className="plat-section__subtitle">{c.testimonialsSubtitle}</p>
          </div>
        </div>
        <div className="plat-testimonial-grid">
          {MOCK_TESTIMONIALS.map((t) => (
            <div key={t.id} className="plat-testimonial-card">
              <div className="plat-testimonial-card__stars">
                {Array.from({ length: t.rating }, (_, i) => (
                  <Star key={i} size={14} fill="currentColor" style={{ marginRight: 2 }} />
                ))}
              </div>
              <p className="plat-testimonial-card__text">&ldquo;{t.text}&rdquo;</p>
              <div className="plat-testimonial-card__author">
                <div className="plat-testimonial-card__avatar">{t.avatar}</div>
                <div>
                  <div className="plat-testimonial-card__name">{t.name}</div>
                  <div className="plat-testimonial-card__role">{t.role}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ============================================================
   FAQ Section
   ============================================================ */
function FAQSection({ c }: { c: Record<string, string> }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return (
    <section className="plat-section plat-section--alt">
      <div className="plat-section__inner">
        <div className="plat-section__header" style={{ justifyContent: 'center', textAlign: 'center', flexDirection: 'column', alignItems: 'center' }}>
          <div className="plat-section__title-group" style={{ alignItems: 'center' }}>
            <p className="plat-section__eyebrow">Support</p>
            <h2 className="plat-section__title">{c.faqTitle}</h2>
            <p className="plat-section__subtitle">{c.faqSubtitle}</p>
          </div>
        </div>
        <div className="plat-faq-list">
          {FAQ_DATA.map((item, i) => (
            <div key={i} className={`plat-faq-item${openIndex === i ? ' plat-faq-item--open' : ''}`}>
              <button
                className="plat-faq-item__trigger"
                onClick={() => setOpenIndex(openIndex === i ? null : i)}
              >
                {item.q}
                <ChevronDown className="plat-faq-item__chevron" />
              </button>
              {openIndex === i && (
                <div className="plat-faq-item__content">{item.a}</div>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ============================================================
   Main Export
   ============================================================ */
export function HomepageSections({ locale }: HomepageSectionsProps) {
  const c = HOME_COPY[locale] ?? HOME_COPY['en-US'];

  return (
    <>
      <HeroSection c={c} />
      <ScrollReveal><HowItWorksSection c={c} /></ScrollReveal>
      <ScrollReveal><FeaturedCoursesSection c={c} /></ScrollReveal>
      <ScrollReveal delay={0.1}><CategoriesSection c={c} /></ScrollReveal>
      <ScrollReveal delay={0.1}><InstructorsSection c={c} /></ScrollReveal>
      <ScrollReveal><LearningPathsSection c={c} /></ScrollReveal>
      <ScrollReveal delay={0.1}><TestimonialsSection c={c} /></ScrollReveal>
      <ScrollReveal><FAQSection c={c} /></ScrollReveal>
    </>
  );
}
