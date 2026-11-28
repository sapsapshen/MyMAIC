import { randomUUID, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { firstRow, query, withTransaction } from '@/modules/kernel';
import type { AuthenticatedUser, WorkspaceAudience, UserRole } from '@/lib/account';
import { normalizeLearningDomains } from '@/lib/learning-domains';

export const SESSION_COOKIE_NAME = 'mymaic_session';
const SESSION_DURATION_MS = 1000 * 60 * 60 * 24 * 30;

export interface SessionCookieClaims {
  sid: string;
  uid: string;
  email: string;
  displayName: string | null;
  language: 'zh-CN' | 'en-US' | 'es-ES';
  roles: UserRole[];
  entitlements: WorkspaceAudience[];
  /** Optional for cookies issued before learning domains existed. */
  preferredDomains?: string[];
  exp: number;
}

interface UserRecord {
  id: string;
  email: string;
  display_name: string | null;
  preferred_language: 'zh-CN' | 'en-US' | 'es-ES';
  preferred_domains: string[] | null;
  roles: string[] | null;
  entitlements: string[] | null;
}

function getSessionSecret() {
  const secret = process.env.SESSION_SECRET?.trim();
  if (secret) {
    return secret;
  }

  const databaseUrl = process.env.DATABASE_URL?.trim().toLowerCase() ?? '';
  const isLocalRuntime =
    !process.env.VERCEL &&
    (databaseUrl.includes('127.0.0.1') || databaseUrl.includes('localhost') || databaseUrl.includes('/mymaic'));

  if (process.env.NODE_ENV !== 'production' || isLocalRuntime) {
    return 'mymaic-dev-session-secret';
  }

  throw new Error('SESSION_SECRET is required in production');
}

function isLocalRuntime() {
  const databaseUrl = process.env.DATABASE_URL?.trim().toLowerCase() ?? '';
  return !process.env.VERCEL && (databaseUrl.includes('127.0.0.1') || databaseUrl.includes('localhost') || databaseUrl.includes('/mymaic'));
}

function shouldUseSecureCookies() {
  const configuredOrigin = process.env.APP_URL?.trim().toLowerCase();
  if (configuredOrigin) {
    return configuredOrigin.startsWith('https://');
  }

  return process.env.NODE_ENV === 'production' && !isLocalRuntime();
}

function encodeBase64Url(input: string) {
  return Buffer.from(input, 'utf8').toString('base64url');
}

function decodeBase64Url(input: string) {
  return Buffer.from(input, 'base64url').toString('utf8');
}

async function hmacBase64Url(payload: string) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(getSessionSecret()),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return Buffer.from(signature).toString('base64url');
}

async function fetchUserAccessState(userId: string) {
  const result = await query<UserRecord>(
    `
      SELECT
        u.id,
        u.email,
        u.display_name,
        u.preferred_language,
        u.preferred_domains,
        ARRAY_REMOVE(ARRAY_AGG(DISTINCT r.code), NULL) AS roles,
        ARRAY_REMOVE(
          ARRAY_AGG(DISTINCT p.audience) FILTER (
            WHERE s.status = 'active' AND s.current_period_end >= NOW()
          ),
          NULL
        ) AS entitlements
      FROM app_users u
      LEFT JOIN user_roles ur ON ur.user_id = u.id
      LEFT JOIN app_roles r ON r.id = ur.role_id
      LEFT JOIN billing_subscriptions s ON s.user_id = u.id
      LEFT JOIN billing_plans p ON p.id = s.plan_id
      WHERE u.id = $1
      GROUP BY u.id
    `,
    [userId],
  );

  return firstRow(result);
}

function normalizeRoles(input: string[] | null | undefined) {
  return (input ?? []).filter((value): value is UserRole => value === 'teacher' || value === 'student' || value === 'admin');
}

function normalizeEntitlements(input: string[] | null | undefined) {
  return (input ?? []).filter((value): value is WorkspaceAudience => value === 'teacher' || value === 'student');
}

export function claimsToUser(claims: SessionCookieClaims): AuthenticatedUser {
  return {
    id: claims.uid,
    email: claims.email,
    displayName: claims.displayName,
    preferredLanguage: claims.language,
    preferredDomains: normalizeLearningDomains(claims.preferredDomains),
    roles: claims.roles,
    entitlements: claims.entitlements,
  };
}

export async function buildClaimsForUser(userId: string, sessionId: string): Promise<SessionCookieClaims> {
  const user = await fetchUserAccessState(userId);
  if (!user) {
    throw new Error('User not found');
  }

  return {
    sid: sessionId,
    uid: user.id,
    email: user.email,
    displayName: user.display_name,
    language: user.preferred_language,
    preferredDomains: normalizeLearningDomains(user.preferred_domains),
    roles: normalizeRoles(user.roles),
    entitlements: normalizeEntitlements(user.entitlements),
    exp: Date.now() + SESSION_DURATION_MS,
  };
}

export async function serializeSessionClaims(claims: SessionCookieClaims) {
  const payload = encodeBase64Url(JSON.stringify(claims));
  const signature = await hmacBase64Url(payload);
  return `${payload}.${signature}`;
}

export async function parseSessionCookieValue(rawValue: string | undefined | null) {
  if (!rawValue) {
    return null;
  }

  const [payload, signature] = rawValue.split('.');
  if (!payload || !signature) {
    return null;
  }

  const expected = await hmacBase64Url(payload);
  // Use constant-time comparison to prevent timing attacks
  const expectedBuf = Buffer.from(expected, 'utf8');
  const signatureBuf = Buffer.from(signature, 'utf8');
  if (expectedBuf.length !== signatureBuf.length || !timingSafeEqual(expectedBuf, signatureBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(decodeBase64Url(payload)) as SessionCookieClaims;
    if (parsed.exp <= Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function createSession(userId: string) {
  const sessionId = `sess_${randomUUID()}`;
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

  await query(
    `
      INSERT INTO user_sessions(id, user_id, expires_at)
      VALUES ($1, $2, $3)
    `,
    [sessionId, userId, expiresAt],
  );

  return buildClaimsForUser(userId, sessionId);
}

export async function refreshSession(sessionId: string, userId: string) {
  await query(
    `
      UPDATE user_sessions
      SET last_seen_at = NOW(), expires_at = $2
      WHERE id = $1 AND user_id = $3 AND revoked_at IS NULL
    `,
    [sessionId, new Date(Date.now() + SESSION_DURATION_MS), userId],
  );

  return buildClaimsForUser(userId, sessionId);
}

export async function revokeSession(sessionId: string) {
  await query(
    `
      UPDATE user_sessions
      SET revoked_at = NOW()
      WHERE id = $1
    `,
    [sessionId],
  );
}

async function isSessionActive(sessionId: string, userId: string) {
  const result = await query<{ id: string }>(
    `
      SELECT id
      FROM user_sessions
      WHERE id = $1
        AND user_id = $2
        AND revoked_at IS NULL
        AND expires_at >= NOW()
    `,
    [sessionId, userId],
  );

  return Boolean(firstRow(result));
}

export async function getRequestSession(request?: NextRequest) {
  const rawCookie = request
    ? request.cookies.get(SESSION_COOKIE_NAME)?.value
    : (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const claims = await parseSessionCookieValue(rawCookie);
  if (!claims) {
    return null;
  }

  const active = await isSessionActive(claims.sid, claims.uid);
  if (!active) {
    return null;
  }

  try {
    return await buildClaimsForUser(claims.uid, claims.sid);
  } catch {
    return null;
  }
}

export async function attachSessionCookie(response: NextResponse, claims: SessionCookieClaims) {
  const serialized = await serializeSessionClaims(claims);
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: serialized,
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: shouldUseSecureCookies(),
    expires: new Date(claims.exp),
  });
}

export function clearSessionCookie(response: NextResponse) {
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: '',
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: shouldUseSecureCookies(),
    expires: new Date(0),
  });
}

export async function syncSessionCookie(response: NextResponse, userId: string, sessionId: string) {
  const claims = await refreshSession(sessionId, userId);
  await attachSessionCookie(response, claims);
  return claims;
}

export async function registerAccount(args: {
  email: string;
  passwordHash: string;
  displayName?: string;
  language?: 'zh-CN' | 'en-US' | 'es-ES';
  domains?: string[];
}) {
  const userId = `usr_${randomUUID()}`;

  await withTransaction(async (client) => {
    await client.query(
      `
        INSERT INTO app_users(id, email, password_hash, display_name, preferred_language, preferred_domains)
        VALUES ($1, LOWER($2), $3, $4, $5, $6::jsonb)
      `,
      [
        userId,
        args.email,
        args.passwordHash,
        args.displayName ?? null,
        args.language ?? 'en-US',
        JSON.stringify(normalizeLearningDomains(args.domains)),
      ],
    );

    await client.query(
      `
        INSERT INTO user_roles(user_id, role_id)
        VALUES ($1, 'role_teacher'), ($1, 'role_student')
        ON CONFLICT (user_id, role_id) DO NOTHING
      `,
      [userId],
    );

    // A brand-new account used to hit 402 on its first classroom: the pricing
    // page asked for money before the product had shown anything. One or two
    // free generations are cheaper than losing the signup, and the grant is a
    // normal credit_grants row, so the existing balance check and consumption
    // path need no special case. Set TRIAL_CLASSROOM_CREDITS=0 to disable.
    const trialCredits = Number.parseInt(process.env.TRIAL_CLASSROOM_CREDITS ?? '2', 10);
    const trialDays = Number.parseInt(process.env.TRIAL_CLASSROOM_DAYS ?? '14', 10);
    if (Number.isFinite(trialCredits) && trialCredits > 0) {
      await client.query(
        `
          INSERT INTO credit_grants(id, user_id, order_id, pack_id, kind, granted, remaining, expires_at)
          VALUES ($1, $2, NULL, NULL, 'classroom', $3, $3, NOW() + make_interval(days => $4))
        `,
        [`crg_${randomUUID()}`, userId, trialCredits, Number.isFinite(trialDays) && trialDays > 0 ? trialDays : 14],
      );
    }
  });

  return userId;
}

export async function getUserDomains(userId: string): Promise<string[]> {
  const result = await query<{ preferred_domains: string[] | null }>(
    `
      SELECT preferred_domains
      FROM app_users
      WHERE id = $1
      LIMIT 1
    `,
    [userId],
  );
  // Custom ids (`custom:...`) are valid selections but are not in the curated
  // whitelist, so read them back verbatim instead of normalising them away.
  const raw = firstRow(result)?.preferred_domains;
  return Array.isArray(raw) ? [...new Set(raw.filter((id): id is string => typeof id === 'string' && id.length > 0))] : [];
}

export async function updateUserDomains(userId: string, domains: string[]): Promise<string[]> {
  const normalized = [...new Set(domains.filter((id): id is string => typeof id === 'string' && id.length > 0))];
  const result = await query<{ preferred_domains: string[] | null }>(
    `
      UPDATE app_users
      SET preferred_domains = $2::jsonb, updated_at = NOW()
      WHERE id = $1
      RETURNING preferred_domains
    `,
    [userId, JSON.stringify(normalized)],
  );
  const stored = firstRow(result)?.preferred_domains;
  return Array.isArray(stored) ? stored : normalized;
}

export interface StoredCustomDomain {
  id: string;
  groupId: string;
  label: string;
  description?: string;
}

export async function getUserCustomDomains(userId: string): Promise<StoredCustomDomain[]> {
  const result = await query<{ custom_domains: StoredCustomDomain[] | null }>(
    `SELECT custom_domains FROM app_users WHERE id = $1 LIMIT 1`,
    [userId],
  );
  const raw = firstRow(result)?.custom_domains;
  return Array.isArray(raw) ? raw : [];
}

export async function updateUserCustomDomains(userId: string, domains: StoredCustomDomain[]): Promise<StoredCustomDomain[]> {
  const result = await query<{ custom_domains: StoredCustomDomain[] | null }>(
    `UPDATE app_users SET custom_domains = $2::jsonb, updated_at = NOW()
      WHERE id = $1 RETURNING custom_domains`,
    [userId, JSON.stringify(domains)],
  );
  const stored = firstRow(result)?.custom_domains;
  return Array.isArray(stored) ? stored : domains;
}

export async function findUserByEmail(email: string) {
  const result = await query<{
    id: string;
    email: string;
    password_hash: string;
    display_name: string | null;
    preferred_language: 'zh-CN' | 'en-US' | 'es-ES';
  }>(
    `
      SELECT id, email, password_hash, display_name, preferred_language
      FROM app_users
      WHERE email = LOWER($1)
      LIMIT 1
    `,
    [email],
  );

  return firstRow(result);
}