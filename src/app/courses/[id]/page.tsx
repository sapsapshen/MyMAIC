'use client';

import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import {
  Star, Users, Clock, BookOpen, ChevronDown, ChevronRight,
  Play, Award, Globe, Calendar, CheckCircle, Heart, Share2,
  ArrowLeft, PlayCircle, FileText, HelpCircle,
} from 'lucide-react';
import { PlatformNav } from '@/components/platform-nav';
import { SubscribeFooter } from '@/components/subscribe-footer';
import { AmbientImageCarousel } from '@/components/ambient-image-carousel';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';
import { CategoryIcon } from '@/components/category-icon';
import { MOCK_COURSES, MOCK_CATEGORIES, type MockCourse, type MockChapter } from '@/lib/mock-courses';

const DETAIL_HERO_CAROUSEL = [
  { src: '/images/campus/20161004_campus_3773.jpg', alt: 'University campus' },
  { src: '/images/campus/Mansueto Reading Room.jpg', alt: 'University library reading room' },
  { src: '/images/campus/chicago-usa-april-scenic-view-university-campus-featuring-gothic-architecture-pathways-trees-line-grassy-area-385212043.webp', alt: 'Gothic university campus' },
  { src: '/images/campus/images.jpg', alt: 'Campus academic atmosphere' },
];

type Lang = 'zh-CN' | 'en-US' | 'es-ES';

const DETAIL_COPY: Record<Lang, Record<string, string>> = {
  'zh-CN': {
    backToCourses: '返回课程',
    reviews: '条评价',
    students: '名学生',
    lessons: '节课时',
    language: '语言',
    lastUpdated: '最近更新',
    whatYouLearn: '你将学到什么',
    curriculum: '课程大纲',
    requirements: '课程要求',
    yourInstructor: '你的讲师',
    relatedCourses: '相关课程',
    enrollNow: '立即报名',
    addToWishlist: '加入心愿单',
    preview: '预览',
    share: '分享',
    moneyBack: '30天退款保障',
    lifetimeAccess: '终身访问',
    certificate: '完课证书',
    aiClassroom: 'AI 互动课堂',
    chapter: '章',
    chapters: '章节',
    instructorRating: '讲师评分',
    instructorStudents: '名学生',
    instructorCourses: '门课程',
    viewAll: '查看全部',
    youMayAlsoLike: '你可能也喜欢',
  },
  'en-US': {
    backToCourses: 'Back to Courses',
    reviews: 'reviews',
    students: 'students',
    lessons: 'lessons',
    language: 'Language',
    lastUpdated: 'Last Updated',
    whatYouLearn: "What You'll Learn",
    curriculum: 'Course Curriculum',
    requirements: 'Requirements',
    yourInstructor: 'Your Instructor',
    relatedCourses: 'Related Courses',
    enrollNow: 'Enroll Now',
    addToWishlist: 'Add to Wishlist',
    preview: 'Preview',
    share: 'Share',
    moneyBack: '30-Day Money-Back',
    lifetimeAccess: 'Lifetime Access',
    certificate: 'Certificate',
    aiClassroom: 'AI Interactive Classroom',
    chapter: 'Chapter',
    chapters: 'chapters',
    instructorRating: 'Instructor Rating',
    instructorStudents: 'students',
    instructorCourses: 'courses',
    viewAll: 'View All',
    youMayAlsoLike: 'You May Also Like',
  },
  'es-ES': {
    backToCourses: 'Volver a Cursos',
    reviews: 'reseñas',
    students: 'estudiantes',
    lessons: 'lecciones',
    language: 'Idioma',
    lastUpdated: 'Última Actualización',
    whatYouLearn: 'Lo Que Aprenderás',
    curriculum: 'Plan de Estudios',
    requirements: 'Requisitos',
    yourInstructor: 'Tu Instructor',
    relatedCourses: 'Cursos Relacionados',
    enrollNow: 'Inscribirse',
    addToWishlist: 'Agregar a Favoritos',
    preview: 'Vista Previa',
    share: 'Compartir',
    moneyBack: '30 Días de Garantía',
    lifetimeAccess: 'Acceso de por Vida',
    certificate: 'Certificado',
    aiClassroom: 'Aula Interactiva IA',
    chapter: 'Capítulo',
    chapters: 'capítulos',
    instructorRating: 'Valoración del Instructor',
    instructorStudents: 'estudiantes',
    instructorCourses: 'cursos',
    viewAll: 'Ver Todo',
    youMayAlsoLike: 'También Te Puede Gustar',
  },
};

function StarRating({ rating, size = 14 }: { rating: number; size?: number }) {
  return (
    <span className="plat-course-card__rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={size} fill={n <= Math.round(rating) ? 'currentColor' : 'none'} />
      ))}
      <span style={{ marginLeft: '4px' }}>{rating.toFixed(1)}</span>
    </span>
  );
}

function ChapterAccordion({ chapter, index, lessonsLabel = 'lessons' }: { chapter: MockChapter; index: number; lessonsLabel?: string }) {
  const [open, setOpen] = useState(index === 0);
  const typeIcons: Record<string, React.ReactNode> = {
    video: <PlayCircle size={14} style={{ color: 'var(--plat-accent)' }} />,
    quiz: <HelpCircle size={14} style={{ color: 'var(--plat-gold)' }} />,
    reading: <FileText size={14} style={{ color: 'var(--plat-blue)' }} />,
  };

  return (
    <div style={{
      border: '1px solid var(--plat-border)',
      borderRadius: 'var(--plat-radius-md)',
      overflow: 'hidden',
    }}>
      <button
        onClick={() => setOpen(!open)}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '16px 20px',
          background: open ? 'var(--plat-surface-alt)' : '#fff',
          border: 'none',
          cursor: 'pointer',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{
            width: '28px',
            height: '28px',
            display: 'grid',
            placeItems: 'center',
            borderRadius: 'var(--plat-radius-sm)',
            background: 'var(--plat-accent-soft)',
            color: 'var(--plat-accent)',
            fontSize: '0.75rem',
            fontWeight: 700,
            flexShrink: 0,
          }}>
            {index + 1}
          </span>
          <span style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--plat-brand)' }}>
            {chapter.title}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexShrink: 0 }}>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
            {chapter.lessons.length} {lessonsLabel} · {chapter.duration}
          </span>
          <ChevronDown size={16} style={{
            color: 'var(--text-tertiary)',
            transform: open ? 'rotate(180deg)' : 'rotate(0)',
            transition: 'transform 200ms ease',
          }} />
        </div>
      </button>
      {open && (
        <div style={{ padding: '0 20px 16px' }}>
          {chapter.lessons.map((lesson) => (
            <div
              key={lesson.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 16px',
                borderRadius: 'var(--plat-radius-sm)',
                transition: 'background 150ms ease',
                cursor: 'pointer',
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--plat-surface-alt)')}
              onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                {typeIcons[lesson.type] ?? typeIcons.video}
                <span style={{ fontSize: '0.88rem', color: 'var(--text)' }}>{lesson.title}</span>
              </div>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>{lesson.duration}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function CourseDetailPage() {
  const params = useParams<{ id: string }>();
  const { language } = useUiPreferences();
  const t = DETAIL_COPY[language] ?? DETAIL_COPY['en-US'];
  const course = MOCK_COURSES.find((c) => c.id === params.id) ?? MOCK_COURSES[0];
  const [stickyVisible, setStickyVisible] = useState(false);
  const purchaseRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => { setStickyVisible(!entry.isIntersecting); },
      { threshold: 0 },
    );
    if (purchaseRef.current) observer.observe(purchaseRef.current);
    return () => observer.disconnect();
  }, []);

  const relatedCourses = MOCK_COURSES.filter((c) => c.id !== course.id && c.category === course.category).slice(0, 3);
  const totalLessons = course.chapters.reduce((sum, ch) => sum + ch.lessons.length, 0);
  const categoryLabel = MOCK_CATEGORIES.find((c) => c.id === course.category)?.label ?? course.category;

  return (
    <motion.div
      className="plat-page-enter"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4 }}
    >
      <PlatformNav locale={language} />

      {/* Course Hero */}
      <section style={{
        background: 'var(--plat-brand)',
        color: '#fff',
        padding: '48px 0 48px',
        position: 'relative',
        overflow: 'hidden',
        isolation: 'isolate',
      }}>
        <AmbientImageCarousel images={DETAIL_HERO_CAROUSEL} asBackground overlay="scrim" />
        <div aria-hidden="true" style={{
          position: 'absolute', inset: 0, zIndex: 0,
          background: 'linear-gradient(110deg, rgba(5,29,58,0.80) 0%, rgba(7,41,77,0.45) 60%, rgba(10,61,98,0.3) 100%)',
        }} />
        <div style={{ maxWidth: 'var(--plat-max-width)', margin: '0 auto', padding: '0 24px', position: 'relative', zIndex: 1 }}>
          <div className="plat-detail-hero__grid">
            <div>
              <Link
                href="/courses"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  color: 'rgba(255,255,255,0.6)',
                  fontSize: '0.85rem',
                  marginBottom: '16px',
                  textDecoration: 'none',
                }}
              >
                <ArrowLeft size={14} /> {t.backToCourses}
              </Link>

              <div style={{
                display: 'inline-block',
                padding: '4px 12px',
                borderRadius: 'var(--plat-radius-sm)',
                background: 'var(--plat-accent)',
                fontSize: '0.72rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                marginBottom: '16px',
              }}>
                {categoryLabel}
              </div>

              <h1 style={{
                fontFamily: 'var(--plat-font-display)',
                fontSize: 'clamp(1.8rem, 3.5vw, 2.8rem)',
                fontWeight: 800,
                lineHeight: 1.1,
                letterSpacing: '-0.03em',
                margin: '0 0 16px',
              }}>
                {course.title}
              </h1>

              <p style={{ fontSize: '1.1rem', opacity: 0.8, lineHeight: 1.7, margin: '0 0 20px', maxWidth: '600px' }}>
                {course.description}
              </p>

              <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap', marginBottom: '12px' }}>
                <StarRating rating={course.rating} size={16} />
                <span style={{ opacity: 0.7, fontSize: '0.9rem' }}>({course.reviewCount.toLocaleString()} {t.reviews})</span>
                <span style={{ display: 'flex', alignItems: 'center', gap: '4px', opacity: 0.7, fontSize: '0.9rem' }}>
                  <Users size={14} /> {course.studentCount.toLocaleString()} {t.students}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', opacity: 0.85, fontSize: '0.9rem' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Globe size={14} /> {course.language}
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Calendar size={14} /> {t.lastUpdated} {course.lastUpdated}
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Clock size={14} /> {course.duration}
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <BookOpen size={14} /> {totalLessons} {t.lessons}
                </span>
              </div>
            </div>

            {/* Purchase Card */}
            <div ref={purchaseRef} style={{
              background: '#fff',
              borderRadius: 'var(--plat-radius-lg)',
              overflow: 'hidden',
              boxShadow: 'var(--plat-shadow-xl)',
              color: 'var(--text)',
              position: 'sticky',
              top: '88px',
            }}>
              <div style={{ aspectRatio: '16/9', background: 'linear-gradient(135deg, var(--plat-brand), var(--plat-accent))', position: 'relative', display: 'grid', placeItems: 'center' }}>
                <Play size={48} style={{ color: '#fff', cursor: 'pointer' }} />
                <span style={{
                  position: 'absolute',
                  bottom: '12px',
                  right: '12px',
                  background: 'rgba(0,0,0,0.7)',
                  color: '#fff',
                  padding: '2px 8px',
                  borderRadius: 'var(--plat-radius-sm)',
                  fontSize: '0.75rem',
                }}>
                  {t.preview}
                </span>
              </div>
              <div style={{ padding: '24px' }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '12px', marginBottom: '16px' }}>
                  <span style={{ fontFamily: 'var(--plat-font-display)', fontSize: '2rem', fontWeight: 800, color: 'var(--plat-brand)' }}>
                    ${course.price}
                  </span>
                  {course.originalPrice && (
                    <>
                      <span style={{ fontSize: '1.1rem', color: 'var(--text-tertiary)', textDecoration: 'line-through' }}>
                        ${course.originalPrice}
                      </span>
                      <span style={{
                        padding: '2px 8px',
                        borderRadius: 'var(--plat-radius-sm)',
                        background: 'var(--plat-green-soft)',
                        color: 'var(--plat-green)',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                      }}>
                        {Math.round((1 - course.price / course.originalPrice) * 100)}% off
                      </span>
                    </>
                  )}
                </div>
                <button style={{
                  width: '100%',
                  height: '48px',
                  borderRadius: 'var(--plat-radius-full)',
                  background: 'var(--plat-accent)',
                  color: '#fff',
                  border: 'none',
                  fontSize: '1rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  marginBottom: '8px',
                  transition: 'background 200ms ease',
                }}>
                  {t.enrollNow}
                </button>
                <button style={{
                  width: '100%',
                  height: '42px',
                  borderRadius: 'var(--plat-radius-full)',
                  background: 'transparent',
                  color: 'var(--plat-brand)',
                  border: '1.5px solid var(--plat-border)',
                  fontSize: '0.9rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  marginBottom: '20px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}>
                  <Heart size={16} /> {t.addToWishlist}
                </button>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <CheckCircle size={14} style={{ color: 'var(--plat-green)' }} /> {t.moneyBack}
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <CheckCircle size={14} style={{ color: 'var(--plat-green)' }} /> {t.lifetimeAccess}
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <CheckCircle size={14} style={{ color: 'var(--plat-green)' }} /> {t.certificate}
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <CheckCircle size={14} style={{ color: 'var(--plat-green)' }} /> {t.aiClassroom}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Course Body */}
      <section className="plat-section" style={{ paddingTop: '40px' }} data-gsap-reveal suppressHydrationWarning>
        <div style={{ maxWidth: 'var(--plat-max-width)', margin: '0 auto', padding: '0 24px' }}>
          <div className="plat-detail-body__grid">

            {/* Main content */}
            <div>
              {/* Learning Goals */}
              <div style={{ marginBottom: '48px' }}>
                <h2 style={{
                  fontFamily: 'var(--plat-font-display)',
                  fontSize: '1.4rem',
                  fontWeight: 800,
                  color: 'var(--plat-brand)',
                  marginBottom: '20px',
                  letterSpacing: '-0.01em',
                }}>
                  {t.whatYouLearn}
                </h2>
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, 1fr)',
                  gap: '12px',
                  padding: '24px',
                  borderRadius: 'var(--plat-radius-lg)',
                  border: '1px solid var(--plat-border)',
                  background: '#fff',
                }}>
                  {course.learningGoals.map((goal, i) => (
                    <div key={i} style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                      <CheckCircle size={18} style={{ color: 'var(--plat-green)', flexShrink: 0, marginTop: '2px' }} />
                      <span style={{ fontSize: '0.9rem', lineHeight: 1.6 }}>{goal}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Curriculum */}
              <div style={{ marginBottom: '48px' }}>
                <h2 style={{
                  fontFamily: 'var(--plat-font-display)',
                  fontSize: '1.4rem',
                  fontWeight: 800,
                  color: 'var(--plat-brand)',
                  marginBottom: '8px',
                  letterSpacing: '-0.01em',
                }}>
                  {t.curriculum}
                </h2>
                <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginBottom: '20px' }}>
                  {course.chapters.length} {t.chapters} · {totalLessons} {t.lessons} · {course.duration}
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {course.chapters.map((ch, i) => (
                    <ChapterAccordion key={ch.id} chapter={ch} index={i} lessonsLabel={t.lessons} />
                  ))}
                </div>
              </div>

              {/* Requirements */}
              <div style={{ marginBottom: '48px' }}>
                <h2 style={{
                  fontFamily: 'var(--plat-font-display)',
                  fontSize: '1.4rem',
                  fontWeight: 800,
                  color: 'var(--plat-brand)',
                  marginBottom: '20px',
                  letterSpacing: '-0.01em',
                }}>
                  {t.requirements}
                </h2>
                <ul style={{ paddingLeft: '20px', margin: 0, display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {course.requirements.map((req, i) => (
                    <li key={i} style={{ fontSize: '0.9rem', lineHeight: 1.6, color: 'var(--text-secondary)' }}>{req}</li>
                  ))}
                </ul>
              </div>

              {/* Instructor */}
              <div style={{ marginBottom: '48px' }}>
                <h2 style={{
                  fontFamily: 'var(--plat-font-display)',
                  fontSize: '1.4rem',
                  fontWeight: 800,
                  color: 'var(--plat-brand)',
                  marginBottom: '20px',
                  letterSpacing: '-0.01em',
                }}>
                  {t.yourInstructor}
                </h2>
                <div style={{
                  display: 'flex',
                  gap: '20px',
                  alignItems: 'center',
                  padding: '24px',
                  borderRadius: 'var(--plat-radius-lg)',
                  border: '1px solid var(--plat-border)',
                  background: '#fff',
                }}>
                  <div style={{
                    width: '72px',
                    height: '72px',
                    borderRadius: 'var(--plat-radius-full)',
                    background: 'linear-gradient(135deg, var(--plat-brand), var(--plat-accent))',
                    display: 'grid',
                    placeItems: 'center',
                    fontSize: '1.5rem',
                    color: '#fff',
                    fontWeight: 700,
                    flexShrink: 0,
                  }}>
                    {course.instructor.avatar}
                  </div>
                  <div>
                    <h3 style={{
                      fontFamily: 'var(--plat-font-display)',
                      fontSize: '1.1rem',
                      fontWeight: 700,
                      color: 'var(--plat-brand)',
                      margin: '0 0 4px',
                    }}>
                      {course.instructor.name}
                    </h3>
                    <p style={{ margin: '0 0 8px', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                      {course.instructor.title}
                    </p>
                    <div style={{ display: 'flex', gap: '16px', fontSize: '0.82rem', color: 'var(--text-tertiary)' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Star size={12} style={{ color: 'var(--plat-gold)' }} fill="currentColor" /> 4.9 {t.instructorRating}
                      </span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Users size={12} /> 29,600 {t.instructorStudents}
                      </span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <BookOpen size={12} /> 4 {t.instructorCourses}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Sidebar spacer (sticky purchase card occupies this space visually) */}
            <div />
          </div>

          {/* Related Courses */}
          {relatedCourses.length > 0 && (
            <div style={{ marginTop: '20px' }} data-gsap-reveal suppressHydrationWarning>
              <div className="plat-section__header">
                <div className="plat-section__title-group">
                  <p className="plat-section__eyebrow">{t.youMayAlsoLike}</p>
                  <h2 className="plat-section__title" style={{ fontSize: '1.4rem' }}>{t.relatedCourses}</h2>
                </div>
                <Link href="/courses" className="plat-section__link">
                  {t.viewAll} <ChevronRight size={16} />
                </Link>
              </div>
              <div className="plat-course-grid" data-gsap-stagger>
                {relatedCourses.map((rc) => (
                  <Link key={rc.id} href={`/courses/${rc.id}`} className="plat-course-card drexel-hover-lift">
                    <div className="plat-course-card__media">
                      {rc.badge && <span className="plat-course-card__badge">{rc.badge}</span>}
                    </div>
                    <div className="plat-course-card__body">
                      <span className="plat-course-card__category"><CategoryIcon categoryId={rc.category} size={12} /> {rc.category}</span>
                      <h3 className="plat-course-card__title">{rc.title}</h3>
                      <p className="plat-course-card__desc">{rc.description}</p>
                      <div className="plat-course-card__meta">
                        <StarRating rating={rc.rating} />
                        <span className="plat-course-card__meta-item"><Users size={12} /> {rc.studentCount.toLocaleString()}</span>
                        <span className="plat-course-card__meta-item"><Clock size={12} /> {rc.duration}</span>
                      </div>
                    </div>
                    <div className="plat-course-card__footer">
                      <span className="plat-course-card__price">
                        ${rc.price}
                        {rc.originalPrice && <span className="plat-course-card__price-original">${rc.originalPrice}</span>}
                      </span>
                      <span className="plat-course-card__cta">{t.enrollNow}</span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Sticky CTA */}
      <div className={`plat-sticky-cta${stickyVisible ? ' plat-sticky-cta--visible' : ''}`}>
        <div className="plat-sticky-cta__inner">
          <div className="plat-sticky-cta__info">
            <span className="plat-sticky-cta__price">${course.price}</span>
            {course.originalPrice && (
              <span style={{ fontSize: '0.85rem', color: 'var(--text-tertiary)', textDecoration: 'line-through' }}>
                ${course.originalPrice}
              </span>
            )}
          </div>
          <button className="plat-sticky-cta__button">{t.enrollNow}</button>
        </div>
      </div>

      <SubscribeFooter locale={language} />
    </motion.div>
  );
}
