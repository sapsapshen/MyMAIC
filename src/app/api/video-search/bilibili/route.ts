import { NextRequest } from 'next/server';
import { checkRateLimit, createRequestId, getClientIp, jsonError, jsonSuccess, parseJsonBody } from '@/lib/server/api-utils';

interface BilibiliRequestItem {
  id: string;
  keyword: string;
}

interface BilibiliVideoCard {
  id: string;
  title: string;
  url: string;
  thumbnailUrl: string;
  duration: string;
  author: string;
  play: string;
}

interface BilibiliSearchResponse {
  code: number;
  data?: {
    result?: Array<{
      bvid?: string;
      title?: string;
      arcurl?: string;
      pic?: string;
      duration?: string;
      author?: string;
      play?: string | number;
    }>;
  };
}

function stripHtmlTags(input: string) {
  return input
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

function normalizeThumbnailUrl(raw?: string) {
  if (!raw || raw.trim().length === 0) return '';
  if (raw.startsWith('//')) return `https:${raw}`;
  if (raw.startsWith('http://')) return raw.replace('http://', 'https://');
  return raw;
}

function normalizeKeyword(keyword: string) {
  return keyword
    .replace(/[^a-zA-Z0-9\u4e00-\u9fa5\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isUsefulToken(token: string) {
  if (!token) return false;
  if (/^[a-zA-Z]+$/.test(token) && token.length < 3) return false;
  return token.length >= 2;
}

function tokenizeKeyword(keyword: string) {
  const normalized = normalizeKeyword(keyword);
  const tokens = normalized.split(' ').filter(isUsefulToken);
  return {
    normalized,
    tokens,
  };
}

function dedupeVideos(videos: BilibiliVideoCard[]) {
  const seen = new Set<string>();
  const output: BilibiliVideoCard[] = [];

  for (const video of videos) {
    if (!video.id || seen.has(video.id)) continue;
    seen.add(video.id);
    output.push(video);
  }

  return output;
}

function countMatchedTokens(title: string, tokens: string[]) {
  const normalizedTitle = normalizeKeyword(title).toLowerCase();
  let matched = 0;

  for (const token of tokens) {
    if (normalizedTitle.includes(token.toLowerCase())) {
      matched += 1;
    }
  }

  return matched;
}

function filterRelevantVideos(videos: BilibiliVideoCard[], tokens: string[], minMatchedTokens: number) {
  if (tokens.length === 0) return videos;
  return videos.filter((video) => countMatchedTokens(video.title, tokens) >= minMatchedTokens);
}

async function searchBilibiliVideos(keyword: string, limit: number): Promise<BilibiliVideoCard[]> {
  const endpoint = new URL('https://api.bilibili.com/x/web-interface/search/type');
  endpoint.searchParams.set('search_type', 'video');
  endpoint.searchParams.set('keyword', keyword);
  endpoint.searchParams.set('page', '1');
  endpoint.searchParams.set('page_size', String(limit));

  const response = await fetch(endpoint.toString(), {
    headers: {
      'User-Agent': 'MyMAIC/1.0',
      Referer: 'https://www.bilibili.com/',
    },
    cache: 'no-store',
  });

  if (!response.ok) {
    return [];
  }

  const payload = (await response.json()) as BilibiliSearchResponse;
  const rows = payload.data?.result || [];

  return rows
    .filter((row) => row.bvid)
    .slice(0, limit)
    .map((row) => ({
      id: row.bvid || '',
      title: stripHtmlTags(row.title || 'Bilibili Video'),
      url: row.arcurl || `https://www.bilibili.com/video/${row.bvid}`,
      thumbnailUrl: normalizeThumbnailUrl(row.pic),
      duration: row.duration || '',
      author: row.author || '',
      play: String(row.play || ''),
    }));
}

async function resolveVideosForKeyword(keyword: string, limit: number) {
  const { normalized, tokens } = tokenizeKeyword(keyword);
  const fullQueries = Array.from(new Set([keyword.trim(), normalized].filter((item) => item.length >= 2)));

  if (fullQueries.length > 0) {
    const minMatched = tokens.length >= 2 ? 2 : 1;
    for (const query of fullQueries) {
      const fullQueryResults = await searchBilibiliVideos(query, Math.max(limit * 2, 6));
      const relevant = filterRelevantVideos(fullQueryResults, tokens, minMatched);
      if (relevant.length > 0) {
        return dedupeVideos(relevant).slice(0, limit);
      }
    }
  }

  for (const token of tokens) {
    const tokenResults = await searchBilibiliVideos(token, Math.max(limit * 2, 6));
    const relevant = filterRelevantVideos(tokenResults, [token], 1);
    if (relevant.length > 0) {
      return dedupeVideos(relevant).slice(0, limit);
    }
  }

  return [];
}

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'video-search-bilibili', startMs, provider: 'bilibili' } as const;
  const ip = getClientIp(request);
  const rate = checkRateLimit({ key: 'video-search-bilibili', identifier: ip, limit: 20, windowMs: 60_000 });

  if (!rate.allowed) {
    return jsonError(
      requestId,
      'Too many requests',
      429,
      'RATE_LIMIT_EXCEEDED',
      {
        retryAfterSec: rate.retryAfterSec,
      },
      logContext,
    );
  }

  const body = await parseJsonBody<{ items?: BilibiliRequestItem[]; limit?: number }>(request);
  const items = body?.items || [];

  if (items.length === 0) {
    return jsonError(requestId, 'Missing search items', 400, 'MISSING_SEARCH_ITEMS', undefined, logContext);
  }

  const limit = Math.max(1, Math.min(3, Number(body?.limit) || 3));
  const videosById: Record<string, BilibiliVideoCard[]> = {};

  await Promise.all(
    items.map(async (item) => {
      const keyword = item.keyword?.trim();
      if (!keyword) {
        videosById[item.id] = [];
        return;
      }

      try {
        const results = await resolveVideosForKeyword(keyword, limit);
        videosById[item.id] = results.slice(0, limit);
      } catch {
        videosById[item.id] = [];
      }
    }),
  );

  return jsonSuccess(requestId, { videosById }, 200, logContext);
}
