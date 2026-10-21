import type { ClassroomPayload } from '@/lib/types';
import { firstRow, query } from '@/modules/kernel';

interface ClassroomRow {
  payload: ClassroomPayload;
}

export async function saveServerClassroom(classroom: ClassroomPayload, ownerUserId: string) {
  await query(
    `
      INSERT INTO classrooms(id, owner_user_id, title, subject, payload, updated_at)
      VALUES ($1, $2, $3, $4, $5::jsonb, NOW())
      ON CONFLICT (id) DO UPDATE
      SET
        owner_user_id = EXCLUDED.owner_user_id,
        title = EXCLUDED.title,
        subject = EXCLUDED.subject,
        payload = EXCLUDED.payload,
        updated_at = NOW()
    `,
    [classroom.id, ownerUserId, classroom.title, classroom.subject, JSON.stringify(classroom)],
  );
}

export async function getServerClassroom(classroomId: string, ownerUserId: string) {
  const result = await query<ClassroomRow>(
    `
      SELECT payload
      FROM classrooms
      WHERE id = $1 AND owner_user_id = $2
      LIMIT 1
    `,
    [classroomId, ownerUserId],
  );

  const row = firstRow(result);
  return row?.payload ?? null;
}

export interface ClassroomListEntry {
  id: string;
  title: string;
  subject: string;
  updatedAt: number;
}

export async function listServerClassrooms(ownerUserId: string, limit = 20): Promise<ClassroomListEntry[]> {
  const result = await query<{ id: string; title: string; subject: string; updated_at: string | Date }>(
    `
      SELECT id, title, subject, updated_at
      FROM classrooms
      WHERE owner_user_id = $1
      ORDER BY updated_at DESC
      LIMIT $2
    `,
    [ownerUserId, limit],
  );

  return result.rows.map((row) => ({
    id: row.id,
    title: row.title,
    subject: row.subject,
    updatedAt: new Date(row.updated_at).getTime(),
  }));
}
