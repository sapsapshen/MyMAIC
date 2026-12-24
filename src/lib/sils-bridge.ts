import { createHmac } from 'node:crypto';

/**
 * Bridge between MyMAIC's native React shell and SILS content served through
 * `/learn-proxy` inside an embedded frame. Top-level `/learn...` routes are real
 * Next.js pages so the global PlatformNav and SubscribeFooter stay identical.
 */

export const PROXY_PREFIX = '/learn-proxy';
export const PAGE_PREFIX = '/learn';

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

export function mapSilsResourcePath(value: string): string {
  const url = value.trim();
  if (!url || url.startsWith('#') || url.startsWith('data:') || url.startsWith('mailto:') || url.startsWith('javascript:')) return value;
  if (/^https?:\/\//i.test(url) || url.startsWith('//')) return value;
  if (url.startsWith(PROXY_PREFIX + '/')) return value;
  const pathPart = url.split('#')[0].split('?')[0];
  if (pathPart.startsWith('/assets/') || pathPart.startsWith('assets/')) {
    const clean = pathPart.replace(/^\/+/, '');
    const suffix = url.slice(pathPart.length);
    return `${PROXY_PREFIX}/${clean}${suffix}`;
  }
  return value;
}

/** SILS page navigation -> top-level React route paths (outside the frame). */
export function mapSilsPageHref(value: string): string | null {
  const url = value.trim();
  if (!url || url.startsWith('#') || url.startsWith('data:') || url.startsWith('mailto:')) return null;
  if (/^https?:\/\//i.test(url) || url.startsWith('//')) return null;

  if (url.startsWith('/auth/login') || url.startsWith('/auth/register')) {
    return '/auth?redirect=' + encodeURIComponent(PAGE_PREFIX);
  }

  const hashIndex = url.indexOf('#');
  const qIndex = url.indexOf('?');
  let end = url.length;
  if (hashIndex >= 0) end = Math.min(end, hashIndex);
  if (qIndex >= 0) end = Math.min(end, qIndex);
  const pathPart = url.slice(0, end);
  const rest = url.slice(end);

  const cleanRaw = (pathPart.replace(/\/+$/, '') || '/').toLowerCase();
  const clean = cleanRaw === '/' || cleanRaw.startsWith('/') ? cleanRaw : '/' + cleanRaw;
  if (clean === '/' || clean === '/index.html' || clean === '/index.htm') return `${PAGE_PREFIX}${rest}`;

  const map: Record<string, string> = {
    '/courses': '/courses', '/courses.html': '/courses',
    '/teams': '/teams', '/teams.html': '/teams',
    '/cases': '/cases', '/cases.html': '/cases',
    '/certificate': '/certificate', '/certificate.html': '/certificate',
    '/analytics': '/analytics', '/analytics.html': '/analytics',
    '/admin': '/admin', '/admin.html': '/admin',
  };
  if (map[clean]) return `${PAGE_PREFIX}${map[clean]}${rest}`;
  return null;
}

export function rewriteSilsCss(css: string): string {
  return css.replace(/url\(\s*(['"]?)(\/assets\/[^)'"]+)\1\s*\)/gi, (_m, quote: string, p: string) => `url(${quote}${PROXY_PREFIX}${p}${quote})`);
}

/** content.js embeds HTML with escaped quotes: rewrite asset paths to /learn-proxy. */
export function rewriteSilsDataAssetPaths(jsText: string): string {
  return jsText
    .replace(/src="assets\//g, 'src="/learn-proxy/assets/')
    .replace(/src=\\"assets\//g, 'src=\\"/learn-proxy/assets/')
    .replace(/href="assets\//g, 'href="/learn-proxy/assets/')
    .replace(/href=\\"assets\//g, 'href=\\"/learn-proxy/assets/');
}

/** Rewrite `assets/...` string literals inside SILS JS bundles. */
export function rewriteSilsJsAssetRefs(js: string): string {
  return js
    .replace(/src="assets\//g, 'src="/learn-proxy/assets/')
    .replace(/src='assets\//g, "src='/learn-proxy/assets/")
    .replace(/href="assets\//g, 'href="/learn-proxy/assets/')
    .replace(/href='assets\//g, "href='/learn-proxy/assets/")
    .replace(/(['"`])assets\//g, '$1/learn-proxy/assets/');
}

function buildFrameScript(): string {
  const prefixes = JSON.stringify(SILS_API_PREFIXES);
  return `<script>
(function(){
  if (window.__MM_PROXY_BRIDGE__) return;
  window.__MM_PROXY_BRIDGE__ = true;
  var P = ${JSON.stringify(PROXY_PREFIX)};
  var API_PREFIXES = ${prefixes};
  function mapAsset(u){
    if (typeof u !== 'string') return u;
    if (u.indexOf(P + '/') === 0) return u;
    var t = u;
    if (t.indexOf(location.origin) === 0) t = t.slice(location.origin.length);
    while (t.indexOf('../') === 0) t = t.slice(3);
    if (t.indexOf('./') === 0) t = t.slice(2);
    if (t.charAt(0) === '/') t = t.slice(1);
    if (t.indexOf('assets/') === 0) return P + '/' + t;
    return u;
  }
  function mapApi(u){
    if (typeof u !== 'string') return u;
    var path = u.indexOf(location.origin) === 0 ? u.slice(location.origin.length) : u;
    if (path.indexOf(P + '/') === 0) return u;
    for (var i = 0; i < API_PREFIXES.length; i++) {
      var p = API_PREFIXES[i];
      if (path === p || path.indexOf(p + '/') === 0 || path.indexOf(p + '?') === 0) return P + path;
    }
    return u;
  }
  function patchProp(proto, prop){
    try {
      var d = Object.getOwnPropertyDescriptor(proto, prop);
      if (!d || !d.set) return;
      Object.defineProperty(proto, prop, {
        configurable: true, enumerable: d.enumerable, get: d.get,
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
    var W = function(u, o){ return new OrigWorker(mapAsset(String(u)), o); };
    W.prototype = OrigWorker.prototype;
    window.Worker = W;
  }
  var origFetch = window.fetch.bind(window);
  window.fetch = function(input, init){
    if (typeof input === 'string') return origFetch(mapApi(mapAsset(input)), init);
    if (input && input.url) {
      try {
        var u = new URL(input.url, location.origin);
        var mapped = mapApi(mapAsset(u.pathname + u.search));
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
})();
</script>`;
}

function rewriteTag(tag: string): string {
  let out = tag.replace(/\b(href|src|poster)=("([^"]*)"|'([^']*)')/gi, (m, attr: string, _q: string, dq: string | undefined, sq: string | undefined) => {
    const value = (dq !== undefined ? dq : sq) as string;
    let mapped = mapSilsResourcePath(value);
    if (attr.toLowerCase() === 'href') {
      const pageHref = mapSilsPageHref(value);
      if (pageHref) mapped = pageHref;
    }
    if (mapped === value) return m;
    const quote = dq !== undefined ? '"' : "'";
    return `${attr}=${quote}${mapped}${quote}`;
  });
  const hrefMatch = out.match(/\bhref=("([^"]*)"|'([^']*)')/i);
  if (hrefMatch) {
    const hrefVal = hrefMatch[2] !== undefined ? hrefMatch[2] : hrefMatch[3];
    if ((hrefVal.startsWith(PAGE_PREFIX) && !hrefVal.startsWith(PROXY_PREFIX)) || hrefVal.startsWith('/auth')) {
      if (/\btarget\s*=/.test(out)) out = out.replace(/\btarget\s*=\s*("[^"]*"|'[^']*')/i, 'target="_top"');
      else out = out.replace(/^<a\b/i, '<a target="_top"');
    }
  }
  return out;
}

export function rewriteSilsHtml(html: string): string {
  const linkTag = '<link rel="stylesheet" href="/sils-merge/merge-shell.css">';
  let out = html.replace(/<\/head>/i, `${linkTag}</head>`);
  const early = buildFrameScript();
  if (/<head\b[^>]*>/i.test(out)) out = out.replace(/<head\b[^>]*>/i, (m) => `${m}${early}`);
  else out = early + out;

  out = out.replace(/(<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>)|(<(?!script\b|style\b|!--)[^>]*>)/gi, (full, rawBlock: string, tag: string) => {
    if (rawBlock) {
      if (rawBlock.toLowerCase().startsWith('<style')) {
        const openMatch = rawBlock.match(/^<style\b[^>]*>/i);
        const open = openMatch ? openMatch[0] : '';
        const inner = rawBlock.slice(open.length).replace(/<\/style>$/i, '');
        return `${rewriteTag(open)}${rewriteSilsCss(inner)}</style>`;
      }
      const openMatch = rawBlock.match(/^<script\b[^>]*>/i);
      if (!openMatch) return rawBlock;
      return rewriteTag(openMatch[0]) + rawBlock.slice(openMatch[0].length);
    }
    return rewriteTag(tag);
  });
  return out;
}
