import { randomUUID } from 'node:crypto';
import { firstRow, query, withTransaction } from '@/modules/kernel';
import { appendChainLink, type EvidenceObservationRow, type EvidenceResponseRow } from './evidence.ts';
import { generateRoomCode, normalizeRoomCode } from './room-code.ts';
import type {
  AiDeclaration,
  AssessmentAiPolicy,
  AssessmentGeneratedBy,
  AssessmentItem,
  AssessmentKind,
  AssessmentPlan,
  AssessmentStatus,
} from './schema.ts';

interface AssessmentPlanRow {
  id: string;
  room_code: string;
  title: string;
  subject: string;
  kind: AssessmentKind;
  duration_minutes: number;
  ai_policy: AssessmentAiPolicy;
  status: AssessmentStatus;
  generated_by: AssessmentGeneratedBy;
  warnings: unknown;
  items: unknown;
  created_at: string | Date;
  updated_at: string | Date;
}

interface AssessmentResponseRow {
  participant_ref: string;
  step_index: number;
  revision_no: number;
  content: string;
  started_at: string | Date;
  submitted_at: string | Date;
  ai_declaration: unknown;
  seq: string | number;
  prev_hash: string | null;
  hash: string;
}

interface AssessmentObservationRow {
  participant_ref: string;
  item_id: string;
  verdict: EvidenceObservationRow['verdict'];
  note: string;
}

const PLAN_COLUMNS = `
  id, room_code, title, subject, kind, duration_minutes, ai_policy, status,
  generated_by, warnings, items, created_at, updated_at
`;

function toIso(value: string | Date) {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function parseJson(value: unknown, fallback: unknown) {
  if (value == null) return fallback;
  if (typeof value === 'string') {
    try {
      return JSON.parse(value);
    } catch {
      return fallback;
    }
  }
  return value;
}

function mapPlan(row: AssessmentPlanRow): AssessmentPlan {
  return {
    id: row.id,
    roomCode: row.room_code,
    title: row.title,
    subject: row.subject,
    kind: row.kind,
    durationMinutes: row.duration_minutes,
    aiPolicy: row.ai_policy,
    status: row.status,
    generatedBy: row.generated_by,
    warnings: Array.isArray(parseJson(row.warnings, [])) ? (parseJson(row.warnings, []) as unknown[]).map(String) : [],
    items: Array.isArray(parseJson(row.items, [])) ? (parseJson(row.items, []) as AssessmentItem[]) : [],
    createdAt: new Date(row.created_at).getTime(),
    updatedAt: new Date(row.updated_at).getTime(),
  };
}

function mapResponse(row: AssessmentResponseRow): EvidenceResponseRow {
  const declaration = parseJson(row.ai_declaration, {}) as Partial<AiDeclaration>;
  return {
    participantRef: row.participant_ref,
    stepIndex: row.step_index,
    revisionNo: row.revision_no,
    content: row.content,
    startedAt: toIso(row.started_at),
    submittedAt: toIso(row.submitted_at),
    aiDeclaration: {
      used: Boolean(declaration.used),
      tools: Array.isArray(declaration.tools) ? declaration.tools.map(String) : [],
      notes: typeof declaration.notes === 'string' ? declaration.notes : '',
    },
    seq: Number(row.seq),
    prevHash: row.prev_hash,
    hash: row.hash,
  };
}

function isRoomCodeCollision(error: unknown) {
  return String((error as Error)?.message ?? '').includes('assessment_plans_room_code_key');
}

function isSequenceCollision(error: unknown) {
  return String((error as Error)?.message ?? '').includes('assessment_responses_plan_id_participant_ref_seq_key');
}

/**
 * 房间码唯一索引撞车时换码重试。
 *
 * 6 位、32 字符表的空间足够单人使用量，但机构并发开卷时仍可能撞码；
 * 撞码不是业务错误，静默重试比让教师看到 500 更合理。
 */
export async function createAssessmentPlan(args: {
  ownerUserId: string;
  classroomId: string | null;
  title: string;
  subject: string;
  kind: AssessmentKind;
  durationMinutes: number;
  aiPolicy: AssessmentAiPolicy;
  items: AssessmentItem[];
  generatedBy: AssessmentGeneratedBy;
  warnings: string[];
}): Promise<AssessmentPlan> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const id = `asmp_${randomUUID()}`;
    const roomCode = generateRoomCode();
    try {
      await query(
        `
          INSERT INTO assessment_plans(
            id, owner_user_id, classroom_id, room_code, title, subject, kind,
            duration_minutes, items, ai_policy, status, generated_by, warnings
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, 'draft', $11, $12::jsonb)
        `,
        [
          id,
          args.ownerUserId,
          args.classroomId,
          roomCode,
          args.title,
          args.subject,
          args.kind,
          args.durationMinutes,
          JSON.stringify(args.items),
          args.aiPolicy,
          args.generatedBy,
          JSON.stringify(args.warnings),
        ],
      );

      const plan = await getAssessmentPlan(id, args.ownerUserId);
      if (plan) {
        return plan;
      }
      throw new Error('assessment plan vanished right after insert');
    } catch (error) {
      if (!isRoomCodeCollision(error)) {
        throw error;
      }
    }
  }

  throw new Error('could not allocate a free assessment room code');
}

export async function getAssessmentPlan(planId: string, ownerUserId: string) {
  const result = await query<AssessmentPlanRow>(
    `SELECT ${PLAN_COLUMNS} FROM assessment_plans WHERE id = $1 AND owner_user_id = $2 LIMIT 1`,
    [planId, ownerUserId],
  );
  const row = firstRow(result);
  return row ? mapPlan(row) : null;
}

/** 学生只凭房间码取卷，且只允许已发布/已收卷；草稿不可被猜码访问。 */
export async function getAssessmentPlanByRoomCode(roomCode: string) {
  const result = await query<AssessmentPlanRow>(
    `
      SELECT ${PLAN_COLUMNS}
      FROM assessment_plans
      WHERE room_code = $1 AND status IN ('published', 'closed')
      LIMIT 1
    `,
    [normalizeRoomCode(roomCode)],
  );
  const row = firstRow(result);
  return row ? mapPlan(row) : null;
}

export async function listAssessmentPlans(ownerUserId: string, limit = 20) {
  const result = await query<AssessmentPlanRow>(
    `
      SELECT ${PLAN_COLUMNS}
      FROM assessment_plans
      WHERE owner_user_id = $1
      ORDER BY updated_at DESC
      LIMIT $2
    `,
    [ownerUserId, limit],
  );
  return result.rows.map(mapPlan);
}

export async function setAssessmentPlanStatus(planId: string, ownerUserId: string, status: AssessmentStatus) {
  const result = await query<AssessmentPlanRow>(
    `
      UPDATE assessment_plans
      SET status = $3, updated_at = NOW()
      WHERE id = $1 AND owner_user_id = $2
      RETURNING ${PLAN_COLUMNS}
    `,
    [planId, ownerUserId, status],
  );
  const row = firstRow(result);
  return row ? mapPlan(row) : null;
}

/**
 * 追加一次分步提交。
 *
 * - started_at 只在该步骤第一次落库时写入，后续修订沿用：客户端时钟不可信，
 *   而"限时内完成"正是这份证据的核心主张。
 * - seq 与链尾行同锁；参与者首条记录时锁不到行，可能并发撞 seq，
 *   靠唯一索引捕获后重试。
 */
export async function appendAssessmentResponse(args: {
  planId: string;
  participantRef: string;
  stepIndex: number;
  content: string;
  aiDeclaration: AiDeclaration;
  now?: Date;
}): Promise<{ seq: number; revisionNo: number; hash: string }> {
  const now = (args.now ?? new Date()).toISOString();

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await withTransaction(async (client) => {
        const tail = await client.query<{ seq: string | number; hash: string }>(
          `
            SELECT seq, hash
            FROM assessment_responses
            WHERE plan_id = $1 AND participant_ref = $2
            ORDER BY seq DESC
            LIMIT 1
            FOR UPDATE
          `,
          [args.planId, args.participantRef],
        );
        const head = tail.rows[0] ?? null;
        const seq = head ? Number(head.seq) + 1 : 1;

        const stepStart = await client.query<{ started_at: string | Date }>(
          `
            SELECT started_at
            FROM assessment_responses
            WHERE plan_id = $1 AND participant_ref = $2 AND step_index = $3
            ORDER BY seq ASC
            LIMIT 1
          `,
          [args.planId, args.participantRef, args.stepIndex],
        );
        const startedAt = stepStart.rows[0] ? toIso(stepStart.rows[0].started_at) : now;

        const revisionCount = await client.query<{ count: string | number }>(
          `
            SELECT COUNT(*) AS count
            FROM assessment_responses
            WHERE plan_id = $1 AND participant_ref = $2 AND step_index = $3
          `,
          [args.planId, args.participantRef, args.stepIndex],
        );
        const revisionNo = Number(revisionCount.rows[0]?.count ?? 0) + 1;

        const link = appendChainLink({
          planId: args.planId,
          participantRef: args.participantRef,
          seq,
          stepIndex: args.stepIndex,
          revisionNo,
          content: args.content,
          startedAt,
          submittedAt: now,
          aiDeclaration: args.aiDeclaration,
          prevHash: head ? head.hash : null,
        });

        await client.query(
          `
            INSERT INTO assessment_responses(
              id, plan_id, participant_ref, step_index, revision_no, content,
              started_at, submitted_at, ai_declaration, seq, prev_hash, hash
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12)
          `,
          [
            `asmr_${randomUUID()}`,
            args.planId,
            args.participantRef,
            args.stepIndex,
            revisionNo,
            args.content,
            startedAt,
            now,
            JSON.stringify(args.aiDeclaration),
            seq,
            link.prevHash,
            link.hash,
          ],
        );

        await client.query(`UPDATE assessment_plans SET updated_at = NOW() WHERE id = $1`, [args.planId]);

        return { seq, revisionNo, hash: link.hash };
      });
    } catch (error) {
      if (!isSequenceCollision(error) || attempt === 2) {
        throw error;
      }
    }
  }

  throw new Error('assessment response kept colliding on the evidence sequence');
}

export async function listAssessmentResponses(planId: string): Promise<EvidenceResponseRow[]> {
  const result = await query<AssessmentResponseRow>(
    `
      SELECT participant_ref, step_index, revision_no, content, started_at, submitted_at,
             ai_declaration, seq, prev_hash, hash
      FROM assessment_responses
      WHERE plan_id = $1
      ORDER BY participant_ref ASC, seq ASC
    `,
    [planId],
  );
  return result.rows.map(mapResponse);
}

export async function upsertAssessmentObservation(args: {
  planId: string;
  participantRef: string;
  itemId: string;
  verdict: EvidenceObservationRow['verdict'];
  note: string;
  recordedBy: string;
}): Promise<EvidenceObservationRow | null> {
  const result = await query<AssessmentObservationRow>(
    `
      INSERT INTO assessment_observations(id, plan_id, participant_ref, item_id, verdict, note, recorded_by)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      ON CONFLICT (plan_id, participant_ref, item_id)
      DO UPDATE
      SET verdict = EXCLUDED.verdict,
          note = EXCLUDED.note,
          recorded_by = EXCLUDED.recorded_by,
          updated_at = NOW()
      RETURNING participant_ref, item_id, verdict, note
    `,
    [
      `asmo_${randomUUID()}`,
      args.planId,
      args.participantRef,
      args.itemId,
      args.verdict,
      args.note,
      args.recordedBy,
    ],
  );
  const row = firstRow(result);
  return row
    ? { participantRef: row.participant_ref, itemId: row.item_id, verdict: row.verdict, note: row.note }
    : null;
}

export async function listAssessmentObservations(planId: string): Promise<EvidenceObservationRow[]> {
  const result = await query<AssessmentObservationRow>(
    `
      SELECT participant_ref, item_id, verdict, note
      FROM assessment_observations
      WHERE plan_id = $1
      ORDER BY participant_ref ASC, item_id ASC
    `,
    [planId],
  );
  return result.rows.map((row) => ({
    participantRef: row.participant_ref,
    itemId: row.item_id,
    verdict: row.verdict,
    note: row.note,
  }));
}
