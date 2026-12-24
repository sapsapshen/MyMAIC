import { NextRequest, NextResponse } from 'next/server';
import { CSRF_COOKIE, handleSilsRequest, SilsError } from '@/lib/server/sils/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function handle(req: NextRequest, ctx: { params: Promise<{ path?: string[] }> }): Promise<NextResponse> {
  const { path = [] } = await ctx.params;
  try {
    const spec = await handleSilsRequest(req, path);
    if (spec.status === 204) {
      const res = new NextResponse(null, { status: 204 });
      if (spec.setCsrf) {
        res.cookies.set({ name: CSRF_COOKIE, value: spec.setCsrf, httpOnly: true, sameSite: 'lax', path: '/' });
      }
      return res;
    }
    const res = NextResponse.json(spec.body, { status: spec.status });
    if (spec.setCsrf) {
      res.cookies.set({ name: CSRF_COOKIE, value: spec.setCsrf, httpOnly: true, sameSite: 'lax', path: '/' });
    }
    if (spec.clearSession) {
      res.cookies.set({ name: 'mymaic_session', value: '', path: '/', maxAge: 0 });
      res.cookies.set({ name: CSRF_COOKIE, value: '', path: '/', maxAge: 0 });
    }
    res.headers.set('Cache-Control', 'private, no-cache, no-store');
    return res;
  } catch (error) {
    if (error instanceof SilsError) {
      return NextResponse.json({ detail: error.detail, ...error.extra }, { status: error.status });
    }
    console.error('[sils-api] unhandled error', error);
    return NextResponse.json({ detail: '服务暂时不可用，请稍后重试', fallback: true }, { status: 503 });
  }
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
export const HEAD = handle;
