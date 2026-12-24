import { createHmac, randomBytes, randomUUID, randomBytes as rb } from 'node:crypto';
import type { NextRequest, NextResponse } from 'next/server';
import { getRequestSession, revokeSession, clearSessionCookie } from '@/modules/identity';
import { query, withTransaction } from '@/modules/kernel';
import { SILS_META as META } from './meta.ts';

const CHAPTER_MAP: Record<string, string> = META.chapters;
const EXERCISE_INDEX: Record<string, string[]> = META.exercise_index;
const EXERCISE_ID_SET = new Set<string>(META.exercise_ids);
const EXERCISE_RUBRICS: Record<string, string> = META.rubrics;
const ANALYTICS_PAGES = new Set<string>(META.analytics_pages);
const ANALYTICS_TITLES: Record<string, string> = META.analytics_titles;
const SELF_ASSESSMENT_STATES = new Set(['', 'pass', 'partial', 'fail']);

export const CSRF_COOKIE = 'sils_csrf';

export class SilsError extends Error {
  status: number;
  detail: string;
  extra: Record<string, unknown>;
  constructor(status: number, detail: string, extra: Record<string, unknown> = {}) {
    super(detail);
    this.status = status;
    this.detail = detail;
    this.extra = extra;
  }
}

function hexId() { return randomBytes(16).toString('hex'); }

function hashSecret(value: string): string {
  const secret = process.env.SESSION_SECRET || process.env.SILS_BRIDGE_SECRET || 'sils-secret';
  return createHmac('sha256', secret).update(value).digest('hex');
}

export function secondStamp(value: number): number {
  return value >= 1e12 ? Math.floor(value / 1000) : value;
}

export function selfAssessmentState(value: unknown): string {
  return typeof value === 'string' && SELF_ASSESSMENT_STATES.has(value) ? value : '';
}

export interface SilsUser {
  id: string;
  name: string;
  role: 'admin' | 'reader';
}

export async function getSilsUser(req: NextRequest): Promise<SilsUser | null> {
  const session = await getRequestSession(req);
  if (!session) return null;
  const roles = session.roles || [];
  return {
    id: session.uid,
    name: session.displayName || session.email || session.uid,
    role: roles.includes('admin') ? 'admin' : 'reader',
  };
}

function isModerator(u: SilsUser | null): boolean {
  return Boolean(u && u.role === 'admin');
}

function publicUser(u: SilsUser | null) {
  return u ? { id: u.id, name: u.name, moderator: isModerator(u) } : null;
}

export function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return req.headers.get('x-real-ip') || '127.0.0.1';
}

export function originAllowed(req: NextRequest): boolean {
  const origin = (req.headers.get('origin') || '').trim().replace(/\/$/, '');
  if (!origin) return false;
  const host = req.headers.get('host') || '';
  const proto = (req.headers.get('x-forwarded-proto') || 'http').split(',')[0].trim();
  const sameOrigin = `${proto}://${host}`.replace(/\/$/, '');
  if (origin === sameOrigin) return true;
  // Allow standard site origins configured via env
  const appUrl = (process.env.APP_URL || '').replace(/\/$/, '');
  return Boolean(appUrl && origin === appUrl);
}

function requireSameOrigin(req: NextRequest) {
  if (!originAllowed(req)) throw new SilsError(403, '请求来源无效');
}

function requireCsrf(req: NextRequest, csrfToken: string) {
  const header = req.headers.get('x-csrf-token') || '';
  if (!originAllowed(req) || !csrfToken || !header || header !== csrfToken) {
    throw new SilsError(403, '页面已过期，请刷新后重试');
  }
}

async function requireUser(req: NextRequest): Promise<SilsUser> {
  const u = await getSilsUser(req);
  if (!u) throw new SilsError(401, '请先登录');
  requireCsrf(req, req.cookies.get(CSRF_COOKIE)?.value || '');
  return u;
}

async function requireAdmin(req: NextRequest): Promise<SilsUser> {
  const u = await getSilsUser(req);
  if (!u) throw new SilsError(401, '请先登录');
  if (!isModerator(u)) throw new SilsError(403, '需要管理员权限');
  return u;
}

function checkChapter(chapter: string): string {
  const storage = CHAPTER_MAP[chapter];
  if (!storage) throw new SilsError(404, '章节不存在或尚未开放');
  return storage;
}

function llmEnabled(): boolean {
  return Boolean((process.env.SILS_EXERCISE_LLM_KEY || process.env.EXERCISE_LLM_KEY) && (process.env.SILS_EXERCISE_LLM_BASE_URL || process.env.EXERCISE_LLM_BASE_URL));
}

// ---- Shanghai date helpers ----
function shanghaiToday(): Date {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const y = Number(parts.find(p => p.type === 'year')?.value);
  const m = Number(parts.find(p => p.type === 'month')?.value);
  const d = Number(parts.find(p => p.type === 'day')?.value);
  return new Date(Date.UTC(y, m - 1, d));
}
function fmtDay(d: Date): string { return d.toISOString().slice(0, 10); }
function addDays(d: Date, days: number): Date { return new Date(d.getTime() + days * 86400000); }
function shanghaiHourKey(d: Date): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false }).formatToParts(new Date());
  const get = (t: string) => parts.find(p => p.type === t)?.value || '00';
  const h = Number(get('hour')) % 24;
  return `${get('year')}-${get('month')}-${get('day')}T${String(h).padStart(2, '0')}`;
}
function analyticsRange(daysParam: string | null, start: string, end: string) {
  const days = Math.min(90, Math.max(1, Number(daysParam) || 7));
  const today = shanghaiToday();
  let first: Date, last: Date;
  if (start || end) {
    if (!start || !end) throw new SilsError(422, '请选择完整的开始和结束日期');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) throw new SilsError(422, '日期格式无效');
    first = new Date(start + 'T00:00:00Z'); last = new Date(end + 'T00:00:00Z');
  } else {
    last = today; first = addDays(today, -(days - 1));
  }
  const span = Math.round((last.getTime() - first.getTime()) / 86400000) + 1;
  if (first.getTime() > last.getTime() || last.getTime() > today.getTime()) throw new SilsError(422, '日期范围无效');
  if (span > 90) throw new SilsError(422, '一次最多查询 90 天');
  if (first.getTime() < addDays(today, -179).getTime()) throw new SilsError(422, '只能查询最近 180 天的数据');
  return { today, first, last, span };
}

// In-memory rate limiter for AI ask (30/hour per IP)
const askHits = new Map<string, number[]>();

export interface SilsResponseSpec {
  body: unknown;
  status: number;
  setCsrf?: string;
  clearSession?: boolean;
}

export async function handleSilsRequest(req: NextRequest, segments: string[]): Promise<SilsResponseSpec> {
  const method = req.method.toUpperCase();
  const key = segments.join('/');
  const url = req.nextUrl;
  const csrfCookie = req.cookies.get(CSRF_COOKIE)?.value || randomBytes(32).toString('base64url');

  // Session
  if (key === 'session' && method === 'GET') {
    const u = await getSilsUser(req);
    return {
      body: {
        user: publicUser(u), csrf: csrfCookie, loginEnabled: true, localLoginEnabled: false,
        oauthLoginEnabled: false, gradingEnabled: llmEnabled(), askEnabled: llmEnabled(),
      },
      status: 200,
      setCsrf: csrfCookie,
    };
  }

  // Logout: also revoke MyMAIC session
  if (key === 'logout' && method === 'POST') {
    const s = await getRequestSession(req);
    if (s) await revokeSession(s.sid);
    return { body: { ok: true }, status: 200, clearSession: true };
  }

  // ---- Analytics ----
  if (key === 'analytics/view' && method === 'POST') {
    requireSameOrigin(req);
    const body = await req.json().catch(() => ({}));
    const page = String(body?.page || '');
    const visitor = String(body?.visitor || '');
    if (!ANALYTICS_PAGES.has(page)) throw new SilsError(422, '页面不存在');
    if (!/^[A-Za-z0-9_-]{16,128}$/.test(visitor)) throw new SilsError(422, '参数格式无效');
    const now = new Date();
    const day = fmtDay(shanghaiToday());
    const hour = shanghaiHourKey(now);
    const vh = hashSecret(visitor);
    const cutoffDay = fmtDay(addDays(shanghaiToday(), -179));
    const cutoffHour = fmtDay(addDays(shanghaiToday(), -89)) + 'T00';
    await withTransaction(async (c) => {
      await c.query('INSERT INTO sils_analytics_page_daily(day,page,pv) VALUES ($1,$2,1) ON CONFLICT(day,page) DO UPDATE SET pv=sils_analytics_page_daily.pv+1', [day, page]);
      await c.query('INSERT INTO sils_analytics_visitor_daily(day,page,visitor_hash) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [day, page, vh]);
      await c.query('INSERT INTO sils_analytics_visitor_daily(day,page,visitor_hash) VALUES ($1,\x27__site__\x27,$2) ON CONFLICT DO NOTHING', [day, vh]);
      await c.query('INSERT INTO sils_analytics_visitor_all(visitor_hash,first_day) VALUES ($1,$2) ON CONFLICT DO NOTHING', [vh, day]);
      await c.query('INSERT INTO sils_analytics_site_hourly(hour,pv) VALUES ($1,1) ON CONFLICT(hour) DO UPDATE SET pv=sils_analytics_site_hourly.pv+1', [hour]);
      await c.query('INSERT INTO sils_analytics_visitor_hourly(hour,visitor_hash) VALUES ($1,$2) ON CONFLICT DO NOTHING', [hour, vh]);
      await c.query('DELETE FROM sils_analytics_visitor_daily WHERE day < $1', [cutoffDay]);
      await c.query('DELETE FROM sils_analytics_site_hourly WHERE hour < $1', [cutoffHour]);
      await c.query('DELETE FROM sils_analytics_visitor_hourly WHERE hour < $1', [cutoffHour]);
    });
    return { body: null, status: 204 };
  }

  if (key === 'analytics/summary' && method === 'GET') {
    const { today, first, last, span } = analyticsRange(url.searchParams.get('days'), url.searchParams.get('start') || '', url.searchParams.get('end') || '');
    const firstText = fmtDay(first), lastText = fmtDay(last);
    const prevLast = addDays(first, -1), prevFirst = addDays(prevLast, -(span - 1));
    const retentionStart = fmtDay(addDays(today, -179));
    const totalsQ = async (rs: string, re: string) => {
      const pv = (await query('SELECT COALESCE(SUM(pv),0)::bigint AS total FROM sils_analytics_page_daily WHERE day BETWEEN $1 AND $2', [rs, re])).rows[0].total;
      const uv = (await query("SELECT COUNT(DISTINCT visitor_hash)::bigint AS total FROM sils_analytics_visitor_daily WHERE page='__site__' AND day BETWEEN $1 AND $2", [rs, re])).rows[0].total;
      return { pv: Number(pv), uv: Number(uv) };
    };
    const selected = await totalsQ(firstText, lastText);
    const todayTotals = await totalsQ(fmtDay(today), fmtDay(today));
    const previous = fmtDay(prevFirst) >= retentionStart ? await totalsQ(fmtDay(prevFirst), fmtDay(prevLast)) : null;
    const pvRows = new Map<string, number>((await query('SELECT day, SUM(pv)::bigint AS total FROM sils_analytics_page_daily WHERE day BETWEEN $1 AND $2 GROUP BY day', [firstText, lastText])).rows.map(r => [r.day, Number(r.total)]));
    const uvRows = new Map<string, number>((await query("SELECT day, COUNT(DISTINCT visitor_hash)::bigint AS total FROM sils_analytics_visitor_daily WHERE page='__site__' AND day BETWEEN $1 AND $2 GROUP BY day", [firstText, lastText])).rows.map(r => [r.day, Number(r.total)]));
    const pagePv = (await query('SELECT page, SUM(pv)::bigint AS total FROM sils_analytics_page_daily WHERE day BETWEEN $1 AND $2 GROUP BY page ORDER BY total DESC', [firstText, lastText])).rows;
    const pageUvRows = (await query("SELECT page, COUNT(DISTINCT visitor_hash)::bigint AS total FROM sils_analytics_visitor_daily WHERE page <> '__site__' AND day BETWEEN $1 AND $2 GROUP BY page", [firstText, lastText])).rows;
    const pageUv = new Map<string, number>(pageUvRows.map(r => [r.page, Number(r.total)]));
    const lifetimePv = Number((await query('SELECT COALESCE(SUM(pv),0)::bigint AS total FROM sils_analytics_page_daily')).rows[0].total);
    const lifetimeUv = Number((await query('SELECT COUNT(*)::bigint AS total FROM sils_analytics_visitor_all')).rows[0].total);
    const since = (await query('SELECT MIN(day) AS first_day FROM sils_analytics_page_daily')).rows[0].first_day;
    const daily: Array<{ day: string; pv: number; uv: number }> = [];
    for (let d = first.getTime(); d <= last.getTime(); d += 86400000) {
      const v = fmtDay(new Date(d));
      daily.push({ day: v, pv: pvRows.get(v) || 0, uv: uvRows.get(v) || 0 });
    }
    const pages = pagePv.map(r => ({ page: r.page, title: ANALYTICS_TITLES[r.page] || r.page, pv: Number(r.total), uv: pageUv.get(r.page) || 0, share: selected.pv ? Math.round(Number(r.total) * 1000 / selected.pv) / 10 : 0 }));
    return {
      status: 200,
      body: {
        range: { start: firstText, end: lastText, days: span, timezone: 'Asia/Shanghai' },
        lifetime: { pv: lifetimePv, uv: lifetimeUv, since },
        today: todayTotals, totals: selected, previous, daily, pages,
        updatedAt: new Date().toISOString(),
      },
    };
  }

  if (key === 'analytics/hourly' && method === 'GET') {
    const dateParam = url.searchParams.get('date') || '';
    const today = shanghaiToday();
    if (dateParam && !/^\d{4}-\d{2}-\d{2}$/.test(dateParam)) throw new SilsError(422, '日期格式应为 YYYY-MM-DD');
    const day = dateParam || fmtDay(today);
    const selectedDate = new Date(day + 'T00:00:00Z');
    if (selectedDate.getTime() > today.getTime()) throw new SilsError(422, '不能查询未来日期');
    if (selectedDate.getTime() < addDays(today, -89).getTime()) throw new SilsError(422, '小时数据仅保留最近 90 天');
    const pvRows = new Map<string, number>((await query('SELECT hour, pv::bigint FROM sils_analytics_site_hourly WHERE hour BETWEEN $1 AND $2', [day + 'T00', day + 'T23'])).rows.map(r => [r.hour, Number(r.pv)]));
    const uvRows = new Map<string, number>((await query('SELECT hour, COUNT(*)::bigint AS total FROM sils_analytics_visitor_hourly WHERE hour BETWEEN $1 AND $2 GROUP BY hour', [day + 'T00', day + 'T23'])).rows.map(r => [r.hour, Number(r.total)]));
    const sumRow = (await query('SELECT COALESCE(SUM(pv),0)::bigint AS pv, (SELECT COUNT(*)::bigint FROM (SELECT DISTINCT visitor_hash FROM sils_analytics_visitor_hourly WHERE hour BETWEEN $1 AND $2) t) AS uv FROM sils_analytics_site_hourly WHERE hour BETWEEN $1 AND $2', [day + 'T00', day + 'T23'])).rows[0];
    const availableSince = (await query('SELECT MIN(hour) AS h FROM sils_analytics_site_hourly')).rows[0].h;
    const currentHour = shanghaiHourKey(new Date());
    const hours = [];
    for (let v = 0; v < 24; v++) {
      const k = `${day}T${String(v).padStart(2, '0')}`;
      const ok = Boolean(availableSince && k >= availableSince && k <= currentHour);
      hours.push({ hour: `${String(v).padStart(2, '0')}:00`, pv: ok ? (pvRows.get(k) || 0) : null, uv: ok ? (uvRows.get(k) || 0) : null });
    }
    return {
      status: 200,
      body: {
        date: day, timezone: 'Asia/Shanghai', retentionDays: 90,
        availableSince: availableSince ? `${availableSince}:00:00+08:00` : null,
        totals: { pv: Number(sumRow.pv), uv: Number(sumRow.uv) }, hours,
        updatedAt: new Date().toISOString(),
      },
    };
  }

  if (key === 'analytics/detailed' && method === 'GET') {
    await requireAdmin(req);
    const { first, last, span } = analyticsRange(url.searchParams.get('days'), url.searchParams.get('start') || '', url.searchParams.get('end') || '');
    const rows = (await query('SELECT day, page, SUM(pv)::bigint AS pv FROM sils_analytics_page_daily WHERE day BETWEEN $1 AND $2 GROUP BY day, page ORDER BY day, page', [fmtDay(first), fmtDay(last)])).rows.map(r => ({ day: r.day, page: r.page, pv: Number(r.pv) }));
    return { status: 200, body: { range: { start: fmtDay(first), end: fmtDay(last), days: span }, rows } };
  }

  // ---- Admin ----
  if (key === 'admin/learners' && method === 'GET') {
    await requireAdmin(req);
    const users = (await query('SELECT id, email, display_name, created_at FROM app_users ORDER BY created_at ASC')).rows;
    const rolesRows = (await query("SELECT ur.user_id, array_agg(r.code) AS roles FROM user_roles ur JOIN app_roles r ON r.id = ur.role_id GROUP BY ur.user_id")).rows;
    const roleMap = new Map<string, string[]>(rolesRows.map(r => [r.user_id, r.roles || []]));
    const learners = [];
    for (const u of users) {
      const p = await query("SELECT COUNT(*)::int AS attempted, COUNT(*) FILTER (WHERE passed=1)::int AS passed, COUNT(DISTINCT chapter||'/'||exercise) FILTER (WHERE passed=1 OR self_assessed IN ('pass','partial'))::int AS completed FROM sils_exercise_progress WHERE user_id=$1", [u.id]);
      const e = await query("SELECT COUNT(*) FILTER (WHERE kind='highlight')::int AS highlights, COUNT(*) FILTER (WHERE kind='comment')::int AS comments, COUNT(*) FILTER (WHERE kind='annotation')::int AS annotations FROM sils_entries WHERE user_id=$1", [u.id]);
      const roles = roleMap.get(u.id) || [];
      const pr = p.rows[0], er = e.rows[0];
      learners.push({
        email: u.email, name: u.display_name || u.email, role: roles.includes('admin') ? 'admin' : 'reader',
        isActive: true, createdAt: u.created_at ? new Date(u.created_at).toISOString() : null, lastLoginAt: null,
        highlights: er.highlights || 0, comments: er.comments || 0, annotations: er.annotations || 0,
        attempted: pr.attempted || 0, passed: pr.passed || 0, completed: pr.completed || 0,
      });
    }
    return { status: 200, body: { total: learners.length, exerciseCount: EXERCISE_ID_SET.size, learners, generatedAt: new Date().toISOString() } };
  }

  if (key === 'admin/leads' && method === 'GET') {
    await requireAdmin(req);
    const limit = Math.min(500, Math.max(1, Number(url.searchParams.get('limit')) || 100));
    const status = url.searchParams.get('status') || '';
    const params: unknown[] = [];
    let sql = 'SELECT id, name, email, org, size, interest, note, source, status, created FROM sils_leads';
    if (status === 'new' || status === 'contacted' || status === 'closed') {
      params.push(status); sql += ` WHERE status=$${params.length}`;
    }
    params.push(limit);
    sql += ` ORDER BY created DESC LIMIT $${params.length}`;
    const rows = (await query(sql, params)).rows;
    const countRows = (await query('SELECT status, COUNT(*)::int AS total FROM sils_leads GROUP BY status')).rows;
    const counts: Record<string, number> = {};
    for (const r of countRows) counts[r.status] = r.total;
    return { status: 200, body: { items: rows, counts, total: Object.values(counts).reduce((a, b) => a + b, 0) } };
  }

  if (segments[0] === 'admin' && segments[1] === 'leads' && segments.length === 3 && method === 'PATCH') {
    await requireAdmin(req);
    const payload = await req.json().catch(() => ({}));
    const status = String(payload?.status || '');
    if (!['new', 'contacted', 'closed'].includes(status)) throw new SilsError(422, '状态无效');
    const res = await query('UPDATE sils_leads SET status=$1 WHERE id=$2', [status, segments[2]]);
    if (!res.rowCount) throw new SilsError(404, '线索不存在');
    return { status: 200, body: { ok: true } };
  }

  // ---- Certificate ----
  if (key === 'certificate/progress' && method === 'GET') {
    const u = await getSilsUser(req);
    const total = EXERCISE_ID_SET.size;
    if (!u) return { status: 200, body: { signedIn: false, total, completed: 0, chapters: 0, name: '' } };
    const rows = (await query('SELECT chapter, exercise, passed, self_assessed FROM sils_exercise_progress WHERE user_id=$1', [u.id])).rows;
    const done = rows.filter(r => Number(r.passed) === 1 || ['pass', 'partial'].includes(r.self_assessed));
    return { status: 200, body: { signedIn: true, total, completed: done.length, chapters: new Set(done.map(r => r.chapter)).size, name: u.name } };
  }

  // ---- Entries (highlights / annotations / comments) ----
  if (segments[0] === 'chapters' && segments[1] && segments[2] === 'entries' && segments.length === 3) {
    if (method === 'GET') {
      const storageChapter = checkChapter(segments[1]);
      const u = await getSilsUser(req);
      const uid = u ? u.id : '';
      const before = Number(url.searchParams.get('before')) || 0;
      const res = await query(
        'SELECT seq, id, kind, text, quote, block, start_pos, end_pos, created, user_id, user_name FROM sils_entries WHERE chapter=$1 AND (kind <> $2 OR user_id=$3) AND ($4::bigint=0 OR seq<$4) ORDER BY seq DESC LIMIT 101',
        [storageChapter, 'highlight', uid, before],
      );
      const rows = res.rows;
      const items = rows.slice(0, 100).map(r => ({
        cursor: Number(r.seq), id: r.id, chapter: segments[1], kind: r.kind, text: r.text, quote: r.quote,
        block: r.block, start: r.start_pos, end: r.end_pos, created: Number(r.created), name: r.user_name,
        mine: r.user_id === uid, canDelete: r.user_id === uid || isModerator(u),
      }));
      return { status: 200, body: { items, next: rows.length > 100 && items.length ? items[items.length - 1].cursor : null } };
    }
    if (method === 'POST') {
      const u = await requireUser(req);
      const storageChapter = checkChapter(segments[1]);
      const entry = await req.json().catch(() => ({}));
      const kind = String(entry?.kind || '');
      const text = String(entry?.text || '').slice(0, 2000).trim();
      const quote = String(entry?.quote || '').slice(0, 2000);
      const block = Number(entry?.block) || 0;
      const start = Number(entry?.start) || 0;
      const end = Number(entry?.end) || 0;
      if (!['highlight', 'annotation', 'comment'].includes(kind)) throw new SilsError(422, '不支持的笔记类型');
      if (kind !== 'highlight' && !text) throw new SilsError(422, '请填写内容');
      if (kind !== 'comment' && (!quote.trim() || end <= start)) throw new SilsError(422, '请先选择正文中的文字');
      const now = Math.floor(Date.now() / 1000);
      const out = await withTransaction(async (c) => {
        const cnt = (await c.query('SELECT COUNT(*)::int AS n FROM sils_entries WHERE user_id=$1 AND created>$2', [u.id, now - 60])).rows[0].n;
        if (cnt >= 10) throw new SilsError(429, '操作太频繁，请稍后再试');
        if (kind === 'highlight') {
          const ex = (await c.query('SELECT id FROM sils_entries WHERE chapter=$1 AND user_id=$2 AND kind=$3 AND block=$4 AND start_pos=$5 AND end_pos=$6 AND quote=$7 LIMIT 1', [storageChapter, u.id, kind, block, start, end, quote])).rows[0];
          if (ex) return ex.id;
        }
        const eid = hexId();
        await c.query('INSERT INTO sils_entries(id,chapter,user_id,user_name,kind,text,quote,block,start_pos,end_pos,created) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)', [eid, storageChapter, u.id, u.name, kind, text, quote, block, start, end, now]);
        return eid;
      });
      return { status: 201, body: { id: out } };
    }
  }

  if (segments[0] === 'entries' && segments[1] && segments.length === 2 && method === 'DELETE') {
    const u = await requireUser(req);
    const r = (await query('SELECT user_id FROM sils_entries WHERE id=$1', [segments[1]])).rows[0];
    if (!r) throw new SilsError(404, '内容已删除');
    if (r.user_id !== u.id && !isModerator(u)) throw new SilsError(403, '只能删除自己发表的内容');
    await query('DELETE FROM sils_entries WHERE id=$1', [segments[1]]);
    return { status: 200, body: { ok: true } };
  }

  // ---- Wishes ----
  if (key === 'wishes' && method === 'GET') {
    const u = await getSilsUser(req);
    const before = Number(url.searchParams.get('before')) || 0;
    const rows = (await query('SELECT seq, id, text, created, user_id, user_name FROM sils_wishes WHERE ($1::bigint=0 OR seq<$1) ORDER BY seq DESC LIMIT 21', [before])).rows;
    const items = rows.slice(0, 20).map(r => ({
      cursor: Number(r.seq), id: r.id, text: r.text, created: Number(r.created), name: r.user_name,
      canDelete: Boolean(u && (r.user_id === u.id || isModerator(u))),
    }));
    return { status: 200, body: { items, next: rows.length > 20 && items.length ? items[items.length - 1].cursor : null } };
  }

  if (key === 'wishes' && method === 'POST') {
    const u = await requireUser(req);
    const body = await req.json().catch(() => ({}));
    const text = String(body?.text || '').slice(0, 2000).trim();
    if (!text) throw new SilsError(422, '请写下希望补充的内容');
    const now = Math.floor(Date.now() / 1000);
    const wid = hexId();
    await withTransaction(async (c) => {
      const cnt = (await c.query('SELECT COUNT(*)::int AS n FROM sils_wishes WHERE user_id=$1 AND created>$2', [u.id, now - 60])).rows[0].n;
      if (cnt >= 5) throw new SilsError(429, '愿望发送太频繁，请稍后再试');
      await c.query('INSERT INTO sils_wishes(id,user_id,user_name,text,created) VALUES ($1,$2,$3,$4,$5)', [wid, u.id, u.name, text, now]);
    });
    return { status: 201, body: { id: wid } };
  }

  if (segments[0] === 'wishes' && segments[1] && segments.length === 2 && method === 'DELETE') {
    const u = await requireUser(req);
    const r = (await query('SELECT user_id FROM sils_wishes WHERE id=$1', [segments[1]])).rows[0];
    if (!r) throw new SilsError(404, '这条愿望已删除');
    if (r.user_id !== u.id && !isModerator(u)) throw new SilsError(403, '只能删除自己发表的愿望');
    await query('DELETE FROM sils_wishes WHERE id=$1', [segments[1]]);
    return { status: 200, body: { ok: true } };
  }

  // ---- Leads (public) ----
  if (key === 'leads' && method === 'POST') {
    const origin = (req.headers.get('origin') || '').trim();
    if (origin && !originAllowed(req)) throw new SilsError(403, '请求来源无效');
    const body = await req.json().catch(() => ({}));
    const email = String(body?.email || '').trim().toLowerCase();
    const name = String(body?.name || '').slice(0, 80).trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new SilsError(422, '邮箱格式看起来不对');
    if (!name) throw new SilsError(422, '请填写称呼');
    const note = String(body?.note || '').slice(0, 2000).trim();
    const org = String(body?.org || '').slice(0, 160).trim();
    const size = String(body?.size || '').slice(0, 32).trim();
    const interest = String(body?.interest || 'other').slice(0, 32).trim() || 'other';
    const now = Math.floor(Date.now() / 1000);
    const vh = hashSecret('lead:' + getClientIp(req));
    const source = (req.headers.get('referer') || '').slice(0, 300);
    const lid = hexId();
    await withTransaction(async (c) => {
      const recent = (await c.query('SELECT COUNT(*)::int AS n FROM sils_leads WHERE visitor_hash=$1 AND created>$2', [vh, now - 3600])).rows[0].n;
      if (recent >= 5) throw new SilsError(429, '提交太频繁，请稍后再试');
      await c.query('INSERT INTO sils_leads(id,name,email,org,size,interest,note,source,status,visitor_hash,created) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,\x27new\x27,$9,$10)', [lid, name, email, org, size, interest, note, source, vh, now]);
    });
    return { status: 201, body: { ok: true, id: lid } };
  }

  // ---- Exercise progress ----
  if (key === 'exercises/progress' && method === 'GET') {
    const u = await getSilsUser(req);
    if (!u) return { status: 200, body: { items: [] } };
    const chapter = url.searchParams.get('chapter') || '';
    if (chapter) {
      if (chapter.length > 64) throw new SilsError(422, '章节标识过长');
      if (!EXERCISE_INDEX[chapter]) return { status: 200, body: { items: [] } };
    }
    const sql = 'SELECT chapter, exercise, passed, score, code, self_assessed, attempts, updated FROM sils_exercise_progress WHERE user_id=$1' + (chapter ? ' AND chapter=$2' : '') + ' ORDER BY updated DESC';
    const rows = (await query(sql, chapter ? [u.id, chapter] : [u.id])).rows;
    return {
      status: 200,
      body: {
        items: rows.map(r => ({
          chapter: r.chapter, exercise: r.exercise, passed: Number(r.passed), score: Number(r.score),
          code: r.code, selfAssessed: r.self_assessed, attempts: Number(r.attempts), updated: secondStamp(Number(r.updated)),
        })),
      },
    };
  }

  if (key === 'exercises/progress' && method === 'POST') {
    const u = await requireUser(req);
    const payload = await req.json().catch(() => ({}));
    const items = Array.isArray(payload?.items) ? payload.items.slice(0, 1000) : [];
    let saved = 0, skipped = 0;
    const now = Math.floor(Date.now() / 1000);
    await withTransaction(async (c) => {
      if (items.length) {
        await c.query('DELETE FROM sils_progress_writes WHERE created<$1', [now - 60]);
        const cnt = (await c.query('SELECT COUNT(*)::int AS n FROM sils_progress_writes WHERE user_id=$1 AND created>$2', [u.id, now - 60])).rows[0].n;
        if (cnt >= 20) throw new SilsError(429, '操作太频繁，请稍后再试');
        await c.query('INSERT INTO sils_progress_writes(id,user_id,created) VALUES ($1,$2,$3)', [hexId(), u.id, now]);
      }
      for (const row of items) {
        if (!row || typeof row !== 'object') { skipped++; continue; }
        const chapter = String(row.chapter || '');
        const ex = String(row.exercise || '');
        const passed = Number(row.passed);
        const score = Number(row.score);
        const code = typeof row.code === 'string' ? row.code : '';
        const attempts = Number(row.attempts);
        if (chapter.length < 1 || chapter.length > 64 || !EXERCISE_INDEX[chapter] || !EXERCISE_INDEX[chapter].includes(ex)) { skipped++; continue; }
        if (!Number.isInteger(passed) || passed < 0 || passed > 1 || !Number.isFinite(score) || score < 0 || score > 1 || code.length > 20000 || !Number.isInteger(attempts) || attempts < 0) { skipped++; continue; }
        const updated = secondStamp(Number(row.updated)) || now;
        await c.query(
          'INSERT INTO sils_exercise_progress(user_id,chapter,exercise,code,passed,score,self_assessed,attempts,updated) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ' +
          'ON CONFLICT(user_id,chapter,exercise) DO UPDATE SET code=EXCLUDED.code, passed=GREATEST(sils_exercise_progress.passed,EXCLUDED.passed), ' +
          'score=GREATEST(sils_exercise_progress.score,EXCLUDED.score), self_assessed=EXCLUDED.self_assessed, attempts=EXCLUDED.attempts, updated=EXCLUDED.updated',
          [u.id, chapter, ex, code, passed, score, selfAssessmentState(row.selfAssessed), attempts, updated],
        );
        saved++;
      }
    });
    return { status: 201, body: { saved, skipped } };
  }

  // ---- AI ask & grade ----
  if (key === 'ask' && method === 'POST') {
    requireSameOrigin(req);
    const ip = getClientIp(req);
    const nowMs = Date.now();
    const hits = (askHits.get(ip) || []).filter(t => nowMs - t < 3600_000);
    if (hits.length >= 30) throw new SilsError(429, '提问太频繁，请稍后再试');
    hits.push(nowMs); askHits.set(ip, hits);
    const body = await req.json().catch(() => ({}));
    const question = String(body?.question || '').trim().slice(0, 1200);
    if (question.length < 3) throw new SilsError(422, '问题太短');
    const keyEnv = process.env.SILS_EXERCISE_LLM_KEY || process.env.EXERCISE_LLM_KEY;
    const baseEnv = process.env.SILS_EXERCISE_LLM_BASE_URL || process.env.EXERCISE_LLM_BASE_URL;
    if (!keyEnv || !baseEnv) throw new SilsError(503, 'AI 问答未启用');
    const chapterId = String(body?.chapter || '').trim();
    let context = '';
    if (/^chapter-\d{1,2}$/.test(chapterId)) {
      const mods = await import('./chapter-texts');
      context = ((mods.CHAPTER_TEXTS as Record<string, string>)[chapterId] || '').slice(0, 20000);
    }
    const language = ({ en: 'English', es: 'Español' } as Record<string, string>)[String(body?.language || 'zh').slice(0, 2)] || '简体中文';
    const system = `你是《超智空间》的助教。只根据下面的章节原文回答，不要补充原文没有的事实。原文没有答案时，直接说“这一章没有讲”，并建议读者看哪一章。原文没有出现的数字、公司名、论文名和实验结果一律不得写；需要举例时用原文已有的例子。回答控制在 250 字以内，用${language}回答。\n\n章节原文：\n${context || '（无）'}`;
    try {
      const r = await fetch(baseEnv.replace(/\/+$/, '') + '/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${keyEnv}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: process.env.SILS_EXERCISE_LLM_MODEL || process.env.EXERCISE_LLM_MODEL || 'gpt-4o-mini', temperature: 0, messages: [{ role: 'system', content: system }, { role: 'user', content: question }] }),
        signal: AbortSignal.timeout(30000),
      });
      if (!r.ok) throw new Error('LLM ' + r.status);
      const data = await r.json();
      const answer = String(data?.choices?.[0]?.message?.content || '').trim();
      return { status: 200, body: { answer: answer.slice(0, 4000), chapter: chapterId } };
    } catch {
      throw new SilsError(502, 'AI 暂时不可用');
    }
  }

  if (key === 'exercises/grade' && method === 'POST') {
    const body = await req.json().catch(() => ({}));
    const ex = String(body?.exercise || '');
    if (!EXERCISE_ID_SET.has(ex)) throw new SilsError(422, '练习不存在或尚未开放');
    const criteria = EXERCISE_RUBRICS[ex];
    const fallback503 = (detail: string): SilsResponseSpec => ({ status: 503, body: { detail, fallback: true } });
    if (!criteria) return fallback503('该练习没有评分标准');
    const u = await getSilsUser(req);
    const qh = hashSecret(u ? 'user:' + u.id : 'address:' + getClientIp(req));
    const now = Math.floor(Date.now() / 1000);
    const claimId = randomUUID();
    const allowed = await withTransaction(async (c) => {
      const cnt = (await c.query('SELECT COUNT(*)::int AS n FROM sils_grade_calls WHERE quota_hash=$1 AND created>$2', [qh, now - 60])).rows[0].n;
      if (cnt >= 30) {
        await c.query('INSERT INTO sils_grade_calls(id,quota_hash,created,outcome) VALUES ($1,$2,$3,\x27refused\x27)', [claimId, qh, now]);
        return false;
      }
      await c.query('INSERT INTO sils_grade_calls(id,quota_hash,created,outcome) VALUES ($1,$2,$3,\x27claimed\x27)', [claimId, qh, now]);
      return true;
    });
    if (!allowed) return fallback503('评分请求太频繁，请稍后再试');
    const keyEnv = process.env.SILS_EXERCISE_LLM_KEY || process.env.EXERCISE_LLM_KEY;
    const baseEnv = process.env.SILS_EXERCISE_LLM_BASE_URL || process.env.EXERCISE_LLM_BASE_URL;
    if (!keyEnv || !baseEnv) {
      await query("UPDATE sils_grade_calls SET outcome='unavailable' WHERE id=$1", [claimId]);
      return fallback503('LLM 评分未启用');
    }
    try {
      const prompt = `你是评分助手。按给定标准给答案打分，只输出 JSON。\n标准：${criteria}\n答案：${String(body?.answer || '')}\n输出格式：{"score": 0 到 1 的小数, "feedback": "一句话点评"}`;
      const r = await fetch(baseEnv.replace(/\/+$/, '') + '/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${keyEnv}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: process.env.SILS_EXERCISE_LLM_MODEL || process.env.EXERCISE_LLM_MODEL || 'gpt-4o-mini', temperature: 0, messages: [{ role: 'user', content: prompt }] }),
        signal: AbortSignal.timeout(20000),
      });
      if (!r.ok) throw new Error('LLM ' + r.status);
      const data = await r.json();
      const content = String(data?.choices?.[0]?.message?.content || '');
      const verdict = JSON.parse(content);
      if (!verdict || typeof verdict !== 'object') throw new Error('not obj');
      const sc = Number(verdict.score);
      if (!Number.isFinite(sc)) throw new Error('bad score');
      const score = Math.max(0, Math.min(1, sc));
      const feedback = typeof verdict.feedback === 'string' ? verdict.feedback.slice(0, 500) : '';
      await query("UPDATE sils_grade_calls SET outcome='graded' WHERE id=$1", [claimId]);
      return { status: 200, body: { score, feedback } };
    } catch {
      await query("UPDATE sils_grade_calls SET outcome='unavailable' WHERE id=$1", [claimId]);
      return fallback503('LLM 评分暂时不可用');
    }
  }

  throw new SilsError(404, '接口不存在');
}
