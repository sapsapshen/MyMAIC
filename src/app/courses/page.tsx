'use client';

import Link from 'next/link';
import { useState, useMemo } from 'react';
import { motion } from 'motion/react';
import {
  Star, Users, Clock, BookOpen,
  Grid3X3, List, Search, X,
} from 'lucide-react';
import { PlatformNav } from '@/components/platform-nav';
import { SubscribeFooter } from '@/components/subscribe-footer';
import { AmbientImageCarousel } from '@/components/ambient-image-carousel';
import { ShinyText } from '@/components/rb-effects';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';
import { MOCK_COURSES, MOCK_CATEGORIES, type MockCourse } from '@/lib/mock-courses';
import { CategoryIcon } from '@/components/category-icon';

const COURSES_HERO_CAROUSEL = [
  { src: '/images/campus/chicago-usa-april-scenic-view-university-campus-featuring-gothic-architecture-pathways-trees-line-grassy-area-385212043.webp', alt: 'Gothic university campus' },
  { src: '/images/campus/20161004_campus_3773.jpg', alt: 'University campus walkway' },
  { src: '/images/campus/Mansueto Reading Room.jpg', alt: 'University library reading room' },
  { src: '/images/campus/images.jpg', alt: 'Campus academic atmosphere' },
];

type SortKey = 'popular' | 'rating' | 'newest' | 'price-low' | 'price-high';
type LevelFilter = '' | 'Beginner' | 'Intermediate' | 'Advanced';
type Lang = 'zh-CN' | 'en-US' | 'es-ES';

const COURSES_COPY: Record<Lang, Record<string, string>> = {
  'zh-CN': {
    title: '探索课程',
    subtitle: `发现 ${MOCK_CATEGORIES.length}+ 个分类的专家引导 AI 互动课堂`,
    searchPlaceholder: '搜索课程、主题或讲师...',
    all: '全部',
    allLevels: '全部级别',
    beginner: '入门',
    intermediate: '进阶',
    advanced: '高级',
    mostPopular: '最受欢迎',
    highestRated: '评分最高',
    newest: '最新',
    priceLow: '价格从低到高',
    priceHigh: '价格从高到低',
    coursesFound: '门课程',
    found: '找到',
    in: '在',
    noCoursesFound: '未找到课程',
    noCoursesDesc: '请尝试调整搜索或筛选条件',
    clearFilters: '清除筛选',
    enroll: '报名',
  },
  'en-US': {
    title: 'Explore Courses',
    subtitle: `Discover expert-led AI interactive classrooms across ${MOCK_CATEGORIES.length}+ categories`,
    searchPlaceholder: 'Search courses, topics, or instructors...',
    all: 'All',
    allLevels: 'All Levels',
    beginner: 'Beginner',
    intermediate: 'Intermediate',
    advanced: 'Advanced',
    mostPopular: 'Most Popular',
    highestRated: 'Highest Rated',
    newest: 'Newest',
    priceLow: 'Price: Low to High',
    priceHigh: 'Price: High to Low',
    coursesFound: 'courses found',
    found: '',
    in: 'in',
    noCoursesFound: 'No courses found',
    noCoursesDesc: 'Try adjusting your search or filter criteria',
    clearFilters: 'Clear Filters',
    enroll: 'Enroll',
  },
  'es-ES': {
    title: 'Explorar Cursos',
    subtitle: `Descubre aulas interactivas de IA en ${MOCK_CATEGORIES.length}+ categorías`,
    searchPlaceholder: 'Buscar cursos, temas o instructores...',
    all: 'Todos',
    allLevels: 'Todos los niveles',
    beginner: 'Principiante',
    intermediate: 'Intermedio',
    advanced: 'Avanzado',
    mostPopular: 'Más Popular',
    highestRated: 'Mejor Valorado',
    newest: 'Más Nuevo',
    priceLow: 'Precio: Menor a Mayor',
    priceHigh: 'Precio: Mayor a Menor',
    coursesFound: 'cursos encontrados',
    found: '',
    in: 'en',
    noCoursesFound: 'No se encontraron cursos',
    noCoursesDesc: 'Intenta ajustar tu búsqueda o filtros',
    clearFilters: 'Limpiar Filtros',
    enroll: 'Inscribirse',
  },
};

export default function CoursesPage() {
  const { language } = useUiPreferences();
  const t = COURSES_COPY[language] ?? COURSES_COPY['en-US'];
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [levelFilter, setLevelFilter] = useState<LevelFilter>('');
  const [sortKey, setSortKey] = useState<SortKey>('popular');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const filtered = useMemo(() => {
    let list: MockCourse[] = [...MOCK_COURSES];
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (c) =>
          c.title.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q) ||
          c.tags.some((t) => t.toLowerCase().includes(q)) ||
          c.instructor.name.toLowerCase().includes(q),
      );
    }
    if (categoryFilter) {
      list = list.filter((c) => c.category === categoryFilter);
    }
    if (levelFilter) {
      list = list.filter((c) => c.level === levelFilter);
    }
    switch (sortKey) {
      case 'rating':
        list.sort((a, b) => b.rating - a.rating);
        break;
      case 'newest':
        list.sort((a, b) => b.lastUpdated.localeCompare(a.lastUpdated));
        break;
      case 'price-low':
        list.sort((a, b) => a.price - b.price);
        break;
      case 'price-high':
        list.sort((a, b) => b.price - a.price);
        break;
      default:
        list.sort((a, b) => b.studentCount - a.studentCount);
    }
    return list;
  }, [search, categoryFilter, levelFilter, sortKey]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4 }}
    >
      <PlatformNav locale={language} />

      {/* Page Hero */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.1 }}
        style={{
          background: 'var(--plat-brand)',
          color: 'var(--plat-hero-ink, #fff)',
          padding: '44px 0 36px',
          position: 'relative',
          overflow: 'hidden',
          isolation: 'isolate',
        }}
      >
        <AmbientImageCarousel images={COURSES_HERO_CAROUSEL} asBackground overlay="scrim" />
        <div aria-hidden="true" style={{
          position: 'absolute', inset: 0, zIndex: 0,
          background: 'linear-gradient(110deg, rgba(5,29,58,0.76) 0%, rgba(7,41,77,0.4) 60%, rgba(7,41,77,0.2) 100%)',
        }} />
        <div style={{ maxWidth: 'var(--plat-max-width)', margin: '0 auto', padding: '0 24px', position: 'relative', zIndex: 1 }}>
          <h1 style={{
            fontFamily: 'var(--plat-font-display)',
            fontSize: 'clamp(1.8rem, 3vw, 2.8rem)',
            fontWeight: 800,
            margin: '0 0 8px',
            letterSpacing: '-0.02em',
          }}>
            <ShinyText>{t.title}</ShinyText>
          </h1>
          <p style={{ margin: 0, opacity: 0.7, fontSize: '1.05rem', maxWidth: '560px' }}>
            {t.subtitle}
          </p>

          {/* Search bar */}
          <div style={{ marginTop: '24px', position: 'relative', maxWidth: '560px' }}>
            <Search size={18} style={{
              position: 'absolute',
              left: '16px',
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--plat-hero-muted-ink, rgba(255,255,255,0.5))',
            }} />
            <input
              type="text"
              placeholder={t.searchPlaceholder}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{
                width: '100%',
                height: '48px',
                padding: '0 44px',
                borderRadius: 'var(--plat-radius-full)',
                border: '2px solid var(--plat-hero-input-border, rgba(255,255,255,0.2))',
                background: 'var(--plat-hero-input-bg, rgba(255,255,255,0.1))',
                backdropFilter: 'blur(8px)',
                color: 'var(--plat-hero-ink, #fff)',
                fontSize: '0.95rem',
                outline: 'none',
              }}
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                style={{
                  position: 'absolute',
                  right: '12px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'rgba(255,255,255,0.2)',
                  border: 'none',
                  borderRadius: '50%',
                  width: '24px',
                  height: '24px',
                  display: 'grid',
                  placeItems: 'center',
                  cursor: 'pointer',
                  color: '#fff',
                }}
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>
      </motion.section>

      {/* Filters + Results */}
      <section className="plat-section" style={{ paddingTop: '32px' }}>
        <div className="plat-section__inner">
          {/* Filter Bar */}
          <div className="plat-filter-bar" data-gsap-reveal data-gsap-direction="down" suppressHydrationWarning>
            {/* Category pills */}
            <button
              className={`plat-filter-chip${!categoryFilter ? ' plat-filter-chip--active' : ''}`}
              onClick={() => setCategoryFilter('')}
            >
              {t.all}
            </button>
            {MOCK_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                className={`plat-filter-chip${categoryFilter === cat.id ? ' plat-filter-chip--active' : ''}`}
                onClick={() => setCategoryFilter(categoryFilter === cat.id ? '' : cat.id)}
              >
                <CategoryIcon categoryId={cat.id} size={14} /> {cat.label}
              </button>
            ))}

            {/* Spacer */}
            <div style={{ flex: 1 }} />

            {/* Level filter */}
            <select
              className="plat-filter-select"
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value as LevelFilter)}
            >
              <option value="">{t.allLevels}</option>
              <option value="Beginner">{t.beginner}</option>
              <option value="Intermediate">{t.intermediate}</option>
              <option value="Advanced">{t.advanced}</option>
            </select>

            {/* Sort */}
            <select
              className="plat-filter-select"
              value={sortKey}
              onChange={(e) => setSortKey(e.target.value as SortKey)}
            >
              <option value="popular">{t.mostPopular}</option>
              <option value="rating">{t.highestRated}</option>
              <option value="newest">{t.newest}</option>
              <option value="price-low">{t.priceLow}</option>
              <option value="price-high">{t.priceHigh}</option>
            </select>

            {/* View toggle */}
            <div style={{ display: 'flex', gap: '4px' }}>
              <button
                className="plat-filter-chip"
                onClick={() => setViewMode('grid')}
                style={{
                  padding: '0 8px',
                  minWidth: '36px',
                  background: viewMode === 'grid' ? 'var(--plat-accent)' : undefined,
                  color: viewMode === 'grid' ? '#fff' : undefined,
                  borderColor: viewMode === 'grid' ? 'var(--plat-accent)' : undefined,
                }}
              >
                <Grid3X3 size={16} />
              </button>
              <button
                className="plat-filter-chip"
                onClick={() => setViewMode('list')}
                style={{
                  padding: '0 8px',
                  minWidth: '36px',
                  background: viewMode === 'list' ? 'var(--plat-accent)' : undefined,
                  color: viewMode === 'list' ? '#fff' : undefined,
                  borderColor: viewMode === 'list' ? 'var(--plat-accent)' : undefined,
                }}
              >
                <List size={16} />
              </button>
            </div>
          </div>

          {/* Results count */}
          <div style={{ marginBottom: '20px', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
            {language === 'zh-CN' ? (
              <>{t.found} <strong style={{ color: 'var(--plat-brand)' }}>{filtered.length}</strong> {t.coursesFound}
              {categoryFilter && (
                <span> {t.in} <strong>{MOCK_CATEGORIES.find((c) => c.id === categoryFilter)?.label}</strong></span>
              )}</>
            ) : (
              <><strong style={{ color: 'var(--plat-brand)' }}>{filtered.length}</strong> {t.coursesFound}
              {categoryFilter && (
                <span> {t.in} <strong>{MOCK_CATEGORIES.find((c) => c.id === categoryFilter)?.label}</strong></span>
              )}</>
            )}
          </div>

          {/* Course Grid */}
          {filtered.length === 0 ? (
            <div style={{
              textAlign: 'center',
              padding: '60px 24px',
              borderRadius: 'var(--plat-radius-lg)',
              border: '1px solid var(--plat-border)',
              background: '#fff',
            }}>
              <Search size={48} style={{ color: 'var(--text-tertiary)', marginBottom: '16px' }} />
              <h3 style={{ fontFamily: 'var(--plat-font-display)', fontSize: '1.2rem', fontWeight: 700, margin: '0 0 8px' }}>
                {t.noCoursesFound}
              </h3>
              <p style={{ color: 'var(--text-secondary)', margin: '0 0 20px' }}>
                {t.noCoursesDesc}
              </p>
              <button
                className="plat-nav__cta"
                onClick={() => { setSearch(''); setCategoryFilter(''); setLevelFilter(''); }}
              >
                {t.clearFilters}
              </button>
            </div>
          ) : (
            <motion.div
              className="plat-course-grid"
              initial="hidden"
              animate="visible"
              variants={{
                hidden: {},
                visible: { transition: { staggerChildren: 0.06 } },
              }}
            >
              {filtered.map((course) => (
                <motion.div
                  key={course.id}
                  variants={{
                    hidden: { opacity: 0, y: 20 },
                    visible: { opacity: 1, y: 0 },
                  }}
                  transition={{ duration: 0.35 }}
                >
                  <Link key={course.id} href={`/courses/${course.id}`} className="plat-course-card drexel-hover-lift">
                  <div className="plat-course-card__media">
                    {course.badge && <span className="plat-course-card__badge">{course.badge}</span>}
                    <button
                      className="plat-course-card__bookmark"
                      aria-label="Bookmark"
                      onClick={(e) => e.preventDefault()}
                    >
                      <BookOpen size={14} />
                    </button>
                  </div>
                  <div className="plat-course-card__body">
                    <span className="plat-course-card__category">
                      <CategoryIcon categoryId={course.category} size={12} /> {course.category}
                    </span>
                    <h3 className="plat-course-card__title">{course.title}</h3>
                    <p className="plat-course-card__desc">{course.description}</p>
                    <div className="plat-course-card__instructor">
                      <span className="plat-course-card__instructor-avatar">{course.instructor.avatar}</span>
                      <span>{course.instructor.name}</span>
                    </div>
                    <div className="plat-course-card__meta">
                      <span className="plat-course-card__rating">
                        <Star size={14} fill="currentColor" />
                        {course.rating.toFixed(1)}
                      </span>
                      <span className="plat-course-card__meta-item">
                        ({course.reviewCount.toLocaleString()})
                      </span>
                      <span className="plat-course-card__meta-item">
                        <Users size={12} /> {course.studentCount.toLocaleString()}
                      </span>
                      <span className="plat-course-card__meta-item">
                        <Clock size={12} /> {course.duration}
                      </span>
                    </div>
                  </div>
                  <div className="plat-course-card__footer">
                    <span className="plat-course-card__price">
                      ${course.price}
                      {course.originalPrice && (
                        <span className="plat-course-card__price-original">${course.originalPrice}</span>
                      )}
                    </span>
                    <span className="plat-course-card__cta">{t.enroll}</span>
                  </div>
                </Link>
                </motion.div>
              ))}
            </motion.div>
          )}
        </div>
      </section>

      <SubscribeFooter locale={language} />
    </motion.div>
  );
}
