/**
 * 学习伴侣 · 语言解析。
 *
 * 页面语言是**前端选择**的（`mymaic:ui-language` + `useUiPreferences`），
 * 从不写回会话；而伴侣的提示文案（`nudge.text`）由服务端生成。所以客户端
 * 必须把"当前页面语言"显式带给伴侣接口，服务端用本模块做白名单校验，
 * 非法值一律落回会话语言。
 *
 * 放在 `lib/companion`（前后端共享）而不是 `lib/server`，是为了让
 * API 路由与 React hook 用同一份枚举，避免两侧各写一个语言数组而漂移。
 */

import type { UiLanguage } from '@/lib/i18n';

export const COMPANION_LANGUAGES = ['zh-CN', 'en-US', 'es-ES'] as const;

export function isCompanionLanguage(value: unknown): value is UiLanguage {
  return typeof value === 'string' && (COMPANION_LANGUAGES as readonly string[]).includes(value);
}

/** 把 `?language=` 之类的不可信输入收敛成一个合法语言。 */
export function resolveCompanionLanguage(
  hint: string | null | undefined,
  fallback: UiLanguage = 'zh-CN',
): UiLanguage {
  return isCompanionLanguage(hint) ? hint : fallback;
}

/** 客户端用：给伴侣接口拼语言查询串（总是非空，便于服务端判断）。 */
export function companionLanguageQuery(language: UiLanguage): string {
  return `language=${encodeURIComponent(language)}`;
}
