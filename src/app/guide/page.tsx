'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Compass, CreditCard, GraduationCap, LogIn, Palette, PenLine, PlayCircle } from 'lucide-react';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';
import styles from './guide.module.css';

const COPY = {
  'zh-CN': {
    kicker: '学习旅程',
    title: '从一句话目标，到一节可运行的 AI 课堂。',
    intro: 'MyMAIC 是一条连续的创作路径：先确认身份，再写清教学目标，预览结构后进入课堂。本页把主线与支线铺成一张路线图，点击节点直接跳进真实功能。',
    back: '回到首页',
    coreTitle: '核心主线',
    coreSubtitle: '身份 → 目标 → 预览 → 工作台',
    branchTitle: '补充支线',
    branchSubtitle: '素材、探索、订阅、主题按需进入',
    principlesTitle: '工作方式',
    principlesText: '先写目标，再生成结构，最后在工作台里继续追问与打磨。每一步都有明确落点，不会把人留在空白页。',
    railLabel: '路径',
    branchLabel: '按需进入',
    closeTitle: '从一句话目标开始',
    closeText: '路线图结束。下一步直接在创作页写下你的课堂目标。',
    closeCta: '开始创建课堂',
    certificateTitle: '学习路径证书',
    certificateText: '按顺序完成下方四个步骤，即可生成一张学习完成纪念证书，记录你走过的创作路径。',
    certificateDisclaimer: '此证书仅记录本站在学习路径中的完成情况，不是学历、资格或官方认证。',
    certificateDownload: '下载纪念证书',
    certificateProgress: '完成进度',
    certificateReady: '四步已完成，可下载证书',
    certificateStepPrefix: '已完成步骤',
    coreSteps: [
      { index: '01', tag: '账号', title: '登录', text: '先确认身份，后续工作台、订阅和课堂状态都复用这套账号。', href: '/auth?redirect=%2Fmentor&focus=auth-email', cta: '登录邮箱输入框' },
      { index: '02', tag: '需求', title: '写目标', text: '在创作页需求框中写清学习对象、目标和预期产出。', href: '/practice?focus=requirement-composer-input', cta: '创作页需求输入框' },
      { index: '03', tag: '预览', title: '看结构', text: '目标写清后进入预览入口，确认节奏、章节和素材方向。', href: '/practice?focus=home-preview-launch', cta: '创作页预览按钮' },
      { index: '04', tag: '工作台', title: '继续辅导', text: '在工作台输入区继续追问、改写需求或推进课堂交付。', href: '/mentor?focus=tutor-message-input', cta: '工作台输入框' },
    ],
    branchSteps: [
      { index: '05', tag: '探索', title: '做议题探索', text: '制造认知冲突或澄清议题时，跳到探索页主操作区。', href: '/explore?focus=explore-workbench', cta: '探索页主操作区' },
      { index: '06', tag: '订阅', title: '开通能力', text: '需要解锁工作台或交付能力时，直接进入订阅方案区。', href: '/pricing?focus=pricing-plans', cta: '订阅方案区' },
      { index: '07', tag: '主题', title: '改阅读面', text: '调整风格或可读性时，直接进入主题网格切换双主题。', href: '/settings?focus=theme-grid', cta: '主题选择区' },
    ],
  },
  'en-US': {
    kicker: 'Learning Journey',
    title: 'From a one-line goal to a runnable AI classroom.',
    intro: 'MyMAIC is one continuous path: lock identity, write a teaching brief, review the structure, then run the classroom. This page lays out the core and branch routes — click any node to jump into the real surface.',
    back: 'Back to home',
    coreTitle: 'Core route',
    coreSubtitle: 'Identity → brief → preview → workspace',
    branchTitle: 'Branch routes',
    branchSubtitle: 'Media, exploration, access, and readability on demand',
    principlesTitle: 'How it works',
    principlesText: 'Write the goal first, review the generated structure, then keep iterating in the workspace. Every step lands somewhere real.',
    railLabel: 'Route',
    branchLabel: 'On demand',
    closeTitle: 'Start with a real goal',
    closeText: 'The map ends here. Next, write your classroom goal in the practice page.',
    closeCta: 'Create a classroom',
    certificateTitle: 'Learning path certificate',
    certificateText: 'Complete the four steps below to generate a keepsake certificate that records your path through MyMAIC.',
    certificateDisclaimer: 'This certificate records in-site learning progress only. It is not an academic, professional, or official credential.',
    certificateDownload: 'Download keepsake certificate',
    certificateProgress: 'Progress',
    certificateReady: 'All four steps complete — certificate ready',
    certificateStepPrefix: 'Steps completed',
    coreSteps: [
      { index: '01', tag: 'Account', title: 'Sign in', text: 'Lock identity first so workspace, subscription, and classroom state stay connected.', href: '/auth?redirect=%2Fmentor&focus=auth-email', cta: 'Auth email field' },
      { index: '02', tag: 'Brief', title: 'Write the goal', text: 'State learner, objective, and outcome in the practice requirement box.', href: '/practice?focus=requirement-composer-input', cta: 'Practice requirement box' },
      { index: '03', tag: 'Preview', title: 'Review structure', text: 'Use preview to validate pacing, section order, and material direction.', href: '/practice?focus=home-preview-launch', cta: 'Practice preview button' },
      { index: '04', tag: 'Workspace', title: 'Continue in Mentor', text: 'Push follow-up questions, rewrites, or delivery steps through the workspace composer.', href: '/mentor?focus=tutor-message-input', cta: 'Workspace composer' },
    ],
    branchSteps: [
      { index: '05', tag: 'Explore', title: 'Open a conflict', text: 'Start in Explore when you need productive tension or topic framing first.', href: '/explore?focus=explore-workbench', cta: 'Explore workbench' },
      { index: '06', tag: 'Access', title: 'Unlock capability', text: 'Go to plans only when entitlement becomes the blocker in the product path.', href: '/pricing?focus=pricing-plans', cta: 'Pricing plan block' },
      { index: '07', tag: 'Theme', title: 'Tune readability', text: 'Switch the reading surface between Campus Light and Charter Navy from the theme grid.', href: '/settings?focus=theme-grid', cta: 'Theme grid' },
    ],
  },
  'es-ES': {
    kicker: 'Recorrido de Aprendizaje',
    title: 'De un objetivo de una línea a un aula IA ejecutable.',
    intro: 'MyMAIC es un camino continuo: identidad, objetivo docente, vista previa y aula. Esta pagina muestra la ruta principal y las rutas laterales; haz clic en cualquier nodo para saltar a la superficie real.',
    back: 'Volver al inicio',
    coreTitle: 'Ruta principal',
    coreSubtitle: 'Identidad → objetivo → vista previa → workspace',
    branchTitle: 'Rutas laterales',
    branchSubtitle: 'Video, exploracion, acceso y tema bajo demanda',
    principlesTitle: 'Como funciona',
    principlesText: 'Primero el objetivo, luego la estructura generada, y despues sigues iterando en el workspace. Cada paso aterriza en una pantalla real.',
    railLabel: 'Ruta',
    branchLabel: 'Bajo demanda',
    closeTitle: 'Empieza con un objetivo real',
    closeText: 'El mapa termina aqui. El siguiente paso es escribir tu objetivo de aula en la pagina de practica.',
    closeCta: 'Crear un aula',
    certificateTitle: 'Certificado de ruta de aprendizaje',
    certificateText: 'Completa los cuatro pasos siguientes para generar un certificado conmemorativo de tu recorrido por MyMAIC.',
    certificateDisclaimer: 'Este certificado solo registra el avance dentro del sitio; no es un titulo academico, profesional ni oficial.',
    certificateDownload: 'Descargar certificado',
    certificateProgress: 'Progreso',
    certificateReady: 'Cuatro pasos completados: certificado listo',
    certificateStepPrefix: 'Pasos completados',
    coreSteps: [
      { index: '01', tag: 'Cuenta', title: 'Entrar', text: 'Confirma identidad para reutilizar cuenta, suscripcion y estado del aula.', href: '/auth?redirect=%2Fmentor&focus=auth-email', cta: 'Correo de acceso' },
      { index: '02', tag: 'Objetivo', title: 'Escribir meta', text: 'Resume alumno, meta y resultado esperado en el cuadro de requisitos.', href: '/practice?focus=requirement-composer-input', cta: 'Cuadro de requisitos' },
      { index: '03', tag: 'Preview', title: 'Revisar estructura', text: 'Cuando el objetivo este claro, entra a la vista previa para validar el esquema.', href: '/practice?focus=home-preview-launch', cta: 'Boton de vista previa' },
      { index: '04', tag: 'Workspace', title: 'Seguir en Mentor', text: 'Continua preguntas, ajustes o seguimiento desde el input del workspace.', href: '/mentor?focus=tutor-message-input', cta: 'Input del workspace' },
    ],
    branchSteps: [
      { index: '05', tag: 'Explorar', title: 'Abrir conflicto', text: 'Entra al area de exploracion para provocar conflicto cognitivo antes del aula.', href: '/explore?focus=explore-workbench', cta: 'Workbench de exploracion' },
      { index: '06', tag: 'Plan', title: 'Desbloquear', text: 'Si la capacidad bloquea el flujo, salta directo al bloque de planes.', href: '/pricing?focus=pricing-plans', cta: 'Bloque de planes' },
      { index: '07', tag: 'Tema', title: 'Ajustar lectura', text: 'Cambia la superficie entre Campus Luminoso y Azul Marino desde la cuadricula de temas.', href: '/settings?focus=theme-grid', cta: 'Cuadricula de temas' },
    ],
  },
} as const;

const STEP_ICONS = {
  '01': LogIn,
  '02': PenLine,
  '03': PlayCircle,
  '04': GraduationCap,
  '05': Compass,
  '06': CreditCard,
  '07': Palette,
} as const;

const CERT_STORAGE_KEY = 'mymaic:guide-certificate-steps';

function escapeXml(value: string): string {
  return value.replace(/[<>&"']/g, (char) => ({
    '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;',
  })[char] ?? char);
}

export default function GuidePage() {
  const { isReady, language } = useUiPreferences();
  const copy = COPY[language] ?? COPY['zh-CN'];
  const [completedSteps, setCompletedSteps] = useState<string[]>([]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(CERT_STORAGE_KEY);
      if (!raw) return;
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) setCompletedSteps(parsed.filter((item): item is string => typeof item === 'string'));
    } catch {
      // corrupted or blocked storage — start with an empty checklist
    }
  }, []);

  const toggleStep = (index: string) => {
    setCompletedSteps((previous) => {
      const next = previous.includes(index) ? previous.filter((item) => item !== index) : [...previous, index];
      try { window.localStorage.setItem(CERT_STORAGE_KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
      return next;
    });
  };

  const certificateReady = completedSteps.length >= copy.coreSteps.length;

  const downloadCertificate = useCallback(() => {
    const done = copy.coreSteps
      .map((step, position) => ({ step, position }))
      .filter(({ step }) => completedSteps.includes(step.index))
      .map(({ step, position }) => `<text x="120" y="${430 + position * 46}" font-size="22" fill="#10231b">${escapeXml(`${step.index}  ${step.title}`)}</text>`)
      .join('');
    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
  <rect width="1200" height="800" fill="#f7faf5"/>
  <rect x="40" y="40" width="1120" height="720" fill="none" stroke="#176b4d" stroke-width="4"/>
  <text x="120" y="170" font-family="sans-serif" font-size="26" letter-spacing="6" fill="#176b4d">MYMAIC · ${escapeXml(language)}</text>
  <text x="120" y="250" font-family="sans-serif" font-size="48" font-weight="700" fill="#10231b">${escapeXml(copy.certificateTitle)}</text>
  <text x="120" y="320" font-family="sans-serif" font-size="24" fill="#2e3d36">${escapeXml(copy.certificateStepPrefix)}: ${completedSteps.length}/${copy.coreSteps.length} · ${new Date().toISOString().slice(0, 10)}</text>
  ${done}
  <text x="120" y="690" font-family="sans-serif" font-size="18" fill="#55635c">${escapeXml(copy.certificateDisclaimer)}</text>
</svg>`;
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'mymaic-learning-certificate.svg';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }, [completedSteps, copy, language]);

  if (!isReady) return <main className={styles.page} aria-busy="true" />;

  return (
    <main className={`${styles.page} guide-window-scroll`}>
      <section className={styles.hero}>
        <div className={styles.heroInner}>
          <div className={styles.heroTop}>
            <span className={styles.kicker}>{copy.kicker}</span>
            <Link href="/" className={styles.backLink}>
              {copy.back}
              <ArrowRight size={15} />
            </Link>
          </div>
          <h1>
            <span className={styles.heroTitleText}>{copy.title}</span>
          </h1>
          <p>{copy.intro}</p>
          <div className={styles.heroMeta}>
            <span>
              <GraduationCap size={15} /> {copy.coreSubtitle}
            </span>
            <span>
              <Compass size={15} /> {copy.branchSubtitle}
            </span>
          </div>
        </div>
      </section>

      <section className={styles.content}>
        <div className={styles.contentInner}>
          <div className={styles.sectionHeading} data-gsap-reveal>
            <span className={styles.index}>01</span>
            <div>
              <span className={styles.label}>{copy.railLabel}</span>
              <h2>{copy.coreTitle}</h2>
            </div>
          </div>
          <div className={styles.railGrid} data-gsap-stagger>
            {copy.coreSteps.map((step) => {
              const Icon = STEP_ICONS[step.index as keyof typeof STEP_ICONS] ?? ArrowRight;
              return (
                <Link key={step.index} href={step.href} className={styles.railCard}>
                  <div className={styles.railCardHead}>
                    <Icon size={16} aria-hidden="true" />
                    <span className={styles.railCardIndex}>{step.index}</span>
                    <span>{step.tag}</span>
                  </div>
                  <span className={styles.railCardTitle}>{step.title}</span>
                  <p className={styles.railCardText}>{step.text}</p>
                  <span className={styles.railCardMeta}>
                    <ArrowRight size={13} aria-hidden="true" />
                    {step.cta}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <section className={styles.content}>
        <div className={styles.contentInner}>
          <div className={styles.sectionHeading} data-gsap-reveal>
            <span className={styles.index}>02</span>
            <div>
              <span className={styles.label}>{copy.branchLabel}</span>
              <h2>{copy.branchTitle}</h2>
            </div>
          </div>
          <div className={styles.railGrid} data-gsap-stagger>
            {copy.branchSteps.map((step) => {
              const Icon = STEP_ICONS[step.index as keyof typeof STEP_ICONS] ?? Compass;
              return (
                <Link key={step.index} href={step.href} className={styles.railCard}>
                  <div className={styles.railCardHead}>
                    <Icon size={16} aria-hidden="true" />
                    <span className={styles.railCardIndex}>{step.index}</span>
                    <span>{step.tag}</span>
                  </div>
                  <span className={styles.railCardTitle}>{step.title}</span>
                  <p className={styles.railCardText}>{step.text}</p>
                  <span className={styles.railCardMeta}>
                    <ArrowRight size={13} aria-hidden="true" />
                    {step.cta}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <section className={styles.content}>
        <div className={styles.contentInner}>
          <div className={styles.sectionHeading} data-gsap-reveal>
            <span className={styles.index}>03</span>
            <div>
              <span className={styles.label}>{copy.principlesTitle}</span>
              <h2>{copy.principlesTitle}</h2>
            </div>
          </div>
          <p className={styles.largeText} data-gsap-reveal>{copy.principlesText}</p>
        </div>
      </section>

      <section className={styles.content} id="learning-certificate">
        <div className={styles.contentInner}>
          <div className={styles.sectionHeading} data-gsap-reveal>
            <span className={styles.index}>04</span>
            <div>
              <span className={styles.label}>{copy.certificateTitle}</span>
              <h2>{copy.certificateTitle}</h2>
            </div>
          </div>
          <p className={styles.largeText} data-gsap-reveal>{copy.certificateText}</p>
          <div className={styles.certificateKeepsake}>
            <div className={styles.certificateSteps}>
              {copy.coreSteps.map((step) => (
                <label key={step.index} className={styles.certificateStep}>
                  <input
                    type="checkbox"
                    checked={completedSteps.includes(step.index)}
                    onChange={() => toggleStep(step.index)}
                  />
                  <span>{step.index} · {step.title}</span>
                </label>
              ))}
            </div>
            <div className={styles.certificateActions}>
              <span>
                {copy.certificateProgress}: {completedSteps.length}/{copy.coreSteps.length}
                {certificateReady ? ` — ${copy.certificateReady}` : ''}
              </span>
              <button
                type="button"
                className={styles.cta}
                disabled={!certificateReady}
                onClick={downloadCertificate}
              >
                {copy.certificateDownload}
              </button>
            </div>
            <p className={styles.certificateDisclaimer}>{copy.certificateDisclaimer}</p>
          </div>
        </div>
      </section>

      <section className={styles.closeSection}>
        <div className={`${styles.contentInner} ${styles.closeInner}`} data-gsap-reveal>
          <div>
            <span className={styles.kicker}>{copy.kicker}</span>
            <h2>{copy.closeTitle}</h2>
            <p>{copy.closeText}</p>
          </div>
          <Link href="/practice" className={styles.cta}>
            {copy.closeCta}
            <ArrowRight size={17} />
          </Link>
        </div>
      </section>
    </main>
  );
}
