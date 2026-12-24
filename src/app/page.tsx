'use client';

import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  Check,
  ChevronRight,
  Clapperboard,
  FileText,
  Play,
  UsersRound,
  Workflow,
} from 'lucide-react';
import { PlatformNav } from '@/components/platform-nav';
import { useUiPreferences, type UiLanguage } from '@/lib/hooks/use-ui-preferences';

type HomeCopy = {
  navLabel: string;
  kicker: string;
  title: string;
  titleAccent: string;
  subtitle: string;
  primary: string;
  secondary: string;
  scrollHint: string;
  bridgeLabel: string;
  bridgeTitle: string;
  bridgeText: string;
  bridgeCta: string;
  systemTitle: string;
  systemText: string;
  systemCta: string;
  systemImageAlt: string;
  mediaBrand: string;
  mediaLive: string;
  mediaCaption: string;
  loopLabel: string;
  capabilitiesLabel: string;
  mediaOutput: string;
  traceLabel: string;
  finalLabel: string;
  loopTitle: string;
  loopText: string;
  loop1: string;
  loop1Text: string;
  loop2: string;
  loop2Text: string;
  loop3: string;
  loop3Text: string;
  loop4: string;
  loop4Text: string;
  capabilitiesTitle: string;
  capability1Title: string;
  capability1Text: string;
  capability2Title: string;
  capability2Text: string;
  capability3Title: string;
  capability3Text: string;
  capabilityNote: string;
  trustTitle: string;
  trustText: string;
  trust1: string;
  trust2: string;
  trust3: string;
  finalTitle: string;
  finalText: string;
  finalCta: string;
  footerNote: string;
};

const COPY: Record<UiLanguage, HomeCopy> = {
  'zh-CN': {
    navLabel: '课堂工作台',
    kicker: 'MYMAIC / AI 教学工作台',
    title: '输入教学目标，生成可编辑的',
    titleAccent: '课堂内容。',
    subtitle: '从一段目标开始，生成结构、讲义、互动、演练与交付素材。每一步都能看见、能修改，也能继续追问。',
    primary: '开始创建课堂',
    secondary: '查看样例课堂',
    scrollHint: '向下探索',
    bridgeLabel: '工作方式',
    bridgeTitle: '结构化课堂生成流程，各步骤可查看。',
    bridgeText: 'MyMAIC 将教学目标拆分为资料检索、讲义撰写、角色协作与互动设置等步骤，每个步骤的输入与结果均可查看和修改。',
    bridgeCta: '打开课堂生成器',
    systemTitle: '生成参数、进度与产物集中在一个界面。',
    systemText: '生成过程中可查看各角色的分工与当前状态，标注待补充的信息，并选择需要的导出格式。',
    systemCta: '查看多智能体设置',
    systemImageAlt: 'MyMAIC 多智能体课堂界面',
    mediaBrand: 'MYMAIC / 课堂预览',
    mediaLive: '实时预览',
    mediaCaption: '多智能体正在协同备课',
    loopLabel: '学习流程',
    capabilitiesLabel: '核心能力',
    mediaOutput: '输出 / 04',
    traceLabel: '运行追踪',
    finalLabel: '新建课堂',
    loopTitle: '课堂生成的四个步骤',
    loopText: '把准备、生成、演练和复盘放在同一个可回到的路径里。',
    loop1: '写清目标',
    loop1Text: '输入学习者、主题、时长和期望产出。',
    loop2: '生成结构',
    loop2Text: 'AI 教师、助教和学生角色共同搭建课堂。',
    loop3: '调整与演练',
    loop3Text: '预览讲义、切换 PBL 或测验模式，继续追问。',
    loop4: '导出交付',
    loop4Text: '得到 PPT、讲义与可运行的课堂；视频为本地 PPT 讲解视频。',
    capabilitiesTitle: '支持的课堂功能与导出格式',
    capability1Title: '角色协同',
    capability1Text: '教师主讲、助教补足、学生提问，在同一课堂中保持节奏。',
    capability2Title: '多模态交付',
    capability2Text: '从讲义到 PPT 与课堂素材，输出不止一种格式。',
    capability3Title: '可追踪生成',
    capability3Text: '记录各生成阶段的状态与参考来源，支持重新执行单个步骤。',
    capabilityNote: '能力边界（如实说明）：语音转写默认使用 mock，需配置 Whisper 后才会真实转写；视频是本地 PPT 讲解视频，不是 AI 生成视频。',
    trustTitle: '生成记录与版本可追溯。',
    trustText: '面向教师日常备课与课程制作场景设计。',
    trust1: '结构可读',
    trust2: '过程可回看',
    trust3: '结果可交付',
    finalTitle: '新建课堂或继续编辑草稿。',
    finalText: '填写教学目标与学习对象，系统将生成课堂草稿供你修改。',
    finalCta: '新建课堂',
    footerNote: 'MyMAIC — 课堂教学内容生成与管理工具。',
  },
  'en-US': {
    navLabel: 'Classroom workspace',
    kicker: 'MYMAIC / AI TEACHING WORKSPACE',
    title: 'Generate editable classroom materials',
    titleAccent: ' from a teaching goal.',
    subtitle: 'Start with a goal, then shape the structure, lesson notes, interactions, practice, and delivery assets. Every step stays visible and editable.',
    primary: 'Create a classroom',
    secondary: 'View a sample classroom',
    scrollHint: 'Scroll to explore',
    bridgeLabel: 'How it works',
    bridgeTitle: 'A structured generation workflow with inspectable steps.',
    bridgeText: 'MyMAIC breaks a teaching goal into steps for retrieval, lesson writing, role collaboration, and interactive practice. Inputs and outputs at each step can be reviewed and edited.',
    bridgeCta: 'Open the classroom generator',
    systemTitle: 'Settings, progress, and outputs in one workspace.',
    systemText: 'Review role responsibilities and status during generation, see where input is needed, and choose export formats.',
    systemCta: 'Configure multi-agent roles',
    systemImageAlt: 'MyMAIC multi-agent classroom interface',
    mediaBrand: 'MYMAIC / CLASSROOM PREVIEW',
    mediaLive: 'Live preview',
    mediaCaption: 'Multiple agents co-planning the class',
    loopLabel: 'Learning loop',
    capabilitiesLabel: 'Core capabilities',
    mediaOutput: 'OUTPUT / 04',
    traceLabel: 'Run trace',
    finalLabel: 'New classroom',
    loopTitle: 'Four steps from goal to export',
    loopText: 'Keep preparation, generation, practice, and review on one path you can return to.',
    loop1: 'Write the goal',
    loop1Text: 'Add learner, topic, duration, and expected outcome.',
    loop2: 'Build the structure',
    loop2Text: 'AI teacher, assistant, and student roles shape the class together.',
    loop3: 'Tune and practice',
    loop3Text: 'Preview notes, switch modes, and keep asking questions.',
    loop4: 'Deliver the package',
    loop4Text: 'Export slides, lesson notes, and a runnable classroom; video is a local PPT walkthrough.',
    capabilitiesTitle: 'Supported features and export formats',
    capability1Title: 'Roles in concert',
    capability1Text: 'Teacher leads, assistant fills the gaps, student roles ask questions in one shared class.',
    capability2Title: 'Multimodal delivery',
    capability2Text: 'Move from lesson notes to slides and classroom materials in more than one format.',
    capability3Title: 'Traceable generation',
    capability3Text: 'Track status and references for each generation step, with support for re-running individual steps.',
    capabilityNote: 'Capability boundary, stated honestly: speech transcription is a mock by default and only becomes real after Whisper is configured; video is a local PPT walkthrough, not AI-generated video.',
    trustTitle: 'Traceable generation history and versions.',
    trustText: 'Designed for day-to-day lesson preparation and course authoring.',
    trust1: 'Readable structure',
    trust2: 'Reviewable process',
    trust3: 'Deliverable output',
    finalTitle: 'Create a classroom or continue a draft.',
    finalText: 'Enter a topic and target audience. The system generates an editable draft for you to review.',
    finalCta: 'New classroom',
    footerNote: 'MyMAIC — classroom content generation and lesson preparation tools.',
  },
  'es-ES': {
    navLabel: 'Espacio de aula',
    kicker: 'MYMAIC / ESPACIO DOCENTE CON IA',
    title: 'Genera materiales de clase editables',
    titleAccent: ' a partir de un objetivo.',
    subtitle: 'Empieza con un objetivo y construye estructura, materiales, interacciones, practica y entregables. Cada paso queda visible y editable.',
    primary: 'Crear un aula',
    secondary: 'Ver un aula de ejemplo',
    scrollHint: 'Desplázate para explorar',
    bridgeLabel: 'Cómo funciona',
    bridgeTitle: 'Un flujo de generación estructurado y revisable.',
    bridgeText: 'MyMAIC divide el objetivo docente en pasos de búsqueda, redacción, colaboración de roles y práctica. Puedes revisar y editar cada resultado.',
    bridgeCta: 'Abrir el generador de aulas',
    systemTitle: 'Parámetros, progreso y resultados en un solo panel.',
    systemText: 'Consulta la función y el estado de cada rol, detecta datos pendientes y elige el formato de exportación.',
    systemCta: 'Configurar roles multiagente',
    systemImageAlt: 'Interfaz de aula multiagente de MyMAIC',
    mediaBrand: 'MYMAIC / VISTA DEL AULA',
    mediaLive: 'Vista previa',
    mediaCaption: 'Varios agentes co-planifican la clase',
    loopLabel: 'Ciclo de aprendizaje',
    capabilitiesLabel: 'Capacidades clave',
    mediaOutput: 'SALIDA / 04',
    traceLabel: 'Traza de ejecución',
    finalLabel: 'Nueva clase',
    loopTitle: 'Cuatro pasos del objetivo a la exportación',
    loopText: 'Preparación, generación, práctica y revisión viven en una ruta que puedes retomar.',
    loop1: 'Escribe el objetivo',
    loop1Text: 'Añade alumno, tema, duración y resultado esperado.',
    loop2: 'Crea la estructura',
    loop2Text: 'Docente, asistente y estudiantes construyen juntos la clase.',
    loop3: 'Ajusta y practica',
    loop3Text: 'Revisa materiales, cambia de modo y sigue preguntando.',
    loop4: 'Entrega el paquete',
    loop4Text: 'Exporta diapositivas, apuntes y un aula ejecutable; el video es una explicacion local de PPT.',
    capabilitiesTitle: 'Funciones y formatos de exportación',
    capability1Title: 'Roles coordinados',
    capability1Text: 'El docente guía, el asistente completa y los roles de estudiante preguntan.',
    capability2Title: 'Entrega multimodal',
    capability2Text: 'Pasa de apuntes a diapositivas y materiales de aula en varios formatos.',
    capability3Title: 'Generación trazable',
    capability3Text: 'Registra el estado y las fuentes de cada paso, y permite repetir pasos concretos.',
    capabilityNote: 'Limite de capacidades, dicho con claridad: la transcripcion de voz es un mock por defecto y solo es real tras configurar Whisper; el video es una explicacion local de PPT, no video generado por IA.',
    trustTitle: 'Historial y versiones trazables.',
    trustText: 'Pensado para la preparación diaria de clases y cursos.',
    trust1: 'Estructura legible',
    trust2: 'Proceso revisable',
    trust3: 'Resultado entregable',
    finalTitle: 'Crear una clase o continuar un borrador.',
    finalText: 'Indica el tema y el alumnado. El sistema genera un borrador editable para tu revisión.',
    finalCta: 'Nueva clase',
    footerNote: 'MyMAIC — herramientas de generación y preparación de materiales docentes.',
  },
};

export default function HomePage() {
  const { isReady, language, setLanguage } = useUiPreferences();
  const copy = COPY[language] ?? COPY['zh-CN'];

  const silsCopy = {
    'zh-CN': { kicker: '配套教材 · SILS（超智空间）', title: '开源模型实战教材（41 章，含中英西三语）', text: '涵盖模型选型、本地推理、微调、评测、RAG 与智能体实践。支持浏览器内练习，也可将对应主题载入课堂生成器。', primary: '阅读教材', secondary: '延伸课程', third: '培训方案' },
    'en-US': { kicker: 'Companion Guide · SILS', title: 'Open-model field guide (41 chapters, zh/en/es)', text: 'Covers model selection, local inference, fine-tuning, evaluation, RAG, and agents. Includes browser exercises and direct loading into the classroom generator.', primary: 'Read the guide', secondary: 'Extended courses', third: 'Team plans' },
    'es-ES': { kicker: 'Guía complementaria · SILS', title: 'Guía práctica de modelos abiertos (41 capítulos, zh/en/es)', text: 'Incluye selección de modelos, inferencia local, ajuste fino, evaluación, RAG y agentes. Con ejercicios en el navegador y carga directa al generador.', primary: 'Leer la guía', secondary: 'Cursos ampliados', third: 'Planes de equipo' },
  }[language] ?? { kicker: 'SILS · Open-Model Field Guide', title: '41-chapter hands-on guide, now part of MyMAIC', text: 'Model selection, local Ollama inference, fine-tuning, evaluation, RAG, agents and AIGC workflows.', primary: 'Open SILS', secondary: 'Extended courses', third: 'Team training' };


  if (!isReady) {
    return <main className="home-command-center home-command-center--loading" aria-busy="true" aria-label="Loading" />;
  }

  return (
    <>
      <PlatformNav locale={language} onLanguageChange={setLanguage} />
      <main className="home-command-center">
        <section className="command-hero" aria-labelledby="home-hero-title">
          <div className="command-hero__glow command-hero__glow--left" aria-hidden="true" />
          <div className="command-hero__glow command-hero__glow--right" aria-hidden="true" />
          <div className="command-container command-hero__inner">
            <div className="command-hero__copy">
              <span className="command-kicker"><span className="command-kicker__dot" />{copy.kicker}</span>
              <h1 id="home-hero-title"><span className="command-hero__title-main">{copy.title}</span><em>{copy.titleAccent}</em></h1>
              <p>{copy.subtitle}</p>
              <div className="command-hero__actions">
                <Link href="/practice" className="command-button command-button--primary">
                  {copy.primary}<ArrowRight size={17} aria-hidden="true" />
                </Link>
                <Link href="/demo" className="command-button command-button--quiet">
                  <Play size={15} fill="currentColor" aria-hidden="true" />{copy.secondary}
                </Link>
              </div>
              <div className="command-hero__trustline"><Check size={15} aria-hidden="true" />{copy.trustText}</div>
            </div>

          </div>
          <div className="command-hero__scroll" aria-hidden="true"><span />{copy.scrollHint}</div>
        </section>

        <section className="command-proof" aria-label={copy.bridgeLabel}>
          <div className="command-container command-proof__inner" data-gsap-reveal>
            <div className="command-proof__lead"><span className="command-index">01</span><span>{copy.bridgeLabel}</span></div>
            <h2>{copy.bridgeTitle}</h2>
            <p>{copy.bridgeText}</p>
            <Link href="/guide" className="text-link">{copy.bridgeCta}<ArrowUpRight size={16} /></Link>
          </div>
        </section>

        <section className="command-system" aria-labelledby="system-title">
          <div className="command-container command-system__grid">
            <div className="command-system__media" data-gsap-reveal data-gsap-direction="right">
              <div className="media-frame__top"><span>{copy.mediaBrand}</span><span>{copy.mediaLive}</span></div>
              <img src="/images/home-slides/interactive-classroom.jpg" alt={copy.systemImageAlt} loading="lazy" />
              <div className="media-frame__caption"><span className="media-frame__signal" />{copy.mediaCaption}</div>
            </div>
            <div className="command-system__copy" data-gsap-reveal data-gsap-direction="left" data-gsap-delay="0.08">
              <span className="command-section-label"><span className="command-index">02</span>{copy.systemCta}</span>
              <h2 id="system-title">{copy.systemTitle}</h2>
              <p>{copy.systemText}</p>
              <div className="system-note"><Workflow size={19} /><span><strong>{copy.trust1}</strong><br />{copy.trustText}</span></div>
              <Link href="/explore" className="text-link">{copy.systemCta}<ChevronRight size={17} /></Link>
            </div>
          </div>
        </section>

        <section className="command-loop" aria-labelledby="loop-title">
          <div className="command-container">
            <div className="command-section-head" data-gsap-reveal>
              <div><span className="command-section-label"><span className="command-index">03</span>{copy.loopLabel}</span><h2 id="loop-title">{copy.loopTitle}</h2></div>
              <p>{copy.loopText}</p>
            </div>
            <div className="workflow-rail" data-gsap-stagger>
              {[
                { icon: FileText, title: copy.loop1, text: copy.loop1Text },
                { icon: Bot, title: copy.loop2, text: copy.loop2Text },
                { icon: Workflow, title: copy.loop3, text: copy.loop3Text },
                { icon: Clapperboard, title: copy.loop4, text: copy.loop4Text },
              ].map(({ icon: Icon, title, text: itemText }, index) => (
                <div className="workflow-step" key={title}>
                  <div className="workflow-step__mark"><span>0{index + 1}</span><Icon size={18} aria-hidden="true" /></div>
                  <h3>{title}</h3><p>{itemText}</p>
                  {index < 3 ? <span className="workflow-step__connector" aria-hidden="true"><ArrowRight size={16} /></span> : null}
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="command-capabilities" aria-labelledby="capabilities-title">
          <div className="command-container">
            <div className="command-section-head command-section-head--compact" data-gsap-reveal><div><span className="command-section-label"><span className="command-index">04</span>{copy.capabilitiesLabel}</span><h2 id="capabilities-title">{copy.capabilitiesTitle}</h2></div></div>
            <p className="command-section-label" role="note" style={{ marginTop: 18, maxWidth: 760, lineHeight: 1.7, textTransform: 'none', letterSpacing: 'normal', fontSize: 14 }}>
              {copy.capabilityNote}
            </p>
            <div className="capabilities-grid" data-gsap-stagger>
              <article className="capability capability--wide"><div className="capability__visual capability__visual--agents"><UsersRound size={38} /><span /><span /><span /></div><div><h3>{copy.capability1Title}</h3><p>{copy.capability1Text}</p></div><ArrowUpRight className="capability__arrow" size={18} /></article>
              <article className="capability"><div className="capability__visual capability__visual--media"><img src="/images/home-slides/presentation-workspace.jpg" alt="" loading="lazy" /><span>{copy.mediaOutput}</span></div><h3>{copy.capability2Title}</h3><p>{copy.capability2Text}</p></article>
              <article className="capability capability--dark"><div className="capability__trace"><span /><span /><span /><span /><span /></div><h3>{copy.capability3Title}</h3><p>{copy.capability3Text}</p><div className="capability__footer"><span>{copy.traceLabel}</span><Check size={15} /></div></article>
            </div>
          </div>
        </section>

        <section className="command-sils" aria-labelledby="sils-home-title" style={{ padding: '64px 0', background: 'var(--c-page)' }}>
          <div className="command-container" data-gsap-reveal style={{ background: 'var(--c-surface-solid)', border: '1px solid var(--c-line)', borderRadius: 28, padding: '40px 36px', boxShadow: 'var(--sh-1)' }}>
            <span className="command-section-label">{silsCopy.kicker}</span>
            <h2 id="sils-home-title" style={{ marginTop: 12, color: 'var(--c-ink)' }}>{silsCopy.title}</h2>
            <p style={{ marginTop: 12, maxWidth: 760, color: 'var(--c-muted)', lineHeight: 1.75 }}>{silsCopy.text}</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 24 }}>
              <Link href="/learn" className="command-button command-button--primary">{silsCopy.primary}<ArrowRight size={17} /></Link>
              <Link href="/learn/courses" className="command-button">{silsCopy.secondary}</Link>
              <Link href="/learn/teams" className="command-button">{silsCopy.third}</Link>
            </div>
          </div>
        </section>

        <section className="command-final" aria-labelledby="final-title">
          <div className="command-container command-final__inner" data-gsap-reveal>
            <div><span className="command-section-label"><span className="command-index">05</span>{copy.finalLabel}</span><h2 id="final-title"><span className="command-final__title">{copy.finalTitle}</span></h2><p>{copy.finalText}</p></div>
            <Link href="/practice" className="command-button command-button--primary">{copy.finalCta}<ArrowRight size={17} /></Link>
          </div>
        </section>
      </main>
      <footer className="home-command-footer">
        <div className="command-container home-command-footer__inner">
          <div className="home-command-footer__brand">
            <span className="home-command-footer__mark">M</span>
            <span>MyMAIC</span>
            <small>{copy.footerNote}</small>
          </div>
        </div>
      </footer>
    </>
  );
}
