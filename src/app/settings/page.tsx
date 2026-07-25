'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useThemeStore, type ThemeId } from '@/lib/store/theme';
import { useUiPreferences, type UiLanguage } from '@/lib/hooks/use-ui-preferences';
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
      'zh-CN': '温暖',
      'en-US': 'Warm',
      'es-ES': 'Calido',
    },
    description: {
      'zh-CN': '明亮高饱和，适合活力课堂。',
      'en-US': 'Bright and warm for lively classes.',
      'es-ES': 'Brillante y calido para clases vivas.',
    },
    colors: ['#ff7a45', '#facc15', '#2dd4bf'],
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
    colors: ['#000000', '#ffffff', '#000000'],
  },
];

const DISPLAY_THEMES = THEMES;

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
    const mainContent = document.getElementById('main-content');
    const prevMainContentBg = mainContent?.style.background ?? '';
    const vividMode = themeId === 'vivid';
    const highContrastMode = themeId === 'high-contrast';
    const shellBg = vividMode ? '#fff7e8' : highContrastMode ? '#ffffff' : '#1a1a1e';
    const bodyBg = vividMode
      ? 'linear-gradient(135deg, #fff7e8 0%, #ffe8ad 48%, #dcfce7 100%)'
      : highContrastMode
        ? '#ffffff'
        : '#1a1a1e';
    document.documentElement.style.background = shellBg;
    document.body.style.background = bodyBg;
    if (mainContent) {
      mainContent.style.background = bodyBg;
    }

    function applyRgDark(el: HTMLElement) {
      el.style.setProperty('background', shellBg, 'important');
      el.style.setProperty('box-shadow', highContrastMode ? 'none' : (vividMode ? 'inset 0 0 0 1px rgba(180,83,9,0.16)' : 'inset 0 0 0 1px rgba(255,255,255,0.06)'), 'important');
      el.style.setProperty('border', '0', 'important');
      el.style.setProperty('color', highContrastMode ? '#000000' : (vividMode ? '#5f3b1e' : 'rgba(255,255,255,0.8)'), 'important');
      el.querySelectorAll('[class*="board"]').forEach((child) => {
        const c = child as HTMLElement;
        c.style.setProperty('background', highContrastMode ? '#ffffff' : (vividMode ? 'rgba(255,253,247,0.94)' : 'rgba(30,30,34,0.98)'), 'important');
        c.style.setProperty('border-color', highContrastMode ? '#000000' : (vividMode ? 'rgba(249,115,22,0.22)' : 'rgba(255,255,255,0.1)'), 'important');
        c.style.setProperty('box-shadow', 'none', 'important');
      });
      el.querySelectorAll('[class*="node"]').forEach((child) => {
        const c = child as HTMLElement;
        c.style.setProperty('background', highContrastMode ? '#ffffff' : (vividMode ? 'rgba(255,246,218,0.96)' : 'rgba(38,38,42,0.98)'), 'important');
        c.style.setProperty('border-color', highContrastMode ? '#000000' : (vividMode ? 'rgba(249,115,22,0.24)' : 'rgba(255,255,255,0.12)'), 'important');
        c.style.setProperty('color', highContrastMode ? '#000000' : (vividMode ? '#5f3b1e' : 'rgba(255,255,255,0.72)'), 'important');
      });
      el.querySelectorAll('[class*="nodeActive"]').forEach((child) => {
        const c = child as HTMLElement;
        c.style.setProperty('background', highContrastMode ? '#000000' : (vividMode ? 'rgba(250,204,21,0.28)' : 'rgba(201,162,39,0.22)'), 'important');
        c.style.setProperty('border-color', highContrastMode ? '#000000' : (vividMode ? '#f97316' : '#c9a227'), 'important');
        c.style.setProperty('color', highContrastMode ? '#ffffff' : (vividMode ? '#7c2d12' : '#d4af37'), 'important');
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
      if (mainContent) {
        mainContent.style.background = prevMainContentBg;
      }
      window.clearTimeout(timer);
      const rg = document.querySelector('.global-route-guide-shell') as HTMLElement | null;
      if (rg) clearRgDark(rg);
    };
  }, [themeId]);
  return (
    <div className="settings-page ss-page">
      <section className="ss-hero">
        <div className="ss-container">
          <span className="ss-kicker">{copy.eyebrow}</span>
          <h1 className="ss-title">{copy.title}</h1>
          <p className="ss-lead">{copy.desc}</p>
          <div className="ss-actions">
            <Link href="/practice" className="ss-btn ss-btn--primary">{copy.generateClassroom}</Link>
            <Link href="/mentor" className="ss-btn ss-btn--quiet">{copy.enterClassroom}</Link>
          </div>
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

          <aside className="settings-preview-section" data-gsap-reveal data-gsap-direction="left" suppressHydrationWarning>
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
          background: #f6f5f1 !important;
          color: #07111f;
          --text: #07111f;
          --text-secondary: #586474;
          --text-tertiary: #7a8796;
          --surface: #ffffff;
          --surface-tint: #f6f5f1;
          --line: rgba(7, 17, 31, 0.14);
          --line-strong: rgba(7, 17, 31, 0.22);
          --brand: #f46b5d;
          --brand-soft: rgba(244, 107, 93, 0.14);
          --brand-press: #d94f4a;
          --shadow-soft: none;
        }

        .settings-page .ss-hero {
          background: #07111f !important;
          color: #f7fbff !important;
        }

        .settings-page .ss-hero :is(h1, h2, .ss-title) {
          color: #ffffff !important;
          -webkit-text-fill-color: #ffffff !important;
        }

        .settings-page .ss-hero :is(p, .ss-lead, .ss-kicker) {
          color: #c5d2e0 !important;
          -webkit-text-fill-color: #c5d2e0 !important;
        }

        .settings-page .ss-hero .ss-btn--primary {
          color: #1d1114 !important;
          -webkit-text-fill-color: #1d1114 !important;
          background: #f46b5d !important;
        }

        .settings-page .ss-hero .ss-btn--quiet {
          color: #f7fbff !important;
          -webkit-text-fill-color: #f7fbff !important;
          background: rgba(255, 255, 255, 0.06) !important;
          border: 1px solid rgba(255, 255, 255, 0.28) !important;
        }

        [data-theme="vivid"] .settings-page {
          background: #f6f5f1 !important;
          color: #07111f;
          --text: #07111f;
          --text-secondary: #586474;
          --text-tertiary: #7a8796;
          --surface: #ffffff;
          --surface-tint: #eeeee8;
          --line: rgba(7, 17, 31, 0.14);
          --line-strong: rgba(7, 17, 31, 0.22);
          --brand: #f46b5d;
          --brand-soft: rgba(244, 107, 93, 0.12);
          --brand-press: #d94f4a;
          --shadow-soft: none;
        }

        [data-theme="vivid"] .settings-header-left h1 {
          color: #14161a;
        }

        [data-theme="vivid"] .settings-header-left p {
          color: #596171;
        }

        [data-theme="vivid"] .theme-card,
        [data-theme="vivid"] .settings-preview-card {
          border-color: rgba(0, 113, 227, 0.12);
          background: rgba(255, 255, 255, 0.88);
          box-shadow: 0 18px 40px rgba(15, 23, 42, 0.08);
        }

        [data-theme="vivid"] .theme-card--active {
          border-color: #0071e3;
          box-shadow: 0 0 0 2px rgba(0, 113, 227, 0.16), 0 18px 40px rgba(15, 23, 42, 0.1);
        }

        [data-theme="vivid"] .settings-preview-label,
        [data-theme="vivid"] .sample-text strong {
          color: #14161a;
        }

        [data-theme="vivid"] .sample-text p,
        [data-theme="vivid"] .theme-card__desc {
          color: #596171;
        }

        [data-theme="vivid"] .sample-avatar {
          background: rgba(0, 113, 227, 0.12);
          color: #005ecb;
          border-color: rgba(0, 113, 227, 0.24);
        }

        [data-theme="vivid"] .sample-btn--primary {
          background: #0071e3;
          border-color: #0071e3;
          color: #ffffff;
        }

        [data-theme="high-contrast"] .settings-page {
          background: #fff;
          color: #000;
          --text: #000;
          --text-secondary: #000;
          --text-tertiary: #000;
          --surface: #fff;
          --surface-tint: #fff;
          --line: #000;
          --line-strong: #000;
          --brand: #000;
          --brand-soft: #fff;
          --shadow-soft: none;
        }

        [data-theme="high-contrast"] .settings-header-left h1,
        [data-theme="high-contrast"] .settings-header-left p,
        [data-theme="high-contrast"] .settings-preview-label,
        [data-theme="high-contrast"] .sample-text strong,
        [data-theme="high-contrast"] .sample-text p,
        [data-theme="high-contrast"] .theme-card__desc {
          color: #000;
        }

        [data-theme="high-contrast"] .theme-card,
        [data-theme="high-contrast"] .settings-preview-card {
          background: #fff;
          border-color: #000;
          color: #000;
          box-shadow: none;
        }

        [data-theme="high-contrast"] .theme-card--active {
          background: #000;
          border-color: #000;
          color: #fff;
        }

        [data-theme="high-contrast"] .theme-card--active *,
        [data-theme="high-contrast"] .theme-card--active .theme-card__desc {
          color: #fff;
        }

        [data-theme="high-contrast"] .theme-card--active .theme-card__name-zh,
        [data-theme="high-contrast"] .theme-card--active .theme-card__check {
          color: #fff;
          background: #000;
          border-color: #fff;
        }

        [data-theme="high-contrast"] .sample-avatar {
          background: #000 !important;
          color: #fff !important;
          -webkit-text-fill-color: #fff !important;
          border: 2px solid #000 !important;
        }

        [data-theme="high-contrast"] .sample-btn--primary {
          background: #000;
          border-color: #000;
          color: #fff;
        }

        [data-theme="high-contrast"],
        [data-theme="high-contrast"] body,
        [data-theme="high-contrast"] #main-content,
        [data-theme="high-contrast"] .global-route-guide-shell + #main-content,
        [data-theme="high-contrast"] .global-route-guide-shell + #main-content > .settings-page,
        [data-theme="high-contrast"] .settings-page,
        [data-theme="high-contrast"] .settings-container,
        [data-theme="high-contrast"] .settings-main,
        [data-theme="high-contrast"] .settings-editor {
          background: #fff !important;
          background-image: none !important;
        }

        .settings-container {
          box-sizing: border-box;
          width: min(1240px, calc(100vw - 48px));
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
