import { buildEvidenceReport, selectLatestResponses } from './evidence.ts';
import { generateAssessmentPlan, type AssessmentGeneratorDeps } from './generate.ts';
import * as repo from './repo.ts';
import type {
  AiDeclaration,
  AssessmentAiPolicy,
  AssessmentKind,
  AssessmentObservationVerdict,
  AssessmentPlan,
} from './schema.ts';

export interface CreateAssessmentInput {
  ownerUserId: string;
  kind: AssessmentKind;
  topic: string;
  outline?: string;
  subject?: string;
  durationMinutes?: number;
  aiPolicy?: AssessmentAiPolicy;
  language?: 'zh-CN' | 'en-US' | 'es-ES';
  classroomId?: string | null;
}

export interface StudentRoomView {
  roomCode: string;
  title: string;
  subject: string;
  kind: AssessmentKind;
  status: AssessmentPlan['status'];
  durationMinutes: number;
  aiPolicy: AssessmentAiPolicy;
  generatedBy: AssessmentPlan['generatedBy'];
  items: AssessmentPlan['items'];
  mySteps: Array<{ stepIndex: number; content: string; revisionNo: number; submittedAt: string }>;
}

export function withStudentView(
  plan: AssessmentPlan,
  latest: ReturnType<typeof selectLatestResponses>,
): StudentRoomView {
  return {
    roomCode: plan.roomCode,
    title: plan.title,
    subject: plan.subject,
    kind: plan.kind,
    status: plan.status,
    durationMinutes: plan.durationMinutes,
    aiPolicy: plan.aiPolicy,
    generatedBy: plan.generatedBy,
    // 评分要点对学生可见：AI 抗性测评靠"当场复现推理"而非偷偷扣分。
    items: plan.items,
    mySteps: latest
      .map((row) => ({
        stepIndex: row.stepIndex,
        content: row.content,
        revisionNo: row.revisionNo,
        submittedAt: row.submittedAt,
      }))
      .sort((a, b) => a.stepIndex - b.stepIndex),
  };
}

export async function createAssessment(
  input: CreateAssessmentInput,
  deps: AssessmentGeneratorDeps = {},
): Promise<AssessmentPlan> {
  const generated = await generateAssessmentPlan(
    {
      kind: input.kind,
      topic: input.topic,
      outline: input.outline,
      subject: input.subject,
      durationMinutes: input.durationMinutes,
      aiPolicy: input.aiPolicy,
      language: input.language,
    },
    deps,
  );

  return repo.createAssessmentPlan({
    ownerUserId: input.ownerUserId,
    classroomId: input.classroomId ?? null,
    title: generated.title,
    subject: input.subject ?? '',
    kind: input.kind,
    durationMinutes: input.durationMinutes ?? 20,
    aiPolicy: input.aiPolicy ?? (input.kind === 'in_class_process' ? 'forbidden' : 'disclose'),
    items: generated.items,
    generatedBy: generated.generatedBy,
    warnings: generated.warnings,
  });
}

export async function listOwnedAssessments(ownerUserId: string) {
  return repo.listAssessmentPlans(ownerUserId);
}

export async function publishAssessment(planId: string, ownerUserId: string) {
  return repo.setAssessmentPlanStatus(planId, ownerUserId, 'published');
}

export async function closeAssessment(planId: string, ownerUserId: string) {
  return repo.setAssessmentPlanStatus(planId, ownerUserId, 'closed');
}

export async function loadOwnedAssessment(planId: string, ownerUserId: string) {
  return repo.getAssessmentPlan(planId, ownerUserId);
}

export async function loadEvidenceReport(planId: string, ownerUserId: string): Promise<{
  plan: AssessmentPlan;
  report: ReturnType<typeof buildEvidenceReport>;
} | null> {
  const plan = await repo.getAssessmentPlan(planId, ownerUserId);
  if (!plan) {
    return null;
  }

  const [responses, observations] = await Promise.all([
    repo.listAssessmentResponses(planId),
    repo.listAssessmentObservations(planId),
  ]);

  return { plan, report: buildEvidenceReport({ plan, responses, observations }) };
}

export async function loadStudentRoom(roomCode: string, participantRef: string): Promise<StudentRoomView | null> {
  const plan = await repo.getAssessmentPlanByRoomCode(roomCode);
  if (!plan) {
    return null;
  }

  const responses = await repo.listAssessmentResponses(plan.id);
  const mine = selectLatestResponses(responses.filter((row) => row.participantRef === participantRef));
  return withStudentView(plan, mine);
}

export class AssessmentSubmissionError extends Error {
  code: 'PLAN_NOT_FOUND' | 'PLAN_CLOSED' | 'STEP_NOT_FOUND';

  constructor(code: AssessmentSubmissionError['code'], message: string) {
    super(message);
    this.name = 'AssessmentSubmissionError';
    this.code = code;
  }
}

export async function submitStudentStep(args: {
  roomCode: string;
  participantRef: string;
  stepIndex: number;
  content: string;
  aiDeclaration: AiDeclaration;
}) {
  const plan = await repo.getAssessmentPlanByRoomCode(args.roomCode);
  if (!plan) {
    throw new AssessmentSubmissionError('PLAN_NOT_FOUND', 'assessment room not found or not published');
  }
  if (plan.status === 'closed') {
    throw new AssessmentSubmissionError('PLAN_CLOSED', 'assessment room is closed');
  }
  if (!plan.items.some((item) => item.index === args.stepIndex)) {
    throw new AssessmentSubmissionError('STEP_NOT_FOUND', 'unknown assessment step');
  }

  return repo.appendAssessmentResponse({
    planId: plan.id,
    participantRef: args.participantRef,
    stepIndex: args.stepIndex,
    content: args.content,
    aiDeclaration: args.aiDeclaration,
  });
}

export async function recordOralObservation(args: {
  planId: string;
  ownerUserId: string;
  participantRef: string;
  itemId: string;
  verdict: AssessmentObservationVerdict;
  note: string;
}) {
  const plan = await repo.getAssessmentPlan(args.planId, args.ownerUserId);
  if (!plan) {
    return null;
  }
  return repo.upsertAssessmentObservation({
    planId: args.planId,
    participantRef: args.participantRef,
    itemId: args.itemId,
    verdict: args.verdict,
    note: args.note,
    recordedBy: args.ownerUserId,
  });
}
