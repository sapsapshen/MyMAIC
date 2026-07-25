'use client';

import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpenCheck,
  Bot,
  Check,
  ChevronRight,
  Clapperboard,
  FileText,
  Play,
  Sparkles,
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
  promptLabel: string;
  promptPlaceholder: string;
  promptSample: string;
  promptHint: string;
  generate: string;
  mode: string;
  modePbl: string;
  modeQuiz: string;
  preview: string;
  ready: string;
  agentTeacher: string;
  agentAssistant: string;
  agentStudent: string;
  bridgeLabel: string;
  bridgeTitle: string;
  bridgeText: string;
  bridgeCta: string;
  systemTitle: string;
  systemText: string;
  systemCta: string;
  systemImageAlt: string;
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
  trustTitle: string;
  trustText: string;
  trust1: string;
  trust2: string;
  trust3: string;
  finalTitle: string;
  finalText: string;
  finalCta: string;
  footerNote: string;
  guide: string;
};

const COPY: Record<UiLanguage, HomeCopy> = {
  'zh-CN': {
    navLabel: '课堂工作台',
    kicker: 'MYMAIC / AI 教学工作台',
    title: '把教学想法，直接变成一堂',
    titleAccent: '能运行的课。',
    subtitle: '从一段目标开始，生成结构、讲义、互动、演练与交付素材。每一步都能看见、能修改，也能继续追问。',
    primary: '开始创建课堂',
    secondary: '查看真实课堂',
    promptLabel: '先告诉我，你要教什么',
    promptPlaceholder: '例如：为高一学生设计一堂 45 分钟的光合作用探究课，包含实验问题和课后测验。',
    promptSample: '为高一学生设计一堂 45 分钟的光合作用探究课，包含实验问题和课后测验。',
    promptHint: '支持主题、学段、时长、教学目标和素材要求',
    generate: '生成课堂草案',
    mode: '课堂模式',
    modePbl: '问题驱动',
    modeQuiz: '测验巩固',
    preview: '草案预览',
    ready: '准备就绪',
    agentTeacher: 'AI 教师',
    agentAssistant: '助教',
    agentStudent: '学生角色',
    bridgeLabel: '先看见结果，再决定下一步',
    bridgeTitle: '不是聊天机器人，是一条可检查的教学生产线。',
    bridgeText: 'MyMAIC 将需求拆成清晰的课堂节点，串联多智能体协作、素材检索、讲义生成和互动演练，让你从“想教什么”走到“可以怎么教”。',
    bridgeCta: '进入教学工作流',
    systemTitle: '所有复杂度，都收进一个清楚的工作台。',
    systemText: '生成不是黑箱。你能看到角色如何协同、内容如何成形、哪些环节需要补充，以及课堂最终会怎样交付。',
    systemCta: '探索多智能体课堂',
    systemImageAlt: 'MyMAIC 多智能体课堂界面',
    loopTitle: '一条从目标到交付的学习闭环',
    loopText: '把准备、生成、演练和复盘放在同一个可回到的路径里。',
    loop1: '写清目标',
    loop1Text: '输入学习者、主题、时长和期望产出。',
    loop2: '生成结构',
    loop2Text: 'AI 教师、助教和学生角色共同搭建课堂。',
    loop3: '调整与演练',
    loop3Text: '预览讲义、切换 PBL 或测验模式，继续追问。',
    loop4: '导出交付',
    loop4Text: '得到 PPT、语音、视频和可运行的课堂。',
    capabilitiesTitle: '为真实教学工作准备的能力',
    capability1Title: '角色协同',
    capability1Text: '教师主讲、助教补足、学生提问，在同一课堂中保持节奏。',
    capability2Title: '多模态交付',
    capability2Text: '从讲义到 PPT、旁白、视频素材，输出不止一种格式。',
    capability3Title: '可追踪生成',
    capability3Text: '每个阶段都有状态、证据和下一步，不让内容生成停在“看起来不错”。',
    trustTitle: '你始终知道，课堂为什么这样长出来。',
    trustText: '这是给教师和课程创作者的生产工具，不是一次性演示。',
    trust1: '结构可读',
    trust2: '过程可回看',
    trust3: '结果可交付',
    finalTitle: '从下一堂课开始，把准备时间留给教学判断。',
    finalText: '写下一个真实目标，看看 MyMAIC 能为你搭出怎样的课堂。',
    finalCta: '开始第一堂课',
    footerNote: 'AI 教学工作台，服务从想法到课堂的完整路径。',
    guide: '查看设计说明',
  },
  'en-US': {
    navLabel: 'Classroom workspace',
    kicker: 'MYMAIC / AI TEACHING WORKSPACE',
    title: 'Turn a teaching idea into a class',
    titleAccent: 'you can run.',
    subtitle: 'Start with a goal, then shape the structure, lesson notes, interactions, practice, and delivery assets. Every step stays visible and editable.',
    primary: 'Create a classroom',
    secondary: 'View a real classroom',
    promptLabel: 'Tell me what you want to teach',
    promptPlaceholder: 'Example: design a 45-minute photosynthesis inquiry lesson for grade 10 with lab questions and a short quiz.',
    promptSample: 'Design a 45-minute photosynthesis inquiry lesson for grade 10 with lab questions and a short quiz.',
    promptHint: 'Topic, level, duration, outcome, and material requests all work',
    generate: 'Generate draft',
    mode: 'Class mode',
    modePbl: 'Problem-led',
    modeQuiz: 'Quiz review',
    preview: 'Draft preview',
    ready: 'Ready to build',
    agentTeacher: 'AI teacher',
    agentAssistant: 'Assistant',
    agentStudent: 'Student role',
    bridgeLabel: 'See the result, then choose the next move',
    bridgeTitle: 'A checked teaching pipeline, not a chatbot window.',
    bridgeText: 'MyMAIC turns a brief into visible classroom nodes, connecting multi-agent collaboration, retrieval, lesson writing, and interactive practice.',
    bridgeCta: 'Enter the teaching flow',
    systemTitle: 'All the complexity, inside one legible workspace.',
    systemText: 'Generation is not a black box. See how roles collaborate, where content takes shape, what needs your input, and how the class will ship.',
    systemCta: 'Explore multi-agent classrooms',
    systemImageAlt: 'MyMAIC multi-agent classroom interface',
    loopTitle: 'A loop from brief to delivery',
    loopText: 'Keep preparation, generation, practice, and review on one path you can return to.',
    loop1: 'Write the goal',
    loop1Text: 'Add learner, topic, duration, and expected outcome.',
    loop2: 'Build the structure',
    loop2Text: 'AI teacher, assistant, and student roles shape the class together.',
    loop3: 'Tune and practice',
    loop3Text: 'Preview notes, switch modes, and keep asking questions.',
    loop4: 'Deliver the package',
    loop4Text: 'Export slides, voice, video, and a runnable classroom.',
    capabilitiesTitle: 'Built for real teaching work',
    capability1Title: 'Roles in concert',
    capability1Text: 'Teacher leads, assistant fills the gaps, student roles ask questions in one shared class.',
    capability2Title: 'Multimodal delivery',
    capability2Text: 'Move from lesson notes to slides, narration, and video materials in more than one format.',
    capability3Title: 'Traceable generation',
    capability3Text: 'Every stage has state, evidence, and a next move, so output does not stop at “looks good”.',
    trustTitle: 'You can always see why the class took this shape.',
    trustText: 'A production tool for educators and course creators, designed for the work after the demo.',
    trust1: 'Readable structure',
    trust2: 'Reviewable process',
    trust3: 'Deliverable output',
    finalTitle: 'Let the next class start with better teaching judgment.',
    finalText: 'Write one real goal and see what MyMAIC can build around it.',
    finalCta: 'Start the first class',
    footerNote: 'An AI teaching workspace for the full path from idea to classroom.',
    guide: 'Read the design guide',
  },
  'es-ES': {
    navLabel: 'Espacio de aula',
    kicker: 'MYMAIC / ESPACIO DOCENTE CON IA',
    title: 'Convierte una idea docente en una clase',
    titleAccent: 'que puedes ejecutar.',
    subtitle: 'Empieza con un objetivo y construye estructura, materiales, interacciones, practica y entregables. Cada paso queda visible y editable.',
    primary: 'Crear un aula',
    secondary: 'Ver un aula real',
    promptLabel: 'Cuéntame qué quieres enseñar',
    promptPlaceholder: 'Ejemplo: diseña una clase de fotosíntesis de 45 minutos para secundaria con preguntas de laboratorio y un quiz.',
    promptSample: 'Diseña una clase de fotosíntesis de 45 minutos para secundaria con preguntas de laboratorio y un quiz.',
    promptHint: 'Tema, nivel, duración, objetivo y materiales',
    generate: 'Generar borrador',
    mode: 'Modo de clase',
    modePbl: 'Problemas',
    modeQuiz: 'Repaso',
    preview: 'Vista previa',
    ready: 'Listo para crear',
    agentTeacher: 'Docente IA',
    agentAssistant: 'Asistente',
    agentStudent: 'Rol estudiante',
    bridgeLabel: 'Mira el resultado y elige el siguiente paso',
    bridgeTitle: 'Una línea de producción docente que puedes revisar.',
    bridgeText: 'MyMAIC convierte el briefing en nodos visibles y conecta colaboración multiagente, búsqueda, escritura e interacción.',
    bridgeCta: 'Entrar al flujo docente',
    systemTitle: 'Toda la complejidad, dentro de un espacio claro.',
    systemText: 'La generación no es una caja negra. Puedes ver la colaboración, los huecos y la forma final de la clase.',
    systemCta: 'Explorar aulas multiagente',
    systemImageAlt: 'Interfaz de aula multiagente de MyMAIC',
    loopTitle: 'Un ciclo del objetivo a la entrega',
    loopText: 'Preparación, generación, práctica y revisión viven en una ruta que puedes retomar.',
    loop1: 'Escribe el objetivo',
    loop1Text: 'Añade alumno, tema, duración y resultado esperado.',
    loop2: 'Crea la estructura',
    loop2Text: 'Docente, asistente y estudiantes construyen juntos la clase.',
    loop3: 'Ajusta y practica',
    loop3Text: 'Revisa materiales, cambia de modo y sigue preguntando.',
    loop4: 'Entrega el paquete',
    loop4Text: 'Exporta diapositivas, voz, video y un aula ejecutable.',
    capabilitiesTitle: 'Hecho para el trabajo docente real',
    capability1Title: 'Roles coordinados',
    capability1Text: 'El docente guía, el asistente completa y los roles de estudiante preguntan.',
    capability2Title: 'Entrega multimodal',
    capability2Text: 'Pasa de notas a diapositivas, narración y video en varios formatos.',
    capability3Title: 'Generación trazable',
    capability3Text: 'Cada etapa tiene estado, evidencia y siguiente acción.',
    trustTitle: 'Siempre sabrás por qué la clase tomó esa forma.',
    trustText: 'Una herramienta de producción para docentes y creadores de cursos.',
    trust1: 'Estructura legible',
    trust2: 'Proceso revisable',
    trust3: 'Resultado entregable',
    finalTitle: 'Empieza la próxima clase con mejores decisiones docentes.',
    finalText: 'Escribe un objetivo real y mira lo que MyMAIC puede construir.',
    finalCta: 'Empezar la primera clase',
    footerNote: 'Un espacio docente con IA para pasar de la idea al aula.',
    guide: 'Ver la guía de diseño',
  },
};

const AGENTS = [
  { icon: UsersRound, tone: 'coral', key: 'agentTeacher' as const },
  { icon: Bot, tone: 'mint', key: 'agentAssistant' as const },
  { icon: BookOpenCheck, tone: 'blue', key: 'agentStudent' as const },
];

export default function HomePage() {
  const { isReady, language, setLanguage } = useUiPreferences();
  const copy = COPY[language] ?? COPY['zh-CN'];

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
                <Link href="/classroom/classroom-xi68e3ai" className="command-button command-button--quiet">
                  <Play size={15} fill="currentColor" aria-hidden="true" />{copy.secondary}
                </Link>
              </div>
              <div className="command-hero__trustline"><Check size={15} aria-hidden="true" />{copy.trustText}</div>
            </div>

            <div className="composer-panel" data-guide-focus="requirement-composer-input">
              <div className="composer-panel__topline">
                <div>
                  <span className="composer-panel__eyebrow">01 / 目标</span>
                  <h2><span className="composer-panel__title">{copy.promptLabel}</span></h2>
                </div>
                <span className="composer-panel__status"><span />{copy.ready}</span>
              </div>
              <div className="composer-panel__field">
                <textarea id="requirement-composer-input" defaultValue={copy.promptSample} placeholder={copy.promptPlaceholder} aria-label={copy.promptLabel} />
                <span className="composer-panel__field-count">{copy.promptHint}</span>
              </div>
              <div className="composer-panel__controls">
                <div className="composer-panel__mode">
                  <span>{copy.mode}</span>
                  <button type="button" className="composer-mode composer-mode--active">{copy.modePbl}</button>
                  <button type="button" className="composer-mode">{copy.modeQuiz}</button>
                </div>
                <Link href="/practice" className="composer-generate" data-guide-focus="home-preview-launch">
                  <Sparkles size={16} aria-hidden="true" />{copy.generate}<ArrowUpRight size={16} aria-hidden="true" />
                </Link>
              </div>
              <div className="composer-panel__preview">
                <div className="composer-panel__preview-head"><span>{copy.preview}</span><span className="composer-panel__preview-line" /></div>
                <div className="composer-agents">
                  {AGENTS.map(({ icon: Icon, tone, key }) => (
                    <div className="composer-agent" key={key}>
                      <span className={`composer-agent__icon composer-agent__icon--${tone}`}><Icon size={15} aria-hidden="true" /></span>
                      <span>{copy[key]}</span>
                      <Check size={13} className="composer-agent__check" aria-hidden="true" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
          <div className="command-hero__scroll" aria-hidden="true"><span />向下探索</div>
        </section>

        <section className="command-proof" aria-label={copy.bridgeLabel}>
          <div className="command-container command-proof__inner">
            <div className="command-proof__lead"><span className="command-index">01</span><span>{copy.bridgeLabel}</span></div>
            <h2>{copy.bridgeTitle}</h2>
            <p>{copy.bridgeText}</p>
            <Link href="/guide" className="text-link">{copy.bridgeCta}<ArrowUpRight size={16} /></Link>
          </div>
        </section>

        <section className="command-system" aria-labelledby="system-title">
          <div className="command-container command-system__grid">
            <div className="command-system__media">
              <div className="media-frame__top"><span>MYMAIC / 课堂预览</span><span>实时预览</span></div>
              <img src="/images/home-slides/interactive-classroom.jpg" alt={copy.systemImageAlt} loading="lazy" />
              <div className="media-frame__caption"><span className="media-frame__signal" />多智能体正在协同备课</div>
            </div>
            <div className="command-system__copy">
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
            <div className="command-section-head">
              <div><span className="command-section-label"><span className="command-index">03</span>学习流程</span><h2 id="loop-title">{copy.loopTitle}</h2></div>
              <p>{copy.loopText}</p>
            </div>
            <div className="workflow-rail">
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
            <div className="command-section-head command-section-head--compact"><div><span className="command-section-label"><span className="command-index">04</span>核心能力</span><h2 id="capabilities-title">{copy.capabilitiesTitle}</h2></div></div>
            <div className="capabilities-grid">
              <article className="capability capability--wide"><div className="capability__visual capability__visual--agents"><UsersRound size={38} /><span /><span /><span /></div><div><h3>{copy.capability1Title}</h3><p>{copy.capability1Text}</p></div><ArrowUpRight className="capability__arrow" size={18} /></article>
              <article className="capability"><div className="capability__visual capability__visual--media"><img src="/images/home-slides/presentation-workspace.jpg" alt="" loading="lazy" /><span>输出 / 04</span></div><h3>{copy.capability2Title}</h3><p>{copy.capability2Text}</p></article>
              <article className="capability capability--dark"><div className="capability__trace"><span /><span /><span /><span /><span /></div><h3>{copy.capability3Title}</h3><p>{copy.capability3Text}</p><div className="capability__footer"><span>运行追踪</span><Check size={15} /></div></article>
            </div>
          </div>
        </section>

        <section className="command-final" aria-labelledby="final-title">
          <div className="command-container command-final__inner">
            <div><span className="command-section-label"><span className="command-index">05</span>立即开始</span><h2 id="final-title"><span className="command-final__title">{copy.finalTitle}</span></h2><p>{copy.finalText}</p></div>
            <Link href="/practice" className="command-button command-button--primary">{copy.finalCta}<ArrowRight size={17} /></Link>
          </div>
        </section>
      </main>
      <footer className="home-command-footer">
        <div className="command-container home-command-footer__inner"><div className="home-command-footer__brand"><span className="home-command-footer__mark">M</span><span>MyMAIC</span><small>{copy.footerNote}</small></div><div className="home-command-footer__links"><Link href="/guide">{copy.guide}</Link><Link href="/explore">探索</Link><Link href="/pricing">定价</Link></div></div>
      </footer>
    </>
  );
}
