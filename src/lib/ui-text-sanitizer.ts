const CJK_CHAR_REGEX = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/;

export type UiLanguage = 'zh-CN' | 'en-US' | 'es-ES';

export function containsCjkChars(value: string): boolean {
  return CJK_CHAR_REGEX.test(value);
}

export function shouldFilterCjkForLanguage(language: UiLanguage): boolean {
  return language !== 'zh-CN';
}

export function sanitizeForUiLanguage(
  value: string | null | undefined,
  fallback: string,
  language: UiLanguage,
): string {
  const text = value?.trim();
  if (!text) return fallback;
  if (shouldFilterCjkForLanguage(language) && containsCjkChars(text)) return fallback;
  return text;
}

export function sanitizeListForUiLanguage(values: string[] | null | undefined, language: UiLanguage): string[] {
  if (!Array.isArray(values) || values.length === 0) return [];

  return values
    .map((value) => value.trim())
    .filter((value) => value.length > 0)
    .filter((value) => !(shouldFilterCjkForLanguage(language) && containsCjkChars(value)));
}

export function sanitizeForEnglishUI(value: string | null | undefined, fallback: string): string {
  return sanitizeForUiLanguage(value, fallback, 'en-US');
}

export function sanitizeListForEnglishUI(values: string[] | null | undefined): string[] {
  return sanitizeListForUiLanguage(values, 'en-US');
}
