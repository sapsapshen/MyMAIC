import type { SeatRole } from './metrics.ts';

export class SeatLimitError extends Error {
  code: 'SEAT_LIMIT_REACHED' | 'SEAT_ALREADY_ASSIGNED' | 'MEMBER_NOT_FOUND';

  constructor(code: SeatLimitError['code'], message: string) {
    super(message);
    this.name = 'SeatLimitError';
    this.code = code;
  }
}

export function normalizeSeatEmail(email: string) {
  return email.trim().toLowerCase();
}

/**
 * 席位判定。
 *
 * seat_quota 统计的是当前 assigned 成员数；已 revoked 的席位不占位，
 * 否则离职教师会永久吃掉机构的采购额度。
 */
export function evaluateSeatAssignment(args: {
  seatQuota: number;
  assignedCount: number;
  alreadyAssigned: boolean;
}) {
  if (args.alreadyAssigned) {
    throw new SeatLimitError('SEAT_ALREADY_ASSIGNED', 'this email already holds a seat in the organization');
  }
  if (args.assignedCount >= args.seatQuota) {
    throw new SeatLimitError(
      'SEAT_LIMIT_REACHED',
      `organization seat quota exhausted (${args.assignedCount}/${args.seatQuota})`,
    );
  }
  return { remaining: args.seatQuota - args.assignedCount - 1 };
}

export function seatUtilization(assignedCount: number, seatQuota: number) {
  if (seatQuota <= 0) {
    return 0;
  }
  return Number((assignedCount / seatQuota).toFixed(4));
}

export function countByRole(members: Array<{ role: SeatRole; status: string }>) {
  const out: Record<SeatRole, number> = { admin: 0, teacher: 0, student: 0 };
  for (const member of members) {
    if (member.status !== 'assigned') continue;
    out[member.role] += 1;
  }
  return out;
}
