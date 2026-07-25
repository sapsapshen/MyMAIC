'use client';

import Link from 'next/link';
import {
  ArrowRight,
  Check,
  Code2,
  Eye,
  LayoutTemplate,
  Smartphone,
  Palette,
  Route,
  ShieldCheck,
  Workflow,
} from 'lucide-react';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';
import styles from './guide.module.css';

const COPY = {
  'zh-CN': {
    kicker: 'MYMAIC / DESIGN GUIDE',
    title: '全站重构说明：把产品说清楚，并把每一页放进同一套系统。',
    intro: '旧站同时像门户、课程商城和 AI 宣传页。本次重构覆盖全部可达路由，统一为“教学工作台”叙事：从真实目标进入可运行课堂，并在信任、转化与系统边界上保持一致。',
    back: '回到首页',
    problemsTitle: '原有问题与 redesign 目标',
    problemsText: '视觉层叠过多、品牌色板分裂、首页信息过载、转化 CTA 偏“浏览”而非“创建”、部分页面仍像不同产品。目标是建立一套高端、可信、可维护的全站体验，同时保留业务逻辑与高对比黑白规则。',
    coverageTitle: '页面范围与路由覆盖',
    coverageText: '范围不是导航栏里的几个链接，而是源码路由 + 站内链接爬取后的全部可达页，包括动态详情、重定向、加载/错误/404，以及工作流中间页。',
    visualTitle: '视觉方向与设计决策',
    visualText: '深墨蓝承载工作台与首屏，珊瑚红承载行动，薄荷绿表示状态，纸白承载阅读。去掉装饰性玻璃与门户式统计堆叠，让品牌与任务同时成立。',
    systemTitle: '颜色、字体、布局与组件系统',
    systemText: '统一 token 落在 --ss-* / --mc-* / --qa-*：间距、圆角、按钮、表单焦点、容器宽度与动效缓动一致。组件优先复用 ss-hero / ss-btn / ss-card / PlatformNav，避免每页自造一套。',
    iaTitle: '首页与主要页面如何重组',
    iaText: '首页首屏直接进入教学目标输入；练习→预览→生成→课堂形成主路径；探索/工作台/仪表盘承接发现与复盘；定价与认证降低疑虑；设置与系统状态保证可控。',
    uxTitle: 'UX 与转化路径改进',
    uxText: '主 CTA 统一为创建/继续课堂；次 CTA 指向真实演示或工作台；表单、支付步骤与空/错/加载状态都给出下一步；导航进度条改为水平任务带，避免遮挡内容。',
    motionTitle: '视觉资产与动效',
    motionText: '保留真实课堂截图与校园图作为产品证据；动效克制：首屏进入、滚动 reveal、hover/focus、菜单过渡。全部尊重 prefers-reduced-motion，优先 transform/opacity。',
    a11yTitle: '响应式与可访问性',
    a11yText: '桌面/平板/窄屏均验收；下拉菜单 z-index 高于进度条与页面层；焦点环使用薄荷绿描边；高对比主题强制仅 #000/#FFF，不引入灰度或彩色。',
    passTitle: '三轮迭代记录',
    pass1: 'Pass 1 · 设计质量',
    pass1Text: '统一墨蓝/珊瑚/薄荷/纸白；收束字号与留白；替换门户式 hero；清理卡片阴影与廉价渐变；校准 logo、导航与页脚节奏。',
    pass2: 'Pass 2 · UX 与转化',
    pass2Text: '首屏价值主张与输入区同屏；CTA 改为创建课堂；补齐页面间下一步；定价/认证降低阻力；仪表盘与设置给出明确行动。',
    pass3: 'Pass 3 · 技术与响应式',
    pass3Text: '全路由浏览、断点溢出、下拉遮挡、高对比黑白、键盘焦点、reduced-motion、lint/build 与部署验证。',
    maintainTitle: '如何运行、维护与扩展',
    maintainText: '开发：npm run dev（端口 8881）。样式入口：layout.tsx 末尾 110/111/112。扩展新页时复用 ss-* 与 PlatformNav，并在高对比下只使用黑白。新增路由后同步更新本页 ROUTE_GROUPS。',
    closeTitle: '从一个真实目标开始',
    closeText: '设计说明到这里结束。下一步直接进入课堂生成工作流。',
    closeCta: '开始创建课堂',
    evidenceTitle: '可核验的实现位置',
  },
  'en-US': {
    kicker: 'MYMAIC / DESIGN GUIDE',
    title: 'Full-site redesign notes: make the product legible, and put every page in one system.',
    intro: 'The old site mixed a portal, course marketplace, and AI marketing page. This redesign covers every reachable route and reframes MyMAIC as a teaching workspace: from a real goal to a runnable classroom.',
    back: 'Back to home',
    problemsTitle: 'Problems and redesign goals',
    problemsText: 'Too many CSS layers, split brand palettes, overloaded homepage, browse-first CTAs, and pages that felt like different products. The goal is a premium, trustworthy, maintainable system without inventing product claims.',
    coverageTitle: 'Scope and route coverage',
    coverageText: 'Scope is not “nav links only”. It includes every reachable page from source routes and internal links: details, redirects, loading/error/404, and workflow middle pages.',
    visualTitle: 'Visual direction',
    visualText: 'Deep ink for workspace and heroes, coral for action, mint for state, paper for reading. Decorative glass and portal-stat stacks were removed so brand and task can coexist.',
    systemTitle: 'Color, type, layout, components',
    systemText: 'Shared tokens live in --ss-* / --mc-* / --qa-*. Spacing, radius, buttons, focus rings, containers, and easing stay consistent. Prefer ss-hero / ss-btn / ss-card / PlatformNav.',
    iaTitle: 'How major pages were reorganized',
    iaText: 'Home leads with a teaching brief; practice → preview → generation → classroom is the spine; explore/mentor/dashboard support discovery and review; pricing/auth reduce doubt; settings and system states keep control.',
    uxTitle: 'UX and conversion changes',
    uxText: 'Primary CTAs create or continue a classroom; secondary CTAs open demos or the workspace; forms, checkout steps, and empty/error/loading states always show a next action.',
    motionTitle: 'Assets and motion',
    motionText: 'Real classroom and campus imagery stay as evidence. Motion is restrained: entrance, scroll reveal, hover/focus, menu transitions. prefers-reduced-motion is respected.',
    a11yTitle: 'Responsive and accessibility',
    a11yText: 'Desktop, tablet, and narrow layouts are covered. Dropdowns sit above the progress rail. Focus rings use mint. High-contrast mode is pure black and white only.',
    passTitle: 'Three iteration passes',
    pass1: 'Pass 1 · Design quality',
    pass1Text: 'Unified ink/coral/mint/paper; tightened type and whitespace; replaced portal heroes; removed cheap gradients and noisy shadows.',
    pass2: 'Pass 2 · UX and conversion',
    pass2Text: 'Brief composer in the first viewport; create-classroom CTAs; clearer next steps; lower friction on pricing/auth; actionable dashboard and settings.',
    pass3: 'Pass 3 · Technical and responsive',
    pass3Text: 'Full-route browsing, overflow checks, dropdown stacking, high-contrast B/W, keyboard focus, reduced motion, lint/build, and deploy verification.',
    maintainTitle: 'Run, maintain, extend',
    maintainText: 'Dev: npm run dev on port 8881. Style entry: layout.tsx ending in 110/111/112. New pages should reuse ss-* and PlatformNav, stay B/W in high-contrast, and update ROUTE_GROUPS here.',
    closeTitle: 'Start with a real goal',
    closeText: 'The guide ends here. Next step: the classroom generation workflow.',
    closeCta: 'Create a classroom',
    evidenceTitle: 'Implementation evidence',
  },
  'es-ES': {
    kicker: 'MYMAIC / GUÍA DE DISEÑO',
    title: 'Notas de rediseño completo: hacer legible el producto y unificar cada página.',
    intro: 'El sitio anterior mezclaba portal, catálogo y marketing de IA. Este rediseño cubre todas las rutas alcanzables y redefine MyMAIC como un espacio de trabajo docente.',
    back: 'Volver al inicio',
    problemsTitle: 'Problemas y objetivos',
    problemsText: 'Demasiadas capas CSS, paletas divididas, home sobrecargada y CTAs de “explorar”. El objetivo es un sistema premium, confiable y mantenible.',
    coverageTitle: 'Alcance y cobertura de rutas',
    coverageText: 'No solo la navegación: todas las páginas alcanzables, detalles, redirecciones, loading/error/404 y pasos intermedios del flujo.',
    visualTitle: 'Dirección visual',
    visualText: 'Tinta para el workspace, coral para acción, menta para estado y papel para lectura. Se eliminó el vidrio decorativo y el estilo portal.',
    systemTitle: 'Color, tipografía, layout y componentes',
    systemText: 'Tokens compartidos en --ss-* / --mc-* / --qa-*. Reutilizar ss-hero / ss-btn / ss-card / PlatformNav.',
    iaTitle: 'Reorganización de páginas clave',
    iaText: 'La home abre con el objetivo docente; practice → preview → generation → classroom es la columna vertebral; explore/mentor/dashboard apoyan descubrimiento y revisión.',
    uxTitle: 'Mejoras de UX y conversión',
    uxText: 'CTAs principales crean o continúan un aula; los estados vacíos/error/carga siempre muestran el siguiente paso.',
    motionTitle: 'Activos y motion',
    motionText: 'Imágenes reales de aula y campus. Motion contenido y compatible con reduced-motion.',
    a11yTitle: 'Responsive y accesibilidad',
    a11yText: 'Escritorio, tablet y móvil. Menús por encima del rail. Alto contraste solo en blanco y negro.',
    passTitle: 'Tres pasadas de iteración',
    pass1: 'Pass 1 · Calidad visual',
    pass1Text: 'Unificación visual, tipografía, heroes y eliminación de ruido decorativo.',
    pass2: 'Pass 2 · UX y conversión',
    pass2Text: 'Composer en primer viewport, CTAs de creación y menos fricción en pricing/auth.',
    pass3: 'Pass 3 · Técnica y responsive',
    pass3Text: 'Rutas, overflow, stacking de menús, alto contraste, foco, reduced-motion, build y deploy.',
    maintainTitle: 'Ejecutar, mantener y extender',
    maintainText: 'npm run dev en 8881. Estilos finales en layout 110/111/112. Nuevas páginas reutilizan ss-* y actualizan ROUTE_GROUPS.',
    closeTitle: 'Empieza con un objetivo real',
    closeText: 'La guía termina aquí. El siguiente paso es crear un aula.',
    closeCta: 'Crear un aula',
    evidenceTitle: 'Evidencia de implementación',
  },
} as const;

const ROUTE_GROUPS = [
  {
    path: '/ · /guide · /auth · /pricing',
    labels: { 'zh-CN': '入口、信任与转化', 'en-US': 'Entry, trust, and conversion', 'es-ES': 'Entrada, confianza y conversión' },
  },
  {
    path: '/practice · /pptx-preview · /generation-preview',
    labels: { 'zh-CN': '从教学目标到可审核交付', 'en-US': 'From teaching brief to reviewable delivery', 'es-ES': 'Del objetivo a una entrega revisable' },
  },
  {
    path: '/classroom/[id] · /classroom/[id]/agents · /mentor · /tutor→/mentor',
    labels: { 'zh-CN': '课堂运行、协作追踪与辅导', 'en-US': 'Classroom runtime, traces, and tutoring', 'es-ES': 'Aula, trazas y tutoría' },
  },
  {
    path: '/explore · /courses→/explore · /dashboard',
    labels: { 'zh-CN': '发现、内容浏览与学习记录', 'en-US': 'Discovery, content, and learning history', 'es-ES': 'Exploración, contenido e historial' },
  },
  {
    path: '/settings · /loading · /error · /not-found',
    labels: { 'zh-CN': '偏好设置与所有系统边界状态', 'en-US': 'Preferences and system boundary states', 'es-ES': 'Preferencias y estados límite' },
  },
] as const;

const EVIDENCE = [
  { label: { 'zh-CN': '全站设计系统', 'en-US': 'Site system', 'es-ES': 'Sistema del sitio' }, path: 'src/app/styles/112-site-system.css' },
  { label: { 'zh-CN': '首页 command-center', 'en-US': 'Homepage command-center', 'es-ES': 'Home command-center' }, path: 'src/app/styles/110-home-command-center.css' },
  { label: { 'zh-CN': '路由质量收尾', 'en-US': 'Route quality pass', 'es-ES': 'Pase de calidad' }, path: 'src/app/styles/111-route-quality-pass.css' },
  { label: { 'zh-CN': '样式加载顺序', 'en-US': 'Style load order', 'es-ES': 'Orden de estilos' }, path: 'src/app/layout.tsx' },
  { label: { 'zh-CN': '本设计说明页', 'en-US': 'This guide page', 'es-ES': 'Esta guía' }, path: 'src/app/guide/page.tsx' },
] as const;

export default function GuidePage() {
  const { isReady, language } = useUiPreferences();
  const copy = COPY[language] ?? COPY['zh-CN'];

  if (!isReady) return <main className={styles.page} aria-busy="true" />;

  const narrative = [
    { icon: Eye, title: copy.problemsTitle, text: copy.problemsText },
    { icon: Route, title: copy.coverageTitle, text: copy.coverageText },
    { icon: Palette, title: copy.visualTitle, text: copy.visualText },
    { icon: LayoutTemplate, title: copy.systemTitle, text: copy.systemText },
    { icon: Workflow, title: copy.iaTitle, text: copy.iaText },
    { icon: ArrowRight, title: copy.uxTitle, text: copy.uxText },
    { icon: Code2, title: copy.motionTitle, text: copy.motionText },
    { icon: ShieldCheck, title: copy.a11yTitle, text: copy.a11yText },
    { icon: Smartphone, title: copy.maintainTitle, text: copy.maintainText },
  ];

  return (
    <main className={`${styles.page} redesign-guide-page`}>
      <section className={`${styles.hero} guide-hero`}>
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
              <Eye size={15} /> full-route redesign
            </span>
            <span>
              <Smartphone size={15} /> desktop / tablet / mobile
            </span>
            <span>
              <ShieldCheck size={15} /> high-contrast B/W preserved
            </span>
          </div>
        </div>
      </section>

      <section className={styles.content}>
        <div className={styles.contentInner}>
          <div className={styles.sectionHeading}>
            <span className={styles.index}>01</span>
            <div>
              <span className={styles.label}>{copy.passTitle}</span>
              <h2>{copy.passTitle}</h2>
            </div>
          </div>
          <div className={styles.passGrid}>
            {[
              { icon: LayoutTemplate, title: copy.pass1, text: copy.pass1Text },
              { icon: ArrowRight, title: copy.pass2, text: copy.pass2Text },
              { icon: Smartphone, title: copy.pass3, text: copy.pass3Text },
            ].map(({ icon: Icon, title, text }) => (
              <article className={styles.pass} key={title}>
                <div className={styles.passIcon}>
                  <Icon size={19} />
                </div>
                <h3>{title}</h3>
                <p>{text}</p>
                <span className={styles.passCheck}>
                  <Check size={14} /> completed
                </span>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className={`${styles.systemSection} guide-system-section`}>
        <div className={`${styles.contentInner} ${styles.systemGrid}`}>
          <div>
            <span className={styles.index}>02</span>
            <span className={styles.label}>{copy.visualTitle}</span>
            <h2>
              <span className="redesign-guide-dark-title">{copy.systemTitle}</span>
            </h2>
          </div>
          <div>
            <p className={`${styles.largeText} redesign-guide-large-text`}>{copy.systemText}</p>
            <div className={styles.quote}>
              “
              {language === 'zh-CN'
                ? '把教学工作放在首屏，把装饰退到幕后。'
                : language === 'es-ES'
                  ? 'El trabajo docente va primero; la decoración, detrás.'
                  : 'Put the teaching work first, and let decoration stay backstage.'}
              ”
            </div>
          </div>
        </div>
      </section>

      <section className={styles.content}>
        <div className={styles.contentInner}>
          <div className={styles.sectionHeading}>
            <span className={styles.index}>03</span>
            <div>
              <span className={styles.label}>{copy.problemsTitle}</span>
              <h2>{copy.iaTitle}</h2>
            </div>
          </div>
          <div className={styles.coverageGrid} style={{ marginLeft: 0 }}>
            {narrative.map(({ icon: Icon, title, text }) => (
              <article className={styles.coverageCard} key={title}>
                <div style={{ display: 'inline-flex', marginBottom: 12, color: '#f46b5d' }}>
                  <Icon size={18} />
                </div>
                <p style={{ marginTop: 0 }}>{title}</p>
                <code style={{ marginTop: 12, color: '#586474' }}>{text}</code>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className={styles.evidenceSection}>
        <div className={styles.contentInner}>
          <div className={styles.sectionHeading}>
            <span className={styles.index}>04</span>
            <div>
              <span className={styles.label}>{copy.evidenceTitle}</span>
              <h2>{copy.evidenceTitle}</h2>
            </div>
          </div>
          <div className={styles.evidenceList}>
            {EVIDENCE.map((item, index) => (
              <div className={styles.evidenceRow} key={item.path}>
                <span className={styles.evidenceNumber}>0{index + 1}</span>
                <span>{item.label[language]}</span>
                <code>{item.path}</code>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className={styles.coverageSection}>
        <div className={styles.contentInner}>
          <div className={styles.sectionHeading}>
            <span className={styles.index}>05</span>
            <div>
              <span className={styles.label}>{copy.coverageTitle}</span>
              <h2>{copy.coverageTitle}</h2>
            </div>
          </div>
          <p className={styles.coverageIntro}>{copy.coverageText}</p>
          <div className={styles.coverageGrid}>
            {ROUTE_GROUPS.map((group) => (
              <article className={styles.coverageCard} key={group.path}>
                <code>{group.path}</code>
                <p>{group.labels[language]}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className={`${styles.closeSection} guide-close-section`}>
        <div className={`${styles.contentInner} ${styles.closeInner}`}>
          <div>
            <span className={styles.kicker}>{copy.kicker}</span>
            <h2>
              <span className="redesign-guide-dark-title">{copy.closeTitle}</span>
            </h2>
            <p>{copy.closeText}</p>
            <p style={{ marginTop: 12, color: '#8fa5ba', fontSize: 13 }}>{copy.maintainText}</p>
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
