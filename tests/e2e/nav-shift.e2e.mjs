/**
 * E2E: the top navigation must not shift when the active tab changes.
 *
 * Two independent checks, both measured in a real Edge browser:
 *
 *  A) Cross-page geometry: visit every route that activates a different nav
 *     tab and measure each link's getBoundingClientRect() x/width/y/height,
 *     plus the brand/links/actions/nav box geometry. Every tab's geometry
 *     must be identical across pages, because changing the active tab is the
 *     only difference. (The brand's own height is a known page-level design
 *     difference — 36px on home vs 26px elsewhere, deliberately unchanged —
 *     so it is excluded; the nav's overall height IS asserted.)
 *
 *  B) In-page toggling: force each link active in turn inside one page and
 *     re-measure x/width/y/height. This isolates CSS active-state geometry
 *     (font-weight etc.) from routing/data effects.
 *
 * Usage:
 *   node tests/e2e/nav-shift.e2e.mjs --base-url http://127.0.0.1:8881
 * Exit 0 = zero shift. Non-zero = drift (details printed).
 */
import { chromium } from 'playwright';
import path from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';

const args = process.argv.slice(2);
const argOf = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const BASE = argOf('base-url', 'http://127.0.0.1:8881');
const OUT = path.resolve(argOf('out', 'test-results/nav-shift'));
const TOL = Number(argOf('tol', '0.5'));

// One route per nav tab, so each visit activates a different tab.
const ROUTES = ['/', '/practice', '/mentor', '/classes', '/explore', '/pricing'];

const MEASURE = (specs) => {
  const result = {};
  for (const s of specs) {
    result[s.name] = Array.from(document.querySelectorAll(s.link)).map((el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return {
        text: (el.textContent || '').trim().slice(0, 24),
        x: +r.x.toFixed(3), width: +r.width.toFixed(3),
        y: +r.y.toFixed(3), height: +r.height.toFixed(3),
        font: cs.fontWeight, size: cs.fontSize, spacing: cs.letterSpacing,
      };
    });
  }
  const brand = document.querySelector('.plat-nav__brand');
  const br = brand ? brand.getBoundingClientRect() : null;
  const linksBox = document.querySelector('.plat-nav__links');
  const lb = linksBox ? linksBox.getBoundingClientRect() : null;
  const actions = document.querySelector('.plat-nav__actions');
  const ab = actions ? actions.getBoundingClientRect() : null;
  const navEl = document.querySelector('.plat-nav');
  const nb = navEl ? navEl.getBoundingClientRect() : null;
  const box = (r) => r ? {
    x: +r.x.toFixed(3), width: +r.width.toFixed(3),
    y: +r.y.toFixed(3), height: +r.height.toFixed(3),
  } : null;
  result.boxes = {
    brand: box(br),
    linksBox: box(lb),
    actions: box(ab),
    nav: box(nb), // navH = height; used to assert cross-page nav height stability
  };
  return result;
};

const NAV_SPECS = [
  { name: 'top-nav', link: '.plat-nav__links .plat-nav__link', active: 'plat-nav__link--active', attr: 'aria-current', attrVal: 'page' },
  { name: 'progress', link: '.plat-progress__step', active: 'plat-progress__step--active', attr: 'aria-current', attrVal: 'step' },
  { name: 'drawer', link: '.plat-mobile-drawer__nav .plat-mobile-drawer__link', active: 'plat-mobile-drawer__link--active', attr: null, attrVal: null },
];
const ALL_SPECS = [...NAV_SPECS, { name: 'menu-item', link: '.plat-nav__menu-item', active: 'plat-nav__menu-item--active', attr: null, attrVal: null }];

let failures = 0;
const fail = (m) => { failures++; console.log('  FAIL ' + m); };
const pass = (m) => console.log('  PASS ' + m);

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await mkdir(OUT, { recursive: true });

// ---- A) cross-page geometry ----
console.log('=== A) cross-page geometry (one route per active tab) ===');
const snapshots = [];
for (const route of ROUTES) {
  await page.goto(BASE + route, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForSelector('.plat-nav__links .plat-nav__link', { timeout: 20000 });
  const snap = await page.evaluate(MEASURE, ALL_SPECS);
  snapshots.push({ route, snap });
  const b = snap.boxes;
  const t = snap['top-nav'][0] || {};
  console.log(`  ${route.padEnd(12)} brand.w=${b.brand?.width} linksBox.x=${b.linksBox?.x} actions.x=${b.actions?.x} navH=${b.nav?.height} tab.y=${t.y} tab.h=${t.height} fonts=${snap['top-nav'].map(r => r.font).join('/')}`);
}

const ref = snapshots[0].snap;
// Cross-page comparison concerns the TOP NAV only. The progress rail is
// hidden on home by design and the mobile drawer is translated off-screen
// when closed, so their cross-page rects are not comparable; their
// active-state geometry is checked in section B instead.
for (const spec of ALL_SPECS.filter(s => s.name === 'top-nav')) {
  const baseRows = ref[spec.name];
  if (!baseRows?.length) { console.log(`  SKIP ${spec.name}: absent`); continue; }
  for (const { route, snap } of snapshots.slice(1)) {
    const rows = snap[spec.name];
    if (!rows || rows.length !== baseRows.length) { fail(`${spec.name} @${route}: link count changed`); continue; }
    let mdx = 0, mdw = 0, mdy = 0, mdh = 0;
    for (let i = 0; i < rows.length; i++) {
      mdx = Math.max(mdx, Math.abs(rows[i].x - baseRows[i].x));
      mdw = Math.max(mdw, Math.abs(rows[i].width - baseRows[i].width));
      mdy = Math.max(mdy, Math.abs(rows[i].y - baseRows[i].y));
      mdh = Math.max(mdh, Math.abs(rows[i].height - baseRows[i].height));
    }
    const d = `${spec.name} @${route}: maxΔx=${mdx.toFixed(3)} maxΔw=${mdw.toFixed(3)} maxΔy=${mdy.toFixed(3)} maxΔh=${mdh.toFixed(3)}`;
    if (mdx <= TOL && mdw <= TOL && mdy <= TOL && mdh <= TOL) pass(d); else fail(d);
  }
}
// box-level drift. brand's own height is a known, deliberately unchanged
// page-level design difference (36px home vs 26px elsewhere, Chief Q1), so
// compare only x/width for it. linksBox/actions/nav are compared on all four
// fields, including nav height (navH) and y.
for (const key of ['brand', 'linksBox', 'actions', 'nav']) {
  for (const { route, snap } of snapshots.slice(1)) {
    const a = ref.boxes[key], b = snap.boxes[key];
    if (!a || !b) continue;
    const dx = Math.abs(a.x - b.x), dw = Math.abs(a.width - b.width);
    const dy = Math.abs(a.y - b.y), dh = Math.abs(a.height - b.height);
    const fields = key === 'brand'
      ? (dx <= TOL && dw <= TOL)
      : (dx <= TOL && dw <= TOL && dy <= TOL && dh <= TOL);
    const d = `box ${key} @${route}: Δx=${dx.toFixed(3)} Δw=${dw.toFixed(3)} Δy=${dy.toFixed(3)} Δh=${dh.toFixed(3)}`;
    if (fields) pass(d); else fail(d);
  }
}

// ---- B) in-page active toggling ----
console.log('\n=== B) in-page active toggling ===');
await page.goto(BASE + '/practice', { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForSelector('.plat-nav__links .plat-nav__link');
// open dropdowns so menu items exist for measurement
await page.locator('.plat-nav__dropdown .plat-nav__select-trigger').first().click();
// Wait for the dropdown's open transition to actually finish, rather than a
// fixed sleep: measuring mid-animation produces false layout-shift readings.
await page.waitForFunction(() => {
  const menu = document.querySelector('.plat-nav__menu');
  return menu && menu.getAnimations().every((a) => a.playState === 'finished');
}, { timeout: 5000 });
const baseline = await page.evaluate(MEASURE, ALL_SPECS);

for (const spec of NAV_SPECS) {
  const count = await page.locator(spec.link).count();
  if (!count) { console.log(`  SKIP ${spec.name}`); continue; }
  for (let idx = 0; idx < count; idx++) {
    await page.evaluate(({ link, active, attr, attrVal, idx }) => {
      document.querySelectorAll(link).forEach((el, j) => {
        el.classList.toggle(active, j === idx);
        if (attr) {
          if (j === idx) el.setAttribute(attr, attrVal);
          else el.removeAttribute(attr);
        }
      });
    }, { ...spec, idx });
    const cur = await page.evaluate(MEASURE, ALL_SPECS);
    const a = baseline[spec.name], b = cur[spec.name];
    let mdx = 0, mdw = 0, mdy = 0, mdh = 0;
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      mdx = Math.max(mdx, Math.abs(b[i].x - a[i].x));
      mdw = Math.max(mdw, Math.abs(b[i].width - a[i].width));
      mdy = Math.max(mdy, Math.abs(b[i].y - a[i].y));
      mdh = Math.max(mdh, Math.abs(b[i].height - a[i].height));
    }
    const d = `${spec.name} active#${idx}: Δx=${mdx.toFixed(3)} Δw=${mdw.toFixed(3)} Δy=${mdy.toFixed(3)} Δh=${mdh.toFixed(3)}`;
    if (mdx <= TOL && mdw <= TOL && mdy <= TOL && mdh <= TOL) pass(d); else fail(d);
  }
}
// menu-items: only font-weight differs; toggle active and confirm zero geometry drift
{
  const spec = ALL_SPECS.find(s => s.name === 'menu-item');
  const count = await page.locator(spec.link).count();
  for (let idx = 0; idx < count; idx++) {
    await page.evaluate(({ link, active, idx }) => {
      document.querySelectorAll(link).forEach((el, j) => el.classList.toggle(active, j === idx));
    }, { link: spec.link, active: spec.active, idx });
    const cur = await page.evaluate(MEASURE, ALL_SPECS);
    const a = baseline['menu-item'], b = cur['menu-item'];
    let mdx = 0, mdw = 0, mdy = 0, mdh = 0;
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      mdx = Math.max(mdx, Math.abs(b[i].x - a[i].x));
      mdw = Math.max(mdw, Math.abs(b[i].width - a[i].width));
      mdy = Math.max(mdy, Math.abs(b[i].y - a[i].y));
      mdh = Math.max(mdh, Math.abs(b[i].height - a[i].height));
    }
    const d = `menu-item active#${idx}: Δx=${mdx.toFixed(3)} Δw=${mdw.toFixed(3)} Δy=${mdy.toFixed(3)} Δh=${mdh.toFixed(3)}`;
    if (mdx <= TOL && mdw <= TOL && mdy <= TOL && mdh <= TOL) pass(d); else fail(d);
  }
}

await writeFile(path.join(OUT, 'snapshots.json'), JSON.stringify(snapshots, null, 2));
await browser.close();
console.log(`\nRESULT: ${failures === 0 ? 'ZERO SHIFT' : failures + ' FAILURES'}`);
console.log(`evidence: ${path.join(OUT, 'snapshots.json')}`);
process.exit(failures === 0 ? 0 : 1);
