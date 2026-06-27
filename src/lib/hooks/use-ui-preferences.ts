'use client';

import { useCallback, useSyncExternalStore } from 'react';

export type UiLanguage = 'zh-CN' | 'en-US' | 'es-ES';

const UI_LANGUAGE_KEY = 'mymaic:ui-language';
const UI_PREFERENCES_CHANGED_EVENT = 'mymaic:ui-preferences-changed';

function emitPreferencesChanged() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(UI_PREFERENCES_CHANGED_EVENT));
}

function readLanguage(): UiLanguage {
  if (typeof window === 'undefined') return 'zh-CN';
  const value = window.localStorage.getItem(UI_LANGUAGE_KEY);
  if (value === 'en-US') return 'en-US';
  if (value === 'es-ES') return 'es-ES';
  return 'zh-CN';
}

function persistLanguage(language: UiLanguage) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(UI_LANGUAGE_KEY, language);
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
  return false;
}

function getLanguageServerSnapshot(): UiLanguage {
  return 'zh-CN';
}

export function useUiPreferences(): {
  isReady: boolean;
  language: UiLanguage;
  setLanguage: (nextLanguage: UiLanguage) => void;
  toggleLanguage: () => void;
} {
  const language = useSyncExternalStore<UiLanguage>(
    subscribePreferences,
    readLanguage,
    getLanguageServerSnapshot,
  );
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
