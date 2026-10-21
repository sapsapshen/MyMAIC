export interface LlmMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LlmOptions {
  model?: string;
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
  timeoutMs?: number;
}

export interface LlmClient {
  chat(messages: LlmMessage[], options?: LlmOptions): Promise<string>;
  json<T>(messages: LlmMessage[], options?: Omit<LlmOptions, 'jsonMode'>): Promise<T>;
}

export class LlmProviderError extends Error {
  code: string;
  retryable: boolean;

  constructor(message: string, code: string, retryable = false) {
    super(message);
    this.name = 'LlmProviderError';
    this.code = code;
    this.retryable = retryable;
  }
}

interface LlmChatRequest {
  model: string;
  messages: LlmMessage[];
  temperature?: number;
  max_tokens?: number;
  response_format?: {
    type: 'text' | 'json_object';
  };
}

interface LlmChatResponse {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
}

const RETRYABLE_STATUS_CODES = new Set([429, 502, 503]);
const MAX_RETRIES = 2;
const BASE_RETRY_DELAY_MS = 1000;

export function isLlmConfigured(env: NodeJS.ProcessEnv = process.env) {
  return Boolean(env.DEEPSEEK_API_KEY?.trim());
}

function readApiKey(env: NodeJS.ProcessEnv) {
  const key = (env.DEEPSEEK_API_KEY || '').trim();
  if (!key) {
    throw new LlmProviderError('DEEPSEEK_API_KEY is missing', 'DEEPSEEK_API_KEY_MISSING');
  }
  return key;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getRetryDelay(attempt: number): number {
  return BASE_RETRY_DELAY_MS * Math.pow(3, attempt) + Math.random() * 500;
}

function normalizeJsonCandidate(value: string | null | undefined) {
  return String(value || '').replace(/^\uFEFF/, '').trim();
}

function removeTrailingJsonCommas(value: string) {
  let inString = false;
  let escaped = false;
  let result = '';

  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];

    if (escaped) {
      result += char;
      escaped = false;
      continue;
    }

    if (char === '\\') {
      result += char;
      if (inString) {
        escaped = true;
      }
      continue;
    }

    if (char === '"') {
      result += char;
      inString = !inString;
      continue;
    }

    if (!inString && char === ',') {
      let lookAhead = index + 1;
      while (lookAhead < value.length && /\s/.test(value[lookAhead])) {
        lookAhead += 1;
      }

      const next = value[lookAhead];
      if (next === '}' || next === ']') {
        continue;
      }
    }

    result += char;
  }

  return result;
}

function findBalancedJsonSlice(content: string) {
  const objectStart = content.indexOf('{');
  const arrayStart = content.indexOf('[');
  const starts = [objectStart, arrayStart].filter((value) => value >= 0).sort((left, right) => left - right);
  if (!starts.length) {
    return null;
  }

  const start = starts[0];
  const stack: string[] = [];
  let inString = false;
  let escaped = false;

  for (let index = start; index < content.length; index += 1) {
    const char = content[index];

    if (escaped) {
      escaped = false;
      continue;
    }

    if (char === '\\') {
      if (inString) {
        escaped = true;
      }
      continue;
    }

    if (char === '"') {
      inString = !inString;
      continue;
    }

    if (inString) {
      continue;
    }

    if (char === '{') {
      stack.push('}');
      continue;
    }

    if (char === '[') {
      stack.push(']');
      continue;
    }

    if (char === '}' || char === ']') {
      if (!stack.length || char !== stack[stack.length - 1]) {
        return null;
      }

      stack.pop();
      if (!stack.length) {
        return content.slice(start, index + 1);
      }
    }
  }

  return null;
}

function buildJsonCandidates(content: string) {
  const normalized = normalizeJsonCandidate(content);
  const candidates: string[] = [];
  const addCandidate = (candidate: string | null | undefined) => {
    const trimmed = normalizeJsonCandidate(candidate);
    if (!trimmed || candidates.includes(trimmed)) {
      return;
    }

    candidates.push(trimmed);
    const withoutTrailingCommas = removeTrailingJsonCommas(trimmed);
    if (withoutTrailingCommas !== trimmed && !candidates.includes(withoutTrailingCommas)) {
      candidates.push(withoutTrailingCommas);
    }
  };

  for (const match of normalized.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)) {
    addCandidate(match[1]);
  }

  addCandidate(findBalancedJsonSlice(normalized));

  const firstObject = normalized.indexOf('{');
  const lastObject = normalized.lastIndexOf('}');
  if (firstObject >= 0 && lastObject > firstObject) {
    addCandidate(normalized.slice(firstObject, lastObject + 1));
  }

  const firstArray = normalized.indexOf('[');
  const lastArray = normalized.lastIndexOf(']');
  if (firstArray >= 0 && lastArray > firstArray) {
    addCandidate(normalized.slice(firstArray, lastArray + 1));
  }

  addCandidate(normalized);
  return candidates;
}

export function parseLlmJson<T>(content: string): { ok: true; value: T } | { ok: false } {
  for (const candidate of buildJsonCandidates(content)) {
    try {
      return { ok: true, value: JSON.parse(candidate) as T };
    } catch {
      continue;
    }
  }

  return { ok: false };
}

export async function callDeepSeekChat(
  messages: LlmMessage[],
  options?: LlmOptions,
  env: NodeJS.ProcessEnv = process.env,
) {
  const apiKey = readApiKey(env);
  const endpoint = `${(env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com/v1').replace(/\/$/, '')}/chat/completions`;

  const payload: LlmChatRequest = {
    model: options?.model || env.DEEPSEEK_MODEL || 'deepseek-chat',
    messages,
    temperature: options?.temperature ?? 0.4,
    max_tokens: options?.maxTokens ?? 600,
    response_format: options?.jsonMode ? { type: 'json_object' } : { type: 'text' },
  };

  const fetchTimeoutMs = options?.timeoutMs ?? 60_000;
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    if (attempt > 0) {
      await sleep(getRetryDelay(attempt - 1));
    }

    const controller = new AbortController();
    const fetchTimer = setTimeout(() => controller.abort(), fetchTimeoutMs);

    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(payload),
        cache: 'no-store',
        signal: controller.signal,
      });
    } catch (err) {
      if ((err as { name?: string }).name === 'AbortError') {
        lastError = new LlmProviderError(
          `DeepSeek request aborted after ${fetchTimeoutMs}ms`,
          'DEEPSEEK_REQUEST_TIMEOUT',
          attempt < MAX_RETRIES,
        );
        continue;
      }
      throw err;
    } finally {
      clearTimeout(fetchTimer);
    }

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      const retryable = RETRYABLE_STATUS_CODES.has(response.status);
      lastError = new LlmProviderError(
        `DeepSeek request failed (${response.status}): ${detail.slice(0, 220)}`,
        'DEEPSEEK_REQUEST_FAILED',
        retryable,
      );

      if (retryable && attempt < MAX_RETRIES) {
        continue;
      }
      throw lastError;
    }

    const data = (await response.json()) as LlmChatResponse;
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) {
      throw new LlmProviderError('DeepSeek returned empty content', 'DEEPSEEK_EMPTY_CONTENT');
    }

    return content;
  }

  throw lastError ?? new LlmProviderError('DeepSeek request failed after retries', 'DEEPSEEK_RETRIES_EXHAUSTED');
}

export async function callDeepSeekJson<T>(
  messages: LlmMessage[],
  options?: Omit<LlmOptions, 'jsonMode'>,
  env: NodeJS.ProcessEnv = process.env,
) {
  const content = await callDeepSeekChat(messages, { ...options, jsonMode: true }, env);
  const parsed = parseLlmJson<T>(content);
  if (parsed.ok) {
    return parsed.value;
  }

  throw new LlmProviderError('DeepSeek JSON parse failed', 'DEEPSEEK_JSON_PARSE_FAILED');
}

export const deepSeekLlmClient: LlmClient = {
  chat: (messages, options) => callDeepSeekChat(messages, options),
  json: (messages, options) => callDeepSeekJson(messages, options),
};
