import { z } from 'zod';
import { LEARNING_DOMAIN_IDS } from '@/lib/learning-domains';

const languageSchema = z.enum(['zh-CN', 'en-US', 'es-ES']);
const audienceSchema = z.enum(['teacher', 'student']);
const paymentProviderSchema = z.enum(['paypal', 'alipay', 'wechat']);

export const draftSchema = z.object({
  requirement: z.string(),
  language: languageSchema,
  webSearch: z.boolean(),
  includeVoice: z.boolean(),
  includeVideoSearch: z.boolean(),
  includeVideoGeneration: z.boolean(),
  pdfName: z.string().optional(),
  pdfSizeBytes: z.number().finite().optional(),
  pdfUploadId: z.string().optional(),
}).passthrough();

export const parsePdfBodySchema = z.object({
  draft: draftSchema,
}).passthrough();

export const webSearchBodySchema = z.object({
  draft: draftSchema,
}).passthrough();

export const pptSlideVisualSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('chart'),
    chartType: z.enum(['bar', 'line', 'pie']),
    title: z.string().optional(),
    categories: z.array(z.string()),
    series: z.array(z.object({
      name: z.string(),
      values: z.array(z.number()),
    })),
  }),
  z.object({
    type: z.literal('table'),
    title: z.string().optional(),
    headers: z.array(z.string()),
    rows: z.array(z.array(z.string())),
  }),
  z.object({
    type: z.literal('diagram'),
    variant: z.enum(['process', 'compare', 'cards']),
    title: z.string().optional(),
    items: z.array(z.object({
      label: z.string(),
      detail: z.string().optional(),
    })),
  }),
  z.object({
    type: z.literal('none'),
  }),
]);

export const pptPreviewSlideSchema = z.object({
  kind: z.enum(['cover', 'chapter', 'content', 'recap']).optional(),
  chapterTitle: z.string().optional(),
  title: z.string(),
  bullets: z.array(z.string()),
  narration: z.string(),
  visualDirection: z.string().optional(),
  visual: pptSlideVisualSchema.optional(),
}).passthrough();

export const pptPreviewSchema = z.object({
  title: z.string(),
  language: languageSchema,
  slides: z.array(pptPreviewSlideSchema),
}).passthrough();

export const researchSourceSchema = z.object({
  id: z.string(),
  title: z.string(),
  url: z.string(),
  kind: z.enum(['web', 'video']),
}).passthrough();

export const generateClassroomStreamBodySchema = z.object({
  draft: draftSchema,
  classroomId: z.string().min(1),
  classroomTitle: z.string().min(1),
  pptPreview: pptPreviewSchema.nullable().optional(),
  videoGenerationTaskId: z.string().trim().min(1).max(200).optional(),
  parsedPdf: z.object({
    documentName: z.string(),
    summary: z.string(),
    warnings: z.array(z.string()),
    // The verbatim text is what the classroom prompt teaches from. Without
    // this field Zod stripped it and every uploaded PDF fell back to generic
    // content -- the exact "materials not used" defect in the report.
    text: z.string().optional(),
  }).nullable().optional(),
  sources: z.array(researchSourceSchema).optional(),
  language: languageSchema.optional(),
}).passthrough();

export const classroomVideoPatchSchema = z.object({
  generatedVideo: z.object({
    outputUrl: z.string().trim().min(1).max(2000),
    taskId: z.string().trim().max(200).optional(),
    mode: z.string().trim().max(60).optional(),
    renderEngine: z.string().trim().max(60).optional(),
  }),
}).passthrough();

export const registerBodySchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  displayName: z.string().trim().min(2).max(80).optional(),
  language: languageSchema.optional(),
  domains: z.array(z.string()).max(LEARNING_DOMAIN_IDS.length).optional(),
}).passthrough();

export const loginBodySchema = z.object({
  email: z.string().email(),
  // No minimum length here on purpose: 8 characters is a registration policy, and applying it to
  // sign-in rejects accounts whose password predates the rule before the hash is ever compared.
  // The ceiling still bounds the scrypt input.
  password: z.string().min(1).max(128),
}).passthrough();

export const checkoutBodySchema = z
  .object({
    audience: audienceSchema.optional(),
    provider: paymentProviderSchema,
    /** 买额度包时必填；与 audience 二选一。 */
    packId: z.string().trim().min(1).max(64).optional(),
    /** 同一角色多档套餐时精确选择，例如 teacher-lite-monthly。 */
    planCode: z.string().trim().min(1).max(64).optional(),
  })
  .passthrough()
  .refine((value) => Boolean(value.audience || value.packId), {
    message: 'Either audience or packId is required.',
    path: ['audience'],
  })
  .refine((value) => !(value.audience && value.packId), {
    message: 'Provide either audience or packId, not both.',
    path: ['packId'],
  });

const assessmentKindSchema = z.enum(['in_class_process', 'draft_chain', 'oral_probe']);
const assessmentAiPolicySchema = z.enum(['forbidden', 'disclose', 'allowed_cite']);
const assessmentVerdictSchema = z.enum(['independent', 'assisted', 'unable', 'absent']);

export const createAssessmentBodySchema = z.object({
  kind: assessmentKindSchema,
  topic: z.string().trim().min(2).max(200),
  outline: z.string().trim().max(6000).optional(),
  subject: z.string().trim().max(120).optional(),
  durationMinutes: z.number().int().min(5).max(180).optional(),
  aiPolicy: assessmentAiPolicySchema.optional(),
  language: languageSchema.optional(),
  classroomId: z.string().trim().max(120).optional(),
}).passthrough();

export const assessmentRoomStatusBodySchema = z.object({
  action: z.enum(['publish', 'close']),
}).passthrough();

export const assessmentObservationBodySchema = z.object({
  participantRef: z.string().trim().min(1).max(80),
  itemId: z.string().trim().min(1).max(120),
  verdict: assessmentVerdictSchema,
  note: z.string().trim().max(2000).optional(),
}).passthrough();

// 学生侧只凭房间码作答：roomCode 与 participantRef 是能力凭据，
// 因此这两个 schema 不接受任何越界的自由文本长度。
export const assessmentRoomBodySchema = z.object({
  roomCode: z.string().trim().min(4).max(12),
  participantRef: z.string().trim().min(1).max(80),
}).passthrough();

export const assessmentSubmissionBodySchema = z.object({
  roomCode: z.string().trim().min(4).max(12),
  participantRef: z.string().trim().min(1).max(80),
  stepIndex: z.number().int().min(0).max(50),
  content: z.string().max(40_000),
  aiDeclaration: z.object({
    used: z.boolean(),
    tools: z.array(z.string().trim().max(60)).max(12).optional(),
    notes: z.string().trim().max(2000).optional(),
  }),
}).passthrough();

const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:\d{2})?)?$/);

export const createOrganizationBodySchema = z.object({
  name: z.string().trim().min(2).max(160),
  orgType: z.enum(['school', 'department', 'training_institute', 'enterprise']),
  contactEmail: z.string().email(),
  planCode: z.string().trim().max(60).optional(),
  seatQuota: z.number().int().min(1).max(20000),
  status: z.enum(['trial', 'active', 'expired']).optional(),
  validFrom: isoDateSchema.optional(),
  validUntil: isoDateSchema.optional(),
  notes: z.string().trim().max(2000).optional(),
}).passthrough();

export const updateOrganizationBodySchema = z.object({
  action: z.literal('update'),
  seatQuota: z.number().int().min(0).max(20000).optional(),
  status: z.enum(['trial', 'active', 'expired']).optional(),
  validUntil: isoDateSchema.nullable().optional(),
  planCode: z.string().trim().max(60).optional(),
  notes: z.string().trim().max(2000).optional(),
}).passthrough();

export const assignSeatBodySchema = z.object({
  email: z.string().email(),
  displayName: z.string().trim().max(120).optional(),
  role: z.enum(['admin', 'teacher', 'student']),
}).passthrough();

export const acceptanceReportBodySchema = z.object({
  periodStart: isoDateSchema,
  periodEnd: isoDateSchema,
  notes: z.string().trim().max(2000).optional(),
}).passthrough();

export function mapZodIssues(issues: z.ZodIssue[]) {
  return issues.map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message,
  }));
}

export type ParsePdfBody = z.infer<typeof parsePdfBodySchema>;
export type WebSearchBody = z.infer<typeof webSearchBodySchema>;
export type GenerateClassroomStreamBody = z.infer<typeof generateClassroomStreamBodySchema>;
export type RegisterBody = z.infer<typeof registerBodySchema>;
export type LoginBody = z.infer<typeof loginBodySchema>;
export type CheckoutBody = z.infer<typeof checkoutBodySchema>;
export type PaymentProviderInput = z.infer<typeof paymentProviderSchema>;
export type CreateAssessmentBody = z.infer<typeof createAssessmentBodySchema>;
export type AssessmentRoomStatusBody = z.infer<typeof assessmentRoomStatusBodySchema>;
export type AssessmentObservationBody = z.infer<typeof assessmentObservationBodySchema>;
export type AssessmentRoomBody = z.infer<typeof assessmentRoomBodySchema>;
export type AssessmentSubmissionBody = z.infer<typeof assessmentSubmissionBodySchema>;
export type CreateOrganizationBody = z.infer<typeof createOrganizationBodySchema>;
export type UpdateOrganizationBody = z.infer<typeof updateOrganizationBodySchema>;
export type AssignSeatBody = z.infer<typeof assignSeatBodySchema>;
export type AcceptanceReportBody = z.infer<typeof acceptanceReportBodySchema>;
