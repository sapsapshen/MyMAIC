'use client';

import { usePathname } from 'next/navigation';
import { PlatformNav } from '@/components/platform-nav';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';

/**
 * Routes that render PlatformNav themselves.
 */
// /classes renders its own PlatformNav (it needs the page's language switch),
// so the layout must not paint a second one above it.
const SELF_CHROME_PATHS = ['/', '/practice', '/dashboard', '/classes'];

function rendersOwnChrome(pathname: string): boolean {
  return SELF_CHROME_PATHS.some((p) => pathname === p);
}

export function ConditionalChrome() {
  const pathname = usePathname();
  const { isReady, language, setLanguage } = useUiPreferences();

  if (rendersOwnChrome(pathname)) {
    return null;
  }

  return <PlatformNav locale={isReady ? language : 'zh-CN'} onLanguageChange={setLanguage} />;
}
