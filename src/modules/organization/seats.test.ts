import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SeatLimitError,
  countByRole,
  evaluateSeatAssignment,
  normalizeSeatEmail,
  seatUtilization,
} from './seats.ts';

test('席位邮箱统一成小写，避免同一人占两个位', () => {
  assert.equal(normalizeSeatEmail('  Teacher@Example.COM '), 'teacher@example.com');
});

test('额度用满时拒绝分配并说清当前占用', () => {
  assert.throws(
    () => evaluateSeatAssignment({ seatQuota: 3, assignedCount: 3, alreadyAssigned: false }),
    (error: unknown) => {
      assert.ok(error instanceof SeatLimitError);
      assert.equal(error.code, 'SEAT_LIMIT_REACHED');
      assert.match(error.message, /3\/3/);
      return true;
    },
  );
});

test('同一邮箱已有席位时不重复占位', () => {
  assert.throws(
    () => evaluateSeatAssignment({ seatQuota: 10, assignedCount: 2, alreadyAssigned: true }),
    (error: unknown) => error instanceof SeatLimitError && error.code === 'SEAT_ALREADY_ASSIGNED',
  );
});

test('分配成功后返回剩余额度', () => {
  assert.deepEqual(evaluateSeatAssignment({ seatQuota: 10, assignedCount: 4, alreadyAssigned: false }), {
    remaining: 5,
  });
});

test('席位利用率为 0 额度时返回 0 而不是除零', () => {
  assert.equal(seatUtilization(3, 0), 0);
  assert.equal(seatUtilization(5, 20), 0.25);
});

test('角色统计只算在任席位', () => {
  const roles = countByRole([
    { role: 'teacher', status: 'assigned' },
    { role: 'teacher', status: 'assigned' },
    { role: 'student', status: 'assigned' },
    { role: 'admin', status: 'revoked' },
  ]);

  assert.deepEqual(roles, { admin: 0, teacher: 2, student: 1 });
});
