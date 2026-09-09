import { z } from 'zod';
import { registerTool } from '@/lib/server/tool-registry';
import { retrieveFromKnowledgeBase, formatRetrievalResultsForPrompt } from '@/lib/server/knowledge-hub';

export const KnowledgeRetrievalInputSchema = z.object({
  baseId: z.string().min(1).describe('The knowledge base ID to search within'),
  query: z.string().min(1).describe('The search query'),
  topK: z.number().int().min(1).max(20).optional().describe('Maximum number of results to return'),
});

export type KnowledgeRetrievalInput = z.infer<typeof KnowledgeRetrievalInputSchema>;

interface KnowledgeRetrievalOutput {
  results: Awaited<ReturnType<typeof retrieveFromKnowledgeBase>>;
  formatted: string;
  resultCount: number;
}

const knowledgeRetrievalTool = {
  id: 'knowledge-retrieval',
  name: 'Knowledge Retrieval',
  description: 'Search a knowledge base for relevant document chunks by query',
  category: 'knowledge' as const,
  inputSchema: KnowledgeRetrievalInputSchema,
  async execute(input: KnowledgeRetrievalInput): Promise<KnowledgeRetrievalOutput> {
    const results = await retrieveFromKnowledgeBase(input.baseId, input.query, {
      topK: input.topK ?? 5,
      keywordWeight: 1.0,
    });
    return {
      results,
      formatted: formatRetrievalResultsForPrompt(results),
      resultCount: results.length,
    };
  },
};

registerTool(knowledgeRetrievalTool);
