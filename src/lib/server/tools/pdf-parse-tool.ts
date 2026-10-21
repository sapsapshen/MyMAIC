import { z } from 'zod';
import { parsePdfDocument } from '@/lib/server/content-pipeline';
import { registerTool } from '@/lib/server/tool-registry';
import type { PdfAnalysisResult } from '@/lib/types';

export const PdfParseToolInputSchema = z.any();

export type PdfParseToolInput = z.infer<typeof PdfParseToolInputSchema>;

const pdfParseTool = {
  id: 'pdf-parse',
  name: 'PDF Parse',
  description: 'Parse and analyze a PDF document referenced in a course draft.',
  category: 'parse' as const,
  inputSchema: PdfParseToolInputSchema,
  async execute(input: PdfParseToolInput): Promise<PdfAnalysisResult> {
    return parsePdfDocument(input.draft, { userId: input.userId });
  },
};

registerTool(pdfParseTool);
