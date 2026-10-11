/**
 * 学习伴侣 · 内容翻译的语言判定与模型输出解析（纯函数）。
 *
 * 为什么需要这一层：界面文案来自 `copy.ts`（三语齐全），但
 * `learning_subjects.name` / `curriculum_nodes.title` / `misconceptions.topic`
 * 是**用户内容**——由课堂生成写库，只留下生成时的语言。它们在 en-US / es-ES
 * 页面直接渲染就是中英夹杂，所以必须先翻译。
 *
 * 这里只放零依赖的判定与解析：`node --test` 没有 `@/` 别名解析器，真正调用
 * 数据库与模型的 `src/lib/server/i18n/content-translation.ts` 在测试里加载不了，
 * 只有把纯逻辑独立出来才能被断言（同因见 `start-gate.ts`、`log-summary.ts`）。
 *
 * 导入 `../ui-text-sanitizer.ts` 用相对路径且带扩展名，也是同一原因。
 */

import { createHash } from 'node:crypto';
import { containsCjkChars, type UiLanguage } from '../ui-text-sanitizer.ts';

/** 需要翻译的目标语言。zh-CN 不在其中——源内容按约定就是中文。 */
export type TranslatableLanguage = Exclude<UiLanguage, 'zh-CN'>;

/** 提示词里使用的语言全名，避免把语言代码（es-ES）甩给模型。 */
export const CONTENT_LANGUAGE_NAMES: Record<UiLanguage, string> = {
  'zh-CN': 'Simplified Chinese',
  'en-US': 'English',
  'es-ES': 'Spanish',
};

/** 源内容的语言——课堂上生成的内容当前一律按中文写库。 */
export const CONTENT_SOURCE_LANGUAGE: UiLanguage = 'zh-CN';

/**
 * 这段内容是否需要翻译成目标语言。
 *
 * 规则刻意保守，避免"把不该动的字符串动坏"：
 *  - 目标语言是 zh-CN：源内容即中文，原样返回。
 *  - 文本不含 CJK：认为它已经是拉丁文本（英文课程名、专有名词、代码标识符），
 *    不翻译。否则英文课堂的标题会被"英译西"这类多余操作改写。
 *  - 其余（含 CJK 且目标是 en / es）：需要翻译。这正是英文页面冒出中文的成因。
 */
export function needsContentTranslation(
  text: string | null | undefined,
  language: UiLanguage,
): boolean {
  const trimmed = text?.trim() ?? '';
  if (trimmed.length === 0) return false;
  if (language === CONTENT_SOURCE_LANGUAGE) return false;
  return containsCjkChars(trimmed);
}

/**
 * 源文本指纹。
 *
 * 用 sha256 取前 32 位十六进制：同一段内容在不同进程、不同实例、重启之后都
 * 命中同一条缓存。取前 32 位（128 bit）对本场景（课程名 / 节点名，数量有限）
 * 的碰撞概率可以忽略。
 */
export function contentFingerprint(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex').slice(0, 32);
}

export interface ContentTranslationPrompt {
  system: string;
  user: string;
}

/**
 * 构造批量翻译的提示词。
 *
 * 用「数组 + 下标」而不是「键值对象」：模型更容易保持顺序稳定，解析时按下标
 * 对齐，即便模型只回了部分条目也不会整体串位（缺的项回退原文）。
 */
export function buildContentTranslationPrompt(
  texts: readonly string[],
  language: UiLanguage,
): ContentTranslationPrompt {
  const target = CONTENT_LANGUAGE_NAMES[language] ?? CONTENT_LANGUAGE_NAMES['en-US'];
  const source = CONTENT_LANGUAGE_NAMES[CONTENT_SOURCE_LANGUAGE];

  const system = [
    'You translate short strings for an education product.',
    `Translate every item from ${source} into ${target}.`,
    'Rules:',
    '- Keep proper nouns, product names, brand names and code identifiers unchanged.',
    '- Keep the meaning exactly; do not add or drop information.',
    '- Keep each translation short — these are labels, course names and topic titles.',
    '- If an item is already in the target language, return it unchanged.',
    'Return JSON only, shaped as {"translations":[{"index":0,"text":"..."}]},',
    'one entry per input, in the same order.',
  ].join('\n');

  const user = JSON.stringify({
    items: texts.map((text, index) => ({ index, text })),
  });

  return { system, user };
}

/**
 * 解析模型输出，返回与输入等长、按下标对齐的数组（缺项为 null）。
 *
 * 接受两种形状：`{translations:[{index,text}]}` 与 `{translations:[string]}`。
 * 形状不符则返回 null，调用方据此整体回退原文——宁可全不翻，也不要翻错位。
 */
export function parseContentTranslationResponse(
  raw: unknown,
  count: number,
): Array<string | null> | null {
  if (count <= 0) return [];

  const container = raw as { translations?: unknown } | null | undefined;
  const list = container?.translations;
  if (!Array.isArray(list)) return null;

  const out: Array<string | null> = new Array(count).fill(null);

  // 形状 A：`[{index, text}]` —— 按下标落位。
  if (list.length > 0 && typeof list[0] === 'object' && list[0] !== null) {
    for (const entry of list) {
      const item = entry as { index?: unknown; text?: unknown };
      const index = typeof item.index === 'number' ? item.index : Number.NaN;
      if (!Number.isInteger(index) || index < 0 || index >= count) continue;
      if (typeof item.text !== 'string') continue;
      const text = item.text.trim();
      if (text.length > 0) out[index] = text;
    }
    return out;
  }

  // 形状 B：`[string]` —— 按位置对齐，多出的忽略。
  for (let i = 0; i < Math.min(list.length, count); i += 1) {
    const value = list[i];
    if (typeof value !== 'string') continue;
    const text = value.trim();
    if (text.length > 0) out[i] = text;
  }
  return out;
}
