import assert from 'node:assert/strict';
import test from 'node:test';
import { ACCEPTANCE_THRESHOLDS, evaluateAcceptance, type AcceptanceCounters } from './metrics.ts';

function counters(overrides: Partial<AcceptanceCounters> = {}): AcceptanceCounters {
  return {
    teacherSeats: 10,
    assignedSeats: 6,
    seatQuota: 20,
    classroomsCreated: 12,
    activeTeachers: 7,
    assessmentPlansCreated: 4,
    assessmentStepsExpected: 40,
    assessmentStepsSubmitted: 30,
    assessmentParticipants: 18,
    aiDeclaredSteps: 9,
    brokenEvidenceChains: 0,
    practiceAttempts: 25,
    videoExports: null,
    ...overrides,
  };
}

function evaluate(overrides: Partial<AcceptanceCounters> = {}) {
  return evaluateAcceptance({
    counters: counters(overrides),
    periodStart: '2026-10-01T00:00:00.000Z',
    periodEnd: '2026-11-01T00:00:00.000Z',
  });
}

test('验收判据把三个门槛都过掉才算合格', () => {
  const result = evaluate();
  assert.equal(result.verdict.verdict, 'pass');
  assert.ok(result.verdict.reasons.length >= 3);
  assert.equal(result.ratios.teacherActiveRatio, 0.7);
  assert.equal(result.ratios.assessmentCompletion, 0.75);
});

test('活跃度够但完成率不够时挂待定项，不是合格', () => {
  const result = evaluate({ assessmentStepsSubmitted: 12 });
  assert.equal(result.verdict.verdict, 'conditional');
  assert.equal(result.ratios.assessmentCompletion, 0.3);
});

test('周期内没有教学行为判不合格并写清当前值', () => {
  const result = evaluate({
    activeTeachers: 0,
    classroomsCreated: 0,
    assessmentPlansCreated: 0,
    assessmentStepsExpected: 0,
    assessmentStepsSubmitted: 0,
    assessmentParticipants: 0,
    aiDeclaredSteps: 0,
    practiceAttempts: 0,
  });

  assert.equal(result.verdict.verdict, 'fail');
  assert.match(result.verdict.reasons[0], /教师周活跃 0%/);
  // 0 个分母不能算出 NaN，否则报告里会出现 "NaN%"。
  assert.equal(Number.isFinite(result.ratios.assessmentCompletion), true);
  assert.equal(result.ratios.assessmentCompletion, 0);
});

test('阈值随报告一起落库，事后能复算', () => {
  const result = evaluate();
  assert.deepEqual(result.thresholds, ACCEPTANCE_THRESHOLDS);
  assert.equal(result.generatedFrom.periodEnd, '2026-11-01T00:00:00.000Z');
});

test('证据链断裂必须单独出现在结论里', () => {
  const result = evaluate({ brokenEvidenceChains: 2 });
  assert.equal(result.verdict.verdict, 'pass');
  assert.match(result.verdict.reasons.join(' '), /证据链断裂 2 份/);
});

test('未埋点的指标写 not_instrumented，不能冒充 0', () => {
  const notInstrumented = evaluate();
  assert.equal(notInstrumented.coverage.videoExports, 'not_instrumented');

  const counted = evaluate({ videoExports: 14 });
  assert.equal(counted.coverage.videoExports, 'counted');

  const zero = evaluate({ videoExports: 0 });
  assert.equal(zero.coverage.videoExports, 'zero');
});

test('空表也标注成 zero 而不是 counted', () => {
  const result = evaluate({ classroomsCreated: 0, assessmentPlansCreated: 0, practiceAttempts: 0 });
  assert.equal(result.coverage.classrooms, 'zero');
  assert.equal(result.coverage.assessments, 'zero');
  assert.equal(result.coverage.practice, 'zero');
  assert.equal(result.coverage.seats, 'counted');
});
