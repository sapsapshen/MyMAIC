'use client';

import Link from 'next/link';
import { useThemeStore, type ThemeId } from '@/lib/store/theme';
import { useUiPreferences, type UiLanguage } from '@/lib/hooks/use-ui-preferences';
import { SubscribeFooter } from '@/components/subscribe-footer';
import styles from './settings.module.css';

const THEMES: Array<{
  id: ThemeId;
  labels: Record<UiLanguage, string>;
  altLabels: Record<UiLanguage, string>;
  description: Record<UiLanguage, string>;
  swatches: string[];
}> = [
  {
    id: 'campus-light',
    labels: {
      'zh-CN': '校园明亮',
      'en-US': 'Campus Light',
      'es-ES': 'Campus Luminoso',
    },
    altLabels: {
      'zh-CN': '校园明亮',
      'en-US': 'Campus Light',
      'es-ES': '校园明亮',
    },
    description: {
      'zh-CN': '日光、开放校园与自然通透的呼吸感。适合以创作和学习成长为中心的明亮场景。',
      'en-US': 'Daylight, an open campus, and a natural sense of breathing room. Built for bright, learning-first classrooms.',
      'es-ES': 'Luz diurna, campus abierto y una sensacion natural de aire. Pensado para aulas luminosas centradas en el aprendizaje.',
    },
    swatches: ['#F4F7F2', '#FFFFFF', '#176B4D', '#C58A2B', '#10231B'],
  },
  {
    id: 'charter-navy',
    labels: {
      'zh-CN': '宪章海军',
      'en-US': 'Charter Navy',
      'es-ES': 'Azul Marino Institucional',
    },
    altLabels: {
      'zh-CN': '宪章海军',
      'en-US': 'Charter Navy',
      'es-ES': '宪章海军',
    },
    description: {
      'zh-CN': '海军蓝、学术宪章与克制黄铜。适合正式、研究导向的专业控制台与演示厅。',
      'en-US': 'Navy ground, academic charter, and restrained brass. Built for formal, research-grade consoles and briefings.',
      'es-ES': 'Fondo azul marino, carta academica y laton mesurado. Para consolas profesionales y sesiones formales.',
    },
    swatches: ['#071525', '#0E233A', '#A9C7F5', '#C6A66A', '#F6F2E8'],
  },
];

const PAGE_COPY: Record<
  UiLanguage,
  {
    eyebrow: string;
    title: string;
    desc: string;
    livePreview: string;
    ready: string;
    aiTeacher: string;
    sampleBody: string;
    generateClassroom: string;
    enterClassroom: string;
  }
> = {
  'zh-CN': {
    eyebrow: '外观',
    title: '主题设置',
    desc: '选择更匹配当前教学场景的视觉风格。切换只改变外观，不会打断课堂、会话或生成进度。',
    livePreview: '实时预览',
    ready: '当前主题已可用于课堂与工作台',
    aiTeacher: 'AI 教师',
    sampleBody: '欢迎来到 Python 入门课。先看变量和数据类型。',
    generateClassroom: '生成课堂',
    enterClassroom: '进入课堂',
  },
  'en-US': {
    eyebrow: 'Appearance',
    title: 'Theme Settings',
    desc: 'Pick the visual style that fits your teaching scenario. Switching themes only changes the surface — sessions, progress, and state are never reset.',
    livePreview: 'Live Preview',
    ready: 'This theme is ready for classroom and workspace use',
    aiTeacher: 'AI Teacher',
    sampleBody: 'Welcome to Python basics. Start with variables and data types.',
    generateClassroom: 'Generate Classroom',
    enterClassroom: 'Enter Classroom',
  },
  'es-ES': {
    eyebrow: 'Apariencia',
    title: 'Configuracion del tema',
    desc: 'Elige el estilo visual que mejor encaje con tu clase. Cambiar de tema solo altera la superficie: las sesiones, el progreso y el estado nunca se reinician.',
    livePreview: 'Vista previa en vivo',
    ready: 'Este tema ya esta listo para aula y espacio de trabajo',
    aiTeacher: 'Docente IA',
    sampleBody: 'Bienvenido a Python basico. Empecemos con variables y tipos de datos.',
    generateClassroom: 'Generar aula',
    enterClassroom: 'Entrar al aula',
  },
};

export default function SettingsPage() {
  const { themeId, setTheme } = useThemeStore();
  const { isReady, language } = useUiPreferences();
  const resolvedLanguage: UiLanguage = isReady ? language : 'zh-CN';
  const copy = PAGE_COPY[resolvedLanguage];
  const secondaryLanguage: UiLanguage = resolvedLanguage === 'zh-CN' ? 'en-US' : 'zh-CN';

  return (
    <div className={styles.settings}>
      <div className={`${styles.header} ds-wrap`}>
        <span className="ds-eyebrow">{copy.eyebrow}</span>
        <h1>{copy.title}</h1>
        <p>{copy.desc}</p>
        <div className={styles.actions}>
          <Link href="/practice" className="ds-btn ds-btn--primary">
            {copy.generateClassroom}
          </Link>
          <Link href="/mentor" className="ds-btn ds-btn--quiet">
            {copy.enterClassroom}
          </Link>
        </div>
      </div>

      <div className={`${styles.main} ds-wrap`}>
        <div className={styles.themeGrid} data-guide-focus="theme-grid">
          {THEMES.map((theme) => {
            const active = themeId === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                className={`${styles.themeCard}${active ? ` ${styles.themeCardActive}` : ''}`}
                onClick={() => setTheme(theme.id)}
                aria-pressed={active}
              >
                <div className={styles.palette} aria-hidden="true">
                  {theme.swatches.map((color, i) => (
                    <span key={i} className={styles.swatch} style={{ backgroundColor: color }} />
                  ))}
                </div>

                <div className={styles.titleRow}>
                  <span className={styles.name}>{theme.labels[resolvedLanguage]}</span>
                  <span className={styles.nameAlt}>{theme.altLabels[secondaryLanguage]}</span>
                </div>

                <p className={styles.description}>{theme.description[resolvedLanguage]}</p>

                {active && (
                  <span className={styles.check} aria-hidden="true">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <aside className={styles.previewSection} aria-label={copy.livePreview}>
          <span className="ds-eyebrow">{copy.livePreview}</span>
          <div className={styles.previewCard}>
            <div className={styles.sample}>
              <span className={styles.sampleAvatar} aria-hidden="true">
                AI
              </span>
              <div className={styles.sampleText}>
                <strong>{copy.aiTeacher}</strong>
                <p>{copy.sampleBody}</p>
              </div>
            </div>

            <div className={styles.previewMeta}>
              <span className={styles.statusDot} aria-hidden="true" />
              {copy.ready}
            </div>

            <div className={styles.sampleActions}>
              <Link href="/practice" className="ds-btn ds-btn--primary">
                {copy.generateClassroom}
              </Link>
              <Link href="/mentor" className="ds-btn ds-btn--quiet">
                {copy.enterClassroom}
              </Link>
            </div>
          </div>
        </aside>
      </div>

      <SubscribeFooter locale={resolvedLanguage} />
    </div>
  );
}
