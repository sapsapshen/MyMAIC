import { randomUUID } from 'node:crypto';
import { firstRow, query, withTransaction } from '@/modules/kernel';
import type { PaymentProviderId } from '@/lib/account';

/**
 * 预付额度（credits）。
 *
 * 为什么要有它：订阅（¥99/¥199/¥49 月付）是唯一入口时，一学期只备十几节课的老师
 * 不肯为 12 个月付费，转化直接卡死在定价页。额度包把「一次决定」拆成
 * 「一次 ¥19.9」，决策成本≈0。
 *
 * 三条设计约束，改代码时不要拆：
 *   1. order_id 唯一 —— 支付回调会重放，重放不能重复发券；
 *   2. 扣减走 FOR UPDATE SKIP LOCKED —— 并发请求不能把同一份额度花两次；
 *   3. 余额不进 session 令牌 —— 令牌 30 天有效，额度却要实时准确，
 *      所以每次判定都查库，不做令牌缓存。
 */

export type CreditKind = 'classroom';

export interface CreditPackSummary {
  id: string;
  code: string;
  name: string;
  description: string;
  currency: string;
  amountMinor: number;
  credits: number;
  validDays: number;
  kind: CreditKind;
  /** DB 里的商品也可能下架；fallback 与查询都按 active 过滤。 */
  active?: boolean;
}

export const CREDIT_PACK_FALLBACKS: CreditPackSummary[] = [
  {
    id: 'pack_single_lesson',
    code: 'single-lesson',
    name: '单节课',
    description: '生成 1 节完整课堂（含讲义与练习单），30 天内有效',
    currency: 'CNY',
    amountMinor: 1990,
    credits: 1,
    validDays: 30,
    kind: 'classroom',
    active: true,
  },
  {
    id: 'pack_five_lessons',
    code: 'five-lessons',
    name: '5 节课（已下架）',
    description: '该套餐已下架，请改选 ¥79 / 12 节课包。',
    currency: 'CNY',
    amountMinor: 7900,
    credits: 5,
    validDays: 30,
    kind: 'classroom',
    active: false,
  },
  {
    id: 'pack_twelve_lessons',
    code: 'twelve-lessons',
    name: '12 节课',
    description: '生成 12 节完整课堂，单节约 ¥6.58，60 天内有效',
    currency: 'CNY',
    amountMinor: 7900,
    credits: 12,
    validDays: 60,
    kind: 'classroom',
    active: true,
  },
  {
    id: 'pack_twenty_lessons',
    code: 'twenty-lessons',
    name: '20 节课',
    description: '生成 20 节完整课堂，单节约 ¥9.95，90 天内有效',
    currency: 'CNY',
    amountMinor: 19900,
    credits: 20,
    validDays: 90,
    kind: 'classroom',
    active: true,
  },
];

interface CreditPackRow {
  id: string;
  code: string;
  name: string;
  description: string;
  currency: string;
  amount_minor: number;
  credits: number;
  valid_days: number;
  kind: string;
  active: boolean;
}

const PACK_COLUMNS = 'id, code, name, description, currency, amount_minor, credits, valid_days, kind, active';

function mapPack(row: CreditPackRow): CreditPackSummary {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    currency: row.currency,
    amountMinor: row.amount_minor,
    credits: row.credits,
    validDays: row.valid_days,
    kind: 'classroom',
    active: row.active,
  };
}

export async function listCreditPacks(): Promise<CreditPackSummary[]> {
  try {
    const result = await query<CreditPackRow>(
      `
        SELECT ${PACK_COLUMNS}
        FROM credit_packs
        WHERE active = TRUE
        ORDER BY sort_order ASC, amount_minor ASC
      `,
    );
    if (result.rows.length > 0) {
      return result.rows.map(mapPack);
    }
  } catch (error) {
    if (process.env.NODE_ENV === 'production') {
      throw error;
    }
  }

  return CREDIT_PACK_FALLBACKS.filter((pack) => pack.active !== false);
}

export async function getCreditPackById(packId: string): Promise<CreditPackSummary | null> {
  try {
    const result = await query<CreditPackRow>(
      `
        SELECT ${PACK_COLUMNS}
        FROM credit_packs
        WHERE id = $1 AND active = TRUE
        LIMIT 1
      `,
      [packId],
    );
    const row = firstRow(result);
    if (row) {
      return mapPack(row);
    }
  } catch (error) {
    if (process.env.NODE_ENV === 'production') {
      throw error;
    }
  }

  return CREDIT_PACK_FALLBACKS.find((pack) => pack.id === packId && pack.active !== false) ?? null;
}

export async function getCreditBalance(userId: string, kind: CreditKind = 'classroom'): Promise<number> {
  const result = await query<{ balance: string | number | null }>(
    `
      SELECT COALESCE(SUM(remaining), 0) AS balance
      FROM credit_grants
      WHERE user_id = $1 AND kind = $2 AND remaining > 0 AND expires_at > NOW()
    `,
    [userId, kind],
  );
  const row = firstRow(result);
  const value = Number(row?.balance ?? 0);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * 订单支付成功后发放额度。幂等：同一订单只会发一次（order_id 唯一 + 订单状态前置判断）。
 * 返回 false 表示订单已处理过（回调重放），调用方按 already-paid 处理即可。
 */
export async function grantCreditsForOrder(args: {
  userId: string;
  orderId: string;
  packId: string;
  provider: PaymentProviderId;
}): Promise<boolean> {
  const pack = await getCreditPackById(args.packId);
  if (!pack) {
    throw new Error(`Unknown credit pack ${args.packId}`);
  }

  return withTransaction(async (client) => {
    const updated = await client.query(
      `
        UPDATE payment_orders
        SET status = 'paid',
            paid_at = NOW(),
            credit_units = $3,
            updated_at = NOW()
        WHERE id = $1 AND user_id = $2 AND status <> 'paid'
      `,
      [args.orderId, args.userId, pack.credits],
    );

    if ((updated.rowCount ?? 0) === 0) {
      return false;
    }

    await client.query(
      `
        INSERT INTO credit_grants(id, user_id, order_id, pack_id, kind, granted, remaining, expires_at)
        VALUES ($1, $2, $3, $4, $5, $6, $6, NOW() + make_interval(days => $7))
        ON CONFLICT (order_id) DO NOTHING
      `,
      [`crg_${randomUUID()}`, args.userId, args.orderId, pack.id, pack.kind, pack.credits, pack.validDays],
    );

    return true;
  });
}

/**
 * 扣 1 份额度。按到期时间先到先扣，并发下用 SKIP LOCKED 防止同一份额度被花两次。
 */
export async function consumeCredit(args: {
  userId: string;
  kind?: CreditKind;
  reason: string;
  reference?: string | null;
}): Promise<string | null> {
  const kind = args.kind ?? 'classroom';

  return withTransaction(async (client) => {
    const picked = await client.query<{ id: string }>(
      `
        SELECT id
        FROM credit_grants
        WHERE user_id = $1
          AND kind = $2
          AND remaining > 0
          AND expires_at > NOW()
        ORDER BY expires_at ASC, created_at ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      `,
      [args.userId, kind],
    );

    const grantId = picked.rows[0]?.id;
    if (!grantId) {
      return null;
    }

    await client.query('UPDATE credit_grants SET remaining = remaining - 1 WHERE id = $1', [grantId]);
    await client.query(
      `
        INSERT INTO credit_consumptions(id, user_id, grant_id, amount, reason, reference)
        VALUES ($1, $2, $3, 1, $4, $5)
      `,
      [`crc_${randomUUID()}`, args.userId, grantId, args.reason, args.reference ?? null],
    );

    return grantId;
  });
}

/**
 * 回补一份已预占但未交付的额度。
 *
 * 只回补到原来那一笔 grant 上（按 grantId），不新建 —— 否则每失败一次就多出一条
 * 30 天有效期的额度，等于把失败变成白送。
 */
export async function refundCredit(grantId: string, reference?: string | null): Promise<boolean> {
  return withTransaction(async (client) => {
    const result = await client.query<{ user_id: string }>(
      `
        UPDATE credit_grants
        SET remaining = LEAST(remaining + 1, granted)
        WHERE id = $1
        RETURNING user_id
      `,
      [grantId],
    );

    if ((result.rowCount ?? 0) === 0) {
      return false;
    }

    // 回补必须记流水（amount = -1）。只加 remaining 不记账，会让流水合计大于
    // 实际交付量，流水表就失去审计意义。
    await client.query(
      `
        INSERT INTO credit_consumptions(id, user_id, grant_id, amount, reason, reference)
        VALUES ($1, $2, $3, -1, 'classroom-generation:refund', $4)
      `,
      [`crc_${randomUUID()}`, result.rows[0].user_id, grantId, reference ?? null],
    );

    return true;
  });
}

export interface CreditGrantSummary {
  id: string;
  packId: string | null;
  granted: number;
  remaining: number;
  expiresAt: string;
  createdAt: string;
}

export async function listCreditGrants(userId: string, kind: CreditKind = 'classroom'): Promise<CreditGrantSummary[]> {
  const result = await query<{
    id: string;
    pack_id: string | null;
    granted: number;
    remaining: number;
    expires_at: string;
    created_at: string;
  }>(
    `
      SELECT id, pack_id, granted, remaining, expires_at, created_at
      FROM credit_grants
      WHERE user_id = $1 AND kind = $2 AND remaining > 0 AND expires_at > NOW()
      ORDER BY expires_at ASC
    `,
    [userId, kind],
  );

  return result.rows.map((row) => ({
    id: row.id,
    packId: row.pack_id,
    granted: row.granted,
    remaining: row.remaining,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
  }));
}
