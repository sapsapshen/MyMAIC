import { z } from 'zod';

export const assessmentKindSchema = z.enum(['in_class_process', 'draft_chain', 'oral_probe']);
export const assessmentAiPolicySchema = z.enum(['forbidden', 'disclose', 'allowed_cite']);
export const assessmentStatusSchema = z.enum(['draft', 'published', 'closed']);
export const assessmentGeneratedBySchema = z.enum(['llm', 'template']);

export const assessmentItemSchema = z.object({
  id: z.string().min(1),
  index: z.number().int().min(0),
  prompt: z.string().min(1),
  expectedArtifact: z.string().default(''),
  timeLimitMinutes: z.number().int().min(1).max(120).default(10),
  aiPolicy: assessmentAiPolicySchema.default('disclose'),
  rubric: z.array(z.string()).max(8).default([]),
  followups: z.array(z.string()).max(8).default([]),
});

/** LLM 契约：只要求标题与题目，其余字段由服务端补齐。 */
export const assessmentDraftSchema = z.object({
  title: z.string().min(1),
  items: z.array(assessmentItemSchema).min(1).max(12),
});

export const aiDeclarationSchema = z.object({
  used: z.boolean(),
  tools: z.array(z.string().max(40)).max(12).default([]),
  notes: z.string().max(500).default(''),
});

export const assessmentObservationVerdictSchema = z.enum([
  'independent',
  'assisted',
  'unable',
  'absent',
]);

export type AssessmentKind = z.infer<typeof assessmentKindSchema>;
export type AssessmentAiPolicy = z.infer<typeof assessmentAiPolicySchema>;
export type AssessmentStatus = z.infer<typeof assessmentStatusSchema>;
export type AssessmentGeneratedBy = z.infer<typeof assessmentGeneratedBySchema>;
export type AssessmentItem = z.infer<typeof assessmentItemSchema>;
export type AssessmentDraft = z.infer<typeof assessmentDraftSchema>;
export type AiDeclaration = z.infer<typeof aiDeclarationSchema>;
export type AssessmentObservationVerdict = z.infer<typeof assessmentObservationVerdictSchema>;

export interface AssessmentPlan {
  id: string;
  roomCode: string;
  title: string;
  subject: string;
  kind: AssessmentKind;
  durationMinutes: number;
  aiPolicy: AssessmentAiPolicy;
  status: AssessmentStatus;
  generatedBy: AssessmentGeneratedBy;
  warnings: string[];
  items: AssessmentItem[];
  createdAt: number;
  updatedAt: number;
}

export function normalizeAssessmentItems(
  items: AssessmentDraft['items'],
  fallbackAiPolicy: AssessmentAiPolicy,
): AssessmentItem[] {
  const duration = items.reduce((sum, item) => sum + item.timeLimitMinutes, 0);
  return items.map((item, index) => ({
    ...item,
    index,
    id: item.id || `item_${index + 1}`,
    expectedArtifact: item.expectedArtifact,
    aiPolicy: item.aiPolicy ?? fallbackAiPolicy,
    timeLimitMinutes: item.timeLimitMinutes || Math.max(1, Math.round((duration || 20) / items.length)),
  }));
}
