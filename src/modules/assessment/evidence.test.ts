import assert from 'node:assert/strict';
import test from 'node:test';
import {
  appendChainLink,
  buildEvidenceReport,
  computeEvidenceHash,
  selectLatestResponses,
  verifyParticipantChain,
  type EvidenceResponseRow,
} from './evidence.ts';
import type { AssessmentPlan } from './schema.ts';

const PLAN_ID = 'asmp_test';

function plan(overrides: Partial<AssessmentPlan> = {}): AssessmentPlan {
  return {
    id: PLAN_ID,
    roomCode: 'ABCDEF',
    title: '极限 · AI 抗性测评',
    subject: '高等数学',
    kind: 'in_class_process',
    durationMinutes: 30,
    aiPolicy: 'forbidden',
    status: 'published',
    generatedBy: 'template',
    warnings: [],
    items: [
      { id: 'i1', index: 0, prompt: 'p1', expectedArtifact: 'a', timeLimitMinutes: 10, aiPolicy: 'forbidden', rubric: [], followups: [] },
      { id: 'i2', index: 1, prompt: 'p2', expectedArtifact: 'a', timeLimitMinutes: 10, aiPolicy: 'forbidden', rubric: [], followups: [] },
      { id: 'i3', index: 2, prompt: 'p3', expectedArtifact: 'a', timeLimitMinutes: 10, aiPolicy: 'forbidden', rubric: [], followups: [] },
    ],
    createdAt: 0,
    updatedAt: 0,
    ...overrides,
  };
}

function rawRow(args: {
  participantRef: string;
  stepIndex: number;
  seq: number;
  revisionNo?: number;
  content?: string;
  startedAt: string;
  submittedAt: string;
  used?: boolean;
}): Omit<EvidenceResponseRow, 'prevHash' | 'hash'> {
  return {
    participantRef: args.participantRef,
    stepIndex: args.stepIndex,
    revisionNo: args.revisionNo ?? 1,
    content: args.content ?? '答案',
    startedAt: args.startedAt,
    submittedAt: args.submittedAt,
    aiDeclaration: {
      used: Boolean(args.used),
      tools: args.used ? ['通用对话模型'] : [],
      notes: args.used ? '用它检查了符号' : '',
    },
    seq: args.seq,
  };
}

function chained(rows: ReturnType<typeof rawRow>[]): EvidenceResponseRow[] {
  const out: EvidenceResponseRow[] = [];
  let prevHash: string | null = null;

  for (const row of rows) {
    const link = appendChainLink({ ...row, planId: PLAN_ID, prevHash });
    prevHash = link.hash;
    out.push({ ...row, ...link });
  }

  return out;
}

test('evidence chain verifies and detects tampering', () => {
  const rows = chained([
    rawRow({ participantRef: 'S1', stepIndex: 0, seq: 1, startedAt: '2026-11-15T01:00:00.000Z', submittedAt: '2026-11-15T01:04:00.000Z' }),
    rawRow({ participantRef: 'S1', stepIndex: 1, seq: 2, startedAt: '2026-11-15T01:05:00.000Z', submittedAt: '2026-11-15T01:12:00.000Z' }),
  ]);

  assert.equal(verifyParticipantChain(rows, PLAN_ID).ok, true);

  const tampered = rows.map((row, index) => (index === 0 ? { ...row, content: '事后改写过' } : row));
  const broken = verifyParticipantChain(tampered, PLAN_ID);
  assert.equal(broken.ok, false);
  assert.equal(broken.brokenSeq, 1);
});

test('hash binds declaration, time and revision number', () => {
  const base = rawRow({
    participantRef: 'S1',
    stepIndex: 0,
    seq: 1,
    startedAt: '2026-11-15T01:00:00.000Z',
    submittedAt: '2026-11-15T01:04:00.000Z',
  });
  const hash = (row: typeof base) => computeEvidenceHash(null, { ...row, planId: PLAN_ID });

  assert.notEqual(hash(base), hash({ ...base, content: `${base.content}！` }));
  assert.notEqual(hash(base), hash({ ...base, submittedAt: '2026-11-15T01:04:01.000Z' }));
  assert.notEqual(hash(base), hash({ ...base, revisionNo: 2 }));
  assert.notEqual(hash(base), hash({ ...base, aiDeclaration: { ...base.aiDeclaration, used: true } }));
  // 换个 planId 也必须换 hash：否则两份卷子可以互相顶包。
  assert.notEqual(
    computeEvidenceHash(null, { ...base, planId: 'asmp_other' }),
    hash(base),
  );
});

test('report keeps only the newest revision per step and counts the rest', () => {
  const rows = chained([
    rawRow({ participantRef: 'S1', stepIndex: 0, seq: 1, revisionNo: 1, content: '初稿', startedAt: '2026-11-15T01:00:00.000Z', submittedAt: '2026-11-15T01:02:00.000Z' }),
    rawRow({ participantRef: 'S1', stepIndex: 0, seq: 2, revisionNo: 2, content: '二稿', startedAt: '2026-11-15T01:00:00.000Z', submittedAt: '2026-11-15T01:06:00.000Z' }),
    rawRow({ participantRef: 'S1', stepIndex: 1, seq: 3, startedAt: '2026-11-15T01:07:00.000Z', submittedAt: '2026-11-15T01:09:00.000Z' }),
  ]);

  const latest = selectLatestResponses(rows);
  assert.deepEqual(
    latest
      .map((row) => ({ stepIndex: row.stepIndex, revisionNo: row.revisionNo, content: row.content }))
      .sort((a, b) => a.stepIndex - b.stepIndex),
    [
      { stepIndex: 0, revisionNo: 2, content: '二稿' },
      { stepIndex: 1, revisionNo: 1, content: '答案' },
    ],
  );

  const report = buildEvidenceReport({ plan: plan(), responses: rows, observations: [], generatedAt: 1 });
  const participant = report.participants[0];
  assert.equal(report.aggregate.participantCount, 1);
  assert.equal(participant.stepsSubmitted, 2);
  assert.equal(participant.revisions, 1);
  assert.equal(participant.chainOk, true);
  assert.equal(report.aggregate.completionRate, 2 / 3);
});

test('active minutes stop at twice the step time limit', () => {
  const rows = chained([
    // 限时 10 分钟，实际耗了 60 分钟：只应记到 20 分钟上限。
    rawRow({
      participantRef: 'S1',
      stepIndex: 0,
      seq: 1,
      startedAt: '2026-11-15T01:00:00.000Z',
      submittedAt: '2026-11-15T02:00:00.000Z',
    }),
  ]);

  const report = buildEvidenceReport({ plan: plan(), responses: rows, observations: [], generatedAt: 1 });
  assert.equal(report.participants[0].activeMinutes, 20);
  assert.equal(report.participants[0].minutesCap, 20);
});

test('declaration rate reads the latest revision only', () => {
  const rows = chained([
    rawRow({ participantRef: 'S1', stepIndex: 0, seq: 1, revisionNo: 1, used: false, startedAt: '2026-11-15T01:00:00.000Z', submittedAt: '2026-11-15T01:01:00.000Z' }),
    rawRow({ participantRef: 'S1', stepIndex: 0, seq: 2, revisionNo: 2, used: true, startedAt: '2026-11-15T01:00:00.000Z', submittedAt: '2026-11-15T01:05:00.000Z' }),
    rawRow({ participantRef: 'S2', stepIndex: 0, seq: 1, used: false, startedAt: '2026-11-15T01:00:00.000Z', submittedAt: '2026-11-15T01:01:00.000Z' }),
  ]);

  const report = buildEvidenceReport({ plan: plan(), responses: rows, observations: [], generatedAt: 1 });
  assert.equal(report.aggregate.declarationRate, 0.5);
  const s1 = report.participants.find((value) => value.participantRef === 'S1');
  assert.deepEqual(s1?.aiTools, ['通用对话模型']);
  assert.equal(s1?.revisions, 1);
});

test('oral observations attach to the participant without touching the chain', () => {
  const rows = chained([
    rawRow({ participantRef: 'S1', stepIndex: 0, seq: 1, startedAt: '2026-11-15T01:00:00.000Z', submittedAt: '2026-11-15T01:04:00.000Z' }),
  ]);

  const report = buildEvidenceReport({
    plan: plan(),
    responses: rows,
    observations: [
      { participantRef: 'S1', itemId: 'i1', verdict: 'independent', note: '现场复现推导无误' },
      { participantRef: 'S2', itemId: 'i1', verdict: 'absent', note: '请假' },
    ],
    generatedAt: 1,
  });

  assert.equal(report.participants.length, 1);
  assert.equal(report.participants[0].verdicts[0].verdict, 'independent');
});

test('broken chain surfaces in the aggregate instead of silently passing', () => {
  const rows = chained([
    rawRow({ participantRef: 'S1', stepIndex: 0, seq: 1, startedAt: '2026-11-15T01:00:00.000Z', submittedAt: '2026-11-15T01:02:00.000Z' }),
    rawRow({ participantRef: 'S1', stepIndex: 1, seq: 2, startedAt: '2026-11-15T01:03:00.000Z', submittedAt: '2026-11-15T01:05:00.000Z' }),
  ]);
  rows[1] = { ...rows[1], prevHash: 'c0ffee' };

  const report = buildEvidenceReport({ plan: plan(), responses: rows, observations: [], generatedAt: 1 });
  assert.equal(report.aggregate.chainIntegrity, 'broken');
  assert.deepEqual(report.aggregate.brokenParticipants, ['S1']);
});
