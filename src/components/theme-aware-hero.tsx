'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import { motion, AnimatePresence } from 'motion/react';

interface HeroImage {
  id: string;
  src: string;
  altZh: string;
  altEn: string;
  altEs: string;
  captionZh: string;
  captionEn: string;
  captionEs: string;
  tag?: string;
  tagColor?: string;
}

const HERO_IMAGES: HeroImage[] = [
  {
    id: 'hero-1',
    src: '/images/home-slides/ai-classroom.jpg',
    altZh: 'AI 课堂场景',
    altEn: 'AI Classroom Scene',
    altEs: 'Escena de Aula con IA',
    captionZh: '多智能体实时互动',
    captionEn: 'Multi-Agent Real-Time Interaction',
    captionEs: 'Interaccion Multiagente en Tiempo Real',
    tag: 'Live',
    tagColor: 'var(--color-success)',
  },
  {
    id: 'hero-2',
    src: '/images/home-slides/agent-collaboration.jpg',
    altZh: '智能体协作',
    altEn: 'Agent Collaboration',
    altEs: 'Colaboracion de Agentes',
    captionZh: 'AI 教师 · 助教 · 同学',
    captionEn: 'AI Teacher · Assistant · Peers',
    captionEs: 'Docente IA · Asistente · Companeros',
    tag: 'Collaborative',
    tagColor: 'var(--color-primary)',
  },
  {
    id: 'hero-3',
    src: '/images/home-slides/interactive-classroom.jpg',
    altZh: '互动课堂',
    altEn: 'Interactive Learning',
    altEs: 'Aprendizaje Interactivo',
    captionZh: '问答 · 讨论 · 测验',
    captionEn: 'Q&A · Discussion · Quiz',
    captionEs: 'Preguntas · Discusion · Evaluacion',
    tag: 'Interactive',
    tagColor: 'var(--color-secondary)',
  },
  {
    id: 'hero-4',
    src: '/images/home-slides/video-lab.jpg',
    altZh: '视频实验室',
    altEn: 'Video Lab Workflow',
    altEs: 'Flujo de Laboratorio de Video',
    captionZh: '本地渲染流水线',
    captionEn: 'Local Render Pipeline',
    captionEs: 'Pipeline de Renderizado Local',
    tag: 'Video',
    tagColor: 'var(--color-accent)',
  },
  {
    id: 'hero-5',
    src: '/images/home-slides/learning-analytics.jpg',
    altZh: '学习分析',
    altEn: 'Learning Analytics',
    altEs: 'Analitica de Aprendizaje',
    captionZh: '课堂信号 · 薄弱点追踪',
    captionEn: 'Classroom Signals · Weak Point Tracking',
    captionEs: 'Senales del Aula · Rastreo de Puntos Debes',
    tag: 'Analytics',
    tagColor: 'var(--color-warning)',
  },
];

type Locale = 'zh-CN' | 'en-US' | 'es-ES';

function getAlt(img: HeroImage, locale: Locale) {
  if (locale === 'zh-CN') return img.altZh;
  if (locale === 'es-ES') return img.altEs;
  return img.altEn;
}

function getCaption(img: HeroImage, locale: Locale) {
  if (locale === 'zh-CN') return img.captionZh;
  if (locale === 'es-ES') return img.captionEs;
  return img.captionEn;
}

interface ThemeAwareHeroProps {
  locale: Locale;
}

export function ThemeAwareHero({ locale }: ThemeAwareHeroProps) {
  const [active, setActive] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActive((a) => (a + 1) % HERO_IMAGES.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, []);

  const activeImg = HERO_IMAGES[active];

  return (
    <div className="theme-hero-gallery">
      {/* Main image display */}
      <div className="theme-hero-gallery__main">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeImg.id}
            className="theme-hero-gallery__frame"
            initial={{ opacity: 0, scale: 1.04 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.5, ease: 'easeInOut' }}
          >
            <Image
              src={activeImg.src}
              alt={getAlt(activeImg, locale)}
              fill
              className="theme-hero-gallery__image"
              priority={active === 0}
              sizes="(max-width: 768px) 100vw, 50vw"
            />
            {/* Gradient overlay */}
            <div className="theme-hero-gallery__overlay" />
            {/* Tag badge */}
            {activeImg.tag && (
              <div
                className="theme-hero-gallery__tag"
                style={{ backgroundColor: activeImg.tagColor }}
              >
                {activeImg.tag}
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Caption bar */}
        <div className="theme-hero-gallery__caption">
          <AnimatePresence mode="wait">
            <motion.p
              key={`cap-${activeImg.id}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.3 }}
            >
              {getCaption(activeImg, locale)}
            </motion.p>
          </AnimatePresence>
        </div>
      </div>

      {/* Thumbnail strip */}
      <div className="theme-hero-gallery__strip">
        {HERO_IMAGES.map((img, i) => (
          <button
            key={img.id}
            className={`theme-hero-gallery__thumb ${i === active ? 'theme-hero-gallery__thumb--active' : ''}`}
            onClick={() => setActive(i)}
            aria-label={getAlt(img, locale)}
          >
            <Image
              src={img.src}
              alt={getAlt(img, locale)}
              fill
              className="theme-hero-gallery__thumb-img"
              sizes="80px"
            />
            {i === active && (
              <motion.div
                className="theme-hero-gallery__thumb-indicator"
                layoutId="activeThumb"
                transition={{ type: 'spring', stiffness: 400, damping: 30 }}
              />
            )}
          </button>
        ))}
      </div>

      {/* Dot indicators */}
      <div className="theme-hero-gallery__dots">
        {HERO_IMAGES.map((_, i) => (
          <button
            key={i}
            className={`theme-hero-gallery__dot ${i === active ? 'theme-hero-gallery__dot--active' : ''}`}
            onClick={() => setActive(i)}
            aria-label={`Image ${i + 1}`}
          />
        ))}
      </div>

      <style>{`
        .theme-hero-gallery {
          position: relative;
          display: flex;
          flex-direction: column;
          gap: 10px;
          border-radius: var(--radius-xl);
          overflow: hidden;
          border: 1px solid var(--line);
          background: var(--color-surface);
          box-shadow: var(--shadow-card);
        }

        .theme-hero-gallery__main {
          position: relative;
          aspect-ratio: 16 / 9;
          border-radius: var(--radius-lg);
          overflow: hidden;
        }

        .theme-hero-gallery__frame {
          position: relative;
          width: 100%;
          height: 100%;
        }

        .theme-hero-gallery__image {
          object-fit: cover;
          transition: transform 0.6s ease;
        }

        .theme-hero-gallery:hover .theme-hero-gallery__image {
          transform: scale(1.02);
        }

        .theme-hero-gallery__overlay {
          position: absolute;
          inset: 0;
          background: linear-gradient(
            to top,
            rgba(0, 0, 0, 0.4) 0%,
            transparent 50%
          );
          pointer-events: none;
        }

        .theme-hero-gallery__tag {
          position: absolute;
          top: 12px;
          left: 12px;
          padding: 4px 10px;
          border-radius: 999px;
          font-size: 10px;
          font-weight: 600;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: #fff;
        }

        .theme-hero-gallery__caption {
          position: absolute;
          bottom: 0;
          left: 0;
          right: 0;
          padding: 12px 14px;
        }

        .theme-hero-gallery__caption p {
          margin: 0;
          font-size: 13px;
          font-weight: 500;
          color: rgba(255, 255, 255, 0.92);
          text-shadow: 0 1px 4px rgba(0,0,0,0.4);
        }

        .theme-hero-gallery__strip {
          display: flex;
          gap: 8px;
          padding: 0 2px;
          overflow-x: auto;
          scrollbar-width: none;
        }

        .theme-hero-gallery__strip::-webkit-scrollbar {
          display: none;
        }

        .theme-hero-gallery__thumb {
          position: relative;
          flex-shrink: 0;
          width: 72px;
          height: 48px;
          border-radius: var(--radius-sm);
          overflow: hidden;
          border: 2px solid transparent;
          cursor: pointer;
          transition: border-color var(--motion-base) ease,
                      transform var(--motion-fast) ease;
        }

        .theme-hero-gallery__thumb:hover {
          transform: translateY(-2px);
        }

        .theme-hero-gallery__thumb--active {
          border-color: var(--brand);
        }

        .theme-hero-gallery__thumb-img {
          object-fit: cover;
        }

        .theme-hero-gallery__thumb-indicator {
          position: absolute;
          inset: 0;
          border: 2px solid var(--brand);
          border-radius: var(--radius-sm);
          pointer-events: none;
        }

        .theme-hero-gallery__dots {
          display: flex;
          gap: 6px;
          justify-content: center;
          padding: 4px 0;
        }

        .theme-hero-gallery__dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          border: none;
          background: var(--line-strong);
          cursor: pointer;
          transition: background var(--motion-base) ease,
                      width var(--motion-base) ease,
                      border-radius var(--motion-base) ease;
        }

        .theme-hero-gallery__dot--active {
          background: var(--brand);
          width: 18px;
          border-radius: 99px;
        }

        /* Dark theme adjustments */
        [data-theme="dark"] .theme-hero-gallery {
          border-color: rgba(255, 255, 255, 0.08);
        }

        [data-theme="dark"] .theme-hero-gallery__caption p {
          color: rgba(255, 255, 255, 0.85);
        }
      `}</style>
    </div>
  );
}
