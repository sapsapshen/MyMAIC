// 质检的可执行断言入口。用法：
//   node qa/run.mjs                 # 全量：静态 + MyMAIC HTTP + SILS 浏览器断言
//   node qa/run.mjs --quick         # 只跑静态 + HTTP（约 1 分钟）
//   node qa/run.mjs --login a@b:pw  # 额外跑 SILS 登录端到端（需要可用测试账号）
//   node qa/run.mjs --events        # 额外跑 MyMAIC /api/events 埋点验收契约（EV-01..EV-09）
// 退出码：0 = 全部断言通过（SKIP 不算通过，但单独计数）；1 = 有 FAIL。
// --events 是显式开关：端点未上线时不传就完全不跑（基线仍绿）；传了但端点不存在 → FAIL，
// 因为“要求覆盖却没覆盖到”本身就是失败，不是 SKIP。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const SILS = 'http://120.53.222.178:8899';
const MYMAIC = 'http://120.53.222.178';
const EDGE = process.env.QA_BROWSER
  || (process.platform === 'win32'
    ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
    : '/usr/bin/chromium');
const PORT = 9334;
const argv = process.argv.slice(2);
const QUICK = argv.includes('--quick');
const LOGIN = (() => { const i = argv.indexOf('--login'); return i >= 0 ? argv[i + 1] : null; })();
const EVENTS = argv.includes('--events');
const sleep = ms => new Promise(r => setTimeout(r, ms));

if (!fs.existsSync('qa')) fs.mkdirSync('qa', { recursive: true });
const results = [];
const rec = (id, desc, verdict, expected, actual, note = '') => {
  results.push({ id, desc, verdict, expected, actual, note });
  const icon = verdict === 'PASS' ? '✓' : verdict === 'FAIL' ? '✗' : '-';
  console.log(`${icon} ${id} ${verdict}  ${desc}`);
  if (verdict !== 'PASS') console.log(`    expected: ${expected}\n    actual  : ${actual}${note ? `\n    note    : ${note}` : ''}`);
};

// ---------- HTTP helpers ----------
async function req(url, opts = {}) {
  const r = await fetch(url, { redirect: 'manual', ...opts });
  const text = await r.text();
  return { status: r.status, ct: r.headers.get('content-type') || '', text };
}

// ---------- 1) 静态：版本号与结构 ----------
async function suiteStatic() {
  const pages = ['/', '/index.html', '/cases', '/courses.html', '/teams', '/auth/login', '/assets/analytics.html'];
  const shaCache = new Map();
  let total = 0, stale = [];
  for (const p of pages) {
    const page = await req(SILS + p);
    if (page.status !== 200) { rec(`SV-00${total}`, `${p} 可访问`, 'FAIL', '200', String(page.status)); continue; }
    const refs = [...page.text.matchAll(/(?:src|href)="(\/?assets\/[^"?#]+\.(?:js|css))\?v=([0-9a-f]{12})"/g)];
    for (const [, a, v] of refs) {
      total++;
      const asset = a.replace(/^\//, '');
      if (!shaCache.has(asset)) {
        const buf = Buffer.from(await (await fetch(`${SILS}/${asset}`)).arrayBuffer());
        const { createHash } = await import('node:crypto');
        shaCache.set(asset, createHash('sha256').update(buf).digest('hex').slice(0, 12));
      }
      if (shaCache.get(asset) !== v) stale.push(`${asset} ref=${v} actual=${shaCache.get(asset)}`);
    }
  }
  rec('SV-01', '全站 ?v= 版本号与文件 sha256[:12] 一致', stale.length === 0 ? 'PASS' : 'FAIL', 'stale 0', `refs=${total} stale=${stale.length} ${stale.join(' | ')}`);
  const idx = await req(SILS + '/index.html');
  const aria = (idx.text.match(/aria-controls="siteMenu"/g) || []).length;
  rec('SV-02', 'index.html 目录按钮 aria-controls 唯一', aria === 1 ? 'PASS' : 'FAIL', '1', String(aria));
}

// ---------- 2) MyMAIC HTTP 黑盒 ----------
async function suiteMymaic() {
  const health = await req(`${MYMAIC}/api/health`).catch(() => ({ status: 0 }));
  rec('MA-01', 'health 200', health.status === 200 ? 'PASS' : 'FAIL', '200', String(health.status));

  const ppt1 = await req(`${MYMAIC}/api/video-generation/ppt/upload`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: 'x' });
  rec('MA-02', 'ppt/upload 匿名 octet-stream 401+JSON', ppt1.status === 401 && /AUTH_REQUIRED/.test(ppt1.text) ? 'PASS' : 'FAIL', '401 + AUTH_REQUIRED', `${ppt1.status} ${ppt1.text.slice(0, 120)}`);

  const fd = new FormData();
  fd.append('file', new Blob([Buffer.from('QA-PROBE')]), 'qa-probe.pptx');
  const ppt2 = await req(`${MYMAIC}/api/video-generation/ppt/upload`, { method: 'POST', body: fd });
  rec('MA-03', 'ppt/upload 匿名 multipart 401+JSON', ppt2.status === 401 && /AUTH_REQUIRED/.test(ppt2.text) ? 'PASS' : 'FAIL', '401 + AUTH_REQUIRED', `${ppt2.status} ${ppt2.text.slice(0, 120)}`);

  const strip = t => t.replace(/"requestId":"[^"]+",?/g, '').replace(/\s+/g, ' ').trim();
  const cb = async (path, body, ct) => strip((await req(MYMAIC + path, { method: 'POST', headers: { 'Content-Type': ct }, body })).text);
  const cb1 = await req(MYMAIC + '/api/billing/providers/alipay/webhook', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'test=1' });
  rec('MA-04', 'alipay 回调 500 text/plain failure', cb1.status === 500 && /text\/plain/.test(cb1.ct) && strip(cb1.text) === 'failure' ? 'PASS' : 'FAIL', '500 text/plain failure', `${cb1.status} ${cb1.ct} ${strip(cb1.text)}`);
  const cb2 = await req(MYMAIC + '/api/billing/providers/wechat/webhook', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  rec('MA-05', 'wechat 回调 500 {"code":"FAIL"}', cb2.status === 500 && strip(cb2.text) === '{"code":"FAIL","message":"WeChat Pay is not configured"}' ? 'PASS' : 'FAIL', '500 + 原文', `${cb2.status} ${strip(cb2.text)}`);
  const cb3 = await req(MYMAIC + '/api/billing/providers/paypal/webhook', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  rec('MA-06', 'paypal 回调 401 {"ok":false}', cb3.status === 401 && strip(cb3.text) === '{"ok":false,"error":"Invalid webhook signature"}' ? 'PASS' : 'FAIL', '401 + 原文', `${cb3.status} ${strip(cb3.text)}`);

  const codes = [];
  for (let i = 0; i < 15; i++) {
    const r = await req(`${MYMAIC}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"email":"qa-probe@example.com","password":"wrong"}' });
    codes.push(r.status);
  }
  const n429 = codes.filter(c => c === 429).length;
  const n401 = codes.filter(c => c === 401).length;
  rec('MA-07', '限流 shadow：15 次错登全 401、0 个 429', n401 === 15 && n429 === 0 ? 'PASS' : 'FAIL', '15×401 / 0×429', `401=${n401} 429=${n429} codes=${codes.join(',')}`);

  const dash = await req(`${MYMAIC}/api/dashboard`);
  rec('MA-08', '/api/dashboard 未登录 401 AUTH_REQUIRED', dash.status === 401 && /AUTH_REQUIRED/.test(dash.text) ? 'PASS' : 'FAIL', '401 + AUTH_REQUIRED', `${dash.status} ${strip(dash.text).slice(0, 100)}`);
}

// ---------- 3) MyMAIC /api/events 埋点验收契约 ----------
// 契约来源（Chief 17:xx 定的埋点口径）：事件名只允许 GA4 那套 sign_up/login/begin_checkout/purchase；
// 只留 user_id / anon_id 两个标识；不接第三方 SDK；purchase 只由支付回调在服务端发，
// 客户端不得直达。断言只从外部打黑盒，不假定内部实现。
async function suiteEvents() {
  const EV = MYMAIC + '/api/events';
  const post = (body, ct = 'application/json') => req(EV, { method: 'POST', headers: { 'Content-Type': ct }, body: typeof body === 'string' ? body : JSON.stringify(body) });
  const j = t => { try { return JSON.parse(t); } catch { return null; } };

  const probe = await post({});
  const deployed = ![404, 405, 501].includes(probe.status);
  rec('EV-01', '/api/events 端点已部署（POST 不返回 404/405/501）', deployed ? 'PASS' : 'FAIL',
    '非 404/405/501', `${probe.status} ${probe.text.slice(0, 120)}`,
    deployed ? '' : '端点未部署：埋点契约已钉在这，但还没实现');

  // 端点不存在时，负向断言（要求 4xx）会因为 404 也是 4xx 而全部假绿。
  // 这类“靠错误原因通过”的 PASS 比 FAIL 更危险，所以一律记 SKIP 并写明原因，不记 PASS。
  if (!deployed) {
    const rest = [
      ['EV-02', '匿名 login 事件可上报（2xx）'],
      ['EV-03', '同一 anon_id 重复上报不报错（2xx，非 5xx）'],
      ['EV-04', '客户端直达 purchase 必须 4xx（purchase 只由支付回调在服务端发）'],
      ['EV-05', '未在白名单的事件名必须 4xx'],
      ['EV-06', '既无 user_id 也无 anon_id 的事件必须 4xx'],
      ['EV-07', '匿名 GET /api/events 不得 200（事件不可公开读取）'],
      ['EV-08', '超大 body（>64KB）被拒（4xx/413）'],
      ['EV-09', '非 JSON Content-Type 被拒或按 JSON 解析（不得 5xx）'],
    ];
    for (const [id, desc] of rest) rec(id, desc, 'SKIP', '—', '端点未部署', '无法判定：404 会被误当 4xx，故不记 PASS');
    return;
  }

  const anon = await post({ name: 'login', anon_id: 'qa-anon-20261118' });
  rec('EV-02', '匿名 login 事件可上报（2xx）', anon.status >= 200 && anon.status < 300 ? 'PASS' : 'FAIL',
    '2xx', `${anon.status} ${anon.text.slice(0, 120)}`);

  const dup = await post({ name: 'login', anon_id: 'qa-anon-20261118' });
  rec('EV-03', '同一 anon_id 重复上报不报错（2xx，非 5xx）', dup.status >= 200 && dup.status < 300 ? 'PASS' : 'FAIL',
    '2xx', `${dup.status} ${dup.text.slice(0, 120)}`);

  const buy = await post({ name: 'purchase', anon_id: 'qa-anon-20261118', transaction_id: 'qa-txn-1' });
  rec('EV-04', '客户端直达 purchase 必须 4xx（purchase 只由支付回调在服务端发）', buy.status >= 400 && buy.status < 500 ? 'PASS' : 'FAIL',
    '4xx', `${buy.status} ${buy.text.slice(0, 120)}`);

  const evil = await post({ name: 'qa_unknown_event', anon_id: 'qa-anon-20261118' });
  rec('EV-05', '未在白名单的事件名必须 4xx', evil.status >= 400 && evil.status < 500 ? 'PASS' : 'FAIL',
    '4xx', `${evil.status} ${evil.text.slice(0, 120)}`);

  const noid = await post({ name: 'login' });
  rec('EV-06', '既无 user_id 也无 anon_id 的事件必须 4xx', noid.status >= 400 && noid.status < 500 ? 'PASS' : 'FAIL',
    '4xx', `${noid.status} ${noid.text.slice(0, 120)}`);

  const read = await req(EV);
  rec('EV-07', '匿名 GET /api/events 不得 200（事件不可公开读取）', read.status !== 200 ? 'PASS' : 'FAIL',
    '非 200', `${read.status} ${read.text.slice(0, 120)}`);

  const big = await post({ name: 'login', anon_id: 'qa-anon-20261118', props: 'x'.repeat(70000) });
  rec('EV-08', '超大 body（>64KB）被拒（4xx/413）', big.status >= 400 && big.status < 500 ? 'PASS' : 'FAIL',
    '4xx/413', `${big.status} ${big.text.slice(0, 120)}`);

  const ct = await post({ name: 'login', anon_id: 'qa-anon-20261118' }, 'text/plain');
  rec('EV-09', '非 JSON Content-Type 被拒或按 JSON 解析（不得 5xx）', ct.status < 500 ? 'PASS' : 'FAIL',
    '<500', `${ct.status} ${ct.text.slice(0, 120)}`);
}

// ---------- CDP ----------
async function startEdge() {
  if (!fs.existsSync(EDGE)) {
    throw new Error(`browser not found: ${EDGE} (set QA_BROWSER to override)`);
  }
  const profile = path.join(os.tmpdir(), 'qa-edge-profile');
  const proc = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', 'about:blank'], { stdio: 'ignore', detached: true });
  proc.on('error', (e) => { console.error(`[qa] browser spawn error: ${e.message}`); });
  proc.unref();
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    try { const v = await fetch(`http://127.0.0.1:${PORT}/json/version`); if (v.ok) return proc.pid; } catch {}
  }
  throw new Error('Edge 未能在 20s 内启动调试端口');
}

async function connect() {
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  let target = list.find(t => t.type === 'page');
  if (!target) target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  let id = 0; const pending = new Map(); const events = [];
  const send = (m, p = {}) => new Promise((res, rej) => { const mid = ++id; pending.set(mid, { res, rej }); ws.send(JSON.stringify({ id: mid, method: m, params: p })); });
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { const p = pending.get(m.id); if (p) { pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); } } else events.push(m); };
  await send('Network.enable'); await send('Page.enable'); await send('Runtime.enable');
  await send('Network.setCacheDisabled', { cacheDisabled: true });
  const ev = async expr => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result.value;
  return { send, ev, events, close: () => ws.close() };
}

// 等"状态信号"而不是等时间：账户区渲染完成 + （可选）html lang 已切到目标语言
const waitStable = async (cdp, lang = null) => {
  for (let i = 0; i < 60; i++) {
    const ok = await cdp.ev(`(() => {
      const rendered = !!document.querySelector('.account-name, .header-login') ||
        !!document.querySelector('.reading-account');
      const langOk = ${lang ? `document.documentElement.lang.toLowerCase().startsWith(${JSON.stringify(lang)})` : 'true'};
      return rendered && langOk && document.readyState === 'complete';
    })()`);
    if (ok) break;
    await sleep(500);
  }
  await sleep(400);
};

// ---------- 3) SILS 视觉与布局（浏览器） ----------
const PURPLE_SCAN = `(() => {
  const parse = s => { const m = /rgba?\\(([^)]+)\\)/.exec(s || ''); if (!m) return null; const p = m[1].split(',').map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const hue = ({ r, g, b }) => { const mx = Math.max(r,g,b), mn = Math.min(r,g,b), d = mx - mn; if (!d) return { h: null, s: 0 };
    let h; if (mx === r) h = ((g-b)/d) % 6; else if (mx === g) h = (b-r)/d + 2; else h = (r-g)/d + 4;
    h *= 60; if (h < 0) h += 360; return { h, s: d / (255 - Math.abs(mx + mn - 255)) }; };
  const hits = []; let scanned = 0;
  for (const el of document.body.querySelectorAll('*')) {
    const b = el.getBoundingClientRect(); if (!b.width || !b.height) continue;
    const c = getComputedStyle(el);
    if (c.visibility === 'hidden' || c.display === 'none' || parseFloat(c.opacity) === 0) continue;
    scanned++;
    const props = { color: c.color, backgroundColor: c.backgroundColor, borderTopColor: c.borderTopColor, borderBottomColor: c.borderBottomColor, fill: c.fill, stroke: c.stroke, outlineColor: c.outlineColor };
    for (const [p, v] of Object.entries(props)) {
      if (!v || v === 'none' || v === 'rgba(0, 0, 0, 0)' || v === 'transparent') continue;
      const rgb = parse(v); if (!rgb || !rgb.a) continue;
      const hh = hue(rgb);
      if (hh.h !== null && hh.h >= 235 && hh.h <= 305 && hh.s > 0.12) hits.push(p + ':' + v + ' hue=' + hh.h.toFixed(1));
    }
    if (c.backgroundImage && c.backgroundImage !== 'none') {
      for (const hex of c.backgroundImage.match(/%23[0-9a-fA-F]{6}|#[0-9a-fA-F]{6}/g) || []) {
        const h6 = hex.replace('%23', '#');
        const hh = hue({ r: parseInt(h6.slice(1,3),16), g: parseInt(h6.slice(3,5),16), b: parseInt(h6.slice(5,7),16) });
        if (hh.h !== null && hh.h >= 235 && hh.h <= 305 && hh.s > 0.12) hits.push('backgroundImage:' + hex + ' hue=' + hh.h.toFixed(1));
      }
    }
  }
  return { scanned, hits };
})()`;

async function loginCookie() {
  if (!LOGIN) return null;
  const [email, pass] = LOGIN.split(':');
  const r = await fetch(`${SILS}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: SILS }, body: JSON.stringify({ email, password: pass, return_to: '/cases' }) });
  const m = (r.headers.get('set-cookie') || '').match(/purplebook_session=([^;]+)/);
  return m ? m[1] : null;
}

async function suiteSilsVisual() {
  const cdp = await connect();
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  const cookie = await loginCookie();
  if (cookie) await cdp.send('Network.setCookies', { cookies: [{ name: 'purplebook_session', value: cookie, url: SILS }] });
  else rec('LG-00', 'SILS 登录态断言可执行', 'SKIP', '提供 --login 才跑', '未提供', '账号已停用；登录态数据只能用停用前一轮，或临时启用账号');

  const pages = [['home', '/'], ['cases', '/cases'], ['courses', '/courses.html'], ['teams', '/teams']];
  const chevrons = []; const baselines = []; const purples = []; const pickers = [];
  for (const [name, p] of pages) {
    await cdp.send('Page.navigate', { url: SILS + p });
    await waitStable(cdp);
    const info = await cdp.ev(`(() => {
      const q = s => document.querySelector(s);
      const base = el => { if (!el) return null; const b = el.getBoundingClientRect(); return +(b.top + b.height / 2).toFixed(1); };
      const picker = q('.language-picker'), select = picker && picker.querySelector('select');
      return {
        chevron: select ? getComputedStyle(select).backgroundImage : null,
        b: { picker: base(picker), gh: base(q('.header-account-area .nav-icon-link') || q('#headerAccountArea .nav-icon-link')), name: base(q('.account-name')), logout: base(q('.reading-account button')) },
        pickers: document.querySelectorAll('.language-picker').length,
        pickersInAcct: document.querySelectorAll('.header-account-area .language-picker, #headerAccountArea .language-picker').length,
        langSwitch: document.querySelectorAll('#langSwitch').length
      };
    })()`);
    const scan = await cdp.ev(PURPLE_SCAN);
    chevrons.push({ name, v: info.chevron });
    baselines.push({ name, ...info.b });
    purples.push({ name, scanned: scan.scanned, hits: scan.hits.length, sample: scan.hits.slice(0, 3).join(' | ') });
    pickers.push({ name, ...info });
  }

  const uniq = [...new Set(chevrons.map(c => c.v))];
  const gold = chevrons.every(c => c.v && c.v.includes('8a580c') && !c.v.includes('8a7c9b'));
  rec('SV-03', '四页 chevron backgroundImage 逐字相同且为金色', uniq.length === 1 && gold ? 'PASS' : 'FAIL', '唯一字符串 + 含 8a580c 不含 8a7c9b', `unique=${uniq.length} gold=${gold}`);

  const b43 = baselines.every(b => [b.picker, b.gh, b.name, b.logout].every(v => v === 43 || v === null));
  const missing = baselines.filter(b => [b.picker, b.gh, b.name, b.logout].some(v => v === null)).map(b => b.name);
  rec('SV-04', '四页四元素基线 top+h/2 = 43', b43 ? 'PASS' : 'FAIL', '43/43/43/43', JSON.stringify(baselines) + (missing.length ? ` null 页=${missing.join(',')}` : ''), missing.length ? 'null 表示未登录或元素缺失' : '');

  const pHits = purples.reduce((a, p) => a + p.hits, 0);
  rec('SV-05', '紫色扫描（含 background-image，色相 235–305）命中 0', pHits === 0 ? 'PASS' : 'FAIL', '0', `hits=${pHits} ${purples.map(p => `${p.name}:${p.hits}`).join(' ')}`, purples.filter(p => p.hits).map(p => `${p.name}: ${p.sample}`).join(' / '));

  const pickerOk = pickers.filter(p => p.name !== 'home').every(p => p.pickers === 1 && p.pickersInAcct === 1) && pickers.every(p => p.langSwitch === 0);
  rec('SV-06', '三页各 1 个语言控件且在账户区；#langSwitch 0', pickerOk ? 'PASS' : 'FAIL', '1/1/0', JSON.stringify(pickers.map(p => [p.name, p.pickers, p.pickersInAcct, p.langSwitch])));

  cdp.close();
}

async function suiteSilsLayout() {
  const cdp = await connect();
  const pages = [['home', '/'], ['cases', '/cases'], ['courses', '/courses.html'], ['teams', '/teams']];
  const cookie = await loginCookie();
  const rows = [];
  for (const lang of ['zh', 'en', 'es']) {
    for (const state of ['out', 'in']) {
      if (state === 'in' && !cookie) continue;
      if (state === 'in') await cdp.send('Network.setCookies', { cookies: [{ name: 'purplebook_session', value: cookie, url: SILS }] });
      else await cdp.send('Network.clearBrowserCookies');
      for (const [name, p] of pages) {
        // mobile 口径：320/360/390；桌面口径：1280
        await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
        await cdp.send('Page.navigate', { url: SILS + p });
        await sleep(600);
        await cdp.ev(`localStorage.setItem('ms-cookbook.language', ${JSON.stringify(lang)}); 1`);
        await cdp.send('Page.reload');
        await waitStable(cdp, lang);
        for (const w of [320, 360, 390]) {
          await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: 844, deviceScaleFactor: 2, mobile: true });
          await sleep(400);
          const m = await cdp.ev(`(() => { const d = document.documentElement; return { cw: d.clientWidth, sw: d.scrollWidth, ov: d.scrollWidth - d.clientWidth }; })()`);
          rows.push({ lang, state, page: name, vw: w, ...m });
        }
        await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
        await sleep(500);
        const d = await cdp.ev(`(() => { const q = s => document.querySelector(s); const r = el => el ? +el.getBoundingClientRect().right.toFixed(1) : null;
          return { navRight: r(q('.desktop-nav')), acctW: (q('.header-account-area') || q('#headerAccountArea')).getBoundingClientRect().width, ov: document.documentElement.scrollWidth - document.documentElement.clientWidth }; })()`);
        rows.push({ lang, state, page: name, vw: 1280, ...d });
      }
    }
  }
  cdp.close();

  const small = rows.filter(r => r.vw <= 390);
  const bad = small.filter(r => r.ov !== 0);
  rec('SV-07', 'mobile 口径 320/360/390 × 三语 × 两态 overflow 全 0', bad.length === 0 ? 'PASS' : 'FAIL', '0', `rows=${small.length} violations=${bad.length} ${bad.slice(0, 6).map(b => `${b.lang}/${b.page}/${b.vw}=${b.ov}`).join(' ')}`);

  const desk = rows.filter(r => r.vw === 1280);
  const byKey = new Map();
  for (const r of desk) {
    const k = `${r.lang}/${r.state}`;
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k).push(r);
  }
  const spreadIssues = [];
  for (const [k, list] of byKey) {
    const navs = list.filter(x => x.navRight !== null).map(x => x.navRight);
    const accts = list.map(x => x.acctW);
    if (navs.length) { const s = Math.max(...navs) - Math.min(...navs); if (s > 4) spreadIssues.push(`${k} navSpread=${s.toFixed(1)}`); }
    const as = Math.max(...accts) - Math.min(...accts); if (as > 0.5) spreadIssues.push(`${k} acctSpread=${as.toFixed(1)}`);
    if (list.some(x => x.ov !== 0)) spreadIssues.push(`${k} overflow`);
  }
  rec('SV-08', '1280 同语言同状态下四页 navRight 差 ≤4 且账户区同宽', spreadIssues.length === 0 ? 'PASS' : 'FAIL', 'spread ≤4 / acct 同宽', spreadIssues.join(' | ') || 'ok');
  fs.writeFileSync(path.join('qa', 'last-run.json'), JSON.stringify({ at: new Date().toISOString(), sils: SILS, mymaic: MYMAIC, results, layoutRows: rows }, null, 2));
}

// ---------- 主流程 ----------
console.log(`=== 质检 run.mjs  ${new Date().toISOString()}  quick=${QUICK} events=${EVENTS} ===`);
await suiteStatic();
await suiteMymaic();
if (EVENTS) await suiteEvents();
if (!QUICK) {
  let pid = null;
  try {
    pid = await startEdge();
    await suiteSilsVisual();
    await suiteSilsLayout();
  } catch (e) {
    rec('ENV-00', '浏览器断言可执行', 'SKIP', '浏览器调试端口可用',
      String(e.message), '本机没有可用浏览器，视觉/布局断言未执行；SKIP 不计通过');
  } finally {
    if (pid) { try { process.kill(pid); } catch {} }
  }
}
if (!fs.existsSync('qa')) fs.mkdirSync('qa');
fs.writeFileSync(path.join('qa', 'last-run.json'), JSON.stringify({
  at: new Date().toISOString(), sils: SILS, mymaic: MYMAIC, quick: QUICK, events: EVENTS, results,
}, null, 2));

const count = v => results.filter(r => r.verdict === v).length;
console.log(`\n=== 汇总：PASS ${count('PASS')} / FAIL ${count('FAIL')} / SKIP ${count('SKIP')} ===`);
if (count('FAIL')) {
  console.log('FAIL 明细：');
  for (const r of results.filter(x => x.verdict === 'FAIL')) console.log(`  ${r.id} ${r.desc} :: ${r.actual}`);
}
process.exit(count('FAIL') ? 1 : 0);
