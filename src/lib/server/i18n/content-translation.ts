/**
 * 内容翻译服务 —— 把用户内容（课程名 / 节点名 / 错题主题）按页面语言本地化。
 *
 * 链路：`deriveLearningState` → `localizeContents()` → 进程内缓存 /
 * `content_translations` 表 / DeepSeek 批量翻译。任一层命中即返回，全部失败时
 * 回退原文——**绝不阻塞状态推导**。
 *
 * 两级缓存：
 *   1. 进程内 Map：稳态下零 IO、零模型调用；
 *   2. content_translations 表：跨重启、跨实例复用，不重复付费调用模型。
 *
 * 与 `nudge.ts` 的 LLM 改写不同，这里**不设开关**：只要目标是 en-US / es-ES
 * 且内容含 CJK，就必须翻译，否则英文页面会出现中英夹杂——这正是本次要修的
 * 问题。模型不可用时静默回退原文，行为退化为改动前，不会更糟。
 */

import { isDatabaseConfigured, query } from '@/lib/server/db';
import { callDeepSeekJson } from '@/lib/server/deepseek-client';
import {
  buildContentTranslationPrompt,
  contentFingerprint,
  needsContentTranslation,
  parseContentTranslationResponse,
} from '@/lib/companion/content-language';
import type { UiLanguage } from '@/lib/i18n';

/** 进程内一级缓存：`${language}:${fingerprint}` → 译文。 */
const memoryCache = new Map<string, string>();

/** 同一段内容正在翻译时，后来的调用直接等这一个 Promise，不重复发请求。 */
const inFlight = new Map<string, Promise<string | null>>();

/**
 * 内存上限。超出后按插入顺序淘汰最旧的一批——内容指纹数量与课程 / 节点规模
 * 同阶，正常远达不到上限，这里只是防止长期运行的进程无界增长。
 */
const MEMORY_CACHE_LIMIT = 5_000;

/** 单次批量翻译的超时。取 12s：状态推导在心跳里，慢到影响体验就该回退原文。 */
const TRANSLATION_TIMEOUT_MS = 12_000;

function memoryKey(language: UiLanguage, fingerprint: string): string {
  return `${language}:${fingerprint}`;
}

function remember(language: UiLanguage, fingerprint: string, text: string): void {
  const key = memoryKey(language, fingerprint);
  memoryCache.delete(key);
  memoryCache.set(key, text);

  if (memoryCache.size > MEMORY_CACHE_LIMIT) {
    const overflow = memoryCache.size - MEMORY_CACHE_LIMIT;
    let removed = 0;
    for (const oldest of memoryCache.keys()) {
      memoryCache.delete(oldest);
      removed += 1;
      if (removed >= overflow) break;
    }
  }
}

/** 调模型把一批中文翻成目标语言。任何失败都返回等长的 null 数组。 */
async function translateBatch(
  texts: readonly string[],
  language: UiLanguage,
): Promise<Array<string | null>> {
  const empty = texts.map(() => null);
  if (texts.length === 0) return [];
  if (!process.env.DEEPSEEK_API_KEY?.trim()) return empty;

  try {
    const prompt = buildContentTranslationPrompt(texts, language);
    const raw = await callDeepSeekJson<unknown>(
      [
        { role: 'system', content: prompt.system },
        { role: 'user', content: prompt.user },
      ],
      {
        // 一条译文按 ~80 token 估；上限兜住异常长的一批。
        maxTokens: Math.min(2_000, 160 + texts.length * 90),
        temperature: 0.2,
        timeoutMs: TRANSLATION_TIMEOUT_MS,
      },
    );
    return parseContentTranslationResponse(raw, texts.length) ?? empty;
  } catch {
    return empty;
  }
}

/** 翻译一条（带 in-flight 去重）。 */
function translateOne(fingerprint: string, source: string, language: UiLanguage): Promise<string | null> {
  const key = memoryKey(language, fingerprint);
  const existing = inFlight.get(key);
  if (existing) return existing;

  const promise = translateBatch([source], language)
    .then((list) => list[0] ?? null)
    .catch(() => null)
    .finally(() => {
      inFlight.delete(key);
    });

  inFlight.set(key, promise);
  return promise;
}

interface TranslationWrite {
  fingerprint: string;
  source: string;
  target: string;
}

/** 把新译文写回持久缓存。写失败不影响本次返回值。 */
async function persist(language: UiLanguage, writes: readonly TranslationWrite[]): Promise<void> {
  if (writes.length === 0 || !isDatabaseConfigured()) return;

  for (const write of writes) {
    try {
      await query(
        `
          INSERT INTO content_translations (target_language, source_hash, source_text, target_text)
          VALUES ($1,$2,$3,$4)
          ON CONFLICT (target_language, source_hash) DO NOTHING
        `,
        [language, write.fingerprint, write.source, write.target],
      );
    } catch {
      // 表还没迁移、连接抖动等都不该让翻译结果丢失——本次仍然用内存里的译文。
    }
  }
}

/**
 * 把一批字符串本地化到目标语言，**保序返回**。
 *
 * - `zh-CN`：原样返回（源内容即中文）。
 * - 不含 CJK 的条目：原样返回（已是拉丁文本，翻译只会帮倒忙）。
 * - 其余：查缓存 → 查库 → 调模型；仍未命中则回退原文。
 */
export async function localizeContents(
  texts: readonly (string | null | undefined)[],
  language: UiLanguage,
): Promise<string[]> {
  const normalized = texts.map((text) => text ?? '');
  if (language === 'zh-CN' || normalized.length === 0) return normalized;

  try {
    // 收集需要翻译的唯一条目：fingerprint → 原文。
    const sourceByFingerprint = new Map<string, string>();
    for (const text of normalized) {
      if (!needsContentTranslation(text, language)) continue;
      sourceByFingerprint.set(contentFingerprint(text), text);
    }
    if (sourceByFingerprint.size === 0) return normalized;

    const resolved = new Map<string, string>();
    const missing: string[] = [];

    // 1) 进程内缓存
    for (const fingerprint of sourceByFingerprint.keys()) {
      const cached = memoryCache.get(memoryKey(language, fingerprint));
      if (cached !== undefined) resolved.set(fingerprint, cached);
      else missing.push(fingerprint);
    }

    // 2) 持久缓存
    if (missing.length > 0 && isDatabaseConfigured()) {
      try {
        const rows = await query<{ source_hash: string; target_text: string }>(
          `SELECT source_hash, target_text FROM content_translations
           WHERE target_language = $1 AND source_hash = ANY($2::text[])`,
          [language, missing],
        );
        const hit = new Set<string>();
        for (const row of rows.rows) {
          resolved.set(row.source_hash, row.target_text);
          remember(language, row.source_hash, row.target_text);
          hit.add(row.source_hash);
        }
        if (hit.size > 0) {
          for (let i = missing.length - 1; i >= 0; i -= 1) {
            if (hit.has(missing[i])) missing.splice(i, 1);
          }
        }
      } catch {
        // 库不可用 → 继续走模型翻译。
      }
    }

    // 3) 模型翻译剩余条目
    if (missing.length > 0) {
      const results = await Promise.all(
        missing.map((fingerprint) =>
          translateOne(fingerprint, sourceByFingerprint.get(fingerprint) ?? '', language),
        ),
      );

      const writes: TranslationWrite[] = [];
      missing.forEach((fingerprint, index) => {
        const translated = results[index];
        if (!translated) return;
        resolved.set(fingerprint, translated);
        remember(language, fingerprint, translated);
        writes.push({ fingerprint, source: sourceByFingerprint.get(fingerprint) ?? '', target: translated });
      });

      await persist(language, writes);
    }

    // 4) 保序组装
    return normalized.map((text) => {
      if (!needsContentTranslation(text, language)) return text;
      return resolved.get(contentFingerprint(text)) ?? text;
    });
  } catch {
    // 任何未预料的异常都不该冒泡到状态推导。
    return normalized;
  }
}

/** 仅供测试：清空进程内缓存与在途标记。 */
export function resetContentTranslationCache(): void {
  memoryCache.clear();
  inFlight.clear();
}
