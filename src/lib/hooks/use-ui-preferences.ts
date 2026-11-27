'use client';

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { useInitialUiLanguage } from '@/components/ui-language-provider';
import { t as translate, type Locale, type Translations } from '@/lib/i18n/translations';

export type UiLanguage = 'zh-CN' | 'en-US' | 'es-ES';

const UI_LANGUAGE_KEY = 'mymaic:ui-language';
/** 与 layout 服务端读取的 cookie 名称一致，保证 SSR 与首屏一致。 */
export const UI_LANGUAGE_COOKIE = 'mymaic-ui-language';
const UI_PREFERENCES_CHANGED_EVENT = 'mymaic:ui-preferences-changed';

function isUiLanguage(value: string | undefined): value is UiLanguage {
  return value === 'zh-CN' || value === 'en-US' || value === 'es-ES';
}

function readCookieLanguage(): UiLanguage | null {
  if (typeof document === 'undefined') return null;
  for (const entry of document.cookie.split(';')) {
    const [rawKey, ...rest] = entry.trim().split('=');
    if (rawKey !== UI_LANGUAGE_COOKIE) continue;
    const value = decodeURIComponent(rest.join('='));
    return isUiLanguage(value) ? value : null;
  }
  return null;
}

function emitPreferencesChanged() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(UI_PREFERENCES_CHANGED_EVENT));
}

function readLanguage(): UiLanguage {
  if (typeof window === 'undefined') return 'zh-CN';
  // cookie 是 SSR 与客户端共同的真值来源；localStorage 仅兼容旧版本偏好。
  const fromCookie = readCookieLanguage();
  if (fromCookie) return fromCookie;
  try {
    const value = window.localStorage.getItem(UI_LANGUAGE_KEY);
    const candidate = value ?? undefined;
    if (isUiLanguage(candidate)) return candidate;
  } catch {
    // localStorage blocked (e.g., cross-origin iframe)
  }
  return 'zh-CN';
}

function persistLanguage(language: UiLanguage) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(UI_LANGUAGE_KEY, language);
  } catch {
    // localStorage blocked
  }
  try {
    document.cookie = `${UI_LANGUAGE_COOKIE}=${encodeURIComponent(language)}; path=/; max-age=31536000; samesite=lax`;
  } catch {
    // cookie blocked
  }
  document.documentElement.lang = language;
  emitPreferencesChanged();
}

function subscribePreferences(onStoreChange: () => void) {
  if (typeof window === 'undefined') {
    return () => {};
  }

  window.addEventListener('storage', onStoreChange);
  window.addEventListener(UI_PREFERENCES_CHANGED_EVENT, onStoreChange);

  return () => {
    window.removeEventListener('storage', onStoreChange);
    window.removeEventListener(UI_PREFERENCES_CHANGED_EVENT, onStoreChange);
  };
}

function getReadySnapshot() {
  return true;
}

function getReadyServerSnapshot() {
  return true;
}

export function useUiPreferences(): {
  isReady: boolean;
  language: UiLanguage;
  setLanguage: (nextLanguage: UiLanguage) => void;
  toggleLanguage: () => void;
} {
  const initialLanguage = useInitialUiLanguage();
  const language = useSyncExternalStore<UiLanguage>(
    subscribePreferences,
    readLanguage,
    () => initialLanguage,
  );

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language;
    }
  }, [language]);
  const isReady = useSyncExternalStore(
    subscribePreferences,
    getReadySnapshot,
    getReadyServerSnapshot
  );

  const setLanguage = useCallback((nextLanguage: UiLanguage) => {
    persistLanguage(nextLanguage);
  }, []);

  const toggleLanguage = useCallback(() => {
    if (language === 'zh-CN') setLanguage('en-US');
    else if (language === 'en-US') setLanguage('es-ES');
    else setLanguage('zh-CN');
  }, [language, setLanguage]);

  return {
    isReady,
    language,
    setLanguage,
    toggleLanguage,
  };
}

// i18n helper hook
export function useI18n() {
  const { language, setLanguage } = useUiPreferences();
  
  const t = useCallback((key: string) => {
    return translate(language as Locale, key);
  }, [language]);

  const setLocale = useCallback((locale: Locale) => {
    setLanguage(locale);
  }, [setLanguage]);

  return {
    locale: language as Locale,
    t,
    setLocale,
  };
}
