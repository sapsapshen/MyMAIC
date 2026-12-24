import { createHmac } from 'node:crypto';

/**
 * Same-origin bridge between the MyMAIC shell and the SILS reading app mounted
 * under `/learn`. SILS keeps running on loopback (`127.0.0.1:8899`); MyMAIC
 * proxies `/learn/*` to it, rewrites asset/page links, injects the shared shell
 * header and maps MyMAIC's authenticated session to a signed bridge header.
 */

export const LEARN_PREFIX = '/learn';

export const SILS_API_PREFIXES: readonly string[] = [
  '/api/session',
  '/api/logout',
  '/api/wishes',
  '/api/entries',
  '/api/chapters',
  '/api/exercises',
  '/api/leads',
  '/api/ask',
  '/api/analytics',
  '/api/admin',
  '/api/certificate',
];

export interface BridgeIdentityClaims {
  uid: string;
  email?: string | null;
  displayName?: string | null;
  roles?: readonly string[] | null;
}

export function getBridgeSecret(): string {
  return process.env.SILS_BRIDGE_SECRET?.trim() || '';
}

export function getSilsInternalOrigin(): string {
  return (process.env.SILS_INTERNAL_ORIGIN?.trim() || 'http://127.0.0.1:8899').replace(/\/+$/, '');
}

export function createBridgeIdentityHeaders(
  claims: BridgeIdentityClaims,
  secret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): Record<string, string> {
  if (!secret) return {};
  const payload = {
    uid: claims.uid,
    email: claims.email || '',
    name: claims.displayName || claims.email || claims.uid,
    roles: Array.from(claims.roles || []),
    exp: nowSeconds + 90,
  };
  const raw = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = createHmac('sha256', secret).update(raw, 'utf8').digest('hex');
  return { 'x-mymaic-user': raw, 'x-mymaic-sig': sig };
}

const SILS_PAGE_NAMES = new Set([
  '/', '/index.html', '/index.htm', '/courses', '/courses.html',
  '/teams', '/teams.html', '/cases', '/cases.html', '/certificate', '/certificate.html',
  '/analytics', '/admin',
]);

/** Rewrite a SILS-internal path/href to its `/learn` counterpart; leave everything else untouched. */
export function mapSilsInternalHref(value: string): string {
  const url = value.trim();
  if (!url || url.startsWith('#') || url.startsWith('data:') || url.startsWith('mailto:') || url.startsWith('javascript:')) {
    return value;
  }
  if (/^https?:\/\//i.test(url) || url.startsWith('//')) return value;

  // Unified sign-in entry -> MyMAIC /auth with return redirect
  if (url.startsWith('/auth/login') || url.startsWith('/auth/register') || url.startsWith('/auth/oauth/login')) {
    return '/auth?redirect=' + encodeURIComponent(LEARN_PREFIX);
  }

  const hashIndex = url.indexOf('#');
  const pathPart = hashIndex >= 0 ? url.slice(0, hashIndex) : url;
  const hashPart = hashIndex >= 0 ? url.slice(hashIndex) : '';

  if (pathPart.startsWith('/learn')) return value;
  if (pathPart.startsWith(LEARN_PREFIX + '/')) return value;
  if (pathPart.startsWith('/assets/') || pathPart.startsWith('assets/')) {
    const clean = pathPart.replace(/^\/+/, '');
    return `${LEARN_PREFIX}/${clean}${hashPart}`;
  }
  // Paths like courses.html (relative links on standalone pages)
  if (!pathPart.startsWith('/') && SILS_PAGE_NAMES.has('/' + pathPart)) {
    return `${LEARN_PREFIX}/${pathPart}${hashPart}`;
  }
  if (pathPart === '') {
    return `${LEARN_PREFIX}/${hashPart}`;
  }
  if (SILS_PAGE_NAMES.has(pathPart)) {
    if (pathPart === '/') return `${LEARN_PREFIX}${hashPart || '/'}`;
    return `${LEARN_PREFIX}${pathPart}${hashPart}`;
  }
  return value;
}

/** `content.js` embeds HTML as JS strings with escaped quotes: src=\"assets/... -> /learn/assets/... */
export function rewriteSilsDataAssetPaths(jsText: string): string {
  return jsText
    .replace(/src="assets\//g, 'src="/learn/assets/')
    .replace(/src=\\"assets\//g, 'src=\\"/learn/assets/')
    .replace(/href="assets\//g, 'href="/learn/assets/')
    .replace(/href=\\"assets\//g, 'href=\\"/learn/assets/');
}

/** Rewrite `assets/...` string literals inside SILS JS bundles (template HTML strings included). */
export function rewriteSilsJsAssetRefs(js: string): string {
  return js
    .replace(/src="assets\//g, 'src="/learn/assets/')
    .replace(/src='assets\//g, "src='/learn/assets/")
    .replace(/href="assets\//g, 'href="/learn/assets/')
    .replace(/href='assets\//g, "href='/learn/assets/")
    .replace(/(["'\`])assets\//g, '$1/learn/assets/');
}

export function rewriteSilsCss(css: string): string {
  return css.replace(/url\(\s*(['"]?)(\/assets\/[^)'"]+)\1\s*\)/gi, (_m, quote: string, p: string) => `url(${quote}${LEARN_PREFIX}${p}${quote})`);
}

function buildShellHeaderHtml(): string {
  const items = [
    { href: '/', label: '首页' },
    { href: '/practice', label: '练习' },
    { href: '/mentor', label: '我的学习' },
    { href: '/classes', label: '班级' },
    { href: '/explore', label: '探索' },
    { href: '/learn', label: '超智空间', active: true },
    { href: '/pricing', label: '定价' },
  ];
  const links = items.map((item) =>
    `<li><a class="mm-shell-link${item.active ? ' is-active' : ''}" href="${item.href}"${item.active ? ' aria-current="page"' : ''}>${item.label}</a></li>`,
  ).join('');
  return `<header class="mm-shell-header" id="mmShellHeader">
  <div class="mm-shell-inner">
    <a class="mm-shell-brand" href="/" aria-label="MyMAIC"><img src="/icon.png" alt="" width="28" height="28"><span>MyMAIC</span></a>
    <ul class="mm-shell-links" aria-label="全站主导航">${links}</ul>
    <div class="mm-shell-tools">
      <div class="mm-shell-drop" id="mmLangDrop">
        <button type="button" class="mm-shell-select" id="mmLangBtn" aria-haspopup="menu" aria-expanded="false">中</button>
        <div class="mm-shell-menu" role="menu" hidden>
          <button type="button" data-lang="zh">简体中文</button>
          <button type="button" data-lang="en">English</button>
          <button type="button" data-lang="es">Español</button>
        </div>
      </div>
      <a class="mm-shell-select" href="/settings" title="主题与外观">校园明亮</a>
      <div class="mm-shell-account" id="mmShellAccount"><a class="mm-shell-btn" href="/auth?redirect=%2Flearn">登录</a><a class="mm-shell-btn mm-shell-btn--primary" href="/auth?mode=register&redirect=%2Flearn">注册</a></div>
    </div>
    <button type="button" class="mm-shell-menu-btn" id="mmShellMenuBtn" aria-label="展开导航" aria-expanded="false">菜单</button>
  </div>
</header>`;
}

function buildHeadEarlyScript(): string {
  return `<script>
(function(){
  if (window.__MM_ASSET_GUARD__) return;
  window.__MM_ASSET_GUARD__ = true;
  var PREFIX = '/learn';
  function mapAsset(u){
    if (typeof u !== 'string') return u;
    if (u.indexOf('/learn/') === 0) return u;
    var t = u;
    while (t.indexOf('../') === 0) t = t.slice(3);
    if (t.indexOf('./') === 0) t = t.slice(2);
    if (t.charAt(0) === '/') t = t.slice(1);
    if (t.indexOf('assets/') === 0) return PREFIX + '/' + t;
    return u;
  }
  function patchProp(proto, prop){
    try {
      var d = Object.getOwnPropertyDescriptor(proto, prop);
      if (!d || !d.set) return;
      Object.defineProperty(proto, prop, {
        configurable: true,
        enumerable: d.enumerable,
        get: d.get,
        set: function(v){ d.set.call(this, mapAsset(String(v))); }
      });
    } catch (e) {}
  }
  if (typeof HTMLScriptElement !== 'undefined') patchProp(HTMLScriptElement.prototype, 'src');
  if (typeof HTMLLinkElement !== 'undefined') patchProp(HTMLLinkElement.prototype, 'href');
  if (typeof HTMLImageElement !== 'undefined') patchProp(HTMLImageElement.prototype, 'src');
  if (typeof HTMLSourceElement !== 'undefined') patchProp(HTMLSourceElement.prototype, 'src');
  if (typeof Element !== 'undefined') {
    var origSetAttr = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function(name, value){
      if (name === 'src' || name === 'href' || name === 'poster') value = mapAsset(String(value));
      return origSetAttr.call(this, name, value);
    };
  }
  if (typeof window.Worker === 'function') {
    var OrigWorker = window.Worker;
    var Wrapped = function(u, o){ return new OrigWorker(mapAsset(String(u)), o); };
    Wrapped.prototype = OrigWorker.prototype;
    window.Worker = Wrapped;
  }
})();
</script>`;
}

function buildBridgeScript(): string {
  const prefixes = JSON.stringify(SILS_API_PREFIXES);
  return `<script>
(function(){
  if (window.__MM_LEARN_BRIDGE__) return;
  window.__MM_LEARN_BRIDGE__ = true;
  var PREFIX = '/learn';
  var API_PREFIXES = ${prefixes};
  function mapApi(u){
    if (typeof u !== 'string') return u;
    var path = u;
    if (u.indexOf(location.origin) === 0) { path = u.slice(location.origin.length); }
    if (path.indexOf(PREFIX + '/') === 0) return u;
    for (var i = 0; i < API_PREFIXES.length; i++) {
      var p = API_PREFIXES[i];
      if (path === p || path.indexOf(p + '/') === 0 || path.indexOf(p + '?') === 0) {
        if (u.indexOf(location.origin) === 0) return location.origin + PREFIX + path;
        return PREFIX + u;
      }
    }
    return u;
  }
  var origFetch = window.fetch.bind(window);
  window.fetch = function(input, init){
    if (typeof input === 'string') return origFetch(mapApi(input), init);
    if (input && input.url) {
      try {
        var u = new URL(input.url, location.origin);
        var mapped = mapApi(u.pathname + u.search);
        if (mapped !== u.pathname + u.search) return origFetch(new Request(mapped, input), init);
      } catch (e) {}
    }
    return origFetch(input, init);
  };
  var origOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function(){
    if (arguments.length > 1) arguments[1] = mapApi(String(arguments[1]));
    return origOpen.apply(this, arguments);
  };

  function curHash() { return location.hash || ''; }

  function renderAccount(user, csrf){
    var box = document.getElementById('mmShellAccount');
    if (!box) return;
    box.textContent = '';
    if (user && user.name) {
      var name = document.createElement('a');
      name.className = 'mm-shell-user';
      name.href = '/dashboard';
      name.textContent = user.name;
      box.appendChild(name);
      var out = document.createElement('button');
      out.type = 'button';
      out.className = 'mm-shell-btn';
      out.textContent = '退出';
      out.addEventListener('click', function(){
        out.disabled = true;
        Promise.allSettled([
          origFetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }),
          origFetch(PREFIX + '/api/logout', { method: 'POST', credentials: 'same-origin', headers: { 'X-CSRF-Token': csrf || '' } })
        ]).finally(function(){ location.reload(); });
      });
      box.appendChild(out);
    } else {
      var login = document.createElement('a');
      login.className = 'mm-shell-btn';
      login.href = '/auth?redirect=' + encodeURIComponent(location.pathname + location.search + (curHash() || ''));
      login.textContent = '登录';
      var reg = document.createElement('a');
      reg.className = 'mm-shell-btn mm-shell-btn--primary';
      reg.href = '/auth?mode=register&redirect=' + encodeURIComponent(location.pathname + location.search + (curHash() || ''));
      reg.textContent = '注册';
      box.appendChild(login);
      box.appendChild(reg);
    }
  }

  function loadSession(){
    origFetch(PREFIX + '/api/session', { credentials: 'same-origin', cache: 'no-store' })
      .then(function(r){ return r.ok ? r.json() : null; })
      .then(function(data){ if (data) renderAccount(data.user, data.csrf); })
      .catch(function(){});
  }

  function initLang(){
    var btn = document.getElementById('mmLangBtn');
    var drop = document.getElementById('mmLangDrop');
    if (!btn || !drop) return;
    var menu = drop.querySelector('.mm-shell-menu');
    var shortMap = { zh: '中', en: 'EN', es: 'ES' };
    function sync(){
      var cur = (window.MSI18N && window.MSI18N.lang) ? String(window.MSI18N.lang).toLowerCase().slice(0, 2) : 'zh';
      btn.textContent = shortMap[cur] || '中';
      Array.prototype.forEach.call(menu.querySelectorAll('button'), function(b){
        b.classList.toggle('is-active', b.getAttribute('data-lang') === cur);
      });
    }
    btn.addEventListener('click', function(ev){
      ev.stopPropagation();
      var open = menu.hasAttribute('hidden');
      if (open) menu.removeAttribute('hidden'); else menu.setAttribute('hidden', '');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.addEventListener('click', function(){ menu.setAttribute('hidden', ''); btn.setAttribute('aria-expanded', 'false'); });
    Array.prototype.forEach.call(menu.querySelectorAll('button'), function(b){
      b.addEventListener('click', function(ev){
        ev.stopPropagation();
        var v = b.getAttribute('data-lang');
        menu.setAttribute('hidden', '');
        btn.setAttribute('aria-expanded', 'false');
        try { localStorage.setItem('SILS.language', v); } catch (e) {}
        if (window.MSI18N && window.MSI18N.set) window.MSI18N.set(v);
        else location.reload();
      });
    });
    sync();
    if (window.MSI18N && window.MSI18N.on) window.MSI18N.on(sync);
    setTimeout(sync, 800);
  }

  // Align fixed book sidebar below the secondary strip (no overlap with our shell header).
  function syncSidebar(){
    var sb = document.querySelector('.book-sidebar');
    if (!sb || window.getComputedStyle(sb).position !== 'fixed') return;
    var sub = document.querySelector('header.app-header');
    var top = 72;
    if (sub) {
      var r = sub.getBoundingClientRect();
      if (r.bottom > 68) top = Math.max(72, Math.ceil(r.bottom) + 2);
    }
    sb.style.setProperty('top', top + 'px', 'important');
    sb.style.setProperty('height', 'auto', 'important');
    sb.style.setProperty('max-height', 'calc(100vh - ' + (top + 12) + 'px)', 'important');
  }

  var menuBtn = document.getElementById('mmShellMenuBtn');
  if (menuBtn) menuBtn.addEventListener('click', function(){
    var links = document.querySelector('.mm-shell-links');
    if (links) links.classList.toggle('is-open');
    menuBtn.setAttribute('aria-expanded', links && links.classList.contains('is-open') ? 'true' : 'false');
  });

  window.addEventListener('sils_space:session', function(ev){
    var d = ev.detail || {};
    if (d.user !== undefined) renderAccount(d.user, d.csrf);
  });

  window.addEventListener('scroll', syncSidebar, { passive: true });
  window.addEventListener('resize', syncSidebar);

  function start(){
    initLang();
    loadSession();
    syncSidebar();
    setTimeout(syncSidebar, 500);
    setTimeout(syncSidebar, 1500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
</script>`;
}

/** Split HTML into markup vs raw-text (script/style) blocks so we never rewrite JS code strings. */
export function rewriteSilsHtml(html: string): string {
  const linkTag = '<link rel="stylesheet" href="/sils-merge/merge-shell.css">';
  let out = html.replace(/<\/head>/i, `${linkTag}</head>`);
  const headScript = buildHeadEarlyScript();
  if (/<head\b[^>]*>/i.test(out)) out = out.replace(/<head\b[^>]*>/i, (m) => `${m}${headScript}`);
  else out = headScript + out;

  const rewriteTagAttrs = (tag: string): string =>
    tag.replace(/\b(href|src|poster)=("([^"]*)"|'([^']*)')/gi, (m, attr: string, _q: string, dq: string | undefined, sq: string | undefined) => {
      const value = (dq !== undefined ? dq : sq) as string;
      const mapped = mapSilsInternalHref(value);
      if (mapped === value) return m;
      const quote = dq !== undefined ? '"' : "'";
      return `${attr}=${quote}${mapped}${quote}`;
    });

  out = out.replace(/(<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>)|(<(?!script\b|style\b|!--)[^>]*>)/gi, (full, rawBlock: string, tag: string) => {
    if (rawBlock) {
      if (rawBlock.toLowerCase().startsWith('<style')) {
        const openMatch = rawBlock.match(/^<style\b[^>]*>/i);
        const open = openMatch ? openMatch[0] : '';
        const inner = rawBlock.slice(open.length).replace(/<\/style>$/i, '');
        return `${rewriteTagAttrs(open)}${rewriteSilsCss(inner)}</style>`;
      }
      // Rewrite the opening <script src="..."> tag; leave JS source untouched.
      const openMatch = rawBlock.match(/^<script\b[^>]*>/i);
      if (!openMatch) return rawBlock;
      return rewriteTagAttrs(openMatch[0]) + rawBlock.slice(openMatch[0].length);
    }
    return rewriteTagAttrs(tag);
  });

  const header = buildShellHeaderHtml();
  const script = buildBridgeScript();
  if (/<body\b[^>]*>/i.test(out)) {
    out = out.replace(/<body\b[^>]*>/i, (m) => `${m}${header}`);
  } else {
    out = header + out;
  }
  if (/<\/body>/i.test(out)) out = out.replace(/<\/body>/i, `${script}</body>`);
  else out += script;
  return out;
}
