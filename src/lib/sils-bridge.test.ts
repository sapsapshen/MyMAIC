import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import {
  createBridgeIdentityHeaders,
  mapSilsInternalHref,
  rewriteSilsCss,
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
  assert.ok(raw);
  const expected = createHmac('sha256', secret).update(raw, 'utf8').digest('hex');
  assert.equal(headers['x-mymaic-sig'], expected);
  const decoded = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
  assert.equal(decoded.uid, 'usr_1');
  assert.deepEqual(decoded.roles, ['teacher', 'admin']);
  assert.equal(decoded.exp, 1090);
});

test('createBridgeIdentityHeaders returns nothing without a secret', () => {
  assert.deepEqual(createBridgeIdentityHeaders({ uid: 'u' }, ''), {});
});

test('mapSilsInternalHref rewrites SILS assets and pages, leaves MyMAIC routes alone', () => {
  assert.equal(mapSilsInternalHref('/assets/styles.css?v=1'), '/learn/assets/styles.css?v=1');
  assert.equal(mapSilsInternalHref('assets/paper.js'), '/learn/assets/paper.js');
  assert.equal(mapSilsInternalHref('/cases'), '/learn/cases');
  assert.equal(mapSilsInternalHref('/teams#plans'), '/learn/teams#plans');
  assert.equal(mapSilsInternalHref('/'), '/learn/');
  assert.equal(mapSilsInternalHref('/#chapter-1'), '/learn#chapter-1');
  assert.equal(mapSilsInternalHref('courses.html'), '/learn/courses.html');
  assert.equal(mapSilsInternalHref('/courses.html'), '/learn/courses.html');

  // MyMAIC's own routes must not be touched
  assert.equal(mapSilsInternalHref('/practice'), '/practice');
  assert.equal(mapSilsInternalHref('/pricing'), '/pricing');
  assert.equal(mapSilsInternalHref('/learn#chapter-5'), '/learn#chapter-5');
  assert.equal(mapSilsInternalHref('#chapter-2'), '#chapter-2');
  assert.equal(mapSilsInternalHref('https://github.com/sapsapshen/SILS'), 'https://github.com/sapsapshen/SILS');

  // Unified login goes to MyMAIC /auth
  assert.equal(mapSilsInternalHref('/auth/login?return_to=%2Fadmin'), '/auth?redirect=%2Flearn');
});

test('rewriteSilsHtml rewrites tags only, never prose or script strings', () => {
  const html = [
    '<html><head><link rel="stylesheet" href="/assets/a.css"></head>',
    '<body><header class="app-header"><a class="wordmark" href="/">SILS</a></header>',
    '<p>Example text: href="assets/not-a-tag.png"</p>',
    '<img src="assets/pic.png">',
    '<a href="/practice">Practice</a>',
    '<script>var s = \'href="/cases"\';</script>',
    '</body></html>',
  ].join('');
  const out = rewriteSilsHtml(html);
  assert.match(out, /href="\/learn\/assets\/a\.css"/);
  assert.match(out, /src="\/learn\/assets\/pic\.png"/);
  assert.match(out, /Example text: href="assets\/not-a-tag\.png"/);
  assert.match(out, /<script>var s = 'href="\/cases"';<\/script>/);
  assert.match(out, /<a href="\/practice">Practice<\/a>/);
  assert.match(out, /href="\/sils-merge\/merge-shell\.css"/);
  assert.match(out, /class="mm-shell-header"/);
  assert.match(out, /超智空间/);
  assert.match(out, /__MM_LEARN_BRIDGE__/);
});

test('rewriteSilsCss prefixes absolute asset urls', () => {
  assert.equal(rewriteSilsCss("body{background:url('/assets/a.webp')}"), "body{background:url('/learn/assets/a.webp')}");
});

test('rewriteSilsDataAssetPaths rewrites escaped and plain asset refs', () => {
  const js = 'const a = \\"<img src=\\\"assets/manuscript/c1.webp\\\" href=\\\"assets/manuscript/a.pdf\\\">\\"";';
  const out = rewriteSilsDataAssetPaths(js);
  assert.ok(out.includes('/learn/assets/manuscript/c1.webp'));
  assert.ok(out.includes('/learn/assets/manuscript/a.pdf'));
  assert.equal(out.includes('src=\\\"assets/'), false);
});

test('injected inline scripts are syntactically valid and map relative assets', async () => {
  const vm = await import('node:vm');
  const html = rewriteSilsHtml('<html><head></head><body><img src="assets/x.png"></body></html>');
  const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.ok(blocks.length >= 2);
  for (const code of blocks) new vm.Script(code);
  const first = blocks[0];
  const a = first.indexOf('function mapAsset(u){');
  const b = first.indexOf('function patchProp(');
  assert.ok(a >= 0 && b > a);
  const mapFnSrc = first.slice(a, b);
  const ctx: Record<string, unknown> = { PREFIX: '/learn' };
  vm.createContext(ctx);
  vm.runInContext(mapFnSrc + '; this.mapAsset = mapAsset;', ctx);
  const mapAsset = ctx.mapAsset as (u: string) => string;
  assert.equal(mapAsset('assets/a.png'), '/learn/assets/a.png');
  assert.equal(mapAsset('/assets/a.png'), '/learn/assets/a.png');
  assert.equal(mapAsset('../../assets/vendor/pyodide/pyodide.js'), '/learn/assets/vendor/pyodide/pyodide.js');
  assert.equal(mapAsset('/learn/assets/x.png'), '/learn/assets/x.png');
  assert.equal(mapAsset('/api/session'), '/api/session');
});

test('rewriteSilsHtml rewrites script src tags while keeping inline code untouched', () => {
  const out = rewriteSilsHtml('<script src="assets/paper.js?v=1"></script><script src="/assets/other.js"></script>');
  assert.ok(out.includes('<script src="/learn/assets/paper.js?v=1"></script>'));
  assert.ok(out.includes('<script src="/learn/assets/other.js"></script>'));
});

test('rewriteSilsJsAssetRefs rewrites template HTML and string asset refs', () => {
  const code = `const a = '<img src="assets/home/arrow.svg">'; const b = 'assets/exercises.js'; const w = 'assets/exercise-worker.js';`;
  const out = rewriteSilsJsAssetRefs(code);
  assert.ok(out.includes('src="/learn/assets/home/arrow.svg"'));
  assert.ok(out.includes("'/learn/assets/exercises.js'"));
  assert.ok(out.includes("'/learn/assets/exercise-worker.js'"));
  assert.equal(out.includes('src="assets/'), false);
});
