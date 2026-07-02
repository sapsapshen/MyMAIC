'use client';

import Link from 'next/link';
import { useState, useEffect, useCallback, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  BookOpen,
  ChevronDown,
  Compass,
  CreditCard,
  GraduationCap,
  Grid3X3,
  LogIn,
  LogOut,
  Menu,
  Palette,
  Search,
  Settings,
  X,
  Globe2,
} from 'lucide-react';
import { SiteLogo } from '@/components/site-logo';
import { LiquidGlass } from '@/components/liquid-glass';
import { useThemeStore, type ThemeId } from '@/lib/store/theme';
import { useUiPreferences, type UiLanguage } from '@/lib/hooks/use-ui-preferences';

interface PlatformNavProps {
  locale?: UiLanguage;
  onLanguageChange?: (lang: UiLanguage) => void;
}

const NAV_COPY: Record<UiLanguage, {
  search: string;
  home: string;
  practice: string;
  explore: string;
  dashboard: string;
  pricing: string;
  signIn: string;
  signUp: string;
  settings: string;
  signOut: string;
  myLearning: string;
  menu: string;
  close: string;
  language: string;
  theme: string;
}> = {
  'zh-CN': {
    search: '搜索课程...',
    home: '首页',
    practice: '练习',
    explore: '探索',
    dashboard: '我的学习',
    pricing: '定价',
    signIn: '登录',
    signUp: '注册',
    settings: '设置',
    signOut: '退出',
    myLearning: '我的学习',
    menu: '菜单',
    close: '关闭',
    language: '语言',
    theme: '页面风格',
  },
  'en-US': {
    search: 'Search courses...',
    home: 'Home',
    practice: 'Practice',
    explore: 'Explore',
    dashboard: 'My Learning',
    pricing: 'Pricing',
    signIn: 'Sign In',
    signUp: 'Get Started',
    settings: 'Settings',
    signOut: 'Sign Out',
    myLearning: 'My Learning',
    menu: 'Menu',
    close: 'Close',
    language: 'Language',
    theme: 'Page style',
  },
  'es-ES': {
    search: 'Buscar cursos...',
    home: 'Inicio',
    practice: 'Practicar',
    explore: 'Explorar',
    dashboard: 'Mi Aprendizaje',
    pricing: 'Precios',
    signIn: 'Entrar',
    signUp: 'Comenzar',
    settings: 'Ajustes',
    signOut: 'Salir',
    myLearning: 'Mi Aprendizaje',
    menu: 'Menu',
    close: 'Cerrar',
    language: 'Idioma',
    theme: 'Estilo',
  },
};

const LANG_OPTIONS: Array<{ value: UiLanguage; short: string; full: string }> = [
  { value: 'zh-CN', short: '中', full: '中文' },
  { value: 'en-US', short: 'EN', full: 'English' },
  { value: 'es-ES', short: 'ES', full: 'Español' },
];

const THEME_OPTIONS: Array<{ value: ThemeId; labels: Record<UiLanguage, string> }> = [
  { value: 'vivid', labels: { 'zh-CN': '温暖', 'en-US': 'Warm', 'es-ES': 'Calido' } },
  { value: 'high-contrast', labels: { 'zh-CN': '高对比度', 'en-US': 'High Contrast', 'es-ES': 'Alto contraste' } },
];

const PROGRESS_STEPS: Array<{
  id: string;
  href: string;
  labels: Record<UiLanguage, string>;
  match: (pathname: string) => boolean;
}> = [
  { id: 'auth', href: '/auth', labels: { 'zh-CN': '登录', 'en-US': 'Sign in', 'es-ES': 'Entrar' }, match: (pathname) => pathname.startsWith('/auth') },
  { id: 'brief', href: '/practice', labels: { 'zh-CN': '目标', 'en-US': 'Goal', 'es-ES': 'Meta' }, match: (pathname) => pathname === '/' || pathname.startsWith('/practice') },
  { id: 'preview', href: '/pptx-preview', labels: { 'zh-CN': '预览', 'en-US': 'Preview', 'es-ES': 'Vista' }, match: (pathname) => pathname.startsWith('/pptx-preview') || pathname.startsWith('/generation-preview') },
  { id: 'mentor', href: '/mentor', labels: { 'zh-CN': '辅导', 'en-US': 'Tutor', 'es-ES': 'Tutor' }, match: (pathname) => pathname.startsWith('/mentor') || pathname.startsWith('/dashboard') || pathname.startsWith('/courses') || pathname.startsWith('/classroom') },
  { id: 'explore', href: '/explore', labels: { 'zh-CN': '探索', 'en-US': 'Explore', 'es-ES': 'Explorar' }, match: (pathname) => pathname.startsWith('/explore') },
  { id: 'pricing', href: '/pricing', labels: { 'zh-CN': '订阅', 'en-US': 'Plan', 'es-ES': 'Plan' }, match: (pathname) => pathname.startsWith('/pricing') },
  { id: 'theme', href: '/settings', labels: { 'zh-CN': '主题', 'en-US': 'Theme', 'es-ES': 'Tema' }, match: (pathname) => pathname.startsWith('/settings') },
];

export function PlatformNav({ locale = 'zh-CN', onLanguageChange }: PlatformNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const copy = NAV_COPY[locale] ?? NAV_COPY['zh-CN'];
  const { setLanguage: setPreferenceLanguage } = useUiPreferences();
  const { themeId, setTheme } = useThemeStore();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [authed, setAuthed] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const langMenuRef = useRef<HTMLDivElement | null>(null);
  const themeMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/session?lite=1', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        if (active) setAuthed(Boolean(data?.session?.authenticated));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const lockBodyScroll = useCallback((lock: boolean) => {
    document.body.style.overflow = lock ? 'hidden' : '';
  }, []);

  useEffect(() => {
    lockBodyScroll(mobileOpen);
    return () => lockBodyScroll(false);
  }, [mobileOpen, lockBodyScroll]);

  const closeOverlays = useCallback(() => {
    setLangOpen(false);
    setThemeOpen(false);
    setMobileOpen(false);
  }, []);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (langMenuRef.current && !langMenuRef.current.contains(target)) {
        setLangOpen(false);
      }
      if (themeMenuRef.current && !themeMenuRef.current.contains(target)) {
        setThemeOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLangOpen(false);
        setThemeOpen(false);
        setMobileOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const navItems = [
    { href: '/', label: copy.home, icon: <GraduationCap size={17} />, active: pathname === '/' },
    { href: '/practice', label: copy.practice, icon: <BookOpen size={17} />, active: pathname.startsWith('/practice') },
    { href: '/explore', label: copy.explore, icon: <Compass size={17} />, active: pathname.startsWith('/explore') },
    { href: '/mentor', label: copy.myLearning, icon: <Grid3X3 size={17} />, active: pathname.startsWith('/mentor') || pathname.startsWith('/dashboard') || pathname.startsWith('/courses') },
    { href: '/pricing', label: copy.pricing, icon: <CreditCard size={17} />, active: pathname.startsWith('/pricing') },
  ];

  const handleLangSelect = (lang: UiLanguage) => {
    setLangOpen(false);
    setPreferenceLanguage(lang);
    onLanguageChange?.(lang);
  };

  const handleThemeSelect = (nextTheme: ThemeId) => {
    setThemeOpen(false);
    setTheme(nextTheme);
  };

  const activeThemeLabel = THEME_OPTIONS.find((option) => option.value === themeId)?.labels[locale] ?? THEME_OPTIONS[0].labels[locale];
  const activeProgressId = PROGRESS_STEPS.find((step) => step.match(pathname || '/'))?.id;
  const searchInputStyle = themeId === 'high-contrast'
    ? { color: '#000000', WebkitTextFillColor: '#000000' }
    : undefined;

  return (
    <header className={`plat-chrome${scrolled ? ' plat-chrome--scrolled' : ''}`}>
      <nav className="plat-nav">
        <div className="plat-nav__inner">
          <Link href="/" className="plat-nav__brand" aria-label="MyMAIC" onClick={closeOverlays}>
            <SiteLogo variant="full" surface="default" withLink={false} className="plat-nav__logo" />
          </Link>

          <LiquidGlass
            backdropSelector=".plat-nav__inner"
            shape="pill"
            scale={35}
            blur={2}
            tint="linear-gradient(168deg, rgba(224, 242, 254, 0.5), rgba(186, 230, 253, 0.35), rgba(255, 255, 255, 0.2), rgba(125, 211, 252, 0.3))"
            highlightOpacity={0.4}
            className="plat-nav__search"
            contentClassName="plat-nav__search-field"
          >
            <Search className="plat-nav__search-icon" />
            <input
              className="plat-nav__search-input"
              type="text"
              placeholder={copy.search}
              aria-label={copy.search}
              style={searchInputStyle}
            />
          </LiquidGlass>

          <ul className="plat-nav__links">
            {navItems.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className={`plat-nav__link${item.active ? ' plat-nav__link--active' : ''}`}
                  aria-current={item.active ? 'page' : undefined}
                  onClick={closeOverlays}
                >
                  {item.icon}
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>

          <div className="plat-nav__dropdown" ref={langMenuRef}>
            <button
              type="button"
              className="plat-nav__select-trigger"
              onClick={() => {
                setLangOpen((open) => !open);
                setThemeOpen(false);
              }}
              aria-haspopup="menu"
              aria-expanded={langOpen}
              aria-label={copy.language}
            >
              <Globe2 size={15} />
              <span>{LANG_OPTIONS.find((option) => option.value === locale)?.short ?? '中'}</span>
              <ChevronDown size={13} />
            </button>
            {langOpen ? (
              <div className="plat-nav__menu" role="menu">
                {LANG_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={`plat-nav__menu-item${locale === option.value ? ' plat-nav__menu-item--active' : ''}`}
                    onClick={() => handleLangSelect(option.value)}
                    role="menuitem"
                  >
                    {option.full}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div className="plat-nav__dropdown" ref={themeMenuRef}>
            <button
              type="button"
              className="plat-nav__select-trigger plat-nav__select-trigger--theme"
              onClick={() => {
                setThemeOpen((open) => !open);
                setLangOpen(false);
              }}
              aria-haspopup="menu"
              aria-expanded={themeOpen}
              aria-label={copy.theme}
            >
              <Palette size={15} />
              <span>{activeThemeLabel}</span>
              <ChevronDown size={13} />
            </button>
            {themeOpen ? (
              <div className="plat-nav__menu" role="menu">
                {THEME_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={`plat-nav__menu-item${themeId === option.value ? ' plat-nav__menu-item--active' : ''}`}
                    onClick={() => handleThemeSelect(option.value)}
                    role="menuitem"
                  >
                    {option.labels[locale]}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div className="plat-nav__actions">
            {authed ? (
              <Link href="/dashboard" className="plat-nav__avatar" aria-label={copy.dashboard} onClick={closeOverlays}>
                M
              </Link>
            ) : (
              <>
                <Link
                  href={`/auth?redirect=${encodeURIComponent(pathname || '/')}`}
                  className="plat-nav__link"
                  onClick={closeOverlays}
                >
                  <LogIn size={16} />
                  {copy.signIn}
                </Link>
                <Link href="/pricing" className="plat-nav__cta" onClick={closeOverlays}>
                  {copy.signUp}
                </Link>
              </>
            )}
            <button
              type="button"
              className="plat-nav__hamburger"
              onClick={() => setMobileOpen(true)}
              aria-label={copy.menu}
            >
              <Menu size={22} />
            </button>
          </div>
        </div>
      </nav>

      <div className="plat-progress" aria-label="Workflow progress">
        <LiquidGlass
          backdropSelector=".plat-chrome"
          shape="capsule"
          scale={28}
          blur={1}
          tint="linear-gradient(168deg, rgba(235, 245, 255, 0.5), rgba(210, 230, 250, 0.35), rgba(245, 250, 255, 0.3), rgba(220, 235, 250, 0.35))"
          highlightOpacity={0.4}
          className="plat-progress__rail"
          contentClassName="plat-progress__rail-inner"
        >
          {PROGRESS_STEPS.map((step, index) => {
            const active = step.id === activeProgressId;
            return (
              <Link
                key={step.id}
                href={step.href}
                className={`plat-progress__step${active ? ' plat-progress__step--active' : ''}`}
                aria-current={active ? 'step' : undefined}
                onClick={closeOverlays}
              >
                <span>{String(index + 1).padStart(2, '0')}</span>
                {step.labels[locale]}
              </Link>
            );
          })}
        </LiquidGlass>
      </div>

      <div
        className={`plat-mobile-drawer__overlay${mobileOpen ? ' plat-mobile-drawer__overlay--visible' : ''}`}
        onClick={() => setMobileOpen(false)}
        aria-hidden="true"
      />

      <aside className={`plat-mobile-drawer${mobileOpen ? ' plat-mobile-drawer--open' : ''}`}>
        <div className="plat-mobile-drawer__header">
          <Link href="/" className="plat-nav__brand" aria-label="MyMAIC" onClick={() => setMobileOpen(false)}>
            <SiteLogo variant="full" surface="default" withLink={false} className="plat-nav__logo" />
          </Link>
          <button className="plat-mobile-drawer__close" onClick={() => setMobileOpen(false)} aria-label={copy.close}>
            <X size={20} />
          </button>
        </div>
        <ul className="plat-mobile-drawer__nav">
          {navItems.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className={`plat-mobile-drawer__link${item.active ? ' plat-mobile-drawer__link--active' : ''}`}
                onClick={() => setMobileOpen(false)}
              >
                {item.icon}
                {item.label}
              </Link>
            </li>
          ))}
          <li>
            <Link href="/settings" className="plat-mobile-drawer__link" onClick={() => setMobileOpen(false)}>
              <Settings size={18} />
              {copy.settings}
            </Link>
          </li>
        </ul>
        <div className="plat-mobile-drawer__footer">
          {authed ? (
            <button
              className="plat-mobile-drawer__link"
              onClick={() => {
                fetch('/api/auth/logout', { method: 'POST', cache: 'no-store' }).then(() => {
                  setAuthed(false);
                  router.refresh();
                });
              }}
            >
              <LogOut size={18} />
              {copy.signOut}
            </button>
          ) : (
            <>
              <Link
                href={`/auth?redirect=${encodeURIComponent(pathname || '/')}`}
                className="plat-mobile-drawer__link plat-mobile-drawer__link--framed"
                onClick={() => setMobileOpen(false)}
              >
                <LogIn size={16} />
                {copy.signIn}
              </Link>
              <Link href="/pricing" className="plat-nav__cta plat-mobile-drawer__cta" onClick={() => setMobileOpen(false)}>
                {copy.signUp}
              </Link>
            </>
          )}
        </div>
      </aside>
    </header>
  );
}
