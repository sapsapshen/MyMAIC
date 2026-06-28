'use client';

import Link from 'next/link';
import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { AuthSessionView } from '@/lib/account';
import { useThemeStore, type ThemeId } from '@/lib/store/theme';
import type { UiLanguage } from '@/lib/hooks/use-ui-preferences';
import { SiteLogo } from '@/components/site-logo';

interface TopToolbarProps {
  currentPath: string;
  language: UiLanguage;
  onLanguageChange: (lang: UiLanguage) => void;
  showThemeControls?: boolean;
}

const THEME_SEQUENCE: ThemeId[] = ['classic', 'dark', 'high-contrast', 'vivid'];

const THEME_LABELS: Record<UiLanguage, Record<ThemeId, string>> = {
  'zh-CN': { vivid: '鲜艳', dark: '暗色', classic: '古朴', 'high-contrast': '高对比' },
  'en-US': { vivid: 'Vivid', dark: 'Dark', classic: 'Classic', 'high-contrast': 'Contrast' },
  'es-ES': { vivid: 'Vivido', dark: 'Oscuro', classic: 'Clasico', 'high-contrast': 'Contraste' },
};

const AUTH_LABELS: Record<UiLanguage, { signIn: string; signOut: string; account: string; loading: string }> = {
  'zh-CN': {
    signIn: '登录',
    signOut: '退出',
    account: '账号',
    loading: '读取中',
  },
  'en-US': {
    signIn: 'Sign In',
    signOut: 'Sign Out',
    account: 'Account',
    loading: 'Loading',
  },
  'es-ES': {
    signIn: 'Entrar',
    signOut: 'Salir',
    account: 'Cuenta',
    loading: 'Cargando',
  },
};

const HEADER_COPY: Record<UiLanguage, {
  navigation: string;
  theme: string;
  account: string;
  workspace: string;
  classroom: string;
  explore: string;
  guide: string;
  home: string;
  pricing: string;
  settings: string;
  practice: string;
  myLearning: string;
}> = {
  'zh-CN': {
    navigation: '主导航',
    theme: '主题',
    account: '账号操作',
    workspace: '工作台',
    classroom: '课堂',
    explore: '探索',
    guide: '引导',
    home: '首页',
    pricing: '定价',
    settings: '设置',
    practice: '练习',
    myLearning: '我的学习',
  },
  'en-US': {
    navigation: 'Primary navigation',
    theme: 'Theme',
    account: 'Account controls',
    workspace: 'Workspace',
    classroom: 'Classroom',
    explore: 'Explore',
    guide: 'Guide',
    home: 'Home',
    pricing: 'Pricing',
    settings: 'Settings',
    practice: 'Practice',
    myLearning: 'My Learning',
  },
  'es-ES': {
    navigation: 'Navegacion principal',
    theme: 'Tema',
    account: 'Controles de cuenta',
    workspace: 'Panel',
    classroom: 'Aula',
    explore: 'Explorar',
    guide: 'Guia',
    home: 'Inicio',
    pricing: 'Precios',
    settings: 'Ajustes',
    practice: 'Práctica',
    myLearning: 'Mi Aprendizaje',
  },
};

const LANG_OPTIONS: Array<{ value: UiLanguage; short: string; full: string }> = [
  { value: 'zh-CN', short: '中', full: '中文' },
  { value: 'en-US', short: 'EN', full: 'English' },
  { value: 'es-ES', short: 'ES', full: 'Español' },
];

export function TopToolbar({ currentPath, language, onLanguageChange, showThemeControls = true }: TopToolbarProps) {
  const router = useRouter();
  const { themeId, setTheme } = useThemeStore();
  const [session, setSession] = useState<AuthSessionView | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [logoutLoading, setLogoutLoading] = useState(false);
  const resolvedThemeId: ThemeId = themeId;
  const labels = THEME_LABELS[language] ?? THEME_LABELS['en-US'];
  const auth = AUTH_LABELS[language] ?? AUTH_LABELS['en-US'];
  const copy = HEADER_COPY[language] ?? HEADER_COPY['en-US'];

  const [langDropdownOpen, setLangDropdownOpen] = useState(false);

  const isWorkspaceActive =
    currentPath === '/mentor'
    || currentPath === '/mentor'
    || currentPath.startsWith('/generation-preview')
    || currentPath.startsWith('/pptx-preview');
  const isClassroomActive = currentPath.startsWith('/classroom');

  const hasPaidAccess = Boolean(session?.user?.entitlements?.length);

  function handleWorkspaceClick(e: React.MouseEvent) {
    if (sessionLoading) {
      e.preventDefault();
      return;
    }
    if (!session?.authenticated) {
      e.preventDefault();
      router.push(`/auth?redirect=${encodeURIComponent('/mentor')}`);
      return;
    }
    if (!hasPaidAccess) {
      e.preventDefault();
      router.push('/pricing?source=workspace');
    }
  }

  const navItems = [
    { href: '/', label: copy.home, active: currentPath === '/', onClick: undefined as React.MouseEventHandler | undefined },
    { href: '/practice', label: copy.practice, active: currentPath.startsWith('/practice'), onClick: undefined as React.MouseEventHandler | undefined },
    { href: '/explore', label: copy.explore, active: currentPath.startsWith('/explore'), onClick: undefined },
    {
      href: '/mentor',
      label: copy.myLearning,
      active: isWorkspaceActive,
      onClick: handleWorkspaceClick,
    },
    { href: '/pricing', label: copy.pricing, active: currentPath.startsWith('/pricing'), onClick: undefined },
    ...(isClassroomActive
      ? [{ href: currentPath, label: copy.classroom, active: true, onClick: undefined as React.MouseEventHandler | undefined }]
      : []),
  ];

  const accountLabel = useMemo(() => {
    if (sessionLoading) {
      return auth.loading;
    }

    if (!session?.authenticated || !session.user) {
      return auth.account;
    }

    return session.user.displayName || session.user.email;
  }, [auth.account, auth.loading, session, sessionLoading]);

  useEffect(() => {
    let active = true;

    async function loadSession() {
      setSessionLoading(true);
      try {
        const response = await fetch('/api/auth/session', { cache: 'no-store' });
        const payload = await response.json().catch(() => null) as { session?: AuthSessionView } | null;
        if (active) {
          setSession(payload?.session ?? null);
        }
      } finally {
        if (active) {
          setSessionLoading(false);
        }
      }
    }

    void loadSession();

    return () => {
      active = false;
    };
  }, [currentPath]);

  async function handleLogout() {
    if (logoutLoading) {
      return;
    }

    setLogoutLoading(true);

    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        cache: 'no-store',
      });
      setSession({
        authenticated: false,
        user: null,
        subscriptions: [],
        recentOrders: [],
      });
      router.refresh();
      if (currentPath.startsWith('/pricing')) {
        router.push('/pricing');
      }
    } finally {
      setLogoutLoading(false);
    }
  }

  function cycleTheme() {
    const currentIndex = THEME_SEQUENCE.indexOf(resolvedThemeId);
    const nextTheme = THEME_SEQUENCE[(currentIndex + 1) % THEME_SEQUENCE.length] ?? 'classic';
    setTheme(nextTheme);
  }

  return (
    <header className="global-header">
      <div className="global-header__inner">
        <div className="global-header__logo" aria-label="MyMAIC logo">
          <SiteLogo variant="full" withLink={false} className="global-header__logo-img" />
        </div>

        <nav className="global-header__nav" aria-label={copy.navigation}>
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`global-header__nav-link${item.active ? ' global-header__nav-link--active' : ''}`}
              aria-current={item.active ? 'page' : undefined}
              onClick={item.onClick}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="global-header__controls">
          <div className="global-header__language" role="group" aria-label="Language" style={{ position: 'relative' }}>
            <button
              type="button"
              className="global-header__lang-trigger"
              onClick={() => setLangDropdownOpen(!langDropdownOpen)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 10px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.8)', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}
            >
              <span className="global-header__lang-dot" aria-hidden="true" />
              <span>{LANG_OPTIONS.find(o => o.value === language)?.short ?? 'EN'}</span>
              <span className="global-header__chevron" aria-hidden="true" />
            </button>
            {langDropdownOpen && (
              <div style={{ position: 'absolute', top: '100%', right: 0, marginTop: '4px', minWidth: '120px', background: 'rgba(26,26,30,0.98)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '10px', padding: '4px', zIndex: 200, boxShadow: '0 8px 24px rgba(0,0,0,0.4)' }}>
                {LANG_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => { onLanguageChange(option.value); setLangDropdownOpen(false); }}
                    style={{ display: 'block', width: '100%', padding: '8px 12px', border: 'none', borderRadius: '6px', background: language === option.value ? 'rgba(201,162,39,0.15)' : 'transparent', color: language === option.value ? '#c9a227' : 'rgba(255,255,255,0.8)', fontSize: '13px', fontWeight: language === option.value ? 700 : 500, cursor: 'pointer', textAlign: 'left' }}
                  >
                    {option.full}
                  </button>
                ))}
              </div>
            )}
          </div>

          {showThemeControls ? (
            <button type="button" className="global-header__theme-btn" onClick={cycleTheme} aria-label={copy.theme}>
              <span className="global-header__theme-icon" aria-hidden="true">◐</span>
              <span>{labels[resolvedThemeId]}</span>
            </button>
          ) : null}

          <div className="global-header__account" role="group" aria-label={copy.account}>
            <span className="global-header__account-label" title={accountLabel}>{accountLabel}</span>
            {session?.authenticated ? (
              <button
                type="button"
                className="global-header__account-btn"
                onClick={() => {
                  void handleLogout();
                }}
                disabled={logoutLoading}
              >
                {auth.signOut}
              </button>
            ) : (
              <Link
                href={`/auth?redirect=${encodeURIComponent(currentPath || '/pricing')}`}
                className="global-header__account-btn"
              >
                {auth.signIn}
              </Link>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
