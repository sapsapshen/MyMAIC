'use client';

import { TopToolbar } from '@/components/top-toolbar';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';
import { usePathname } from 'next/navigation';

export function GlobalTopToolbar() {
  const { isReady, language, setLanguage } = useUiPreferences();
  const pathname = usePathname();

  if (!isReady) {
    return <header className="global-header global-header--loading" aria-hidden="true" />;
  }

  return (
    <TopToolbar
      currentPath={pathname}
      language={language}
      onLanguageChange={setLanguage}
      showThemeControls
    />
  );
}
