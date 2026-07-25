/**
 * Centralized i18n helpers.
 * Re-exports the message dictionaries and provides a typed accessor.
 */

import { messages, type UiLanguage } from './messages';

export type { UiLanguage } from './messages';
export { messages } from './messages';

/**
 * Returns the flat key-value message map for a given locale and namespace.
 * Falls back to 'zh-CN' if the locale is not found, and to an empty object
 * if the namespace does not exist.
 */
export function getMessages(locale: UiLanguage, namespace: string): Record<string, string> {
  const localeMessages = messages[locale] ?? messages['zh-CN'];
  return localeMessages[namespace] ?? {};
}

/**
 * Builds a nested stepTitles / stepDescriptions record from the flat
 * "stepTitle.<id>" / "stepDesc.<id>" keys stored in messages.
 */
export function getStepTitles(locale: UiLanguage, namespace = 'generation'): Record<string, string> {
  const msgs = getMessages(locale, namespace);
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(msgs)) {
    if (key.startsWith('stepTitle.')) {
      result[key.slice('stepTitle.'.length)] = value;
    }
  }
  return result;
}

export function getStepDescriptions(locale: UiLanguage, namespace = 'generation'): Record<string, string> {
  const msgs = getMessages(locale, namespace);
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(msgs)) {
    if (key.startsWith('stepDesc.')) {
      result[key.slice('stepDesc.'.length)] = value;
    }
  }
  return result;
}
