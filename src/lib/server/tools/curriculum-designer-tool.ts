/**
 * Curriculum Designer Tool — Phase 2
 *
 * Study-Mate's `curriculum-designer` skill, exposed through MyMAIC's Tool
 * Registry.
 *
 * Registry mapping, for orientation:
 *   Study-Mate                         MyMAIC
 *   ------------------------------     ------------------------------------
 *   scripts/check_curriculum.py        validate.ts (pure, no tool needed)
 *   curriculum-designer/SKILL.md        this tool
 *   curriculum.yaml                     curriculum_nodes + curriculum_edges
 *
 * The tool's default timeout is 10 s (`DEFAULT_TOOL_TIMEOUT_MS` in the registry),
 * which is far too short for two model round trips. So this tool does the design
 * work inline and the registry timeout is not relied upon — see
 * `executeCurriculumDesigner` below, which callers should prefer. Registering it
 * as a Tool keeps it discoverable and composable alongside the other tools, but
 * the capability calls the function directly rather than going through
 * `executeTool`, precisely because of the timeout.
 */

import { z } from 'zod';
import { registerTool, ToolExecutionError, type ToolContext } from '@/lib/server/tool-registry';
import {
  designCurriculum,
  type CurriculumDesignResult,
} from '@/lib/server/tutor/curriculum-designer-capability';
import { saveCurriculum, ensureSubject } from '@/lib/server/learning-paths-repo';
import type { ClassroomPayload } from '@/lib/types';

const UiLanguageSchema = z.enum(['zh-CN', 'en-US', 'es-ES']);

export const CurriculumDesignerInputSchema = z.object({
  learnerId: z.string().min(1),
  subjectName: z.string().trim().min(2).max(120),
  goal: z.string().trim().max(2000).default(''),
  subjectSlug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    .optional(),
  classroomId: z.string().trim().min(1).optional(),
  classroom: z.unknown().optional(),
  nodeCount: z.number().int().min(3).max(14).optional(),
  uiLanguage: UiLanguageSchema.default('en-US'),
  /** When false, design the curriculum but do not write it. */
  persist: z.boolean().default(true),
});

export type CurriculumDesignerInput = z.infer<typeof CurriculumDesignerInputSchema>;

export interface CurriculumDesignerOutput extends CurriculumDesignResult {
  subjectId: string | null;
  subjectSlug: string;
  persisted: boolean;
}

/**
 * Design a curriculum and (optionally) persist it.
 *
 * Split out from the registered tool so the capability can call it without
 * inheriting the registry's 10 s timeout.
 */
export async function executeCurriculumDesigner(
  input: CurriculumDesignerInput,
  context: ToolContext = {},
): Promise<CurriculumDesignerOutput> {
  const parsed = CurriculumDesignerInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new ToolExecutionError({
      code: 'VALIDATION_ERROR',
      retryable: false,
      toolName: 'curriculum-designer',
      detail: parsed.error.issues,
    });
  }

  const data = parsed.data;
  const learnerId = data.learnerId || context.learnerId || '';
  if (!learnerId) {
    throw new ToolExecutionError({
      code: 'LEARNER_REQUIRED',
      retryable: false,
      toolName: 'curriculum-designer',
      message: 'A learner id is required to own the curriculum',
    });
  }

  const classroom = (data.classroom as ClassroomPayload | undefined) ?? null;

  const design = await designCurriculum({
    learnerId,
    subjectName: data.subjectName,
    goal: data.goal,
    uiLanguage: data.uiLanguage,
    classroom,
    nodeCount: data.nodeCount,
  });

  const slug = data.subjectSlug ?? slugify(data.subjectName);

  if (!data.persist) {
    return { ...design, subjectId: null, subjectSlug: slug, persisted: false };
  }

  const subject = await ensureSubject({
    learnerId,
    slug,
    name: data.subjectName,
    goal: data.goal,
    source: 'llm_generated',
    sourceClassroomId: classroom?.id ?? null,
  });

  if (!subject) {
    // No database configured. Return the design so a caller can still show it.
    return { ...design, subjectId: null, subjectSlug: slug, persisted: false };
  }

  await saveCurriculum(subject.id, learnerId, design.curriculum, design.degraded);

  return { ...design, subjectId: subject.id, subjectSlug: slug, persisted: true };
}

registerTool<CurriculumDesignerInput, CurriculumDesignerOutput>({
  id: 'curriculum-designer',
  name: 'Curriculum Designer',
  description:
    'Designs a prerequisite curriculum for a subject as a validated DAG of knowledge points, ' +
    'where every prerequisite edge is justified in one sentence. Falls back to a linear order ' +
    'rather than emitting an invalid graph.',
  category: 'knowledge',
  inputSchema: CurriculumDesignerInputSchema,
  execute: async (input, context) => executeCurriculumDesigner(input, context),
});

function slugify(name: string): string {
  const ascii = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 80);
  return ascii.length > 0 ? ascii : `subject-${Date.now().toString(36)}`;
}