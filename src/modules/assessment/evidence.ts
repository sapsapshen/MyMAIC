import { createHash } from 'node:crypto';
import type { AssessmentItem, AssessmentPlan } from './schema.ts';

export interface EvidenceResponseRow {
  participantRef: string;
  stepIndex: number;
  revisionNo: number;
  content: string;
  startedAt: string;
  submittedAt: string;
  aiDeclaration: { used: boolean; tools: string[]; notes: string };
  seq: number;
  prevHash: string | null;
  hash: string;
}

export interface EvidenceObservationRow {
  participantRef: string;
  itemId: string;
  verdict: 'independent' | 'assisted' | 'unable' | 'absent';
  note: string;
}

export interface ParticipantEvidence {
  participantRef: string;
  stepsExpected: number;
  stepsSubmitted: number;
  completionRate: number;
  revisions: number;
  activeMinutes: number;
  minutesCap: number;
  aiUsed: boolean;
  aiTools: string[];
  aiNotes: string[];
  verdicts: Array<{ itemId: string; verdict: string; note: string }>;
  lastActiveAt: number;
  chainOk: boolean;
}

export interface AssessmentEvidenceReport {
  planId: string;
  title: string;
  kind: AssessmentPlan['kind'];
  status: AssessmentPlan['status'];
  generatedBy: AssessmentPlan['generatedBy'];
  generatedAt: number;
  participants: ParticipantEvidence[];
  aggregate: {
    participantCount: number;
    stepCount: number;
    submissionCount: number;
    revisionCount: number;
    completionRate: number;
    declarationRate: number;
    medianActiveMinutes: number;
    chainIntegrity: 'ok' | 'broken';
    brokenParticipants: string[];
  };
}

/** 单步计时上限 = 限时 × 2，超出视为离开课堂，不计入有效时长。 */
const STEP_ACTIVE_MINUTES_CAP_MULTIPLIER = 2;

function canonicalize(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value ?? null) ?? 'null';
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalize).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${canonicalize(record[key])}`).join(',')}}`;
}

export function computeEvidenceHash(
  prevHash: string | null,
  row: {
    planId: string;
    participantRef: string;
    seq: number;
    stepIndex: number;
    revisionNo: number;
    content: string;
    startedAt: string;
    submittedAt: string;
    aiDeclaration: EvidenceResponseRow['aiDeclaration'];
  },
) {
  const payload = canonicalize({
    planId: row.planId,
    participantRef: row.participantRef,
    seq: row.seq,
    stepIndex: row.stepIndex,
    revisionNo: row.revisionNo,
    content: row.content,
    startedAt: row.startedAt,
    submittedAt: row.submittedAt,
    aiDeclaration: row.aiDeclaration,
  });
  return createHash('sha256').update(`${prevHash ?? ''}|${row.seq}|${payload}`).digest('hex');
}

/** 在链尾追加一环：写入侧只关心 hash / prev_hash，其余字段原样落库。 */
export function appendChainLink(args: {
  planId: string;
  participantRef: string;
  seq: number;
  stepIndex: number;
  revisionNo: number;
  content: string;
  startedAt: string;
  submittedAt: string;
  aiDeclaration: EvidenceResponseRow['aiDeclaration'];
  prevHash: string | null;
}) {
  const hash = computeEvidenceHash(args.prevHash, args);
  return { prevHash: args.prevHash, hash };
}

export function verifyParticipantChain(rows: EvidenceResponseRow[], planId: string) {
  const ordered = [...rows].sort((a, b) => a.seq - b.seq);
  let expectedPrev: string | null = null;

  for (const row of ordered) {
    const recomputed = computeEvidenceHash(expectedPrev, { ...row, planId });
    if (row.prevHash !== expectedPrev || row.hash !== recomputed) {
      return { ok: false as const, brokenSeq: row.seq };
    }
    expectedPrev = row.hash;
  }

  return { ok: true as const, brokenSeq: null };
}

function median(values: number[]) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function timeLimitFor(items: AssessmentItem[], stepIndex: number) {
  return items.find((item) => item.index === stepIndex)?.timeLimitMinutes ?? 10;
}

function stepMinutes(row: EvidenceResponseRow, items: AssessmentItem[]) {
  const started = Date.parse(row.startedAt);
  const submitted = Date.parse(row.submittedAt);
  if (!Number.isFinite(started) || !Number.isFinite(submitted) || submitted < started) {
    return { minutes: 0, cap: 0 };
  }
  const cap = timeLimitFor(items, row.stepIndex) * STEP_ACTIVE_MINUTES_CAP_MULTIPLIER;
  return { minutes: Math.min((submitted - started) / 60_000, cap), cap };
}

/** 每个 (participant, step) 取 seq 最大的一稿。 */
export function selectLatestResponses(rows: EvidenceResponseRow[]) {
  const latest = new Map<string, EvidenceResponseRow>();
  for (const row of rows) {
    const key = `${row.participantRef}::${row.stepIndex}`;
    const existing = latest.get(key);
    if (!existing || existing.seq < row.seq) {
      latest.set(key, row);
    }
  }
  return [...latest.values()];
}

/**
 * 纯函数报告：同一批行永远推出同一结论，验收争议时可以逐行回放。
 *
 * 输入是**全量**追加流水（含被修订掉的旧稿），因为哈希链与修订次数
 * 本身就是交给机构的证据。
 */
export function buildEvidenceReport(args: {
  plan: AssessmentPlan;
  responses: EvidenceResponseRow[];
  observations: EvidenceObservationRow[];
  generatedAt?: number;
}): AssessmentEvidenceReport {
  const { plan } = args;
  const byParticipant = new Map<string, EvidenceResponseRow[]>();
  for (const row of args.responses) {
    const bucket = byParticipant.get(row.participantRef) ?? [];
    bucket.push(row);
    byParticipant.set(row.participantRef, bucket);
  }

  const participants = [...byParticipant.keys()].sort();
  const participantEvidence: ParticipantEvidence[] = [];
  const brokenParticipants: string[] = [];

  for (const participantRef of participants) {
    const rows = byParticipant.get(participantRef) ?? [];
    const latest = selectLatestResponses(rows);

    const chain = verifyParticipantChain(rows, plan.id);
    if (!chain.ok) brokenParticipants.push(participantRef);

    const minutes = latest.map((row) => stepMinutes(row, plan.items));
    const tools = new Set<string>();
    const notes: string[] = [];
    let aiUsed = false;

    for (const row of latest) {
      if (row.aiDeclaration?.used) {
        aiUsed = true;
        for (const tool of row.aiDeclaration.tools ?? []) tools.add(tool);
        if (row.aiDeclaration.notes) notes.push(row.aiDeclaration.notes);
      }
    }

    participantEvidence.push({
      participantRef,
      stepsExpected: plan.items.length,
      stepsSubmitted: latest.length,
      completionRate: plan.items.length === 0 ? 0 : latest.length / plan.items.length,
      revisions: Math.max(0, rows.length - latest.length),
      activeMinutes: Number(minutes.reduce((sum, value) => sum + value.minutes, 0).toFixed(2)),
      minutesCap: minutes.reduce((sum, value) => sum + value.cap, 0),
      aiUsed,
      aiTools: [...tools],
      aiNotes: notes,
      verdicts: args.observations
        .filter((row) => row.participantRef === participantRef)
        .map((row) => ({ itemId: row.itemId, verdict: row.verdict, note: row.note })),
      lastActiveAt: Math.max(0, ...rows.map((row) => Date.parse(row.submittedAt))),
      chainOk: chain.ok,
    });
  }

  const submissionCount = participantEvidence.reduce((sum, value) => sum + value.stepsSubmitted, 0);
  const revisionCount = participantEvidence.reduce((sum, value) => sum + value.revisions, 0);
  const expected = participants.length * plan.items.length;
  const declared = participantEvidence.filter((value) => value.aiUsed).length;

  return {
    planId: plan.id,
    title: plan.title,
    kind: plan.kind,
    status: plan.status,
    generatedBy: plan.generatedBy,
    generatedAt: args.generatedAt ?? Date.now(),
    participants: participantEvidence,
    aggregate: {
      participantCount: participants.length,
      stepCount: plan.items.length,
      submissionCount,
      revisionCount,
      completionRate: expected === 0 ? 0 : submissionCount / expected,
      declarationRate: participants.length === 0 ? 0 : declared / participants.length,
      medianActiveMinutes: Number(median(participantEvidence.map((value) => value.activeMinutes)).toFixed(2)),
      chainIntegrity: brokenParticipants.length === 0 ? 'ok' : 'broken',
      brokenParticipants,
    },
  };
}
