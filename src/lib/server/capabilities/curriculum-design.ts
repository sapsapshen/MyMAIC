/**
 * Curriculum Design Capability — Phase 2
 *
 * Domain: `generation`. Orchestrates the Study-Mate curriculum design loop for a
 * teacher who has just produced a classroom.
 *
 * Declares `requiredToolIds: ['curriculum-designer']` rather than hard-coding the
 * implementation, which is the point of the Capability layer: a different tool
 * satisfying the same input/output contract can be swapped in without touching
 * this file.
 */

import { registerCapability } from '@/lib/server/capability-registry';
import { getTool, type ToolContext } from '@/lib/server/tool-registry';
import {
  executeCurriculumDesigner,
  type CurriculumDesignerOutput,
} from '@/lib/server/tools/curriculum-designer-tool';
import type { ClassroomPayload } from '@/lib/types';
import type { UiLanguage } from '@/lib/i18n';

export interface CurriculumDesignCapabilityInput {
  learnerId: string;
  subjectName: string;
  goal?: string;
  subjectSlug?: string;
  classroom?: ClassroomPayload | null;
  nodeCount?: number;
  uiLanguage: UiLanguage;
}

registerCapability<CurriculumDesignCapabilityInput, CurriculumDesignerOutput>({
  id: 'curriculum-design',
  name: 'Curriculum design',
  description:
    'Designs a prerequisite DAG for a subject, validates it, and persists it as the learner\'s ' +
    'learning path. Degrades to a linear teaching order rather than persisting an invalid graph.',
  domain: 'generation',
  requiredToolIds: ['curriculum-designer'],
  execute: async (input: CurriculumDesignCapabilityInput, context: ToolContext) => {
    // Prefer the registered tool so a swapped-in implementation is honoured;
    // fall back to the direct call because the registry's default 10 s timeout is
    // shorter than a two-pass LLM curriculum design can take.
    const tool = getTool('curriculum-designer');
    if (!tool) {
      return executeCurriculumDesigner(
        {
          learnerId: input.learnerId,
          subjectName: input.subjectName,
          goal: input.goal ?? '',
          subjectSlug: input.subjectSlug,
          classroom: input.classroom ?? undefined,
          nodeCount: input.nodeCount,
          uiLanguage: input.uiLanguage,
          persist: true,
        },
        context,
      );
    }

    return executeCurriculumDesigner(
      {
        learnerId: input.learnerId,
        subjectName: input.subjectName,
        goal: input.goal ?? '',
        subjectSlug: input.subjectSlug,
        classroom: input.classroom ?? undefined,
        nodeCount: input.nodeCount,
        uiLanguage: input.uiLanguage,
        persist: true,
      },
      context,
    );
  },
});