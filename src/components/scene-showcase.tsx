'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useThemeStore } from '@/lib/store/theme';

interface SceneType {
  id: string;
  icon: string;  // base SVG path
  titleZh: string;
  titleEn: string;
  titleEs: string;
  descZh: string;
  descEn: string;
  descEs: string;
  color: string;
}

const SCENE_TYPES: SceneType[] = [
  {
    id: 'slides',
    // Presentation / projector icon
    icon: 'M2 7a2 2 0 012-2h16a2 2 0 012 2v10a2 2 0 01-2 2H4a2 2 0 01-2-2V7zm6 4h4m-4 0v4m4-4v-4',
    titleZh: 'AI 幻灯片',
    titleEn: 'AI Slides',
    titleEs: 'Diapositivas IA',
    descZh: 'AI 教师带语音旁白、聚光灯与激光笔动画，实时控制演示节奏',
    descEn: 'AI teacher delivers lectures with voice narration, spotlight, and laser pointer animations',
    descEs: 'El docente IA imparte clases con narración por voz, highlights y animaciones de apuntador láser',
    color: 'var(--color-primary)',
  },
  {
    id: 'quiz',
    // Clipboard check / quiz icon
    icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4',
    titleZh: '互动测验',
    titleEn: 'Interactive Quiz',
    titleEs: 'Cuestionario Interactivo',
    descZh: '单选/多选/简答，AI 实时评分和个性化反馈',
    descEn: 'Single/multiple choice, short answer with real-time AI grading and personalized feedback',
    descEs: 'Opción única/multiple, respuesta corta con calificación IA en tiempo real y retroalimentación personalizada',
    color: 'var(--color-success)',
  },
  {
    id: 'whiteboard',
    // Drawing / brush icon
    icon: 'M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z',
    titleZh: '共享白板',
    titleEn: 'Whiteboard',
    titleEs: 'Pizarra Compartida',
    descZh: 'Agent 实时绘图，逐步解方程、画流程图、图解概念',
    descEn: 'Agent draws in real time — solving equations step-by-step, sketching flowcharts and concept diagrams',
    descEs: 'El agente dibuja en tiempo real: resolviendo ecuaciones paso a paso, bocetando diagramas de flujo y conceptos',
    color: 'var(--color-secondary)',
  },
  {
    id: 'discussion',
    // Multi-person / chat group icon
    icon: 'M17 8h2a2 2 0 012 2v6a2 2 0 01-2 2h-2v4l-4-4H9a1.994 1.994 0 01-1.414-.586m0 0L11 14h4a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2v4l.586-.586z',
    titleZh: '圆桌讨论',
    titleEn: 'Roundtable Discussion',
    titleEs: 'Discusión en Mesa Redonda',
    descZh: '多 Agent 不同人格，讨论话题，带白板插图',
    descEn: 'Multiple agents with different personas discuss topics, with whiteboard illustrations',
    descEs: 'Múltiples agentes con diferentes personalidades debaten temas, con ilustraciones en pizarra',
    color: 'var(--color-accent)',
  },
  {
    id: 'pbl',
    // Milestone / roadmap icon
    icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01',
    titleZh: '项目式学习',
    titleEn: 'Project-Based Learning',
    titleEs: 'Aprendizaje Basado en Proyectos',
    descZh: '选择角色，AI 协作完成里程碑交付物',
    descEn: 'Choose a role and collaborate with AI agents to complete milestone deliverables',
    descEs: 'Elige un rol y colabora con agentes IA para completar hitos y productos entregables',
    color: 'var(--color-warning)',
  },
];

type Locale = 'zh-CN' | 'en-US' | 'es-ES';

// Themed icon SVG — stroke style changes per theme
function ThemedIcon({
  path,
  color,
  theme,
}: {
  path: string;
  color: string;
  theme: string;
}) {
  // Classic uses slightly thicker, softer strokes; Dark uses thin neon-ish lines
  const strokeWidth = theme === 'high-contrast' ? 2.2 : theme === 'classic' ? 1.6 : theme === 'dark' ? 1.6 : 1.8;
  const fill = theme === 'vivid' ? color : 'none';
  const fillOpacity = theme === 'vivid' ? '0.12' : 'none';

  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill={fill}
      fillOpacity={fillOpacity}
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {path.split('|').map((segment, i) => (
        <motion.path
          key={i}
          d={segment}
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.5, delay: i * 0.08, ease: 'easeOut' }}
        />
      ))}
    </svg>
  );
}

function getTitle(scene: SceneType, locale: Locale) {
  if (locale === 'zh-CN') return scene.titleZh;
  if (locale === 'es-ES') return scene.titleEs;
  return scene.titleEn;
}

function getDesc(scene: SceneType, locale: Locale) {
  if (locale === 'zh-CN') return scene.descZh;
  if (locale === 'es-ES') return scene.descEs;
  return scene.descEn;
}

interface SceneShowcaseProps {
  locale: Locale;
  variant?: 'grid' | 'pills';
}

const LABEL_TEXT: Record<Locale, string> = {
  'zh-CN': '支持的课堂场景',
  'en-US': 'Supported Classroom Scenes',
  'es-ES': 'Escenas de Aula Soportadas',
};

export function SceneShowcase({ locale, variant = 'grid' }: SceneShowcaseProps) {
  const themeId = useThemeStore((s) => s.themeId);
  const [hovered, setHovered] = useState<string | null>(null);
  const currentTheme = themeId;

  if (variant === 'pills') {
    return (
      <div className="scene-showcase-pills">
        <div className="scene-showcase-pills__header">
          <span className="eyebrow">{LABEL_TEXT[locale]}</span>
        </div>
        <div className="scene-showcase-pills__list">
          {SCENE_TYPES.map((scene) => (
            <motion.button
              key={scene.id}
              className="scene-pill-btn"
              onMouseEnter={() => setHovered(scene.id)}
              onMouseLeave={() => setHovered(null)}
              style={{ '--scene-color': scene.color } as React.CSSProperties}
              whileHover={{ scale: 1.03, y: -1 }}
              whileTap={{ scale: 0.98 }}
            >
              <ThemedIcon path={scene.icon} color={scene.color} theme={currentTheme} />
              <span>{getTitle(scene, locale)}</span>
              <AnimatePresence>
                {hovered === scene.id && (
                  <motion.div
                    className="scene-pill-btn__tooltip"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    transition={{ duration: 0.15 }}
                  >
                    {getDesc(scene, locale)}
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.button>
          ))}
        </div>

        <style>{`
          .scene-showcase-pills__header { margin-bottom: 8px; }
          .scene-showcase-pills__list {
            display: flex;
            flex-wrap: wrap;
            gap: 8px;
          }
          .scene-pill-btn {
            position: relative;
            display: inline-flex;
            align-items: center;
            gap: 7px;
            padding: 8px 14px;
            border-radius: var(--radius-full);
            border: 1.5px solid var(--line);
            background: var(--color-surface);
            color: var(--color-text-secondary);
            font-size: 13px;
            font-weight: 500;
            cursor: pointer;
            font-family: var(--font-ui);
            transition: border-color var(--motion-base) ease,
                        color var(--motion-base) ease,
                        box-shadow var(--motion-base) ease;
          }
          .scene-pill-btn:hover {
            border-color: var(--scene-color, var(--brand));
            color: var(--scene-color, var(--brand));
            box-shadow: 0 2px 8px rgba(0,0,0,0.08);
          }
          .scene-pill-btn svg { flex-shrink: 0; }
          .scene-pill-btn__tooltip {
            position: absolute;
            bottom: calc(100% + 8px);
            left: 50%;
            transform: translateX(-50%);
            white-space: nowrap;
            padding: 6px 10px;
            border-radius: var(--radius-sm);
            background: var(--color-text);
            color: var(--color-text-inverse);
            font-size: 11px;
            font-weight: 400;
            max-width: 220px;
            white-space: normal;
            text-align: center;
            z-index: 20;
            pointer-events: none;
            font-family: var(--font-ui);
          }
          .scene-pill-btn__tooltip::after {
            content: '';
            position: absolute;
            top: 100%;
            left: 50%;
            transform: translateX(-50%);
            border: 4px solid transparent;
            border-top-color: var(--color-text);
          }
        `}</style>
      </div>
    );
  }

  // Grid variant — full scene cards with themed icons
  return (
    <div className="scene-showcase-grid">
      <div className="scene-showcase-grid__header">
        <span className="eyebrow">{LABEL_TEXT[locale]}</span>
      </div>
      <div className="scene-showcase-grid__cards">
        {SCENE_TYPES.map((scene, i) => (
          <motion.div
            key={scene.id}
            className="scene-card"
            style={{ '--scene-color': scene.color } as React.CSSProperties}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.07, duration: 0.35 }}
            whileHover={{ y: -4 }}
          >
            <div className="scene-card__icon">
              <ThemedIcon path={scene.icon} color={scene.color} theme={currentTheme} />
            </div>
            <div className="scene-card__body">
              <strong>{getTitle(scene, locale)}</strong>
              <p>{getDesc(scene, locale)}</p>
            </div>
            <div className="scene-card__accent" />
          </motion.div>
        ))}
      </div>

      <style>{`
        .scene-showcase-grid__header { margin-bottom: 10px; }
        .scene-showcase-grid__cards {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
          gap: 12px;
        }
        .scene-card {
          position: relative;
          padding: 16px;
          border-radius: var(--radius-lg);
          border: 1px solid var(--line);
          background: var(--color-surface);
          box-shadow: var(--shadow-card);
          overflow: hidden;
          cursor: default;
          transition: border-color var(--motion-base) ease,
                      box-shadow var(--motion-base) ease,
                      transform var(--motion-base) ease;
        }
        .scene-card:hover {
          border-color: var(--scene-color, var(--brand));
        }
        .scene-card__accent {
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          height: 3px;
          background: var(--scene-color, var(--brand));
          opacity: 0;
          transition: opacity var(--motion-base) ease;
        }
        .scene-card:hover .scene-card__accent { opacity: 1; }
        .scene-card__icon {
          width: 40px;
          height: 40px;
          border-radius: var(--radius-md);
          position: relative;
          overflow: hidden;
          display: grid;
          place-items: center;
          margin-bottom: 10px;
          color: var(--scene-color, var(--brand));
          transition: color var(--motion-base) ease;
        }
        .scene-card__icon::before {
          content: '';
          position: absolute;
          inset: 0;
          border-radius: inherit;
          background: var(--scene-color, var(--brand));
          opacity: 0.14;
          transition: opacity var(--motion-base) ease;
        }
        .scene-card__icon svg {
          position: relative;
          z-index: 1;
        }
        .scene-card:hover .scene-card__icon::before { opacity: 0.24; }
        .scene-card__body {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .scene-card__body strong {
          font-size: 14px;
          font-weight: 600;
          color: var(--color-text);
          font-family: var(--font-ui);
        }
        .scene-card__body p {
          margin: 0;
          font-size: 11.5px;
          color: var(--color-text-secondary);
          line-height: 1.4;
          font-family: var(--font-ui);
        }
      `}</style>
    </div>
  );
}
