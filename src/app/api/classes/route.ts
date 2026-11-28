import { randomBytes } from 'node:crypto';
import { NextRequest } from 'next/server';
import { checkRateLimit, createRequestId, getClientIp, jsonError, jsonSuccess, parseJsonBody } from '@/lib/server/api-utils';
import { getRequestSession } from '@/modules/identity';
import { firstRow, query } from '@/modules/kernel';

interface ClassRow {
  id: string;
  name: string;
  join_code: string;
  created_at: string | Date;
  members: string;
}

export interface ClassSummary {
  id: string;
  name: string;
  joinCode: string;
  role: 'teacher' | 'student';
  memberCount: number;
  assignments: Array<{ id: string; classroomId: string; title: string; createdAt: number }>;
}

function code() {
  // No 0/O/1/I: a join code gets read aloud and typed on a phone.
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(6);
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
}

async function assignmentsFor(classIds: string[]) {
  const map = new Map<string, ClassSummary['assignments']>();
  if (!classIds.length) return map;
  const result = await query<{ id: string; class_id: string; classroom_id: string; title: string; created_at: string | Date }>(
    `SELECT id, class_id, classroom_id, title, created_at
       FROM class_assignments
      WHERE class_id = ANY($1::text[])
      ORDER BY created_at DESC`,
    [classIds],
  );
  for (const row of result.rows) {
    const list = map.get(row.class_id) ?? [];
    list.push({
      id: row.id,
      classroomId: row.classroom_id,
      title: row.title,
      createdAt: new Date(row.created_at).getTime(),
    });
    map.set(row.class_id, list);
  }
  return map;
}

export async function GET(request: NextRequest) {
  const requestId = createRequestId();
  const session = await getRequestSession(request);
  if (!session) {
    return jsonError(requestId, 'Please sign in.', 401, 'AUTH_NOT_AUTHENTICATED');
  }

  const owned = await query<ClassRow>(
    `SELECT c.id, c.name, c.join_code, c.created_at,
            (SELECT COUNT(*)::text FROM class_members m WHERE m.class_id = c.id) AS members
       FROM classes c
      WHERE c.owner_user_id = $1
      ORDER BY c.created_at DESC`,
    [session.uid],
  );
  const enrolled = await query<ClassRow>(
    `SELECT c.id, c.name, c.join_code, c.created_at, m.role,
            (SELECT COUNT(*)::text FROM class_members x WHERE x.class_id = c.id) AS members
       FROM class_members m
       JOIN classes c ON c.id = m.class_id
      WHERE m.user_id = $1
        -- The owner is also a member (so the roster has a teacher row), but the
        -- class belongs in "I teach", not in "I joined" as well.
        AND c.owner_user_id <> $1
      ORDER BY m.joined_at DESC`,
    [session.uid],
  );

  const ids = [...owned.rows, ...enrolled.rows].map((row) => row.id);
  const assignments = await assignmentsFor(ids);
  const toSummary = (row: ClassRow, role: 'teacher' | 'student'): ClassSummary => ({
    id: row.id,
    name: row.name,
    joinCode: row.join_code,
    role,
    memberCount: Number(row.members) || 0,
    assignments: assignments.get(row.id) ?? [],
  });

  return jsonSuccess(requestId, {
    teaching: owned.rows.map((row) => toSummary(row, 'teacher')),
    enrolled: enrolled.rows.map((row) => toSummary(row, (row as ClassRow & { role?: string }).role === 'teacher' ? 'teacher' : 'student')),
  }, 200);
}

export async function POST(request: NextRequest) {
  const requestId = createRequestId();
  const session = await getRequestSession(request);
  if (!session) {
    return jsonError(requestId, 'Please sign in.', 401, 'AUTH_NOT_AUTHENTICATED');
  }
  const rate = checkRateLimit({ key: 'classes-create', identifier: session.uid, limit: 10, windowMs: 60_000 });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', { retryAfterSec: rate.retryAfterSec });
  }

  const body = await parseJsonBody<{ name?: string }>(request);
  const name = body?.name?.trim().slice(0, 60);
  if (!name) {
    return jsonError(requestId, 'Class name is required.', 400, 'CLASS_NAME_REQUIRED');
  }

  // Collisions are rare but a unique constraint is not a retry policy.
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const joinCode = code();
    try {
      const result = await query<{ id: string }>(
        `INSERT INTO classes(id, owner_user_id, name, join_code)
         VALUES ($1, $2, $3, $4)
         RETURNING id`,
        [`cls_${randomBytes(8).toString('hex')}`, session.uid, name, joinCode],
      );
      const id = firstRow(result)?.id;
      if (id) {
        await query(
          `INSERT INTO class_members(class_id, user_id, role) VALUES ($1, $2, 'teacher')
           ON CONFLICT (class_id, user_id) DO NOTHING`,
          [id, session.uid],
        );
        return jsonSuccess(requestId, { class: { id, name, joinCode, role: 'teacher', memberCount: 1, assignments: [] } }, 201);
      }
    } catch (error) {
      if ((error as { code?: string }).code !== '23505') throw error;
    }
  }
  return jsonError(requestId, 'Could not allocate a join code. Please retry.', 503, 'CLASS_CODE_EXHAUSTED');
}
