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

const AUTH_REQUIRED_PATHS = ['/video-lab', '/classroom'];
const PAID_WORKSPACE_PATHS: string[] = [];
const AUTH_PATH = '/auth';
const PRICING_PATH = '/pricing';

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

function shouldMatchPath(pathname: string, paths: string[]): boolean {
  return paths.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );
}

async function validateSession(request: NextRequest): Promise<SessionClaims | null> {
  const trustedOrigin = getTrustedAppOrigin(request);
  const sessionCookie = request.cookies.get('mymaic_session')?.value;
  if (!trustedOrigin || !sessionCookie) {
    return null;
  }

  const response = await fetch(`${trustedOrigin}/api/auth/validate`, {
    headers: {
      cookie: `mymaic_session=${sessionCookie}`,
    },
    cache: 'no-store',
  });

  if (!response.ok) {
    return null;
  }

  const payload = await response.json().catch(() => null) as { claims?: SessionClaims | null } | null;
  return payload?.claims ?? null;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Malformed ids would reach Next's action handler and log an error per hit.
  if (isMalformedServerActionHeader(request.method, request.headers.get('next-action'))) {
    return new NextResponse(null, { status: 400 });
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
