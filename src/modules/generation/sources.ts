import type { CourseDraft, ResearchSource, WebSearchResult } from '@/lib/types';
import { readEnv } from '@/modules/kernel';

export class WebSearchUnavailableError extends Error {
  code: string;

  constructor(message: string, code = 'WEB_SEARCH_UNAVAILABLE') {
    super(message);
    this.name = 'WebSearchUnavailableError';
    this.code = code;
  }
}

export interface WebSearchOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  maxResults?: number;
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
}

interface RawSearchHit {
  title: string;
  url: string;
  snippet: string;
}

interface SearchProviderResult {
  provider: string;
  hits: RawSearchHit[];
}

const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_MAX_RESULTS = 6;
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '-',
  mdash: '-',
  hellip: '...',
  rsquo: "'",
  lsquo: "'",
  rdquo: '"',
  ldquo: '"',
};

export function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#x?[0-9a-f]+|[a-z][a-z0-9]*);/gi, (match, entity: string) => {
    if (entity[0] === '#') {
      const hex = entity[1]?.toLowerCase() === 'x';
      const value = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
      return Number.isFinite(value) && value >= 0 && value <= 0x10ffff ? String.fromCodePoint(value) : match;
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

export function stripHtml(input: string): string {
  return decodeHtmlEntities(
    input
      .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeDuckDuckGoUrl(href: string): string {
  const absolute = href.startsWith('//') ? `https:${href}` : href;
  try {
    const url = new URL(absolute);
    const target = url.searchParams.get('uddg');
    return target ? decodeURIComponent(target) : absolute;
  } catch {
    return absolute;
  }
}

function firstHref(tag: string): string | null {
  const match = tag.match(/\bhref\s*=\s*"([^"]*)"/i) ?? tag.match(/\bhref\s*=\s*'([^']*)'/i);
  return match ? decodeHtmlEntities(match[1]) : null;
}

export function parseDuckDuckGoHtml(html: string): RawSearchHit[] {
  const anchors: Array<{ title: string; url: string }> = [];
  const anchorPattern = /<a\b[^>]*class="[^"]*result__a[^"]*"[^>]*>[\s\S]*?<\/a>/gi;

  for (const match of html.matchAll(anchorPattern)) {
    const tag = match[0];
    const href = firstHref(tag);
    const title = stripHtml(tag);
    if (!href || !title) continue;
    if (!/^https?:\/\//i.test(href) && !href.startsWith('//') && !href.startsWith('/l/')) continue;
    anchors.push({ title, url: normalizeDuckDuckGoUrl(href) });
  }

  const snippets: string[] = [];
  const snippetPattern = /<a\b[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>/gi;
  for (const match of html.matchAll(snippetPattern)) {
    snippets.push(stripHtml(match[1]));
  }
  if (!snippets.length) {
    const cellPattern = /<td\b[^>]*class="[^"]*result-snippet[^"]*"[^>]*>([\s\S]*?)<\/td>/gi;
    for (const match of html.matchAll(cellPattern)) {
      snippets.push(stripHtml(match[1]));
    }
  }

  return anchors
    .map((anchor, index) => ({
      ...anchor,
      snippet: snippets[index] ?? '',
    }))
    .filter((hit) => hit.url.startsWith('http'));
}

function buildQuery(draft: CourseDraft): string {
  const requirement = draft.promptHints?.classroomPrompt?.trim() || draft.requirement;
  return requirement.replace(/\s+/g, ' ').trim().slice(0, 280);
}

async function fetchJson(fetchImpl: typeof fetch, url: string, init: RequestInit, signal: AbortSignal) {
  const response = await fetchImpl(url, { ...init, signal, cache: 'no-store' });
  if (!response.ok) {
    throw new WebSearchUnavailableError(`Search provider returned HTTP ${response.status}`, 'WEB_SEARCH_HTTP_ERROR');
  }
  return response.json() as Promise<unknown>;
}

async function searchTavily(query: string, options: Required<Pick<WebSearchOptions, 'fetchImpl'>> & { signal: AbortSignal; maxResults: number; apiKey: string }): Promise<SearchProviderResult> {
  const payload = await fetchJson(options.fetchImpl, 'https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: options.apiKey,
      query,
      max_results: options.maxResults,
      search_depth: 'basic',
      include_answer: false,
    }),
  }, options.signal) as { results?: Array<{ title?: string; url?: string; content?: string }> };

  const hits = (payload.results ?? [])
    .filter((item): item is { title: string; url: string; content?: string } => Boolean(item.title && item.url))
    .map((item) => ({ title: item.title.trim(), url: item.url, snippet: (item.content ?? '').trim() }));

  return { provider: 'tavily', hits };
}

async function searchBing(query: string, options: Required<Pick<WebSearchOptions, 'fetchImpl'>> & { signal: AbortSignal; maxResults: number; apiKey: string }): Promise<SearchProviderResult> {
  const url = `https://api.bing.microsoft.com/v7.0/search?q=${encodeURIComponent(query)}&count=${options.maxResults}&responseFilter=Webpages`;
  const payload = await fetchJson(options.fetchImpl, url, {
    headers: { 'Ocp-Apim-Subscription-Key': options.apiKey },
  }, options.signal) as { webPages?: { value?: Array<{ name?: string; url?: string; snippet?: string }> } };

  const hits = (payload.webPages?.value ?? [])
    .filter((item): item is { name: string; url: string; snippet?: string } => Boolean(item.name && item.url))
    .map((item) => ({ title: item.name.trim(), url: item.url, snippet: (item.snippet ?? '').trim() }));

  return { provider: 'bing', hits };
}

async function searchDuckDuckGo(query: string, options: Required<Pick<WebSearchOptions, 'fetchImpl'>> & { signal: AbortSignal }): Promise<SearchProviderResult> {
  const endpoints = [
    `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`,
    `https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(query)}`,
  ];

  let lastError: Error | null = null;
  for (const endpoint of endpoints) {
    try {
      const response = await options.fetchImpl(endpoint, {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'text/html,application/xhtml+xml',
          'Accept-Language': 'en-US,en;q=0.8',
        },
        signal: options.signal,
        cache: 'no-store',
      });
      if (!response.ok) {
        throw new WebSearchUnavailableError(`DuckDuckGo returned HTTP ${response.status}`, 'WEB_SEARCH_HTTP_ERROR');
      }
      const html = await response.text();
      const hits = parseDuckDuckGoHtml(html);
      if (hits.length) {
        return { provider: 'duckduckgo', hits };
      }
      lastError = new WebSearchUnavailableError('DuckDuckGo returned no parseable results', 'WEB_SEARCH_EMPTY');
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      if (options.signal.aborted) throw lastError;
    }
  }

  throw lastError ?? new WebSearchUnavailableError('DuckDuckGo search failed', 'WEB_SEARCH_FAILED');
}

export async function performWebSearch(
  draft: CourseDraft,
  options: WebSearchOptions = {},
): Promise<WebSearchResult> {
  const query = buildQuery(draft);
  if (!query) {
    throw new WebSearchUnavailableError('The course draft has no research query.', 'WEB_SEARCH_EMPTY_QUERY');
  }

  const env = options.env ?? process.env;
  const fetchImpl = options.fetchImpl ?? fetch;
  const maxResults = options.maxResults ?? DEFAULT_MAX_RESULTS;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const abort = () => controller.abort();
  options.signal?.addEventListener('abort', abort, { once: true });

  try {
    let result: SearchProviderResult;
    const tavilyKey = readEnv('TAVILY_API_KEY', env);
    const bingKey = readEnv('BING_SEARCH_API_KEY', env);

    if (tavilyKey) {
      result = await searchTavily(query, { fetchImpl, signal: controller.signal, maxResults, apiKey: tavilyKey });
    } else if (bingKey) {
      result = await searchBing(query, { fetchImpl, signal: controller.signal, maxResults, apiKey: bingKey });
    } else {
      // Scraping DuckDuckGo HTML used to be the no-key fallback. It is blocked
      // or reshaped often enough that the switch said "enabled" and every
      // generation ended with a 502 and no sources. A search provider is a
      // configuration, not something to fake.
      throw new WebSearchUnavailableError(
        'Web search needs TAVILY_API_KEY or BING_SEARCH_API_KEY.',
        'WEB_SEARCH_NOT_CONFIGURED',
      );
    }

    const hits = result.hits.slice(0, maxResults);
    if (!hits.length) {
      throw new WebSearchUnavailableError('Web search returned no results.', 'WEB_SEARCH_EMPTY');
    }

    const sources: ResearchSource[] = hits.map((hit, index) => ({
      id: `web-${index + 1}`,
      title: hit.title,
      url: hit.url,
      kind: 'web',
    }));

    const context = hits
      .map((hit, index) => `${index + 1}. ${hit.title}${hit.snippet ? ` — ${hit.snippet}` : ''} (${hit.url})`)
      .join('\n');

    return { context, sources };
  } catch (error) {
    if (options.signal?.aborted) {
      throw new DOMException('Web search aborted', 'AbortError');
    }
    if ((error as Error).name === 'AbortError') {
      throw new WebSearchUnavailableError(`Web search timed out after ${timeoutMs}ms`, 'WEB_SEARCH_TIMEOUT');
    }
    throw error;
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', abort);
  }
}
