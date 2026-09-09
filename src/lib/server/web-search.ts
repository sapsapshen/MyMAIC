import { buildWebSearchResultFromDraft } from '@/lib/mock';
import type { CourseDraft, WebSearchResult } from '@/lib/types';

const WEB_SEARCH_TIMEOUT_MS = 10_000;
const WEB_SEARCH_MAX_RETRIES = 1;

function wait(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Aborted', 'AbortError'));
    const handle = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(handle);
      reject(new DOMException('Aborted', 'AbortError'));
    }, { once: true });
  });
}

export async function performWebSearch(draft: CourseDraft, options?: { signal?: AbortSignal }): Promise<WebSearchResult> {
  let lastError: unknown = null;

  for (let attempt = 0; attempt <= WEB_SEARCH_MAX_RETRIES; attempt += 1) {
    try {
      const result = await Promise.race([
        (async (): Promise<WebSearchResult> => {
          await wait(220);
          return buildWebSearchResultFromDraft(draft);
        })(),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Web search timed out')), WEB_SEARCH_TIMEOUT_MS),
        ),
      ]);
      return result;
    } catch (error) {
      lastError = error;
      if (options?.signal?.aborted) throw error; // don't retry aborted requests
      if (attempt < WEB_SEARCH_MAX_RETRIES) {
        console.warn(`[web-search] Attempt ${attempt + 1} failed, retrying...`, error);
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Web search failed after retries.');
}