import { z } from 'zod';
import {
  buildExternalVideoResultsFromDraft,
  buildInternalVideoChunksFromDraft,
} from '@/lib/mock';
import { registerTool } from '@/lib/server/tool-registry';
import type { ExternalVideoResult, InternalVideoChunkResult } from '@/lib/types';

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/* ── External Video Search ── */

export const ExternalVideoSearchInputSchema = z.object({
  query: z.string().optional(),
  draft: z.any().optional(),
});

export type ExternalVideoSearchInput = z.infer<typeof ExternalVideoSearchInputSchema>;

const externalVideoSearchTool = {
  id: 'video-search-external',
  name: 'External Video Search',
  description: 'Search external video platforms for relevant educational videos.',
  category: 'search' as const,
  inputSchema: ExternalVideoSearchInputSchema,
  async execute(input: ExternalVideoSearchInput): Promise<ExternalVideoResult[]> {
    await wait(240);
    return buildExternalVideoResultsFromDraft(input.draft);
  },
};

registerTool(externalVideoSearchTool);

/* ── Internal Video Chunk Search ── */

export const InternalVideoSearchInputSchema = z.object({
  query: z.string().optional(),
  draft: z.any().optional(),
});

export type InternalVideoSearchInput = z.infer<typeof InternalVideoSearchInputSchema>;

const internalVideoSearchTool = {
  id: 'video-search-internal',
  name: 'Internal Video Search',
  description: 'Search the internal video library for relevant chunks.',
  category: 'search' as const,
  inputSchema: InternalVideoSearchInputSchema,
  async execute(input: InternalVideoSearchInput): Promise<InternalVideoChunkResult[]> {
    await wait(260);
    return buildInternalVideoChunksFromDraft(input.draft);
  },
};

registerTool(internalVideoSearchTool);
