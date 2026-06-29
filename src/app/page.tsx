'use client';

import Link from 'next/link';
import { Bot, Clapperboard, Layers, ArrowRight } from 'lucide-react';
import { SubscribeFooter } from '@/components/subscribe-footer';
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
  // New section copy (visual-only, mirrors existing tone)
  statsEyebrow: string;
  statsLede: string;
  featuresEyebrow: string;
  featuresTitle: string;
  featuresLede: string;
  split1Eyebrow: string;
  split1Title: string;
  split1Text: string;
  split1Bullet1: string;
  split1Bullet2: string;
  split1Bullet3: string;
  split2Eyebrow: string;
  split2Title: string;
  split2Text: string;
  split2Bullet1: string;
  split2Bullet2: string;
  split2Bullet3: string;
  newsEyebrow: string;
  newsTitle: string;
  newsLede: string;
  newsTag1: string;
  newsDate1: string;
  newsTitle1: string;
  newsText1: string;
  newsTag2: string;
  newsDate2: string;
  newsTitle2: string;
  newsText2: string;
  newsTag3: string;
  newsDate3: string;
  newsTitle3: string;
  newsText3: string;
  ctaEyebrow: string;
  ctaTitle: string;
  ctaText: string;
  ctaPrimary: string;
  ctaSecondary: string;
  stat1Value: string;
  stat1Label: string;
  stat2Value: string;
  stat2Label: string;
  stat3Value: string;
  stat3Label: string;
  stat4Value: string;
  stat4Label: string;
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
    statsEyebrow: '平台数据',
    statsLede: '从课堂生成到沉浸演练，一套系统覆盖完整学习闭环。',
    featuresEyebrow: '核心能力',
    featuresTitle: '为深度学习而生的多智能体系统',
    featuresLede: '三个支柱，构建可信赖、可扩展的 AI 原生课堂。',
    split1Eyebrow: '沉浸式课堂',
    split1Title: '多智能体协同，让课堂真正“活”起来',
    split1Text: 'AI 教师主讲、助教补充、学生角色提问与回应，多角色在同一场景中实时互动，还原真实课堂的节奏与思辨。',
    split1Bullet1: '可配置角色与回合数',
    split1Bullet2: '场景化任务与即时反馈',
    split1Bullet3: '支持 PBL 与测验双模式',
    split2Eyebrow: '一键生成',
    split2Title: '从一句话到完整课堂，只需描述你的需求',
    split2Text: '输入主题与目标，AI 自动生成课程结构、讲义、PPT 与互动环节，并支持多模态输出，覆盖视频与语音场景。',
    split2Bullet1: '自动生成课程结构与讲义',
    split2Bullet2: '一键产出 PPT 与互动内容',
    split2Bullet3: '多模态：语音、视频搜索与生成',
    newsEyebrow: '动态与资讯',
    newsTitle: '平台最新进展',
    newsLede: '了解 MyMAIC 在多智能体教学上的持续迭代。',
    newsTag1: '产品',
    newsDate1: '本月',
    newsTitle1: '多智能体课堂上线',
    newsText1: 'AI 教师、助教与学生角色同台互动，还原真实课堂节奏。',
    newsTag2: '能力',
    newsDate2: '本月',
    newsTitle2: 'AI 视频生成与搜索',
    newsText2: '从主题到视频成片，结合视频检索扩展学习素材边界。',
    newsTag3: '实践',
    newsDate3: '本月',
    newsTitle3: 'PBL 与测验双模式',
    newsText3: '以问题驱动学习，用测验巩固理解，两种模式自由切换。',
    ctaEyebrow: '立即开始',
    ctaTitle: '开启你的第一堂 AI 课堂',
    ctaText: '描述你的学习目标，让多智能体系统为你生成专属课堂。',
    ctaPrimary: '开始练习',
    ctaSecondary: '探索课堂',
    stat1Value: '3',
    stat1Label: 'AI 智能体角色',
    stat2Value: '1-Click',
    stat2Label: '课堂生成',
    stat3Value: '多模态',
    stat3Label: '语音 / 视频 / 文本',
    stat4Value: 'PBL + 测验',
    stat4Label: '双学习模式',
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
    statsEyebrow: 'Platform Metrics',
    statsLede: 'From classroom generation to immersive practice, one system covers the full learning loop.',
    featuresEyebrow: 'Core Capabilities',
    featuresTitle: 'A multi-agent system built for deep learning',
    featuresLede: 'Three pillars that make AI-native classrooms trustworthy and scalable.',
    split1Eyebrow: 'Immersive Classroom',
    split1Title: 'Multiple agents in concert — bring the classroom to life',
    split1Text: 'An AI teacher leads, an assistant supplements, and student roles ask and respond. Multiple roles interact in real time within one scene, recreating the rhythm and reasoning of a real classroom.',
    split1Bullet1: 'Configurable roles and rounds',
    split1Bullet2: 'Scenario-driven tasks with instant feedback',
    split1Bullet3: 'Supports PBL and quiz modes',
    split2Eyebrow: 'One-Click Generation',
    split2Title: 'From a single sentence to a full classroom',
    split2Text: 'Enter a topic and a goal. AI generates the course structure, lecture notes, slides, and interactive segments, with multimodal output spanning video and voice scenarios.',
    split2Bullet1: 'Auto-generated course structure and notes',
    split2Bullet2: 'One-click slides and interactive content',
    split2Bullet3: 'Multimodal: voice, video search and generation',
    newsEyebrow: 'News & Updates',
    newsTitle: 'Latest from the platform',
    newsLede: 'See how MyMAIC keeps iterating on multi-agent teaching.',
    newsTag1: 'Product',
    newsDate1: 'This month',
    newsTitle1: 'Multi-agent classrooms launched',
    newsText1: 'AI teacher, assistant, and student roles share the stage, recreating real classroom rhythm.',
    newsTag2: 'Capability',
    newsDate2: 'This month',
    newsTitle2: 'AI video generation & search',
    newsText2: 'From topic to finished video, with video retrieval to extend learning materials.',
    newsTag3: 'Practice',
    newsDate3: 'This month',
    newsTitle3: 'PBL and quiz dual modes',
    newsText3: 'Drive learning with problems, consolidate with quizzes — switch freely between modes.',
    ctaEyebrow: 'Get started',
    ctaTitle: 'Start your first AI classroom',
    ctaText: 'Describe your learning goal and let the multi-agent system build a classroom for you.',
    ctaPrimary: 'Start Practicing',
    ctaSecondary: 'Explore Classes',
    stat1Value: '3',
    stat1Label: 'AI agent roles',
    stat2Value: '1-Click',
    stat2Label: 'Classroom generation',
    stat3Value: 'Multimodal',
    stat3Label: 'Voice / Video / Text',
    stat4Value: 'PBL + Quiz',
    stat4Label: 'Dual learning modes',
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
    statsEyebrow: 'Metricas de la plataforma',
    statsLede: 'Desde la generacion del aula hasta la practica inmersiva, un sistema cubre el ciclo completo.',
    featuresEyebrow: 'Capacidades clave',
    featuresTitle: 'Un sistema multiagente disenado para el aprendizaje profundo',
    featuresLede: 'Tres pilares que hacen las aulas IA confiables y escalables.',
    split1Eyebrow: 'Aula inmersiva',
    split1Title: 'Multiples agentes en concierto — da vida al aula',
    split1Text: 'Un docente IA dirige, un asistente complementa y los roles estudiantiles preguntan y responden. Varios roles interactuan en tiempo real en una misma escena, recreando el ritmo y el razonamiento de un aula real.',
    split1Bullet1: 'Roles y rondas configurables',
    split1Bullet2: 'Tareas por escenario con retroalimentacion inmediata',
    split1Bullet3: 'Soporta modos PBL y cuestionario',
    split2Eyebrow: 'Generacion en un click',
    split2Title: 'De una frase a un aula completa',
    split2Text: 'Ingresa un tema y un objetivo. La IA genera la estructura del curso, notas, diapositivas y segmentos interactivos, con salida multimodal en escenarios de video y voz.',
    split2Bullet1: 'Estructura y notas generadas automaticamente',
    split2Bullet2: 'Diapositivas y contenido interactivo en un click',
    split2Bullet3: 'Multimodal: voz, busqueda y generacion de video',
    newsEyebrow: 'Noticias y novedades',
    newsTitle: 'Lo mas reciente de la plataforma',
    newsLede: 'Mira como MyMAIC sigue iterando en ensenanza multiagente.',
    newsTag1: 'Producto',
    newsDate1: 'Este mes',
    newsTitle1: 'Aulas multiagente lanzadas',
    newsText1: 'Docente IA, asistente y roles estudiantiles comparten el escenario, recreando el ritmo real del aula.',
    newsTag2: 'Capacidad',
    newsDate2: 'Este mes',
    newsTitle2: 'Generacion y busqueda de video con IA',
    newsText2: 'De tema a video terminado, con recuperacion de video para ampliar materiales.',
    newsTag3: 'Practica',
    newsDate3: 'Este mes',
    newsTitle3: 'Modos duales PBL y cuestionario',
    newsText3: 'Impulsa el aprendizaje con problemas, consolida con cuestionarios — cambia libremente.',
    ctaEyebrow: 'Comienza ya',
    ctaTitle: 'Inicia tu primera aula con IA',
    ctaText: 'Describe tu objetivo de aprendizaje y deja que el sistema multiagente construya un aula para ti.',
    ctaPrimary: 'Empezar a Practicar',
    ctaSecondary: 'Explorar Clases',
    stat1Value: '3',
    stat1Label: 'Roles de agentes IA',
    stat2Value: '1-Click',
    stat2Label: 'Generacion de aula',
    stat3Value: 'Multimodal',
    stat3Label: 'Voz / Video / Texto',
    stat4Value: 'PBL + Cuestionario',
    stat4Label: 'Modos duales',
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
        <SubscribeFooter locale={uiLanguage} />
      </>
    );
  }

  return (
    <>
      <PlatformNav locale={uiLanguage} onLanguageChange={setLanguage} />
      <main className="home-landing">
        {/* HERO — strong full-bleed image with overlay, large title + dual CTA */}
        <section className="home-hero" aria-label={copy.statsTitle}>
          <img
            className="home-hero__bg"
            src="/images/campus/chicago-usa-april-scenic-view-university-campus-featuring-gothic-architecture-pathways-trees-line-grassy-area-385212043.webp"
            alt="University campus with gothic architecture, pathways and trees"
            fetchPriority="high"
          />
          <div className="home-hero__scrim" aria-hidden="true" />
          <div className="home-hero__inner">
            <span className="home-hero__badge">{copy.statsTitle}</span>
            <h1 className="home-hero__title">{copy.heroTitle}</h1>
            <p className="home-hero__subtitle">{copy.heroSubtitle}</p>
            <div className="home-hero__actions">
              <Link href="/practice" className="home-hero__cta home-hero__cta--primary">
                {copy.ctaPrimary}
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <Link href="/explore" className="home-hero__cta home-hero__cta--secondary">
                {copy.ctaSecondary}
              </Link>
            </div>
          </div>
        </section>

        {/* STATS BAND — data metrics, navy + gold accent */}
        <section className="home-stats" aria-label={copy.statsEyebrow}>
          <div className="home-stats__inner">
            <div className="home-stat">
              <span className="home-stat__value">{copy.stat1Value}</span>
              <span className="home-stat__label">{copy.stat1Label}</span>
            </div>
            <div className="home-stat">
              <span className="home-stat__value">{copy.stat2Value}</span>
              <span className="home-stat__label">{copy.stat2Label}</span>
            </div>
            <div className="home-stat">
              <span className="home-stat__value">{copy.stat3Value}</span>
              <span className="home-stat__label">{copy.stat3Label}</span>
            </div>
            <div className="home-stat">
              <span className="home-stat__value">{copy.stat4Value}</span>
              <span className="home-stat__label">{copy.stat4Label}</span>
            </div>
          </div>
        </section>

        {/* FEATURE CARDS — three pillars */}
        <section className="home-section home-section--warm" aria-label={copy.featuresTitle}>
          <div className="home-section__inner">
            <div className="home-section__head">
              <span className="home-section__eyebrow">{copy.featuresEyebrow}</span>
              <h2 className="home-section__title">{copy.featuresTitle}</h2>
              <p className="home-section__lede">{copy.featuresLede}</p>
            </div>
            <div className="home-features">
              <article className="home-feature">
                <div className="home-feature__icon" aria-hidden="true"><Bot /></div>
                <span className="home-feature__num">01</span>
                <h3 className="home-feature__title">{copy.feature1Title}</h3>
                <p className="home-feature__desc">{copy.feature1Desc}</p>
              </article>
              <article className="home-feature">
                <div className="home-feature__icon" aria-hidden="true"><Layers /></div>
                <span className="home-feature__num">02</span>
                <h3 className="home-feature__title">{copy.feature2Title}</h3>
                <p className="home-feature__desc">{copy.feature2Desc}</p>
              </article>
              <article className="home-feature">
                <div className="home-feature__icon" aria-hidden="true"><Clapperboard /></div>
                <span className="home-feature__num">03</span>
                <h3 className="home-feature__title">{copy.feature3Title}</h3>
                <p className="home-feature__desc">{copy.feature3Desc}</p>
              </article>
            </div>
          </div>
        </section>

        {/* IMAGE + TEXT — alternating, campus imagery */}
        <section className="home-section" aria-label={copy.split1Title}>
          <div className="home-section__inner">
            <div className="home-split">
              <div className="home-split__media">
                <img
                  src="/images/campus/20161004_campus_3773.jpg"
                  alt="University campus walkway with students"
                  loading="lazy"
                />
              </div>
              <div className="home-split__body">
                <span className="home-split__eyebrow">{copy.split1Eyebrow}</span>
                <h2 className="home-split__title">{copy.split1Title}</h2>
                <p className="home-split__text">{copy.split1Text}</p>
                <ul className="home-split__list">
                  <li>{copy.split1Bullet1}</li>
                  <li>{copy.split1Bullet2}</li>
                  <li>{copy.split1Bullet3}</li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        <section className="home-section home-section--stone" aria-label={copy.split2Title}>
          <div className="home-section__inner">
            <div className="home-split home-split--reverse">
              <div className="home-split__media">
                <img
                  src="/images/campus/Mansueto Reading Room.jpg"
                  alt="University library reading room"
                  loading="lazy"
                />
              </div>
              <div className="home-split__body">
                <span className="home-split__eyebrow">{copy.split2Eyebrow}</span>
                <h2 className="home-split__title">{copy.split2Title}</h2>
                <p className="home-split__text">{copy.split2Text}</p>
                <ul className="home-split__list">
                  <li>{copy.split2Bullet1}</li>
                  <li>{copy.split2Bullet2}</li>
                  <li>{copy.split2Bullet3}</li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* NEWS / UPDATES — three cards */}
        <section className="home-section home-section--warm" aria-label={copy.newsTitle}>
          <div className="home-section__inner">
            <div className="home-section__head">
              <span className="home-section__eyebrow">{copy.newsEyebrow}</span>
              <h2 className="home-section__title">{copy.newsTitle}</h2>
              <p className="home-section__lede">{copy.newsLede}</p>
            </div>
            <div className="home-news">
              <Link href="/explore" className="home-news-card">
                <div className="home-news-card__media">
                  <img
                    src="/images/campus/images.jpg"
                    alt="Campus scene representing product updates"
                    loading="lazy"
                  />
                  <span className="home-news-card__tag">{copy.newsTag1}</span>
                </div>
                <div className="home-news-card__body">
                  <span className="home-news-card__date">{copy.newsDate1}</span>
                  <h3 className="home-news-card__title">{copy.newsTitle1}</h3>
                  <p className="home-news-card__text">{copy.newsText1}</p>
                  <span className="home-news-card__more">{copy.ctaSecondary} →</span>
                </div>
              </Link>
              <Link href="/explore" className="home-news-card">
                <div className="home-news-card__media">
                  <img
                    src="/images/campus/20161004_campus_3773.jpg"
                    alt="Campus scene representing new capabilities"
                    loading="lazy"
                  />
                  <span className="home-news-card__tag">{copy.newsTag2}</span>
                </div>
                <div className="home-news-card__body">
                  <span className="home-news-card__date">{copy.newsDate2}</span>
                  <h3 className="home-news-card__title">{copy.newsTitle2}</h3>
                  <p className="home-news-card__text">{copy.newsText2}</p>
                  <span className="home-news-card__more">{copy.ctaSecondary} →</span>
                </div>
              </Link>
              <Link href="/explore" className="home-news-card">
                <div className="home-news-card__media">
                  <img
                    src="/images/campus/Mansueto Reading Room.jpg"
                    alt="Reading room representing practice modes"
                    loading="lazy"
                  />
                  <span className="home-news-card__tag">{copy.newsTag3}</span>
                </div>
                <div className="home-news-card__body">
                  <span className="home-news-card__date">{copy.newsDate3}</span>
                  <h3 className="home-news-card__title">{copy.newsTitle3}</h3>
                  <p className="home-news-card__text">{copy.newsText3}</p>
                  <span className="home-news-card__more">{copy.ctaSecondary} →</span>
                </div>
              </Link>
            </div>
          </div>
        </section>

        {/* CTA BANNER — unified subscribe footer below */}
      </main>
      <SubscribeFooter locale={uiLanguage} />
    </>
  );
}
