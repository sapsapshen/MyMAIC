import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildVideoQuery,
  parseVideoDuration,
  scoreVideoRelevance,
  searchExternalVideos,
  searchInternalVideoChunks,
  stripVideoMarkup,
} from './videos.ts';
import type { CourseDraft } from '@/lib/types';

function env(values: Record<string, string> = {}): NodeJS.ProcessEnv {
  return { NODE_ENV: 'test', ...values };
}

function draft(overrides: Partial<CourseDraft> = {}): CourseDraft {
  return {
    requirement: '  分数的加法  ',
    language: 'zh-CN',
    webSearch: false,
    includeVoice: false,
    includeVideoSearch: true,
    includeVideoGeneration: false,
    ...overrides,
  };
}

test('buildVideoQuery prefers the classroom prompt hint and collapses whitespace', () => {
  assert.equal(buildVideoQuery(draft()), '分数的加法');
  assert.equal(
    buildVideoQuery(draft({
      requirement: 'ignored',
      promptHints: { presetId: 'p', classroomPrompt: '  用 披萨  解释分数 ', videoPrompt: 'v' },
    })),
    '用 披萨 解释分数',
  );
});

test('parseVideoDuration handles mm:ss and hh:mm:ss', () => {
  assert.equal(parseVideoDuration('12:34'), 754);
  assert.equal(parseVideoDuration('1:02:03'), 3723);
  assert.equal(parseVideoDuration(undefined), 0);
  assert.equal(parseVideoDuration('abc'), 0);
});

test('stripVideoMarkup removes tags and decodes entities', () => {
  assert.equal(stripVideoMarkup('<em>Fractions</em> &amp; <b>Decimals</b>'), 'Fractions & Decimals');
});

test('scoreVideoRelevance rewards title token overlap', () => {
  const high = scoreVideoRelevance('分数的加法 入门', '分数的加法');
  const low = scoreVideoRelevance('代数拓扑导论', '分数的加法');
  assert.ok(high > low);
  assert.ok(high <= 1 && high >= 0);
  assert.ok(low >= 0 && low <= 1);
});

test('external search maps real Bilibili rows and sorts by relevance', async () => {
  const requested: string[] = [];
  const responses = await searchExternalVideos(draft(), {
    fetchImpl: (async (input: RequestInfo | URL) => {
      requested.push(String(input));
      return new Response(JSON.stringify({
        code: 0,
        data: {
          result: [
            {
              bvid: 'BV1low',
              title: '无关内容',
              arcurl: 'https://www.bilibili.com/video/BV1low',
              duration: '05:00',
              author: 'someone',
            },
            {
              bvid: 'BV1high',
              title: '<em>分数的加法</em> 详解',
              arcurl: 'https://www.bilibili.com/video/BV1high',
              pic: '//i0.hdslb.com/cover.jpg',
              duration: '12:34',
              author: 'teacher',
            },
          ],
        },
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }) as typeof fetch,
  });

  assert.equal(responses.length, 2);
  assert.equal(responses[0]?.id, 'bilibili-BV1high');
  assert.equal(responses[0]?.title, '分数的加法 详解');
  assert.equal(responses[0]?.durationSec, 754);
  assert.equal(responses[0]?.thumbnailUrl, 'https://i0.hdslb.com/cover.jpg');
  assert.equal(responses[1]?.id, 'bilibili-BV1low');
  assert.ok(requested[0]?.includes('keyword='));
});

test('external search returns an empty list instead of fabricated cards when the provider fails', async () => {
  const responses = await searchExternalVideos(draft(), {
    fetchImpl: (async () => new Response('blocked', { status: 412 })) as typeof fetch,
  });
  assert.deepEqual(responses, []);

  const thrown = await searchExternalVideos(draft(), {
    fetchImpl: (async () => {
      throw new Error('offline');
    }) as typeof fetch,
  });
  assert.deepEqual(thrown, []);
});

test('internal search stays empty when no library endpoint is configured', async () => {
  assert.deepEqual(await searchInternalVideoChunks(draft(), { env: env() }), []);
  assert.deepEqual(await searchInternalVideoChunks(draft({ requirement: '' }), {
    env: env({ INTERNAL_VIDEO_SEARCH_URL: 'https://library.internal/search' }),
  }), []);
});

test('internal search posts to the configured library and validates chunks', async () => {
  let receivedBody = '';
  let receivedAuth = '';
  const chunks = await searchInternalVideoChunks(draft(), {
    env: env({
      INTERNAL_VIDEO_SEARCH_URL: 'https://library.internal/search',
      INTERNAL_VIDEO_SEARCH_TOKEN: 'secret-token',
    }),
    fetchImpl: (async (_input: RequestInfo | URL, init?: RequestInit) => {
      receivedBody = String(init?.body ?? '');
      receivedAuth = new Headers(init?.headers).get('Authorization') ?? '';
      return new Response(JSON.stringify({
        chunks: [
          {
            id: 'chunk-1',
            libraryVideoId: 'video-9',
            title: '分数的加法 课堂切片',
            startSec: 30,
            endSec: 95,
            summary: '从披萨模型引入同分母加法。',
            relevance: 0.88,
          },
          { id: 'broken' },
        ],
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }) as typeof fetch,
  });

  assert.deepEqual(JSON.parse(receivedBody), { query: '分数的加法', limit: 3 });
  assert.equal(receivedAuth, 'Bearer secret-token');
  assert.equal(chunks.length, 1);
  assert.equal(chunks[0]?.id, 'chunk-1');
});

test('internal search drops chunks whose end precedes their start', async () => {
  const chunks = await searchInternalVideoChunks(draft(), {
    env: env({ INTERNAL_VIDEO_SEARCH_URL: 'https://library.internal/search' }),
    fetchImpl: (async () => new Response(JSON.stringify({
      chunks: [{
        id: 'chunk-bad',
        libraryVideoId: 'video-1',
        title: 'Broken range',
        startSec: 100,
        endSec: 40,
        summary: '',
        relevance: 0.5,
      }],
    }), { status: 200 })) as typeof fetch,
  });

  assert.deepEqual(chunks, []);
});
