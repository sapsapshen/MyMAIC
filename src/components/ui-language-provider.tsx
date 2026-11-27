'use client';

import { createContext, useContext, type ReactNode } from 'react';
import type { UiLanguage } from '@/lib/i18n';

/**
 * 服务端读到的语言（cookie）通过 context 传给客户端 hooks。
 * useSyncExternalStore 的 getServerSnapshot 与首次 hydration 都用它，
 * 因此导航首屏直接显示 EN/ES，而不是先渲染「中」再跳变。
 */
const UiLanguageContext = createContext<UiLanguage>('zh-CN');

export function UiLanguageProvider({ language, children }: { language: UiLanguage; children: ReactNode }) {
  return <UiLanguageContext.Provider value={language}>{children}</UiLanguageContext.Provider>;
}

export function useInitialUiLanguage(): UiLanguage {
  return useContext(UiLanguageContext);
}
