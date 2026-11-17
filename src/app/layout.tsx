import type { Metadata } from 'next';
import { Suspense } from 'react';
/*
 * CSS Cascade Layer Strategy
 * ──────────────────────────
 * Layer order (lowest → highest priority): tokens, base, components, pages, overrides
 * Defined in: src/styles/layers.css (imported first via globals.css)
 *
 * All existing numeric-prefix stylesheets (00–114) are UNLAYERED, meaning they
 * retain full cascade priority and are unaffected by the layer system.
 * New CSS should be added into the appropriate @layer to benefit from
 * predictable ordering. See src/styles/tokens-unified.css for the token
 * namespace map (foundation / --uds-* / --mc-*).
 */
import './globals.css';
import './styles/90-redesign-global.css';
import '@/app/styles/25-classroom-themed-panels.css';
import './styles/96-classroom-focus-redesign.css';
import './styles/97-home-redesign.css';
import './styles/98-drexel-chrome.css';
import './styles/99-generation-preview-redesign.css';
import './styles/100-white-apple-renovation.css';
import './styles/101-unified-design-system.css';
import './styles/102-oscar-apple-gaps.css';
import './styles/104-reference-theme-alignment.css';
import './styles/105-warm-refinement.css';
import './styles/108-local-demo-polish.css';
import './styles/110-home-command-center.css';
import './styles/111-route-quality-pass.css';
import './styles/112-site-system.css';
import './styles/115-apple-design-system.css';
/*
 * MyMAIC dual-theme design system.
 * legacy-aliases.css re-points the frozen legacy families (--ss-*, --uds-*,
 * --drexel-*, --uni-*, plus the --plat-* names the themes do not own) at the
 * themed --c-* namespace, so a legacy rule still resolves to the active theme.
 * The two theme files are imported LAST and are unlayered so they win the
 * cascade over the legacy unlayered stack.
 */
import '@/styles/design-system/legacy-aliases.css';
import '@/styles/design-system/theme-campus-light.css';
import '@/styles/design-system/theme-charter-navy.css';
/* chrome.css last: the shared chrome (nav, rail, drawer, brand, footer) has
   one presentation source, painted from the themed --c-* tokens. */
import '@/styles/design-system/chrome.css';
import { ConditionalChrome } from '@/components/conditional-chrome';
import { GuideFocusManager } from '@/components/guide-focus-manager';
import { IslandHost } from '@/components/island/island-host';
import { StudyCompanionDock } from '@/components/companion/study-companion-dock';
import { ThemeProvider } from '@/components/theme-provider';
import { ScrollManager } from '@/components/scroll-manager';
import { GsapAutoReveal } from '@/components/gsap-reveal';
import { getSiteUrl } from '@/lib/site';

/**
 * 站点级元数据。metadataBase 让所有相对 OG/canonical 地址在生产域名下解析，
 * 而不是回落到 localhost；子路由可以覆盖 title/description，但不需要重复站点名。
 */
export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: {
    default: 'MyMAIC · AI 教学工作台',
    template: '%s · MyMAIC',
  },
  description:
    'MyMAIC 教学工作台：把真实教学目标变成可运行的多智能体互动课堂，课后继续答疑、诊断与复习辅导。',
  applicationName: 'MyMAIC',
  authors: [{ name: 'MyMAIC' }],
  creator: 'MyMAIC',
  keywords: ['AI 教学', '课堂生成', '教师备课', '多智能体课堂', 'AI 教育', 'MyMAIC'],
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1,
    },
  },
  openGraph: {
    type: 'website',
    locale: 'zh_CN',
    siteName: 'MyMAIC',
    title: 'MyMAIC · AI 教学工作台',
    description:
      '把一句教学目标变成结构、讲义、互动与课后辅导都可运行的课堂。',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'MyMAIC · AI 教学工作台',
    description:
      '把一句教学目标变成结构、讲义、互动与课后辅导都可运行的课堂。',
  },
  icons: {
    icon: '/icon.png',
    apple: '/apple-icon.png',
    shortcut: '/icon.png',
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN" data-theme="campus-light" suppressHydrationWarning>
      <body className="mymaic-redesign-body" suppressHydrationWarning>
        {/*
          主题必须在首次绘制前落到 <html>：整套 chrome 规则都以 html[data-theme]
          为前缀，晚一步（等 React effect）首屏就会按未主题化级联排版，导航与进度条
          落地时把正文整体推下去几百像素。
        */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var s=JSON.parse(localStorage.getItem('mymaic-theme')||'{}').state.themeId;document.documentElement.setAttribute('data-theme',s==='charter-navy'?'charter-navy':'campus-light')}catch(e){document.documentElement.setAttribute('data-theme','campus-light')}`,
          }}
        />
        <ThemeProvider>
          {/*
            灵动岛（islandcn）宿主：全站唯一的任务活动栈。它渲染在 ThemeProvider 内、
            各路由之外，页面只镜像自己已有的状态，不接管任何轮询或跳转逻辑。
          */}
          <IslandHost>
            <ScrollManager />
            <Suspense fallback={null}>
              <GuideFocusManager />
            </Suspense>
            <a className="skip-link" href="#main-content">
              跳到主要内容
            </a>
            <ConditionalChrome />
            <GsapAutoReveal />
            <div id="main-content" tabIndex={-1}>
              {children}
            </div>
            {/*
              Study-Mate 学习伴侣 Agent 的呈现层：常驻所有页面右下角。
              刻意放在 ConditionalChrome 之外 —— 后者在 /、/practice、/dashboard
              会返回 null（这些路由自渲染 chrome），而伴侣角色必须全站可见。
            */}
            <StudyCompanionDock />
          </IslandHost>
        </ThemeProvider>
      </body>
    </html>
  );
}
