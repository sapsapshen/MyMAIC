'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useThemeStore, type ThemeId } from '@/lib/store/theme';
import { useUiPreferences, type UiLanguage } from '@/lib/hooks/use-ui-preferences';
import { CAMPUS_CAROUSEL } from '@/lib/visual-assets';
import { AmbientImageCarousel } from '@/components/ambient-image-carousel';
import { ShinyText } from '@/components/rb-effects';
import { SubscribeFooter } from '@/components/subscribe-footer';

const THEMES: Array<{
  id: ThemeId;
  labels: Record<UiLanguage, string>;
  description: Record<UiLanguage, string>;
  colors: string[];
}> = [
  {
    id: 'vivid',
    labels: {
      'zh-CN': '鲜艳活泼',
      'en-US': 'Vivid & Lively',
      'es-ES': 'Vivo y dinamico',
    },
    description: {
      'zh-CN': '明亮高饱和，适合活力课堂。',
      'en-US': 'Bright and saturated for lively classes.',
      'es-ES': 'Brillante y saturado para clases vivas.',
    },
    colors: ['#ff7a45', '#facc15', '#2dd4bf'],
  },
  {
    id: 'dark',
    labels: {
      'zh-CN': '暗色专业',
      'en-US': 'Dark Professional',
      'es-ES': 'Oscuro profesional',
    },
    description: {
      'zh-CN': '深色冷蓝，适合高校与培训。',
      'en-US': 'Dark with cool blue for universities and training.',
      'es-ES': 'Oscuro con azul frio para universidad y formacion.',
    },
    colors: ['#0f0f1a', '#3b82f6', '#06b6d4'],
  },
  {
    id: 'classic',
    labels: {
      'zh-CN': '古朴柔和',
      'en-US': 'Classic & Soft',
      'es-ES': 'Clasico y suave',
    },
    description: {
      'zh-CN': '深黑金棕，更适合人文课堂。',
      'en-US': 'Dark with gold accents for humanities.',
      'es-ES': 'Oscuro con acentos dorados para humanidades.',
    },
    colors: ['#fbf2dc', '#7e5320', '#4d6a59'],
  },
  {
    id: 'high-contrast',
    labels: {
      'zh-CN': '高对比度',
      'en-US': 'High Contrast',
      'es-ES': 'Alto contraste',
    },
    description: {
      'zh-CN': '纯黑白强对比，适合最高可读性需求。',
      'en-US': 'Pure black and white for maximum legibility.',
      'es-ES': 'Blanco y negro puro para maxima legibilidad.',
    },
    colors: ['#000000', '#ffffff', '#ffff00'],
  },
];

const DISPLAY_THEMES = THEMES.map((theme) => (
  theme.id === 'vivid'
    ? {
        ...theme,
        labels: {
          'zh-CN': '温暖',
          'en-US': 'Warm',
          'es-ES': 'Calido',
        },
        description: {
          'zh-CN': '明亮、多彩、阳光，适合充满活力的课堂氛围。',
          'en-US': 'Bright, colorful, and sunny for energetic classrooms.',
          'es-ES': 'Brillante, colorido y calido para clases con energia.',
        },
      }
    : theme
));

const PAGE_COPY: Record<UiLanguage, {
  eyebrow: string;
  title: string;
  desc: string;
  livePreview: string;
  aiTeacher: string;
  sampleBody: string;
  generateClassroom: string;
  enterClassroom: string;
  workspaceReady: string;
}> = {
  'zh-CN': {
    eyebrow: '外观',
    title: '主题设置',
    desc: '选择更匹配当前教学场景的视觉风格',
    livePreview: '实时预览',
    aiTeacher: 'AI 教师',
    sampleBody: '欢迎来到 Python 入门课。先看变量和数据类型。',
    generateClassroom: '生成课堂',
    enterClassroom: '进入课堂',
    workspaceReady: '当前主题已可用于课堂与工作台',
  },
  'en-US': {
    eyebrow: 'Appearance',
    title: 'Theme Settings',
    desc: 'Choose the visual style that fits your teaching scenario',
    livePreview: 'Live Preview',
    aiTeacher: 'AI Teacher',
    sampleBody: 'Welcome to Python basics. Start with variables and data types.',
    generateClassroom: 'Generate Classroom',
    enterClassroom: 'Enter Classroom',
    workspaceReady: 'This theme is ready for classroom and workspace use',
  },
  'es-ES': {
    eyebrow: 'Apariencia',
    title: 'Configuracion del tema',
    desc: 'Elige el estilo visual que mejor encaje con tu clase',
    livePreview: 'Vista previa en vivo',
    aiTeacher: 'Docente IA',
    sampleBody: 'Bienvenido a Python basico. Empecemos con variables y tipos de datos.',
    generateClassroom: 'Generar aula',
    enterClassroom: 'Entrar al aula',
    workspaceReady: 'Este tema ya esta listo para aula y espacio de trabajo',
  },
};

export default function SettingsPage() {
  const { themeId, setTheme } = useThemeStore();
  const { isReady, language } = useUiPreferences();
  const resolvedLanguage: UiLanguage = isReady ? language : 'zh-CN';
  const copy = PAGE_COPY[resolvedLanguage];
  const secondaryLanguage: UiLanguage = resolvedLanguage === 'zh-CN' ? 'en-US' : 'zh-CN';

  useEffect(() => {
    const prevHtmlBg = document.documentElement.style.background;
    const prevBodyBg = document.body.style.background;
    const vividMode = themeId === 'vivid';
    const classicMode = themeId === 'classic';
    const shellBg = vividMode ? '#fff7e8' : classicMode ? '#efe1c3' : '#1a1a1e';
    const bodyBg = vividMode
      ? 'linear-gradient(135deg, #fff7e8 0%, #ffe8ad 48%, #dcfce7 100%)'
      : classicMode
        ? 'radial-gradient(ellipse at 8% 0%, rgba(126, 83, 32, 0.12) 0%, transparent 45%), '
          + 'radial-gradient(ellipse at 92% 100%, rgba(77, 106, 89, 0.10) 0%, transparent 38%), '
          + 'linear-gradient(180deg, #f3e6c8 0%, #e8d4aa 100%)'
        : 'radial-gradient(ellipse at 8% 0%, rgba(201, 162, 39, 0.06) 0%, transparent 45%), '
        + 'radial-gradient(ellipse at 92% 100%, rgba(212, 175, 55, 0.04) 0%, transparent 38%), '
        + '#1a1a1e';
    document.documentElement.style.background = shellBg;
    document.body.style.background = bodyBg;

    function applyRgDark(el: HTMLElement) {
      el.style.setProperty('background', shellBg, 'important');
      el.style.setProperty('box-shadow', vividMode ? 'inset 0 0 0 1px rgba(180,83,9,0.16)' : classicMode ? 'inset 0 0 0 1px rgba(82,56,32,0.16)' : 'inset 0 0 0 1px rgba(255,255,255,0.06)', 'important');
      el.style.setProperty('border', '0', 'important');
      el.style.setProperty('color', vividMode ? '#5f3b1e' : classicMode ? '#4d3a24' : 'rgba(255,255,255,0.8)', 'important');
      el.querySelectorAll('[class*="board"]').forEach((child) => {
        const c = child as HTMLElement;
        c.style.setProperty('background', vividMode ? 'rgba(255,253,247,0.94)' : classicMode ? 'rgba(251,242,220,0.96)' : 'rgba(30,30,34,0.98)', 'important');
        c.style.setProperty('border-color', vividMode ? 'rgba(249,115,22,0.22)' : classicMode ? 'rgba(82,56,32,0.18)' : 'rgba(255,255,255,0.1)', 'important');
        c.style.setProperty('box-shadow', 'none', 'important');
      });
      el.querySelectorAll('[class*="node"]').forEach((child) => {
        const c = child as HTMLElement;
        c.style.setProperty('background', vividMode ? 'rgba(255,246,218,0.96)' : classicMode ? 'rgba(239,225,195,0.98)' : 'rgba(38,38,42,0.98)', 'important');
        c.style.setProperty('border-color', vividMode ? 'rgba(249,115,22,0.24)' : classicMode ? 'rgba(82,56,32,0.22)' : 'rgba(255,255,255,0.12)', 'important');
        c.style.setProperty('color', vividMode ? '#5f3b1e' : classicMode ? '#6f5d43' : 'rgba(255,255,255,0.72)', 'important');
      });
      el.querySelectorAll('[class*="nodeActive"]').forEach((child) => {
        const c = child as HTMLElement;
        c.style.setProperty('background', vividMode ? 'rgba(250,204,21,0.28)' : classicMode ? 'rgba(126,83,32,0.18)' : 'rgba(201,162,39,0.22)', 'important');
        c.style.setProperty('border-color', vividMode ? '#f97316' : classicMode ? '#7e5320' : '#c9a227', 'important');
        c.style.setProperty('color', vividMode ? '#7c2d12' : classicMode ? '#4d3a24' : '#d4af37', 'important');
      });
    }
    function clearRgDark(el: HTMLElement) {
      el.style.removeProperty('background');
      el.style.removeProperty('box-shadow');
      el.style.removeProperty('border');
      el.style.removeProperty('color');
      el.querySelectorAll('[class*="board"], [class*="node"], [class*="nodeActive"]').forEach((child) => {
        const c = child as HTMLElement;
        c.style.removeProperty('background');
        c.style.removeProperty('border-color');
        c.style.removeProperty('box-shadow');
        c.style.removeProperty('color');
      });
    }

    const timer = window.setTimeout(() => {
      const rg = document.querySelector('.global-route-guide-shell') as HTMLElement | null;
      if (rg) applyRgDark(rg);
    }, 500);

    return () => {
      document.documentElement.style.background = prevHtmlBg;
      document.body.style.background = prevBodyBg;
      window.clearTimeout(timer);
      const rg = document.querySelector('.global-route-guide-shell') as HTMLElement | null;
      if (rg) clearRgDark(rg);
    };
  }, [themeId]);
  return (
    <div className="settings-page">
      <section className="drexel-page-hero drexel-page-hero--image">
        <AmbientImageCarousel images={CAMPUS_CAROUSEL} asBackground overlay="scrim" />
        <div className="drexel-page-hero__inner drx-reveal">
          <h1 className="drexel-page-hero__title"><ShinyText>{copy.title}</ShinyText></h1>
          <p className="drexel-page-hero__subtitle">{copy.desc}</p>
        </div>
      </section>
      <div className="settings-container">
        <div className="settings-main">
          <div className="settings-editor">
            <div className="theme-grid drx-stagger" data-guide-focus="theme-grid">
              {DISPLAY_THEMES.map((theme) => (
                <button
                  key={theme.id}
                  className={`theme-card drx-hover-lift ${themeId === theme.id ? 'theme-card--active' : ''}`}
                  onClick={() => setTheme(theme.id)}
                  aria-pressed={themeId === theme.id}
                >
                  <div className="theme-card__palette">
                    {theme.colors.map((color, i) => (
                      <div
                        key={i}
                        className="theme-card__color-swatch"
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </div>

                  <div className="theme-card__body">
                    <div className="theme-card__title-row">
                      <strong className="theme-card__name">{theme.labels[resolvedLanguage]}</strong>
                      <span className="theme-card__name-zh">{theme.labels[secondaryLanguage]}</span>
                    </div>
                    <p className="theme-card__desc">{theme.description[resolvedLanguage]}</p>
                  </div>

                  {themeId === theme.id && (
                    <div className="theme-card__check">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    </div>
                  )}
                </button>
              ))}
            </div>
          </div>

          <aside className="settings-preview-section" data-gsap-reveal data-gsap-direction="left">
            <span className="eyebrow settings-preview-label">{copy.livePreview}</span>
            <div className="settings-preview-card">
              <div className="preview-card-sample">
                <div className="sample-avatar">AI</div>
                <div className="sample-text">
                  <strong>{copy.aiTeacher}</strong>
                  <p>{copy.sampleBody}</p>
                </div>
              </div>

              <p className="theme-card__desc">{copy.workspaceReady}</p>

              <div className="sample-actions">
                <Link href="/" className="sample-btn sample-btn--primary">{copy.generateClassroom}</Link>
                <Link href="/mentor" className="sample-btn">{copy.enterClassroom}</Link>
              </div>
            </div>
          </aside>
        </div>
      </div>

      <style>{`
        .settings-page {
          min-height: 100dvh;
          width: 100%;
          padding: 0 0 56px !important;
          display: block !important;
          height: auto !important;
          overflow: visible !important;
          background: #1a1a1e;
          color: rgba(255, 255, 255, 0.98);
          --text: rgba(255, 255, 255, 0.98);
          --text-secondary: rgba(255, 255, 255, 0.72);
          --text-tertiary: rgba(255, 255, 255, 0.52);
          --surface: rgba(30, 30, 34, 0.98);
          --surface-tint: rgba(38, 38, 42, 0.98);
          --line: rgba(255, 255, 255, 0.12);
          --line-strong: rgba(255, 255, 255, 0.22);
          --brand: #c9a227;
          --brand-soft: rgba(201, 162, 39, 0.14);
          --brand-press: #b8921f;
          --shadow-soft: 0 12px 32px rgba(0, 0, 0, 0.3);
        }

        [data-theme="vivid"] .settings-page {
          background: linear-gradient(135deg, #fff7e8 0%, #ffe8ad 48%, #dcfce7 100%);
          color: #2f1e10;
          --text: #2f1e10;
          --text-secondary: #5f3b1e;
          --text-tertiary: #7a552c;
          --surface: rgba(255, 253, 247, 0.92);
          --surface-tint: rgba(255, 246, 218, 0.96);
          --line: rgba(180, 83, 9, 0.2);
          --line-strong: rgba(249, 115, 22, 0.38);
          --brand: #f97316;
          --brand-soft: rgba(249, 115, 22, 0.16);
          --brand-press: #c2410c;
          --shadow-soft: 0 18px 42px rgba(180, 83, 9, 0.12);
        }

        [data-theme="vivid"] .settings-header-left h1 {
          color: #b45309;
        }

        [data-theme="vivid"] .settings-header-left p {
          color: #5f3b1e;
        }

        [data-theme="vivid"] .theme-card,
        [data-theme="vivid"] .settings-preview-card {
          border-color: rgba(249, 115, 22, 0.22);
          background: rgba(255, 253, 247, 0.9);
          box-shadow: 0 18px 40px rgba(180, 83, 9, 0.12);
        }

        [data-theme="vivid"] .theme-card--active {
          border-color: #f97316;
          box-shadow: 0 0 0 2px rgba(249, 115, 22, 0.18), 0 18px 40px rgba(180, 83, 9, 0.14);
        }

        [data-theme="vivid"] .settings-preview-label,
        [data-theme="vivid"] .sample-text strong {
          color: #7c2d12;
        }

        [data-theme="vivid"] .sample-text p,
        [data-theme="vivid"] .theme-card__desc {
          color: #5f3b1e;
        }

        [data-theme="vivid"] .sample-avatar {
          background: rgba(250, 204, 21, 0.28);
          color: #7c2d12;
          border-color: rgba(249, 115, 22, 0.32);
        }

        [data-theme="vivid"] .sample-btn--primary {
          background: #3b1b05;
          border-color: #3b1b05;
          color: #fff7e8;
        }

        [data-theme="classic"] .settings-page {
          background:
            radial-gradient(ellipse at 8% 0%, rgba(126, 83, 32, 0.12) 0%, transparent 45%),
            radial-gradient(ellipse at 92% 100%, rgba(77, 106, 89, 0.10) 0%, transparent 38%),
            linear-gradient(180deg, #f3e6c8 0%, #e8d4aa 100%);
          color: #332719;
          --text: #332719;
          --text-secondary: #6f5d43;
          --text-tertiary: #7b6a55;
          --surface: rgba(251, 242, 220, 0.96);
          --surface-tint: rgba(239, 225, 195, 0.98);
          --line: rgba(82, 56, 32, 0.20);
          --line-strong: rgba(82, 56, 32, 0.34);
          --brand: #7e5320;
          --brand-soft: rgba(126, 83, 32, 0.14);
          --brand-press: #5f3a18;
          --shadow-soft: 0 18px 42px rgba(82, 56, 32, 0.16);
        }

        [data-theme="classic"] .settings-header-left h1 {
          color: #4d3a24;
        }

        [data-theme="classic"] .settings-header-left p,
        [data-theme="classic"] .settings-preview-label,
        [data-theme="classic"] .sample-text p {
          color: #6f5d43;
        }

        [data-theme="classic"] .theme-card,
        [data-theme="classic"] .settings-preview-card {
          border-color: rgba(82, 56, 32, 0.20);
          background:
            linear-gradient(180deg, rgba(251, 242, 220, 0.96), rgba(239, 225, 195, 0.98));
          box-shadow:
            inset 0 1px 0 rgba(255, 248, 231, 0.72),
            0 18px 40px rgba(82, 56, 32, 0.14);
        }

        [data-theme="classic"] .theme-card--active {
          border-color: #7e5320;
          box-shadow:
            0 0 0 2px rgba(126, 83, 32, 0.18),
            0 18px 40px rgba(82, 56, 32, 0.16);
        }

        [data-theme="classic"] .sample-text strong {
          color: #4d3a24;
        }

        [data-theme="classic"] .sample-btn--primary {
          background: linear-gradient(180deg, #7e5320 0%, #5f3a18 100%);
          border-color: #7e5320;
          color: #fbf2dc;
        }

        [data-theme="classic"] .sample-btn--primary:hover {
          background: linear-gradient(180deg, #5f3a18 0%, #3b281b 100%);
          border-color: #5f3a18;
          color: #fbf2dc;
        }

        [data-theme="high-contrast"] .settings-page {
          background: #000;
          color: #fff;
          --text: #fff;
          --text-secondary: #fff;
          --text-tertiary: #fff;
          --surface: #000;
          --surface-tint: #000;
          --line: #fff;
          --line-strong: #fff;
          --brand: #ffff00;
          --brand-soft: #000;
          --shadow-soft: none;
        }

        [data-theme="high-contrast"] .settings-header-left h1,
        [data-theme="high-contrast"] .settings-header-left p,
        [data-theme="high-contrast"] .settings-preview-label,
        [data-theme="high-contrast"] .sample-text strong,
        [data-theme="high-contrast"] .sample-text p,
        [data-theme="high-contrast"] .theme-card__desc {
          color: #fff;
        }

        [data-theme="high-contrast"] .theme-card,
        [data-theme="high-contrast"] .settings-preview-card {
          background: #000;
          border-color: #fff;
          color: #fff;
          box-shadow: none;
        }

        [data-theme="high-contrast"] .theme-card--active {
          background: #ffff00;
          border-color: #ffff00;
          color: #000;
        }

        [data-theme="high-contrast"] .theme-card--active *,
        [data-theme="high-contrast"] .theme-card--active .theme-card__desc {
          color: #000;
        }

        [data-theme="high-contrast"] .sample-avatar {
          background: #ffff00;
          color: #000;
          border-color: #ffff00;
        }

        [data-theme="high-contrast"] .sample-btn--primary {
          background: #ffff00;
          border-color: #ffff00;
          color: #000;
        }

        .settings-container {
          box-sizing: border-box;
          width: var(--chrome-shell-width, min(1540px, calc(100vw - 40px)));
          max-width: none;
          margin: var(--page-panel-gap, var(--chrome-stack-gap, clamp(8px, 1vw, 12px))) auto 0;
          display: flex;
          flex-direction: column;
          gap: 34px;
          padding: 32px 36px 36px;
        }

        .settings-main {
          display: grid;
          grid-template-columns: minmax(0, 1fr) 320px;
          gap: 28px;
          align-items: start;
        }

        .settings-editor {
          display: grid;
          gap: 22px;
        }

        .settings-header {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 16px;
        }

        .settings-header-left h1 {
          margin: 4px 0 6px;
          font-family: inherit;
          font-size: clamp(2.5rem, 5vw, 4.2rem);
          line-height: 0.96;
          letter-spacing: -0.05em;
          color: var(--brand);
        }

        .settings-header-left p {
          margin: 0;
          color: var(--text-secondary);
          font-size: 15px;
          line-height: 1.7;
        }

        .theme-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 18px;
        }

        .theme-card {
          position: relative;
          display: flex;
          flex-direction: column;
          gap: 18px;
          padding: 20px;
          border-radius: 18px;
          border: 1px solid rgba(255, 255, 255, 0.12);
          background: linear-gradient(180deg, rgba(26, 26, 30, 0.98) 0%, rgba(30, 30, 34, 0.98) 100%);
          cursor: pointer;
          text-align: left;
          transition: border-color var(--motion-base) ease,
                      box-shadow var(--motion-base) ease,
                      transform var(--motion-fast) ease;
          box-shadow: 0 18px 40px rgba(0, 0, 0, 0.3);
        }

        .theme-card:hover {
          border-color: var(--line-strong);
          box-shadow: var(--shadow-soft);
          transform: translateY(-2px);
        }

        .theme-card--active {
          border-color: var(--brand);
          box-shadow: 0 0 0 2px color-mix(in srgb, var(--brand) 18%, transparent), 0 18px 40px rgba(19, 16, 11, 0.08);
        }

        .theme-card__palette {
          display: flex;
          gap: 6px;
          height: 54px;
          border-radius: var(--radius-md);
          overflow: hidden;
        }

        .theme-card__color-swatch {
          flex: 1;
          height: 100%;
        }

        .theme-card__body {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .theme-card__title-row {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          gap: 2px;
        }

        .theme-card__name {
          font-family: inherit;
          font-size: 22px;
          line-height: 1;
          font-weight: 600;
          color: var(--text);
        }

        .theme-card__name-zh {
          display: inline-flex;
          align-items: center;
          min-height: 22px;
          padding: 0 8px;
          border-radius: 10px;
          font-size: 10px;
          letter-spacing: 0.12em;
          text-transform: uppercase;
          font-family: "IBM Plex Mono", "SFMono-Regular", Menlo, monospace;
          background: var(--surface-tint);
          border: 1px solid var(--line);
          color: var(--text-secondary);
        }

        .theme-card__desc {
          margin: 0;
          max-width: 28ch;
          font-size: 13px;
          color: var(--text-tertiary);
          line-height: 1.5;
        }

        .theme-card__check {
          position: absolute;
          top: 12px;
          right: 12px;
          width: 24px;
          height: 24px;
          border-radius: 50%;
          background: var(--brand);
          color: #fff;
          display: grid;
          place-items: center;
        }

        .settings-preview-section {
          display: flex;
          flex-direction: column;
          gap: 12px;
          position: sticky;
          top: var(--page-sticky-top, 112px);
        }

        .settings-preview-label {
          display: block;
          color: #8b7355;
        }

        .settings-preview-card {
          padding: 26px;
          border-radius: 18px;
          border: 1px solid rgba(255, 255, 255, 0.12);
          background: linear-gradient(180deg, rgba(26, 26, 30, 0.98) 0%, rgba(30, 30, 34, 0.98) 100%);
          box-shadow: 0 18px 40px rgba(0, 0, 0, 0.3);
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .preview-card-sample {
          display: flex;
          gap: 12px;
          align-items: flex-start;
        }

        .sample-avatar {
          width: 36px;
          height: 36px;
          border-radius: 10px;
          background: var(--brand-soft);
          color: var(--brand);
          display: grid;
          place-items: center;
          font-size: 12px;
          font-weight: 700;
          flex-shrink: 0;
        }

        .sample-text {
          flex: 1;
        }

        .sample-text strong {
          font-size: 14px;
          display: block;
          margin-bottom: 4px;
          color: var(--brand);
        }

        .sample-text p {
          margin: 0;
          max-width: 44ch;
          font-size: 13px;
          color: var(--text-secondary);
          line-height: 1.55;
        }

        .sample-actions {
          display: flex;
          gap: 10px;
          flex-wrap: wrap;
        }

        .sample-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          padding: 8px 16px;
          border-radius: 12px;
          border: 1px solid var(--line);
          background: var(--surface);
          color: var(--text);
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          cursor: pointer;
          text-decoration: none;
          transition: background var(--motion-base) ease,
                      border-color var(--motion-base) ease;
        }

        .sample-btn:hover {
          border-color: var(--line-strong);
          background: var(--surface-tint);
        }

        .sample-btn--primary {
          background: linear-gradient(180deg, var(--surface-tint) 0%, var(--surface) 100%);
          border-color: var(--brand);
          color: var(--brand);
        }

        .sample-btn--primary:hover {
          background: var(--brand-press);
          border-color: var(--brand-press);
          color: #fff;
        }

        @media (max-width: 640px) {
          .settings-page {
            padding: 0 0 40px;
          }

          .settings-container {
            gap: 22px;
            width: var(--chrome-shell-width, min(1540px, calc(100vw - 24px)));
          }

          .settings-main,
          .theme-grid {
            grid-template-columns: 1fr;
          }

          .settings-preview-section {
            position: static;
          }

          .settings-preview-card {
            padding: 18px;
          }

          .preview-card-sample {
            align-items: flex-start;
          }

          .sample-actions {
            flex-direction: column;
          }

          .sample-btn {
            width: 100%;
            justify-content: center;
          }
        }
      `}</style>
      <SubscribeFooter locale={resolvedLanguage} />
    </div>
  );
}
