import { z } from 'zod';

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
  parsedPdf: z.object({
    documentName: z.string(),
    summary: z.string(),
    warnings: z.array(z.string()),
  }).nullable().optional(),
  sources: z.array(researchSourceSchema).optional(),
}).passthrough();

export const registerBodySchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  displayName: z.string().trim().min(2).max(80).optional(),
  language: languageSchema.optional(),
}).passthrough();

export const loginBodySchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
}).passthrough();

export const checkoutBodySchema = z.object({
  audience: audienceSchema,
  provider: paymentProviderSchema,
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
