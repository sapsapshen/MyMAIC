export type OrganizationType = 'school' | 'department' | 'training_institute' | 'enterprise';
export type OrganizationStatus = 'trial' | 'active' | 'expired';
export type SeatRole = 'admin' | 'teacher' | 'student';
export type SeatStatus = 'assigned' | 'revoked';

export const ORGANIZATION_TYPES: OrganizationType[] = ['school', 'department', 'training_institute', 'enterprise'];
export const ORGANIZATION_STATUSES: OrganizationStatus[] = ['trial', 'active', 'expired'];
export const SEAT_ROLES: SeatRole[] = ['admin', 'teacher', 'student'];

export const ACCEPTANCE_THRESHOLDS = {
  pass: { teacherActiveRatio: 0.6, assessmentCompletion: 0.5, classroomsCreated: 5 },
  conditional: { teacherActiveRatio: 0.3, assessmentCompletion: 0.2, classroomsCreated: 1 },
} as const;

export interface AcceptanceCounters {
  teacherSeats: number;
  assignedSeats: number;
  seatQuota: number;
  classroomsCreated: number;
  activeTeachers: number;
  assessmentPlansCreated: number;
  assessmentStepsExpected: number;
  assessmentStepsSubmitted: number;
  assessmentParticipants: number;
  aiDeclaredSteps: number;
  brokenEvidenceChains: number;
  practiceAttempts: number;
  videoExports: number | null;
}

export interface AcceptanceVerdict {
  verdict: 'pass' | 'conditional' | 'fail';
  reasons: string[];
}

export interface AcceptanceMetrics {
  generatedFrom: { periodStart: string; periodEnd: string };
  thresholds: typeof ACCEPTANCE_THRESHOLDS;
  counters: AcceptanceCounters;
  ratios: {
    teacherActiveRatio: number;
    seatUtilization: number;
    assessmentCompletion: number;
    aiDeclarationRate: number;
  };
  verdict: AcceptanceVerdict;
  coverage: Record<string, 'counted' | 'not_instrumented' | 'zero'>;
}

function safeRatio(numerator: number, denominator: number) {
  if (denominator <= 0) {
    return 0;
  }
  return Number((numerator / denominator).toFixed(4));
}

function coverageFor(counters: AcceptanceCounters): AcceptanceMetrics['coverage'] {
  return {
    seats: 'counted',
    classrooms: counters.classroomsCreated > 0 ? 'counted' : 'zero',
    assessments: counters.assessmentPlansCreated > 0 ? 'counted' : 'zero',
    practice: counters.practiceAttempts > 0 ? 'counted' : 'zero',
    // 视频导出量目前没有独立表（产物在 classrooms.payload 里），
    // 所以只能如实标注未埋点，不能拿 0 当"机构没在用"。
    videoExports: counters.videoExports === null ? 'not_instrumented' : counters.videoExports > 0 ? 'counted' : 'zero',
  };
}

/**
 * 纯函数判验收结论。
 *
 * 机构采购文件里"验收合格 / 挂待定项 / 不合格"直接决定回款，所以阈值与
 * 判据必须随报告一起落库，事后能复算。
 */
export function evaluateAcceptance(input: {
  counters: AcceptanceCounters;
  periodStart: string;
  periodEnd: string;
}): AcceptanceMetrics {
  const { counters } = input;
  const teacherActiveRatio = safeRatio(counters.activeTeachers, counters.teacherSeats);
  const seatUtilization = safeRatio(counters.assignedSeats, counters.seatQuota);
  const assessmentCompletion = safeRatio(counters.assessmentStepsSubmitted, counters.assessmentStepsExpected);
  const aiDeclarationRate = safeRatio(counters.aiDeclaredSteps, counters.assessmentStepsSubmitted);

  const pass = ACCEPTANCE_THRESHOLDS.pass;
  const conditional = ACCEPTANCE_THRESHOLDS.conditional;
  const reasons: string[] = [];

  let verdict: AcceptanceVerdict['verdict'] = 'fail';
  if (
    teacherActiveRatio >= pass.teacherActiveRatio
    && assessmentCompletion >= pass.assessmentCompletion
    && counters.classroomsCreated >= pass.classroomsCreated
  ) {
    verdict = 'pass';
    reasons.push(
      `教师周活跃 ${Math.round(teacherActiveRatio * 100)}% ≥ ${Math.round(pass.teacherActiveRatio * 100)}%`,
      `步骤完成率 ${Math.round(assessmentCompletion * 100)}% ≥ ${Math.round(pass.assessmentCompletion * 100)}%`,
      `新建课堂 ${counters.classroomsCreated} ≥ ${pass.classroomsCreated}`,
    );
  } else if (
    teacherActiveRatio >= conditional.teacherActiveRatio
    || assessmentCompletion >= conditional.assessmentCompletion
    || counters.classroomsCreated >= conditional.classroomsCreated
  ) {
    verdict = 'conditional';
    reasons.push(
      `活跃度或完成率未达合格线（阈值 ${Math.round(pass.teacherActiveRatio * 100)}% / ${Math.round(pass.assessmentCompletion * 100)}% / ${pass.classroomsCreated} 节）`,
      `当前：教师周活跃 ${Math.round(teacherActiveRatio * 100)}%、步骤完成率 ${Math.round(assessmentCompletion * 100)}%、新建课堂 ${counters.classroomsCreated}`,
    );
  } else {
    reasons.push(
      `周期内几乎没有可用教学行为：教师周活跃 ${Math.round(teacherActiveRatio * 100)}%、步骤完成率 ${Math.round(assessmentCompletion * 100)}%、新建课堂 ${counters.classroomsCreated}`,
    );
  }

  if (counters.brokenEvidenceChains > 0) {
    reasons.push(`证据链断裂 ${counters.brokenEvidenceChains} 份，需人工核对`);
  }

  return {
    generatedFrom: { periodStart: input.periodStart, periodEnd: input.periodEnd },
    thresholds: ACCEPTANCE_THRESHOLDS,
    counters,
    ratios: {
      teacherActiveRatio,
      seatUtilization,
      assessmentCompletion,
      aiDeclarationRate,
    },
    verdict: { verdict, reasons },
    coverage: coverageFor(counters),
  };
}
