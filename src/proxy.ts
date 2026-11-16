import { NextRequest, NextResponse } from 'next/server';
import { isMalformedServerActionHeader } from '@/lib/guards/server-action-header';

type UserRole = 'teacher' | 'student' | 'admin';
type WorkspaceAudience = 'teacher' | 'student';

type SessionClaims = {
  sid: string;
  uid: string;
  roles: UserRole[];
  entitlements: WorkspaceAudience[];
  exp: number;
};

const AUTH_REQUIRED_PATHS = ['/video-lab', '/classroom', '/assessment', '/admin'];
const PAID_WORKSPACE_PATHS: string[] = [];
const AUTH_PATH = '/auth';
const PRICING_PATH = '/pricing';

// 只放行 API 真正使用的方法。此前 PATCH/PUT 也写在 Allow-Methods 里，
// 但没有任何路由实现它们，等于把攻击面写大了一圈。
const API_ALLOWED_METHODS = 'GET,POST,DELETE,OPTIONS';
const API_ALLOWED_HEADERS =
  'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, Authorization';

/**
 * CORS 白名单来自 APP_URL 与 CORS_ALLOWED_ORIGINS，按请求 Origin 回显。
 * 这里不再使用 next.config 里的固定 ACAO：固定值在多域名/灰度切换时
 * 会让浏览器拒绝合法来源，而回显白名单外的来源又会变成任意站点可读。
 */
function getAllowedCorsOrigins(): string[] {
  const origins = new Set<string>();
  const append = (value: string | undefined) => {
    const trimmed = value?.trim().replace(/\/$/, '');
    if (trimmed) origins.add(trimmed);
  };

  append(process.env.APP_URL);
  for (const value of process.env.CORS_ALLOWED_ORIGINS?.split(',') ?? []) {
    append(value);
  }

  if (process.env.NODE_ENV !== 'production') {
    origins.add('http://localhost:8881');
    origins.add('http://127.0.0.1:8881');
  }

  return [...origins];
}

function isAllowedCorsOrigin(origin: string): boolean {
  return getAllowedCorsOrigins().includes(origin.replace(/\/$/, ''));
}

function applyCorsHeaders(request: NextRequest, response: NextResponse) {
  if (!request.nextUrl.pathname.startsWith('/api/')) return;

  const origin = request.headers.get('origin')?.replace(/\/$/, '');
  if (!origin || !isAllowedCorsOrigin(origin)) return;

  response.headers.set('Access-Control-Allow-Origin', origin);
  response.headers.set('Access-Control-Allow-Credentials', 'true');
  response.headers.set('Access-Control-Allow-Methods', API_ALLOWED_METHODS);
  response.headers.set('Access-Control-Allow-Headers', API_ALLOWED_HEADERS);
  response.headers.set('Access-Control-Max-Age', '600');
  response.headers.append('Vary', 'Origin');
}

/**
 * HTML 文档不允许共享缓存一年。Next 的静态页会带 s-maxage，发版和安全
 * 修补会被中间缓存拖住；这里统一改成私有、每次回源校验。
 *
 * 不按 Accept 判断：HEAD 探测、部分 CDN 与监控请求不带 text/html，
 * 但它们拿到的仍是同一份页面响应。proxy 的 matcher 已经排除了
 * `_next` 与带扩展名的静态文件，所以这里对非 API 路径一律生效是安全的。
 */
function applyDocumentCacheHeaders(request: NextRequest, response: NextResponse) {
  if (request.nextUrl.pathname.startsWith('/api/')) return;

  response.headers.set('Cache-Control', 'private, no-cache, no-store, max-age=0, must-revalidate');
  response.headers.set('Pragma', 'no-cache');
  response.headers.set('Expires', '0');
}

function finalizeResponse(request: NextRequest, response: NextResponse) {
  applyCorsHeaders(request, response);
  applyDocumentCacheHeaders(request, response);
  return response;
}

function shouldBypassE2EWorkspaceAuth() {
  return process.env.MYMAIC_E2E_BYPASS_AUTH === '1';
}

function isLocalRuntime() {
  const databaseUrl = process.env.DATABASE_URL?.trim().toLowerCase() ?? '';
  return !process.env.VERCEL && (databaseUrl.includes('127.0.0.1') || databaseUrl.includes('localhost') || databaseUrl.includes('/mymaic'));
}

function getTrustedAppOrigin(request: NextRequest) {
  const configuredOrigin = process.env.APP_URL?.trim();
  if (configuredOrigin) {
    return configuredOrigin.replace(/\/$/, '');
  }

  if (process.env.NODE_ENV !== 'production' || isLocalRuntime()) {
    return request.nextUrl.origin;
  }

  return null;
}

/**
 * Where the server calls itself. `APP_URL` is the public origin (after the nginx move that is
 * `http://120.53.222.178`, served on :80), which a browser reaches but the box may not: the app
 * binds 127.0.0.1 only, so fetching the public origin from inside either hits a closed port
 * (ECONNREFUSED) or depends on hairpin NAT. `MYMAIC_INTERNAL_ORIGIN` pins those self-calls to the
 * listener the process actually owns.
 */
function getInternalAppOrigin(request: NextRequest) {
  const internalOrigin = process.env.MYMAIC_INTERNAL_ORIGIN?.trim();
  if (internalOrigin) {
    return internalOrigin.replace(/\/$/, '');
  }
  return getTrustedAppOrigin(request);
}

function shouldMatchPath(pathname: string, paths: string[]): boolean {
  return paths.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );
}

async function validateSession(request: NextRequest): Promise<SessionClaims | null> {
  const trustedOrigin = getInternalAppOrigin(request);
  const sessionCookie = request.cookies.get('mymaic_session')?.value;
  if (!trustedOrigin || !sessionCookie) {
    return null;
  }

  let response: Response;
  try {
    response = await fetch(`${trustedOrigin}/api/auth/validate`, {
      headers: {
        cookie: `mymaic_session=${sessionCookie}`,
      },
      cache: 'no-store',
    });
  } catch {
    // A failed self-call means "cannot confirm the session", not an application error: without
    // this, one refused connection turns every gated page into a 500 instead of a sign-in redirect.
    return null;
  }

  if (!response.ok) {
    return null;
  }

  const payload = await response.json().catch(() => null) as { claims?: SessionClaims | null } | null;
  return payload?.claims ?? null;
}

async function resolveProxyResponse(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Malformed ids would reach Next's action handler and log an error per hit.
  if (isMalformedServerActionHeader(request.method, request.headers.get('next-action'))) {
    return new NextResponse(null, { status: 400 });
  }

  // API 预检在鉴权之前结束：浏览器不会为 401/405 的预检发正式请求。
  if (pathname.startsWith('/api/') && request.method === 'OPTIONS') {
    const origin = request.headers.get('origin')?.replace(/\/$/, '');
    if (origin && !isAllowedCorsOrigin(origin)) {
      return new NextResponse(null, { status: 403 });
    }
    return new NextResponse(null, { status: 204 });
  }

  // Redirect removed /courses to /explore
  if (pathname === '/courses' || pathname.startsWith('/courses/')) {
    const target = pathname === '/courses' ? '/explore' : `/explore${pathname.slice('/courses'.length)}`;
    return NextResponse.redirect(new URL(target, request.url), { status: 301 });
  }

  // Allow static assets, API routes, and auth pages through
  const STATIC_EXTENSIONS = /\.(js|mjs|css|png|jpg|jpeg|gif|svg|ico|woff2?|ttf|eot|map|webp|avif|mp4|mp3|wav)$/;
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    pathname.startsWith('/auth') ||
    pathname.startsWith('/pricing') ||
    pathname.startsWith('/demo') ||
    pathname.startsWith('/privacy') ||
    pathname.startsWith('/terms') ||
    pathname.startsWith('/favicon') ||
    STATIC_EXTENSIONS.test(pathname)
  ) {
    return NextResponse.next();
  }

  const hasSessionCookie = Boolean(request.cookies.get('mymaic_session')?.value);
  const authRequired = shouldMatchPath(pathname, AUTH_REQUIRED_PATHS);
  const paidWorkspaceProtected = shouldMatchPath(pathname, PAID_WORKSPACE_PATHS);
  const requiresProtectedAccess = authRequired || paidWorkspaceProtected;

  if (requiresProtectedAccess && shouldBypassE2EWorkspaceAuth()) {
    return NextResponse.next();
  }

  if (requiresProtectedAccess && !hasSessionCookie) {
    const loginUrl = new URL(AUTH_PATH, request.url);
    loginUrl.searchParams.set('redirect', pathname);
    return NextResponse.redirect(loginUrl);
  }

  const claims = requiresProtectedAccess ? await validateSession(request) : null;

  if (requiresProtectedAccess && !claims) {
    const loginUrl = new URL(AUTH_PATH, request.url);
    loginUrl.searchParams.set('redirect', pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (paidWorkspaceProtected && claims && !claims.entitlements?.length) {
    const pricingUrl = new URL(PRICING_PATH, request.url);
    pricingUrl.searchParams.set('source', 'workspace');
    return NextResponse.redirect(pricingUrl);
  }

  return NextResponse.next();
}

/**
 * Next 16 的 proxy 入口：先按既有规则解析响应，再统一补 CORS 与文档缓存策略。
 * 这样重定向、401 和 200 都走同一套响应头，不会出现某条分支漏掉的情况。
 */
export async function proxy(request: NextRequest) {
  const response = await resolveProxyResponse(request);
  return finalizeResponse(request, response);
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder files
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)',
  ],
};
