import type { Metadata } from 'next';
import { Suspense } from 'react';
import './globals.css';
import './styles/90-redesign-global.css';
import '@/styles/themes/theme-vivid.css';
import '@/styles/themes/theme-high-contrast.css';
import '@/app/styles/25-classroom-themed-panels.css';
import './styles/96-classroom-focus-redesign.css';
import './styles/97-home-redesign.css';
import './styles/98-drexel-chrome.css';
import './styles/99-generation-preview-redesign.css';
import './styles/100-white-apple-renovation.css';
import './styles/101-unified-design-system.css';
import './styles/102-oscar-apple-gaps.css';
import './styles/103-liquid-glass.css';
import './styles/104-reference-theme-alignment.css';
import './styles/105-warm-refinement.css';
import './styles/106-high-contrast-strict.css';
import './styles/107-high-contrast-mop.css';
import './styles/108-local-demo-polish.css';
import { ConditionalChrome } from '@/components/conditional-chrome';
import { GuideFocusManager } from '@/components/guide-focus-manager';
import { ThemeProvider } from '@/components/theme-provider';
import { ScrollManager } from '@/components/scroll-manager';
import { GsapAutoReveal } from '@/components/gsap-reveal';

export const metadata: Metadata = {
  title: 'MyMAIC',
  description: 'Prototype implementation of a multi-agent interactive classroom.',
  icons: {
    icon: '/icon.png',
    apple: '/apple-icon.png',
    shortcut: '/icon.png',
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body className="mymaic-redesign-body" suppressHydrationWarning>
        <ThemeProvider>
          <ScrollManager />
          <Suspense fallback={null}>
            <GuideFocusManager />
          </Suspense>
          <a className="skip-link" href="#main-content">
            Skip to main content
          </a>
          <ConditionalChrome />
          <GsapAutoReveal />
          <div id="main-content" tabIndex={-1}>
            {children}
          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}
