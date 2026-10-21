import { z } from 'zod';
import { searchExternalVideos, searchInternalVideoChunks } from '@/modules/generation';
import { registerTool } from '@/lib/server/tool-registry';
import type { CourseDraft, ExternalVideoResult, InternalVideoChunkResult } from '@/lib/types';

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
    if (!input.draft) return [];
    return searchExternalVideos(input.draft as CourseDraft);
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
    if (!input.draft) return [];
    return searchInternalVideoChunks(input.draft as CourseDraft);
  },
};

registerTool(internalVideoSearchTool);
