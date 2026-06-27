'use client';

import Link from 'next/link';
import { useThemeStore, type ThemeId } from '@/lib/store/theme';
import { useUiPreferences, type UiLanguage } from '@/lib/hooks/use-ui-preferences';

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
    colors: ['#6366f1', '#f97316', '#22c55e'],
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
      'zh-CN': '米棕青绿，更适合人文课堂。',
      'en-US': 'Cream and green tones for humanities.',
      'es-ES': 'Tonos crema y verde para humanidades.',
    },
    colors: ['#f5f0e8', '#8b7355', '#5c6b4a'],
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
  const activeTheme = THEMES.find((theme) => theme.id === themeId) ?? THEMES[0];
  return (
    <div className="settings-page">
      <div className="settings-container">
        <header className="settings-header">
          <div className="settings-header-left">
            <span className="eyebrow">{copy.eyebrow}</span>
            <h1>{copy.title}</h1>
            <p>{copy.desc}</p>
          </div>
        </header>

        <div className="settings-main">
          <div className="settings-editor">
            <div className="theme-grid" data-guide-focus="theme-grid">
              {THEMES.map((theme) => (
                <button
                  key={theme.id}
                  className={`theme-card ${themeId === theme.id ? 'theme-card--active' : ''}`}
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

          <aside className="settings-preview-section">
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
          background: transparent;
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
          font-family: "Iowan Old Style", "Palatino Linotype", "Book Antiqua", Georgia, serif;
          font-size: clamp(2.5rem, 5vw, 4.2rem);
          line-height: 0.96;
          letter-spacing: -0.05em;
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
          border: 1px solid color-mix(in srgb, var(--line) 84%, rgba(67, 46, 24, 0.2));
          background: linear-gradient(180deg, color-mix(in srgb, var(--surface) 95%, #fffdf8 5%), color-mix(in srgb, var(--surface-strong, var(--surface)) 92%, #f4eadb 8%));
          cursor: pointer;
          text-align: left;
          transition: border-color var(--motion-base) ease,
                      box-shadow var(--motion-base) ease,
                      transform var(--motion-fast) ease;
          box-shadow: 0 18px 40px rgba(19, 16, 11, 0.06);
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
          font-family: "Iowan Old Style", "Palatino Linotype", "Book Antiqua", Georgia, serif;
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
        }

        .settings-preview-card {
          padding: 26px;
          border-radius: 18px;
          border: 1px solid color-mix(in srgb, var(--line) 84%, rgba(67, 46, 24, 0.2));
          background: linear-gradient(180deg, color-mix(in srgb, var(--surface) 95%, #fffdf8 5%), color-mix(in srgb, var(--surface-strong, var(--surface)) 92%, #f4eadb 8%));
          box-shadow: 0 18px 40px rgba(19, 16, 11, 0.06);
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
          background: linear-gradient(180deg, color-mix(in srgb, var(--text) 90%, var(--brand) 10%), color-mix(in srgb, var(--text) 78%, black 22%));
          border-color: color-mix(in srgb, var(--text) 70%, var(--brand) 30%);
          color: #f7f1e8;
        }

        .sample-btn--primary:hover {
          background: var(--brand-press);
          border-color: var(--brand-press);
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
    </div>
  );
}
