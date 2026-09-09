import { z } from 'zod';
import { synthesizeSpeech } from '@/lib/server/tts-providers';
import { registerTool } from '@/lib/server/tool-registry';
import type { TTSResult } from '@/lib/server/tts-providers';

export const TtsToolInputSchema = z.object({
  text: z.string().min(1),
  language: z.enum(['zh-CN', 'en-US', 'es-ES']),
  rate: z.number().default(1.0),
  volume: z.number().default(1.0),
  providerId: z.string().optional(),
  runtimeOptions: z.any().optional(),
});

export type TtsToolInput = z.infer<typeof TtsToolInputSchema>;

const ttsTool = {
  id: 'tts',
  name: 'Text-to-Speech',
  description: 'Synthesize speech from text using configured TTS providers.',
  category: 'media' as const,
  inputSchema: TtsToolInputSchema,
  async execute(input: TtsToolInput): Promise<TTSResult> {
    return synthesizeSpeech({
      text: input.text,
      language: input.language,
      rate: input.rate,
      volume: input.volume,
      providerId: input.providerId,
      runtimeOptions: input.runtimeOptions,
    });
  },
};

registerTool(ttsTool);
