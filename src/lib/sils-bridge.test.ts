import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import vm from 'node:vm';
import {
  createBridgeIdentityHeaders,
  mapSilsPageHref,
  mapSilsResourcePath,
  rewriteSilsDataAssetPaths,
  rewriteSilsHtml,
  rewriteSilsJsAssetRefs,
} from './sils-bridge.ts';

test('createBridgeIdentityHeaders signs base64url payload with HMAC-SHA256', () => {
  const secret = 'shared-secret-for-test';
  const headers = createBridgeIdentityHeaders(
    { uid: 'usr_1', email: 'a@b.c', displayName: 'Alice', roles: ['teacher', 'admin'] },
    secret,
    1000,
  );
  const raw = headers['x-mymaic-user'];
  const expected = createHmac('sha256', secret).update(raw, 'utf8').digest('hex');
  assert.equal(headers['x-mymaic-sig'], expected);
  const decoded = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
  assert.equal(decoded.uid, 'usr_1');
  assert.equal(decoded.exp, 1090);
});

test('mapSilsResourcePath rewrites assets to /learn-proxy and leaves other URLs alone', () => {
  assert.equal(mapSilsResourcePath('/assets/styles.css?v=1'), '/learn-proxy/assets/styles.css?v=1');
  assert.equal(mapSilsResourcePath('assets/paper.js'), '/learn-proxy/assets/paper.js');
  assert.equal(mapSilsResourcePath('/practice'), '/practice');
  assert.equal(mapSilsResourcePath('https://github.com/sapsapshen/SILS'), 'https://github.com/sapsapshen/SILS');
});

test('mapSilsPageHref maps SILS pages to top-level /learn routes', () => {
  assert.equal(mapSilsPageHref('/'), '/learn');
  assert.equal(mapSilsPageHref('/#chapter-1'), '/learn#chapter-1');
  assert.equal(mapSilsPageHref('/cases'), '/learn/cases');
  assert.equal(mapSilsPageHref('courses.html'), '/learn/courses');
  assert.equal(mapSilsPageHref('/teams#plans'), '/learn/teams#plans');
  assert.equal(mapSilsPageHref('/auth/login?return_to=%2Fadmin'), '/auth?redirect=%2Flearn');
  assert.equal(mapSilsPageHref('#chapter-2'), null);
});

test('rewriteSilsHtml injects bridge script only, rewrites tags, adds target=_top for page links', () => {
  const html = '<html><head></head><body><header class="app-header"><a class="wordmark" href="/">SILS</a><a href="courses.html">延伸课程</a></header><img src="assets/x.png"><script src="assets/a.js"></script></body></html>';
  const out = rewriteSilsHtml(html);
  assert.ok(out.includes('/sils-merge/merge-shell.css'));
  assert.ok(!out.includes('mm-shell-header'), 'must not inject fake header anymore');
  assert.ok(out.includes('src="/learn-proxy/assets/x.png"'));
  assert.ok(out.includes('<script src="/learn-proxy/assets/a.js"></script>'));
  assert.ok(/target="_top"[^>]*href="\/learn\/courses"|href="\/learn\/courses"[^>]*target="_top"/.test(out));
  const scripts = [...out.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.ok(scripts.length >= 1);
  for (const s of scripts) new vm.Script(s);
});

test('rewriteSilsDataAssetPaths and rewriteSilsJsAssetRefs point to /learn-proxy', () => {
  const js = 'src=\\"assets/manuscript/a.webp\\"';
  assert.ok(rewriteSilsDataAssetPaths(js).includes('/learn-proxy/assets/manuscript/a.webp'));
  assert.ok(rewriteSilsJsAssetRefs("const x = 'assets/a.js';").includes("'/learn-proxy/assets/a.js'"));
});
