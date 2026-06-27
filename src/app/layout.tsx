import type { Metadata } from 'next';
import { Suspense } from 'react';
import './globals.css';
import './styles/90-redesign-global.css';
import '@/styles/themes/theme-vivid.css';
import '@/styles/themes/theme-dark.css';
import '@/styles/themes/theme-classic.css';
import '@/styles/themes/theme-high-contrast.css';
import '@/app/styles/25-classroom-themed-panels.css';
import { GlobalTopToolbar } from '@/components/global-top-toolbar';
import { GlobalRouteGuide } from '@/components/global-route-guide';
import { GlobalSiteLogo } from '@/components/global-site-logo';
import { GuideFocusManager } from '@/components/guide-focus-manager';
import { ThemeProvider } from '@/components/theme-provider';
import { ScrollManager } from '@/components/scroll-manager';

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
      <body className="mymaic-redesign-body">
        <ThemeProvider>
          <ScrollManager />
          <Suspense fallback={null}>
            <GuideFocusManager />
          </Suspense>
          <a className="skip-link" href="#main-content">
            Skip to main content
          </a>
          <GlobalSiteLogo />
          <GlobalTopToolbar />
          <Suspense fallback={null}>
            <GlobalRouteGuide />
          </Suspense>
          <div id="main-content" tabIndex={-1}>
            {children}
          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}
