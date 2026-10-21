import { z } from 'zod';
import type { CourseDraft, ExternalVideoResult, InternalVideoChunkResult } from '@/lib/types';
import { readEnv } from '@/modules/kernel';

export interface VideoSearchOptions {
  fetchImpl?: typeof fetch;
  env?: NodeJS.ProcessEnv;
  signal?: AbortSignal;
  limit?: number;
  timeoutMs?: number;
}

const BILIBILI_SEARCH_ENDPOINT = 'https://api.bilibili.com/x/web-interface/search/type';
const DEFAULT_LIMIT = 3;
const DEFAULT_TIMEOUT_MS = 10_000;

interface BilibiliSearchRow {
  bvid?: string;
  title?: string;
  arcurl?: string;
  pic?: string;
  duration?: string;
  author?: string;
  play?: string | number;
}

interface BilibiliSearchPayload {
  code?: number;
  data?: { result?: BilibiliSearchRow[] };
}

const internalChunkSchema = z.object({
  id: z.string().trim().min(1),
  libraryVideoId: z.string().trim().min(1),
  title: z.string().trim().min(1),
  startSec: z.number().finite().nonnegative(),
  endSec: z.number().finite().nonnegative(),
  summary: z.string().default(''),
  relevance: z.number().finite().min(0).max(1).default(0.5),
});

const internalResponseSchema = z.object({
  chunks: z.array(z.unknown()).default([]),
});

export function buildVideoQuery(draft: CourseDraft): string {
  const requirement = draft.promptHints?.classroomPrompt?.trim() || draft.requirement;
  return requirement.replace(/\s+/g, ' ').trim().slice(0, 120);
}

export function stripVideoMarkup(input: string): string {
  return input
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .trim();
}

export function parseVideoDuration(text: string | undefined): number {
  if (!text) return 0;
  const parts = text.split(':').map((part) => Number.parseInt(part, 10));
  if (parts.some((part) => !Number.isFinite(part) || part < 0)) return 0;
  if (parts.length === 2) return (parts[0] ?? 0) * 60 + (parts[1] ?? 0);
  if (parts.length === 3) return (parts[0] ?? 0) * 3600 + (parts[1] ?? 0) * 60 + (parts[2] ?? 0);
  return 0;
}

function normalizeKeyword(keyword: string): string {
  return keyword
    .replace(/[^a-zA-Z0-9\u4e00-\u9fa5\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(keyword: string): string[] {
  return normalizeKeyword(keyword)
    .split(' ')
    .filter((token) => token.length >= 2)
    .map((token) => token.toLowerCase());
}

export function scoreVideoRelevance(title: string, query: string): number {
  const tokens = tokenize(query);
  if (tokens.length === 0) return 0.5;
  const normalizedTitle = normalizeKeyword(title).toLowerCase();
  if (!normalizedTitle) return 0;
  const matched = tokens.filter((token) => normalizedTitle.includes(token)).length;
  const fullMatch = normalizedTitle.includes(normalizeKeyword(query).toLowerCase());
  return Math.min(1, Math.round((matched / tokens.length) * 0.7 * 100 + (fullMatch ? 25 : 0)) / 100);
}

function combineSignals(signal: AbortSignal | undefined, timeoutMs: number): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

async function searchBilibili(query: string, options: {
  fetchImpl: typeof fetch;
  signal: AbortSignal;
  limit: number;
}): Promise<ExternalVideoResult[]> {
  const endpoint = new URL(BILIBILI_SEARCH_ENDPOINT);
  endpoint.searchParams.set('search_type', 'video');
  endpoint.searchParams.set('keyword', query);
  endpoint.searchParams.set('page', '1');
  endpoint.searchParams.set('page_size', String(Math.max(options.limit * 2, 6)));

  const response = await options.fetchImpl(endpoint, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
      Referer: 'https://www.bilibili.com/',
      Accept: 'application/json',
    },
    signal: options.signal,
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error(`Bilibili search returned HTTP ${response.status}`);
  }

  const payload = (await response.json()) as BilibiliSearchPayload;
  const rows = payload.data?.result ?? [];

  return rows
    .filter((row) => Boolean(row.bvid))
    .map((row) => {
      const id = row.bvid as string;
      const title = stripVideoMarkup(row.title || 'Bilibili video');
      const thumbnail = row.pic?.trim()
        ? row.pic.startsWith('//')
          ? `https:${row.pic}`
          : row.pic.replace(/^http:\/\//, 'https://')
        : '';
      return {
        id: `bilibili-${id}`,
        title,
        platform: 'Bilibili',
        url: row.arcurl || `https://www.bilibili.com/video/${id}`,
        durationSec: parseVideoDuration(row.duration),
        relevance: scoreVideoRelevance(title, query),
        thumbnailUrl: thumbnail,
        author: row.author ?? '',
      };
    })
    .sort((left, right) => right.relevance - left.relevance)
    .slice(0, options.limit);
}

export async function searchExternalVideos(
  draft: CourseDraft,
  options: VideoSearchOptions = {},
): Promise<ExternalVideoResult[]> {
  const query = buildVideoQuery(draft);
  if (!query) return [];

  const fetchImpl = options.fetchImpl ?? fetch;
  const limit = Math.max(1, Math.min(6, options.limit ?? DEFAULT_LIMIT));
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  try {
    return await searchBilibili(query, {
      fetchImpl,
      signal: combineSignals(options.signal, timeoutMs),
      limit,
    });
  } catch {
    // Search is an enhancement: an unreachable provider must not fabricate cards.
    return [];
  }
}

export async function searchInternalVideoChunks(
  draft: CourseDraft,
  options: VideoSearchOptions = {},
): Promise<InternalVideoChunkResult[]> {
  const query = buildVideoQuery(draft);
  const env = options.env ?? process.env;
  const endpoint = readEnv('INTERNAL_VIDEO_SEARCH_URL', env)?.trim();
  if (!query || !endpoint) return [];

  const token = readEnv('INTERNAL_VIDEO_SEARCH_TOKEN', env)?.trim();
  const fetchImpl = options.fetchImpl ?? fetch;
  const limit = Math.max(1, Math.min(10, options.limit ?? DEFAULT_LIMIT));

  try {
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ query, limit }),
      signal: combineSignals(options.signal, options.timeoutMs ?? DEFAULT_TIMEOUT_MS),
      cache: 'no-store',
    });

    if (!response.ok) return [];

    const parsed = internalResponseSchema.safeParse(await response.json());
    if (!parsed.success) return [];

    return parsed.data.chunks
      .flatMap((raw) => {
        const chunk = internalChunkSchema.safeParse(raw);
        if (!chunk.success) return [];
        return chunk.data.endSec === 0 || chunk.data.endSec > chunk.data.startSec ? [chunk.data] : [];
      })
      .slice(0, limit);
  } catch {
    return [];
  }
}
