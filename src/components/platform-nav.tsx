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
  Library,
  Users,
  LogIn,
  LogOut,
  Menu,
  Palette,
  Settings,
  X,
  Globe2,
  Search,
  ListTree,
} from 'lucide-react';
import { SiteLogo } from '@/components/site-logo';
import { useThemeStore, type ThemeId } from '@/lib/store/theme';
import { useUiPreferences, type UiLanguage } from '@/lib/hooks/use-ui-preferences';

interface PlatformNavProps {
  locale?: UiLanguage;
  onLanguageChange?: (lang: UiLanguage) => void;
}

const NAV_COPY: Record<UiLanguage, {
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
  classes: string;
  sils: string;
  menu: string;
  close: string;
  language: string;
  theme: string;
}> = {
  'zh-CN': {
    home: '首页',
    practice: '练习',
    explore: '探索',
    dashboard: '我的学习',
    pricing: '定价',
    signIn: '登录',
    signUp: '注册',
    settings: '设置',
    signOut: '退出登录',
    myLearning: '我的学习',
    classes: '班级',
    sils: '超智空间',
    menu: '菜单',
    close: '关闭',
    language: '语言',
    theme: '页面风格',
  },
  'en-US': {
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
    classes: 'Classes',
    sils: '超智空间',
    menu: 'Menu',
    close: 'Close',
    language: 'Language',
    theme: 'Page style',
  },
  'es-ES': {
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
    classes: 'Clases',
    sils: '超智空间',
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
  { value: 'campus-light', labels: { 'zh-CN': '校园明亮', 'en-US': 'Campus Light', 'es-ES': 'Campus claro' } },
  { value: 'charter-navy', labels: { 'zh-CN': '宪章海军', 'en-US': 'Charter Navy', 'es-ES': 'Azul marino' } },
];

const PROGRESS_STEPS: Array<{
  id: string;
  href: string;
  labels: Record<UiLanguage, string>;
  match: (pathname: string) => boolean;
}> = [
  {
    id: 'brief',
    href: '/practice',
    labels: { 'zh-CN': '目标', 'en-US': 'Goal', 'es-ES': 'Meta' },
    match: (pathname) => pathname.startsWith('/practice'),
  },
  {
    id: 'preview',
    href: '/pptx-preview',
    labels: { 'zh-CN': '预览', 'en-US': 'Preview', 'es-ES': 'Vista' },
    match: (pathname) => pathname.startsWith('/pptx-preview') || pathname.startsWith('/generation-preview'),
  },
  {
    id: 'classrooms',
    href: '/dashboard',
    labels: { 'zh-CN': '课堂', 'en-US': 'Classrooms', 'es-ES': 'Aulas' },
    match: (pathname) => pathname.startsWith('/dashboard') || pathname.startsWith('/classroom'),
  },
  {
    id: 'mentor',
    href: '/mentor',
    labels: { 'zh-CN': '辅导', 'en-US': 'Tutor', 'es-ES': 'Tutoría' },
    match: (pathname) => pathname.startsWith('/mentor'),
  },
  {
    id: 'explore',
    href: '/explore',
    labels: { 'zh-CN': '探索', 'en-US': 'Explore', 'es-ES': 'Explorar' },
    match: (pathname) => pathname.startsWith('/explore'),
  },
];

const SILS_PROGRESS_STEPS: Array<{
  id: string;
  href: string;
  labels: Record<UiLanguage, string>;
}> = [
  { id: 'contents', href: '/learn#contents', labels: { 'zh-CN': '全书目录', 'en-US': 'Contents', 'es-ES': 'Índice' } },
  { id: 'paths', href: '/learn#paths', labels: { 'zh-CN': '阅读路径', 'en-US': 'Paths', 'es-ES': 'Rutas' } },
  { id: 'practice', href: '/learn#practice', labels: { 'zh-CN': '真实任务库', 'en-US': 'Tasks', 'es-ES': 'Tareas' } },
  { id: 'contribute', href: '/learn#contribute', labels: { 'zh-CN': '社区共建', 'en-US': 'Community', 'es-ES': 'Comunidad' } },
  { id: 'courses', href: '/learn/courses', labels: { 'zh-CN': '延伸课程', 'en-US': 'Courses', 'es-ES': 'Cursos' } },
  { id: 'cases', href: '/learn/cases', labels: { 'zh-CN': '场景方案', 'en-US': 'Scenarios', 'es-ES': 'Escenarios' } },
  { id: 'start', href: '/learn#chapter-1', labels: { 'zh-CN': '开始阅读', 'en-US': 'Start reading', 'es-ES': 'Empezar' } },
];

const SILS_TOOL_COPY: Record<UiLanguage, { search: string; toc: string }> = {
  'zh-CN': { search: '搜索全书', toc: '本章目录' },
  'en-US': { search: 'Search book', toc: 'Chapter TOC' },
  'es-ES': { search: 'Buscar', toc: 'Índice cap.' },
};

export function PlatformNav({ locale = 'zh-CN', onLanguageChange }: PlatformNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const copy = NAV_COPY[locale] ?? NAV_COPY['zh-CN'];
  const { setLanguage: setPreferenceLanguage } = useUiPreferences();
  const { themeId, setTheme } = useThemeStore();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [authed, setAuthed] = useState(false);
  const [accountName, setAccountName] = useState('');
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const langMenuRef = useRef<HTMLDivElement | null>(null);
  const themeMenuRef = useRef<HTMLDivElement | null>(null);
  const avatarMenuRef = useRef<HTMLDivElement | null>(null);

  const [learnHash, setLearnHash] = useState('');
  const isLearnRoute = (pathname || '').startsWith('/learn');

  const [silsLang, setSilsLang] = useState<'zh' | 'en' | 'es'>('zh');
  const silsSwitchIntentRef = useRef(0);

  useEffect(() => {
    if (!isLearnRoute) return;
    const short = (l: string): 'zh' | 'en' | 'es' => (l.startsWith('en') ? 'en' : l.startsWith('es') ? 'es' : 'zh');
    try {
      const saved = localStorage.getItem('SILS.language');
      if (saved) setSilsLang(short(saved));
    } catch { /* ignore */ }
    let unsub: (() => void) | undefined;
    let attempts = 0;
    const timer = window.setInterval(() => {
      attempts += 1;
      const w = window as unknown as { MSI18N?: { lang: string; on?: (fn: () => void) => () => void } };
      if (w.MSI18N) {
        setSilsLang(short(w.MSI18N.lang));
        if (!unsub && typeof w.MSI18N.on === 'function') {
          unsub = w.MSI18N.on(() => setSilsLang(short(w.MSI18N!.lang)));
        }
      }
      if ((unsub || attempts >= 30) && timer) window.clearInterval(timer);
    }, 250);
    const onCustomLang = (ev: Event) => {
      const d = (ev as CustomEvent).detail;
      if (d === 'zh' || d === 'en' || d === 'es') setSilsLang(d);
    };
    window.addEventListener('sils:lang-changed', onCustomLang);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('sils:lang-changed', onCustomLang);
      if (unsub) unsub();
    };
  }, [isLearnRoute]);

  useEffect(() => {
    if (!isLearnRoute) return;
    const syncHash = () => setLearnHash(window.location.hash || '');
    syncHash();
    window.addEventListener('hashchange', syncHash);
    window.addEventListener('popstate', syncHash);
    return () => {
      window.removeEventListener('hashchange', syncHash);
      window.removeEventListener('popstate', syncHash);
    };
  }, [isLearnRoute, pathname]);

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
        if (!active) return;
        setAuthed(Boolean(data?.session?.authenticated));
        const user = data?.session?.user;
        setAccountName(user?.displayName || user?.email || '');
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
    setAvatarOpen(false);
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
      if (avatarMenuRef.current && !avatarMenuRef.current.contains(target)) {
        setAvatarOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLangOpen(false);
        setThemeOpen(false);
        setAvatarOpen(false);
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
    { href: '/mentor', label: copy.myLearning, icon: <Grid3X3 size={17} />, active: pathname.startsWith('/mentor') || pathname.startsWith('/dashboard') },
    { href: '/classes', label: copy.classes, icon: <Users size={17} />, active: pathname.startsWith('/classes') },
    { href: '/explore', label: copy.explore, icon: <Compass size={17} />, active: pathname.startsWith('/explore') },
    { href: '/learn', label: copy.sils, icon: <Library size={17} />, active: pathname.startsWith('/learn') },
    { href: '/pricing', label: copy.pricing, icon: <CreditCard size={17} />, active: pathname.startsWith('/pricing') },
  ];

  const switchSilsLanguage = useCallback((code: 'zh' | 'en' | 'es') => {
    const w = window as unknown as { __silsLang?: (c: string) => void };
    if (w.__silsLang) {
      w.__silsLang(code);
      return;
    }
    const uiLang: UiLanguage = code === 'en' ? 'en-US' : code === 'es' ? 'es-ES' : 'zh-CN';
    setSilsLang(code);
    try { localStorage.setItem('SILS.language', code); } catch { /* ignore */ }
    setPreferenceLanguage(uiLang);
    onLanguageChange?.(uiLang);
    const intentId = ++silsSwitchIntentRef.current;
    const deadline = Date.now() + 60000;
    const attempt = async () => {
      if (intentId !== silsSwitchIntentRef.current || Date.now() > deadline) return;
      const ww = window as unknown as { MSI18N?: { set: (c: string) => Promise<unknown>; lang: string }; AssetLoader?: unknown };
      if (ww.MSI18N && (code === 'zh' || ww.AssetLoader)) {
        try {
          await ww.MSI18N.set(code);
          if (ww.MSI18N.lang === code || intentId !== silsSwitchIntentRef.current) return;
        } catch { /* retry */ }
      }
      if (intentId !== silsSwitchIntentRef.current) return;
      window.setTimeout(attempt, 400);
    };
    void attempt();
  }, [setPreferenceLanguage, onLanguageChange]);

  const handleLangSelect = (lang: UiLanguage) => {
    setLangOpen(false);
    if (isLearnRoute) {
      const code = lang === 'en-US' ? 'en' : lang === 'es-ES' ? 'es' : 'zh';
      switchSilsLanguage(code);
      return;
    }
    setPreferenceLanguage(lang);
    onLanguageChange?.(lang);
  };

  const handleThemeSelect = (nextTheme: ThemeId) => {
    setThemeOpen(false);
    setTheme(nextTheme);
  };

  const handleSignOut = useCallback(() => {
    setSigningOut(true);
    fetch('/api/auth/logout', { method: 'POST', cache: 'no-store' })
      .catch(() => {})
      .finally(() => {
        setSigningOut(false);
        setAuthed(false);
        setAccountName('');
        setAvatarOpen(false);
        router.refresh();
      });
  }, [router]);

  const avatarInitial = accountName.trim().charAt(0).toUpperCase() || 'M';

  const activeThemeLabel = THEME_OPTIONS.find((option) => option.value === themeId)?.labels[locale] ?? THEME_OPTIONS[0].labels[locale];
  const activeProgressId = PROGRESS_STEPS.find((step) => step.match(pathname || '/'))?.id;

  const silsActiveProgressId = (() => {
    const p = pathname || '/learn';
    if (p.startsWith('/learn/courses')) return 'courses';
    if (p.startsWith('/learn/cases')) return 'cases';
    if (p !== '/learn' && p !== '/learn/') return '';
    const h = (learnHash || '').replace(/^#/, '').toLowerCase();
    if (h === 'contents') return 'contents';
    if (h.startsWith('paths')) return 'paths';
    if (h === 'practice') return 'practice';
    if (h === 'contribute' || h === 'community') return 'contribute';
    if (h.startsWith('chapter-')) return 'contents';
    return '';
  })();

  const handleSilsStepClick = (event: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    closeOverlays();
    if (!href.includes('#')) return;
    const targetHash = href.slice(href.indexOf('#'));
    if (pathname === '/learn' || pathname === '/learn/') {
      event.preventDefault();
      const fullTarget = '/learn' + targetHash;
      setLearnHash(targetHash);
      if (window.location.hash === targetHash) {
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      } else {
        window.history.pushState(null, '', fullTarget);
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      }
    }
    // On /learn/* subpages a normal navigation to /learn#... lets paper.js boot into the hash view.
  };

  const triggerSilsTool = (buttonId: string) => {
    const btn = document.getElementById(buttonId) as HTMLButtonElement | null;
    if (btn) {
      btn.click();
    } else {
      window.location.href = '/learn';
    }
  };

  return (
    <>
      <header className={`plat-chrome${scrolled ? ' plat-chrome--scrolled' : ''}`}>
      <nav className="plat-nav">
        <div className="plat-nav__inner">
          <Link href="/" className="plat-nav__brand" aria-label="MyMAIC" onClick={closeOverlays}>
            <SiteLogo variant="full" withLink={false} className="plat-nav__logo" />
          </Link>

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
              <span suppressHydrationWarning>
                {LANG_OPTIONS.find((option) => option.value === locale)?.short ?? '中'}
              </span>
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
              <div className="plat-nav__dropdown" ref={avatarMenuRef}>
                <button
                  type="button"
                  className="plat-nav__avatar"
                  onClick={() => {
                    setAvatarOpen((open) => !open);
                    setLangOpen(false);
                    setThemeOpen(false);
                  }}
                  aria-haspopup="menu"
                  aria-expanded={avatarOpen}
                  aria-label={accountName || copy.dashboard}
                  title={accountName || undefined}
                >
                  {avatarInitial}
                </button>
                {avatarOpen ? (
                  <div className="plat-nav__menu plat-nav__menu--account" role="menu">
                    <Link
                      href="/dashboard"
                      className="plat-nav__menu-item"
                      role="menuitem"
                      onClick={closeOverlays}
                    >
                      <Grid3X3 size={15} />
                      {copy.myLearning}
                    </Link>
                    <Link
                      href="/settings"
                      className="plat-nav__menu-item"
                      role="menuitem"
                      onClick={closeOverlays}
                    >
                      <Settings size={15} />
                      {copy.settings}
                    </Link>
                    <button
                      type="button"
                      className="plat-nav__menu-item"
                      role="menuitem"
                      onClick={handleSignOut}
                      disabled={signingOut}
                    >
                      <LogOut size={15} />
                      {copy.signOut}
                    </button>
                  </div>
                ) : null}
              </div>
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
      </header>

      <div className="plat-progress" aria-label={isLearnRoute ? '超智空间目录' : 'Workflow progress'}>
        <div className="plat-progress__rail">
          <div className="plat-progress__rail-inner">
            {isLearnRoute
              ? SILS_PROGRESS_STEPS.map((step, index) => {
                  const active = step.id === silsActiveProgressId;
                  return (
                    <Link
                      key={step.id}
                      href={step.href}
                      className={`plat-progress__step${active ? ' plat-progress__step--active' : ''}`}
                      aria-current={active ? 'page' : undefined}
                      onClick={(event) => handleSilsStepClick(event, step.href)}
                    >
                      <span>{String(index + 1).padStart(2, '0')}</span>
                      {step.labels[locale]}
                    </Link>
                  );
                })
              : PROGRESS_STEPS.map((step, index) => {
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
            {isLearnRoute ? (
              <div className="plat-progress__tools">
                <button type="button" className="plat-progress__tool" onClick={() => triggerSilsTool('readerSearchButton')}>
                  <Search size={15} />
                  {SILS_TOOL_COPY[locale]?.search || SILS_TOOL_COPY['zh-CN'].search}
                </button>
                <button type="button" className="plat-progress__tool" onClick={() => triggerSilsTool('readerTocButton')}>
                  <ListTree size={15} />
                  {SILS_TOOL_COPY[locale]?.toc || SILS_TOOL_COPY['zh-CN'].toc}
                </button>
                <div className="plat-progress__lang" role="group" aria-label="语言 Language Idioma">
                  {(['zh', 'en', 'es'] as const).map((code) => (
                    <button
                      key={code}
                      type="button"
                      data-sils-lang={code}
                      className={`plat-progress__lang-btn${silsLang === code ? ' is-active' : ''}`}
                      aria-pressed={silsLang === code}
                      onClick={(e) => {
                        const w = window as unknown as { __silsLangHandledEvents?: WeakSet<Event> };
                        if (w.__silsLangHandledEvents && w.__silsLangHandledEvents.has(e.nativeEvent)) return;
                        switchSilsLanguage(code);
                      }}
                    >
                      {code === 'zh' ? '中' : code === 'en' ? 'EN' : 'ES'}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div
        className={`plat-mobile-drawer__overlay${mobileOpen ? ' plat-mobile-drawer__overlay--visible' : ''}`}
        onClick={() => setMobileOpen(false)}
        aria-hidden="true"
      />

      <aside className={`plat-mobile-drawer${mobileOpen ? ' plat-mobile-drawer--open' : ''}`}>
        <div className="plat-mobile-drawer__header">
          <Link href="/" className="plat-nav__brand" aria-label="MyMAIC" onClick={() => setMobileOpen(false)}>
            <SiteLogo variant="full" withLink={false} className="plat-nav__logo" />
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
    </>
  );
}
