import { buildWebSearchResultFromDraft } from '@/lib/mock';
import type { CourseDraft, WebSearchResult } from '@/lib/types';

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function performWebSearch(draft: CourseDraft): Promise<WebSearchResult> {
  await wait(220);
  return buildWebSearchResultFromDraft(draft);
}