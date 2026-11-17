/**
 * 自进化可见性：纯函数单测。
 *
 * 覆盖两件事：
 *   1. `canViewInternalDiagnostics` 的口径 —— 教师权限（teacher 角色 +
 *      teacher 工作区授权）或 admin；学生账号一律 false
 *   2. 无权限账号的日志视图剔除系统级（`learnerId='*'`）与 `source='evolution'`
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { filterCompanionEventsForViewer } from './visibility.ts';
import { canViewInternalDiagnostics, isAdminSubject } from '../account.ts';
import type { CompanionEvent } from './types.ts';

function event(overrides: Partial<CompanionEvent>): CompanionEvent {
  return {
    id: overrides.id ?? 'evt_1',
    learnerId: overrides.learnerId ?? 'usr_learner',
    seq: overrides.seq ?? 1,
    at: overrides.at ?? 1_700_000_000_000,
    kind: overrides.kind ?? 'state.derived',
    phase: overrides.phase ?? null,
    source: overrides.source ?? 'signal',
    payload: overrides.payload ?? {},
    prevHash: overrides.prevHash ?? null,
    hash: overrides.hash ?? 'hash',
    runId: overrides.runId ?? null,
  };
}

test('isAdminSubject: only the admin role counts', () => {
  assert.equal(isAdminSubject({ roles: ['admin'] }), true);
  assert.equal(isAdminSubject({ roles: ['teacher', 'admin'] }), true);
  assert.equal(isAdminSubject({ roles: ['teacher', 'student'] }), false);
  assert.equal(isAdminSubject({ roles: [] }), false);
  assert.equal(isAdminSubject({ roles: null }), false);
  assert.equal(isAdminSubject({}), false);
  assert.equal(isAdminSubject(null), false);
  assert.equal(isAdminSubject(undefined), false);
});

test('canViewInternalDiagnostics: teacher workspace access opens the panel', () => {
  assert.equal(
    canViewInternalDiagnostics({ roles: ['teacher', 'student'], entitlements: ['teacher'] }),
    true,
  );
  assert.equal(canViewInternalDiagnostics({ roles: ['teacher'], entitlements: ['teacher'] }), true);
});

test('canViewInternalDiagnostics: the teacher role alone is NOT enough', () => {
  // 注册时所有人都会拿到 teacher + student 两个角色，只看角色等于对所有人可见。
  assert.equal(
    canViewInternalDiagnostics({ roles: ['teacher', 'student'], entitlements: [] }),
    false,
  );
  assert.equal(
    canViewInternalDiagnostics({ roles: ['teacher', 'student'], entitlements: ['student'] }),
    false,
  );
});

test('canViewInternalDiagnostics: admins keep an override without a teacher plan', () => {
  assert.equal(canViewInternalDiagnostics({ roles: ['admin'], entitlements: [] }), true);
});

test('canViewInternalDiagnostics: anonymous / empty subjects are closed', () => {
  assert.equal(canViewInternalDiagnostics(null), false);
  assert.equal(canViewInternalDiagnostics(undefined), false);
  assert.equal(canViewInternalDiagnostics({}), false);
});

test('admins keep every event, including system and evolution ones', () => {
  const events = [
    event({ id: 'a', source: 'signal' }),
    event({ id: 'b', learnerId: '*', source: 'evolution', phase: 'accept', kind: 'evolution.accepted' }),
  ];
  assert.deepEqual(
    filterCompanionEventsForViewer(events, true).map((e) => e.id),
    ['a', 'b'],
  );
});

test('non-admins keep their own learning events', () => {
  const events = [
    event({ id: 'presence', source: 'presence', kind: 'presence.dwell' }),
    event({ id: 'state', source: 'signal', kind: 'state.derived' }),
    event({ id: 'nudge', source: 'nudge', kind: 'nudge.planned' }),
  ];
  assert.deepEqual(
    filterCompanionEventsForViewer(events, false).map((e) => e.id),
    ['presence', 'state', 'nudge'],
  );
});

test('non-admins lose system-ledger and evolution events', () => {
  const events = [
    event({ id: 'mine', source: 'signal' }),
    event({ id: 'system', learnerId: '*', source: 'runtime', kind: 'heartbeat.tick' }),
    // 进化事件被误写进个人账本时也必须挡住
    event({ id: 'guidance', source: 'evolution', kind: 'evolution.guidance-loaded', phase: 'inject' }),
  ];
  assert.deepEqual(
    filterCompanionEventsForViewer(events, false).map((e) => e.id),
    ['mine'],
  );
});

test('filtering never mutates the input array', () => {
  const events = [event({ id: 'a' }), event({ id: 'b', learnerId: '*' })];
  filterCompanionEventsForViewer(events, false);
  assert.equal(events.length, 2);
});
