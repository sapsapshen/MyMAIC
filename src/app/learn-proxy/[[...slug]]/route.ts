import { NextRequest, NextResponse } from 'next/server';
import { getRequestSession } from '@/modules/identity';
import {
  PROXY_PREFIX,
  createBridgeIdentityHeaders,
  getBridgeSecret,
  getSilsInternalOrigin,
  mapSilsPageHref,
  mapSilsResourcePath,
  rewriteSilsCss,
  rewriteSilsDataAssetPaths,
  rewriteSilsJsAssetRefs,
  rewriteSilsHtml,
} from '@/lib/sils-bridge';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const LEARN_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "media-src 'self' blob: https:",
  "connect-src 'self' https: wss:",
  "worker-src 'self' blob:",
  "child-src 'self' blob:",
  "frame-src 'self' https:",
  "frame-ancestors 'self'",
  "form-action 'self'",
  "base-uri 'self'",
  "object-src 'none'",
].join('; ');

function rewriteLocation(location: string): string {
  if (!location) return location;
  if (location.startsWith('//') || /^https?:\/\//i.test(location)) {
    try {
      const u = new URL(location);
      if (u.pathname.startsWith('/auth/login')) return '/auth?redirect=' + encodeURIComponent('/learn');
      const pageHref = mapSilsPageHref(u.pathname + u.search + u.hash);
      if (pageHref) return pageHref;
      const resHref = mapSilsResourcePath(u.pathname + u.search);
      return resHref !== u.pathname + u.search ? resHref : location;
    } catch {
      return location;
    }
  }
  if (location.startsWith('/learn-proxy') || location.startsWith('/learn#') || location === '/learn') return location;
  if (location.startsWith('/auth/login') || location.startsWith('/auth/register')) {
    return '/auth?redirect=' + encodeURIComponent('/learn');
  }
  if (location.startsWith('/#') || location === '/') {
    return location.replace(/^\/#/, '/learn#').replace(/^\/$/, '/learn');
  }
  if (location.startsWith('/')) {
    const pageHref = mapSilsPageHref(location);
    if (pageHref) return pageHref;
    const resHref = mapSilsResourcePath(location);
    if (resHref !== location) return resHref;
    return PROXY_PREFIX + location;
  }
  return location;
}

async function proxyToSils(request: NextRequest): Promise<Response> {
  const pathname = request.nextUrl.pathname;
  const subPath = pathname === '/learn-proxy' ? '/' : (pathname.slice('/learn-proxy'.length) || '/');
  const search = request.nextUrl.search;

  // Unified sign-in: delegate to MyMAIC's own login page.
  if (subPath === '/auth/login' || subPath === '/auth/register' || subPath === '/auth/oauth/login') {
    const loginUrl = new URL('/auth', request.nextUrl.origin);
    loginUrl.searchParams.set('redirect', '/learn');
    return NextResponse.redirect(loginUrl, { status: 302 });
  }

  const origin = getSilsInternalOrigin();
  const targetUrl = `${origin}${subPath === '/' ? '/' : subPath}${search}`;

  const headers = new Headers();
  for (const key of ['accept', 'accept-language', 'origin', 'referer', 'content-type', 'x-csrf-token', 'x-requested-with', 'user-agent']) {
    const value = request.headers.get(key);
    if (value) headers.set(key, value);
  }

  // Only forward SILS's own session cookie (for CSRF/session state); never leak MyMAIC's cookie.
  const cookieHeader = request.headers.get('cookie');
  if (cookieHeader) {
    const kept = cookieHeader
      .split(';')
      .map((part) => part.trim())
      .filter((part) => part.startsWith('sils_space_session='));
    if (kept.length) headers.set('cookie', kept.join('; '));
  }

  const publicHost = request.headers.get('host');
  if (publicHost) headers.set('host', publicHost);
  headers.set('x-forwarded-host', publicHost || '');
  headers.set('x-forwarded-proto', request.nextUrl.protocol.replace(':', ''));

  // Bridge MyMAIC identity -> signed header consumed by SILS's loopback-only middleware.
  const secret = getBridgeSecret();
  if (secret) {
    const session = await getRequestSession(request);
    if (session && session.uid) {
      const bridge = createBridgeIdentityHeaders(
        { uid: session.uid, email: session.email, displayName: session.displayName, roles: session.roles },
        secret,
      );
      for (const [k, v] of Object.entries(bridge)) headers.set(k, v);
    }
  }

  const method = request.method.toUpperCase();
  // SILS registers most page routes as GET-only; serve HEAD by fetching GET upstream.
  const upstreamMethod = method === 'HEAD' ? 'GET' : method;
  let body: ArrayBuffer | undefined;
  if (upstreamMethod !== 'GET' && upstreamMethod !== 'HEAD') {
    body = await request.arrayBuffer();
  }

  let upstream: Response;
  try {
    upstream = await fetch(targetUrl, {
      method: upstreamMethod,
      headers,
      body: body && body.byteLength > 0 ? body : undefined,
      redirect: 'manual',
      cache: 'no-store',
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    return new Response('超智空间服务暂时不可用，请稍后重试。', {
      status: 502,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  }

  const responseHeaders = new Headers();
  upstream.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (
      lower === 'content-security-policy' ||
      lower === 'content-length' ||
      lower === 'transfer-encoding' ||
      lower === 'connection' ||
      lower === 'x-frame-options' ||
      lower === 'set-cookie' ||
      lower === 'content-encoding' ||
      lower === 'etag' ||
      lower === 'last-modified' ||
      lower === 'content-md5'
    ) {
      return;
    }
    responseHeaders.set(key, value);
  });
  responseHeaders.set('content-security-policy', LEARN_CSP);
  responseHeaders.set('x-frame-options', 'SAMEORIGIN');

  const setCookies = upstream.headers.getSetCookie?.() ?? [];
  for (const cookie of setCookies) responseHeaders.append('set-cookie', cookie);

  const location = upstream.headers.get('location');
  if (location && upstream.status >= 300 && upstream.status < 400) {
    responseHeaders.set('location', rewriteLocation(location));
  }

  const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('text/html')) {
    const html = rewriteSilsHtml(await upstream.text());
    return new Response(html, { status: upstream.status, headers: responseHeaders });
  }
  if (contentType.includes('javascript')) {
    let js = await upstream.text();
    if (subPath === '/assets/content.js' || subPath.startsWith('/assets/content-i18n/')) {
      js = rewriteSilsDataAssetPaths(js);
    }
    js = rewriteSilsJsAssetRefs(js);
    return new Response(js, { status: upstream.status, headers: responseHeaders });
  }
  if (contentType.includes('text/css')) {
    const css = rewriteSilsCss(await upstream.text());
    return new Response(css, { status: upstream.status, headers: responseHeaders });
  }

  const buf = await upstream.arrayBuffer();
  return new Response(method === 'HEAD' ? null : buf, { status: upstream.status, headers: responseHeaders });
}

export const GET = proxyToSils;
export const POST = proxyToSils;
export const PUT = proxyToSils;
export const PATCH = proxyToSils;
export const DELETE = proxyToSils;
export const OPTIONS = proxyToSils;
export const HEAD = proxyToSils;
