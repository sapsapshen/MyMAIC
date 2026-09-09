import { z } from 'zod';
import { performWebSearch } from '@/lib/server/web-search';
import { registerTool } from '@/lib/server/tool-registry';
import type { WebSearchResult } from '@/lib/types';

export const WebSearchToolInputSchema = z.object({
  query: z.string().optional(),
  draft: z.any().optional(),
});

export type WebSearchToolInput = z.infer<typeof WebSearchToolInputSchema>;

const webSearchTool = {
  id: 'web-search',
  name: 'Web Search',
  description: 'Search the web for relevant sources based on a course draft.',
  category: 'search' as const,
  inputSchema: WebSearchToolInputSchema,
  async execute(input: WebSearchToolInput): Promise<WebSearchResult> {
    return performWebSearch(input.draft);
  },
};

registerTool(webSearchTool);
