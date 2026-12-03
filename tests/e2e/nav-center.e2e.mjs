/**
 * E2E: the top nav's visible contents must stay horizontally centred on the
 * viewport, at every route and width, WITHOUT changing painted styles or
 * re-introducing tab-switch layout shift.
 *
 * Assertions:
 *  C1  inner container centred on viewport (left gap == right gap).
 *  C2  visible content cluster (brand.left .. actions.right) centred on
 *      viewport: |contentCenter - viewportCenter| <= TOL, at every route
 *      and width. (No horizontal overflow either.)
 *  C2b content edges NOT clipped: brand.left >= -TOL and
 *      actions.right <= viewportWidth + TOL. Guards against the case where
 *      `justify-content:center` pushes the first/last items past the edges
 *      while the content CENTRE still reads as centered (scrollW alone does
 *      not catch left-edge overflow because body uses overflow-x:clip).
 *      Skipped (not failed) when brand/actions are not rendered.
 *  C3  painted appearance of an active nav link unchanged (fixed expected
 *      values captured from the verified baseline).
 *  C4  switching the active tab causes zero geometry drift (x/y/w/h).
 *
 * Usage:
 *   node tests/e2e/nav-center.e2e.mjs --base-url http://127.0.0.1:8881
 * Exit 0 = all checks pass.
 */
import { chromium } from 'playwright';
import path from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';

const args = process.argv.slice(2);
const argOf = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const BASE = argOf('base-url', 'http://127.0.0.1:8881');
const OUT = path.resolve(argOf('out', 'test-results/nav-center'));
const TOL = Number(argOf('tol', '1')); // px; sub-pixel/rounding tolerance

const WIDTHS = [1920, 1600, 1440, 1280, 1024, 768, 620, 375];
const ROUTES = ['/', '/practice', '/mentor', '/classes', '/explore', '/pricing', '/dashboard', '/classroom'];

let failures = 0;
const fail = (m) => { failures++; console.log('  FAIL ' + m); };
const pass = (m) => console.log('  PASS ' + m);

const measure = () => {
  const vw = document.documentElement.clientWidth;
  const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: +b.left.toFixed(2), r: +b.right.toFixed(2), w: +b.width.toFixed(2), h: +b.height.toFixed(2), y: +b.y.toFixed(2), display: getComputedStyle(e).display }; };
  const inner = r('.plat-nav__inner'), brand = r('.plat-nav__brand'), actions = r('.plat-nav__actions');
  const links = r('.plat-nav__links');
  const contentC = (brand && actions) ? (brand.l + actions.r) / 2 : null;
  const active = document.querySelector('.plat-nav__links .plat-nav__link--active') || document.querySelector('.plat-nav__links .plat-nav__link');
  const cs = active ? getComputedStyle(active) : null;
  return {
    vw, inner, brand, actions, links,
    innerDelta: inner ? +(inner.l - (vw - inner.r)).toFixed(2) : null,
    contentOff: contentC != null ? +(contentC - vw / 2).toFixed(2) : null,
    scrollW: document.documentElement.scrollWidth,
    appearance: cs ? { color: cs.color, bg: cs.backgroundColor, radius: cs.borderRadius,
      fontSize: cs.fontSize, fontWeight: cs.fontWeight, padding: cs.padding } : null,
  };
};

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await mkdir(OUT, { recursive: true });
const rows = [];

console.log('=== C1/C2) inner + content centering across routes x widths ===');
for (const width of WIDTHS) {
  await page.setViewportSize({ width, height: 900 });
  for (const route of ROUTES) {
    try {
      await page.goto(BASE + route, { waitUntil: 'networkidle', timeout: 60000 });
      await page.waitForSelector('.plat-nav__inner', { timeout: 15000 });
      const m = await page.evaluate(measure);
      rows.push({ width, route, ...m });
      const c1 = m.innerDelta != null && Math.abs(m.innerDelta) <= TOL;
      const c2 = m.contentOff != null && Math.abs(m.contentOff) <= TOL && m.scrollW <= width;
      // C2b: content edges must stay inside the viewport. If an element is
      // not rendered (e.g. actions hidden in drawer mode) there is no edge
      // to clip, so skip that side rather than failing.
      const leftOk = m.brand ? m.brand.l >= -TOL : true;
      const rightOk = m.actions ? m.actions.r <= width + TOL : true;
      const edgesLabel = `brand.l=${m.brand ? m.brand.l : 'n/a'} actions.r=${m.actions ? m.actions.r : 'n/a'}`;
      const tag = `${width}px ${route}`;
      if (c1 && c2 && leftOk && rightOk) {
        pass(`${tag}: innerΔ=${m.innerDelta} contentOff=${m.contentOff} scrollW=${m.scrollW} ${edgesLabel}`);
      } else {
        const why = [];
        if (!c1) why.push('inner');
        if (!c2) why.push('content/scroll');
        if (!leftOk) why.push('LEFT-CLIP');
        if (!rightOk) why.push('RIGHT-CLIP');
        fail(`${tag}: [${why.join(',')}] innerΔ=${m.innerDelta} contentOff=${m.contentOff} scrollW=${m.scrollW}/${width} ${edgesLabel}`);
      }
    } catch (e) {
      fail(`${width}px ${route}: load error ${e.message.slice(0, 100)}`);
    }
  }
}

console.log('\n=== C3) painted appearance unchanged ===');
const EXPECTED = {
  color: 'rgb(23, 107, 77)',
  bg: 'color(srgb 0.0901961 0.419608 0.301961 / 0.1)',
  radius: '9999px', fontSize: '13px', fontWeight: '500', padding: '6px 12px',
};
await page.setViewportSize({ width: 1440, height: 900 });
for (const route of ['/', '/practice', '/classes']) {
  await page.goto(BASE + route, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForSelector('.plat-nav__links .plat-nav__link');
  const a = (await page.evaluate(measure)).appearance;
  const ok = Object.entries(EXPECTED).every(([k, v]) => a[k] === v);
  if (ok) pass(`${route}: ${JSON.stringify(a)}`);
  else fail(`${route}: ${JSON.stringify(a)} expected ${JSON.stringify(EXPECTED)}`);
}

console.log('\n=== C4) zero shift when switching active tab ===');
await page.goto(BASE + '/practice', { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForSelector('.plat-nav__links .plat-nav__link');
const snap = () => Array.from(document.querySelectorAll('.plat-nav__links .plat-nav__link')).map((e) => { const r = e.getBoundingClientRect(); return { x: +r.x.toFixed(2), w: +r.width.toFixed(2), y: +r.y.toFixed(2), h: +r.height.toFixed(2) }; });
const base = await page.evaluate(snap);
let mdx = 0, mdw = 0, mdy = 0, mdh = 0;
for (let i = 0; i < base.length; i++) {
  await page.evaluate((idx) => document.querySelectorAll('.plat-nav__links .plat-nav__link').forEach((e, j) => e.classList.toggle('plat-nav__link--active', j === idx)), i);
  const cur = await page.evaluate(snap);
  cur.forEach((c, j) => {
    mdx = Math.max(mdx, Math.abs(c.x - base[j].x)); mdw = Math.max(mdw, Math.abs(c.w - base[j].w));
    mdy = Math.max(mdy, Math.abs(c.y - base[j].y)); mdh = Math.max(mdh, Math.abs(c.h - base[j].h));
  });
}
const d = `maxΔx=${mdx.toFixed(3)} maxΔw=${mdw.toFixed(3)} maxΔy=${mdy.toFixed(3)} maxΔh=${mdh.toFixed(3)}`;
if (mdx <= TOL && mdw <= TOL && mdy <= TOL && mdh <= TOL) pass('C4 ' + d); else fail('C4 ' + d);

await writeFile(path.join(OUT, 'center-evidence.json'), JSON.stringify(rows, null, 2));
await browser.close();
console.log(`\nRESULT: ${failures === 0 ? 'ALL CENTERED / ZERO SHIFT' : failures + ' FAILURES'}`);
console.log(`evidence: ${path.join(OUT, 'center-evidence.json')}`);
process.exit(failures === 0 ? 0 : 1);
