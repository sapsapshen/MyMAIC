'use client';

import { usePathname } from 'next/navigation';
import { PlatformNav } from '@/components/platform-nav';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';

/**
 * Pages that use the PlatformNav/PlatformFooter layout
 * instead of the legacy GlobalTopToolbar.
 */
const PLATFORM_PATHS = ['/', '/practice', '/courses', '/dashboard'];

function isPlatformRoute(pathname: string): boolean {
  return PLATFORM_PATHS.some(
    (p) => pathname === p || pathname.startsWith('/courses/'),
  );
}

export function ConditionalChrome() {
  const pathname = usePathname();
  const { isReady, language, setLanguage } = useUiPreferences();

  if (isPlatformRoute(pathname)) {
    return null;
  }

  return <PlatformNav locale={isReady ? language : 'zh-CN'} onLanguageChange={setLanguage} />;
}
