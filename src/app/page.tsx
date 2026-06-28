'use client';

import Link from 'next/link';
import { Bot, Clapperboard, Layers } from 'lucide-react';
import { PlatformFooter } from '@/components/platform-footer';
import { PlatformNav } from '@/components/platform-nav';
import { useUiPreferences, type UiLanguage } from '@/lib/hooks/use-ui-preferences';

const HOME_COPY: Record<UiLanguage, {
  heroTitle: string;
  heroSubtitle: string;
  ctaPrimary: string;
  ctaSecondary: string;
  feature1Title: string;
  feature1Desc: string;
  feature2Title: string;
  feature2Desc: string;
  feature3Title: string;
  feature3Desc: string;
  statsTitle: string;
}> = {
  'zh-CN': {
    heroTitle: '用 AI 重新定义学习体验',
    heroSubtitle: '多智能体课堂系统，为你打造沉浸式、个性化的学习旅程。AI 教师、智能助手与学习伙伴，让每一堂课都充满深度。',
    ctaPrimary: '开始练习',
    ctaSecondary: '探索课堂',
    feature1Title: '多智能体协作',
    feature1Desc: 'AI 教师、助教与学生角色协同推进，打造沉浸式课堂体验。',
    feature2Title: '一键生成课堂',
    feature2Desc: '描述你的需求，AI 自动生成课程结构、PPT 与互动内容。',
    feature3Title: '多模态输出',
    feature3Desc: '支持语音、视频搜索与 AI 视频生成，全方位覆盖学习场景。',
    statsTitle: 'AI 原生互动教学平台',
  },
  'en-US': {
    heroTitle: 'Redefine Learning with AI',
    heroSubtitle: 'A multi-agent classroom system that creates immersive, personalized learning journeys. AI teachers, assistants, and learning partners make every lesson deeper.',
    ctaPrimary: 'Start Practicing',
    ctaSecondary: 'Explore Classes',
    feature1Title: 'Multi-Agent Collaboration',
    feature1Desc: 'AI teachers, assistants, and student roles work together for immersive classroom experiences.',
    feature2Title: 'One-Click Classroom',
    feature2Desc: 'Describe your needs and AI auto-generates course structure, slides, and interactive content.',
    feature3Title: 'Multimodal Output',
    feature3Desc: 'Voice, video search, and AI video generation cover every learning scenario.',
    statsTitle: 'AI-Native Interactive Learning Platform',
  },
  'es-ES': {
    heroTitle: 'Redefine el Aprendizaje con IA',
    heroSubtitle: 'Un sistema de aula multiagente que crea experiencias de aprendizaje inmersivas y personalizadas. Docentes IA, asistentes y companeros hacen cada clase mas profunda.',
    ctaPrimary: 'Empezar a Practicar',
    ctaSecondary: 'Explorar Clases',
    feature1Title: 'Colaboracion Multiagente',
    feature1Desc: 'Docentes IA, asistentes y roles estudiantiles colaboran para experiencias inmersivas.',
    feature2Title: 'Aula en un Click',
    feature2Desc: 'Describe tus necesidades y la IA genera estructura, diapositivas y contenido interactivo.',
    feature3Title: 'Salida Multimodal',
    feature3Desc: 'Voz, busqueda de video y generacion de video con IA cubren todos los escenarios.',
    statsTitle: 'Plataforma de Aprendizaje Interactiva con IA',
  },
};

export default function HomePage() {
  const { isReady, language: uiLanguage, setLanguage } = useUiPreferences();
  const copy = HOME_COPY[uiLanguage] ?? HOME_COPY['zh-CN'];

  if (!isReady) {
    return (
      <>
        <PlatformNav locale={uiLanguage} onLanguageChange={setLanguage} />
        <main className="home-landing" />
        <PlatformFooter locale={uiLanguage} />
      </>
    );
  }

  return (
    <>
      <PlatformNav locale={uiLanguage} onLanguageChange={setLanguage} />
      <main className="home-landing">
        <style jsx>{`
          .home-landing {
            min-height: calc(100vh - 142px);
            display: flex;
            flex-direction: column;
            gap: 18px;
          }

          .home-hero {
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            text-align: center;
            padding: 52px 24px 18px;
            max-width: 920px;
            margin: 0 auto;
          }

          .home-hero__badge {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 6px 16px;
            border-radius: 999px;
            background: rgba(201, 162, 39, 0.1);
            border: 1px solid rgba(201, 162, 39, 0.2);
            color: #c9a227;
            font-size: 13px;
            font-weight: 600;
            margin-bottom: 24px;
          }

          .home-hero__title {
            font-size: clamp(2rem, 5vw, 3.2rem);
            font-weight: 800;
            line-height: 1.15;
            color: var(--text);
            margin-bottom: 20px;
            letter-spacing: 0;
          }

          .home-hero__subtitle {
            font-size: clamp(1rem, 2.5vw, 1.2rem);
            color: var(--text-secondary);
            line-height: 1.6;
            margin-bottom: 28px;
            max-width: 720px;
          }

          .home-hero__actions {
            display: flex;
            gap: 16px;
            flex-wrap: wrap;
            justify-content: center;
            margin-bottom: 20px;
          }

          .home-hero__highlights {
            display: flex;
            flex-wrap: wrap;
            justify-content: center;
            gap: 10px;
          }

          .home-hero__highlight {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            min-height: 38px;
            padding: 0 16px;
            border-radius: 999px;
            border: 1px solid var(--line);
            background: color-mix(in srgb, var(--surface) 86%, transparent);
            color: var(--text-secondary);
            font-size: 0.875rem;
            font-weight: 600;
          }

          .home-hero__cta {
            display: inline-flex;
            align-items: center;
            gap: 8px;
            padding: 14px 32px;
            border-radius: 999px;
            font-size: 1rem;
            font-weight: 700;
            text-decoration: none;
            transition: transform 0.2s, box-shadow 0.2s;
            cursor: pointer;
            border: none;
          }

          .home-hero__cta:hover {
            transform: translateY(-2px);
          }

          .home-hero__cta--primary {
            background: linear-gradient(135deg, #c9a227, #e6c84a);
            color: #1a1a1e;
            box-shadow: 0 4px 16px rgba(201, 162, 39, 0.3);
          }

          .home-hero__cta--primary:hover {
            box-shadow: 0 6px 24px rgba(201, 162, 39, 0.4);
          }

          .home-hero__cta--secondary {
            background: rgba(255, 255, 255, 0.06);
            color: var(--text);
            border: 1.5px solid var(--line);
          }

          .home-hero__cta--secondary:hover {
            border-color: var(--line-strong);
            background: rgba(255, 255, 255, 0.1);
          }

          .home-features {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 24px;
            padding: 0 24px 80px;
            max-width: 1080px;
            margin: 0 auto;
            width: 100%;
          }

          .home-feature {
            padding: 28px 24px;
            border-radius: 8px;
            border: 1px solid var(--line);
            background: var(--surface);
            transition: border-color 0.2s, transform 0.2s;
          }

          .home-feature:hover {
            border-color: rgba(201, 162, 39, 0.3);
            transform: translateY(-2px);
          }

          .home-feature__icon {
            width: 44px;
            height: 44px;
            border-radius: 8px;
            background: rgba(201, 162, 39, 0.1);
            color: #c9a227;
            display: grid;
            place-items: center;
            margin-bottom: 16px;
          }

          .home-feature__icon svg {
            width: 22px;
            height: 22px;
            stroke-width: 1.8;
          }

          .home-feature__title {
            font-size: 1rem;
            font-weight: 700;
            color: var(--text);
            margin-bottom: 8px;
          }

          .home-feature__desc {
            font-size: 0.875rem;
            color: var(--text-secondary);
            line-height: 1.5;
          }

          @media (max-width: 768px) {
            .home-features {
              grid-template-columns: 1fr;
              gap: 16px;
            }

            .home-hero {
              padding: 40px 20px 12px;
            }
          }
        `}</style>

        <section className="home-hero">
          <span className="home-hero__badge">{copy.statsTitle}</span>
          <h1 className="home-hero__title">{copy.heroTitle}</h1>
          <p className="home-hero__subtitle">{copy.heroSubtitle}</p>
          <div className="home-hero__actions">
            <Link href="/practice" className="home-hero__cta home-hero__cta--primary">
              {copy.ctaPrimary}
            </Link>
            <Link href="/explore" className="home-hero__cta home-hero__cta--secondary">
              {copy.ctaSecondary}
            </Link>
          </div>
          <div className="home-hero__highlights" aria-label={copy.statsTitle}>
            <span className="home-hero__highlight">{copy.feature1Title}</span>
            <span className="home-hero__highlight">{copy.feature2Title}</span>
            <span className="home-hero__highlight">{copy.feature3Title}</span>
          </div>
        </section>

        <section className="home-features">
          <div className="home-feature">
            <div className="home-feature__icon" aria-hidden="true"><Bot /></div>
            <h3 className="home-feature__title">{copy.feature1Title}</h3>
            <p className="home-feature__desc">{copy.feature1Desc}</p>
          </div>
          <div className="home-feature">
            <div className="home-feature__icon" aria-hidden="true"><Layers /></div>
            <h3 className="home-feature__title">{copy.feature2Title}</h3>
            <p className="home-feature__desc">{copy.feature2Desc}</p>
          </div>
          <div className="home-feature">
            <div className="home-feature__icon" aria-hidden="true"><Clapperboard /></div>
            <h3 className="home-feature__title">{copy.feature3Title}</h3>
            <p className="home-feature__desc">{copy.feature3Desc}</p>
          </div>
        </section>
      </main>
      <PlatformFooter locale={uiLanguage} />
    </>
  );
}
