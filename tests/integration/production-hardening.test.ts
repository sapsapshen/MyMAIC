import assert from 'node:assert/strict';
import test from 'node:test';
import { NextRequest } from 'next/server';
import { proxy } from '@/proxy';
import { GET as faviconGet } from '@/app/favicon.ico/route';
import { GET as presenceGet } from '@/app/api/companion/presence/route';

const APP_ORIGIN = 'https://ai.alphalio.cn';

process.env.APP_URL = APP_ORIGIN;

test('HTML documents are never handed to a shared cache for a year', async () => {
  const response = await proxy(new NextRequest(`${APP_ORIGIN}/guide`, {
    headers: { accept: 'text/html', 'sec-fetch-dest': 'document' },
  }));

  const cacheControl = response.headers.get('cache-control') ?? '';
  assert.match(cacheControl, /no-store/);
  assert.match(cacheControl, /private/);
  assert.equal(cacheControl.includes('s-maxage'), false);
});

test('API CORS echoes a whitelisted origin and does not advertise unused methods', async () => {
  const response = await proxy(new NextRequest(`${APP_ORIGIN}/api/health`, {
    headers: { origin: APP_ORIGIN },
  }));

  assert.equal(response.headers.get('access-control-allow-origin'), APP_ORIGIN);
  assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
  const methods = response.headers.get('access-control-allow-methods') ?? '';
  assert.equal(methods, 'GET,POST,DELETE,OPTIONS');
  assert.equal(methods.includes('PATCH'), false);
  assert.equal(methods.includes('PUT'), false);
  assert.match(response.headers.get('vary') ?? '', /Origin/);
});

test('a preflight from an unknown origin is rejected without CORS headers', async () => {
  const response = await proxy(new NextRequest(`${APP_ORIGIN}/api/health`, {
    method: 'OPTIONS',
    headers: { origin: 'https://attacker.example' },
  }));

  assert.equal(response.status, 403);
  assert.equal(response.headers.get('access-control-allow-origin'), null);
});

test('favicon redirect stays on the public origin instead of leaking localhost', () => {
  const response = faviconGet();
  assert.equal(response.status, 308);
  assert.equal(response.headers.get('location'), '/icon.png');
});

test('a GET on a write-only endpoint returns a documented 405, not an empty body', async () => {
  const response = presenceGet();
  assert.equal(response.status, 405);
  assert.equal(response.headers.get('allow'), 'POST');
  const body = (await response.json()) as { code?: string };
  assert.equal(body.code, 'METHOD_NOT_ALLOWED');
});
