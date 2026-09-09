import { z } from 'zod';
import { transcribeAudio } from '@/lib/server/asr-providers';
import { registerTool } from '@/lib/server/tool-registry';
import type { TranscriptionResult } from '@/lib/types';

export const AsrToolInputSchema = z.object({
  audio: z.instanceof(Buffer).optional(),
  fallbackText: z.string().optional(),
  language: z.enum(['zh-CN', 'en-US', 'es-ES']),
  mimeType: z.string().optional(),
  providerId: z.string().optional(),
  runtimeOptions: z.any().optional(),
});

export type AsrToolInput = z.infer<typeof AsrToolInputSchema>;

const asrTool = {
  id: 'asr',
  name: 'Automatic Speech Recognition',
  description: 'Transcribe audio to text using configured ASR providers.',
  category: 'media' as const,
  inputSchema: AsrToolInputSchema,
  async execute(input: AsrToolInput): Promise<TranscriptionResult> {
    return transcribeAudio({
      audio: input.audio,
      fallbackText: input.fallbackText,
      language: input.language,
      mimeType: input.mimeType,
      providerId: input.providerId,
      runtimeOptions: input.runtimeOptions,
    });
  },
};

registerTool(asrTool);
