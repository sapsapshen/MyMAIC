import {
  buildSceneActionsFromContent,
  buildSceneContentFromDraft,
} from '@/lib/mock';
import { resolveClassroomPrompt } from '@/lib/prompt-mapping';
import { callDeepSeekJson } from '@/modules/kernel';
import { analyzePdf, readPdfUpload } from '@/modules/generation';
import { loadEvolvedGuidance } from '@/lib/server/self-evolving/agent-state';
import { registerCapability } from '@/lib/server/capability-registry';
import { executeTool } from '@/lib/server/tool-registry';
import type {
  CourseDraft,
  ExternalVideoResult,
  InternalVideoChunkResult,
  PdfAnalysisResult,
  ResearchSource,
  SceneActionResult,
  SceneContentResult,
  SceneContentPatch,
} from '@/lib/types';

/* ============================================================
   Core pipeline functions
   ============================================================ */

export async function parsePdfDocument(
  draft: CourseDraft,
  options?: { userId?: string },
): Promise<PdfAnalysisResult> {
  if (!draft.pdfName) {
    return {
      documentName: 'No uploaded document',
      summary: 'No PDF was attached to this draft.',
      warnings: [],
    };
  }

  if (!draft.pdfUploadId) {
    throw new Error('PDF_UPLOAD_REQUIRED: Re-attach the PDF so its contents can be uploaded for parsing.');
  }

  if (!options?.userId) {
    throw new Error('PDF_UPLOAD_FORBIDDEN: Sign in to parse an attached PDF.');
  }

  const stored = await readPdfUpload(options.userId, draft.pdfUploadId);
  if (!stored) {
    throw new Error('PDF_UPLOAD_NOT_FOUND: The uploaded PDF expired or does not belong to this account.');
  }

  return analyzePdf(
    { name: stored.meta.name, bytes: stored.bytes, sizeBytes: stored.meta.sizeBytes },
    { language: draft.language },
  );
}

export async function generateSceneContent(
  draft: CourseDraft,
  sceneIndex: number,
  sources: ResearchSource[] = [],
): Promise<SceneContentResult> {
  const classroomPrompt = resolveClassroomPrompt(draft);

  try {
    const sourceText = sources
      .slice(0, 6)
      .map((source, index) => `${index + 1}. [${source.kind}] ${source.title} (${source.url})`)
      .join('\n');

    const response = await callDeepSeekJson<SceneContentResult>([
      {
        role: 'system',
        content:
          'You are an instructional designer AI. Return strict JSON with keys: title (string), summary (string), beats (string[] of 3-5 concise items).\n' +
          loadEvolvedGuidance('lesson-prep'),
      },
      {
        role: 'user',
        content: [
          `Draft requirement: ${classroomPrompt}`,
          `Language: ${draft.language}`,
          `Scene index (0-based): ${sceneIndex}`,
          sourceText ? `Sources:\n${sourceText}` : 'Sources: none',
          'Return only JSON.',
        ].join('\n\n'),
      },
    ], {
      temperature: 0.4,
      maxTokens: 800,
    });

    if (!response.title || !response.summary || !Array.isArray(response.beats) || response.beats.length === 0) {
      throw new Error('Invalid scene-content schema');
    }

    return {
      title: response.title.trim(),
      summary: response.summary.trim(),
      beats: response.beats.map((beat) => beat.trim()).filter(Boolean).slice(0, 6),
    };
  } catch {
    return buildSceneContentFromDraft(draft, sceneIndex, sources);
  }
}

export async function generateSceneActions(content: SceneContentResult): Promise<SceneActionResult> {
  try {
    const response = await callDeepSeekJson<SceneActionResult>([
      {
        role: 'system',
        content:
          'You generate concise classroom runtime actions. Return strict JSON: {"actions": string[]} with 4-7 machine-friendly action strings.',
      },
      {
        role: 'user',
        content: [
          `Scene title: ${content.title}`,
          `Scene summary: ${content.summary}`,
          `Scene beats: ${content.beats.join(' | ')}`,
          'Return only JSON.',
        ].join('\n\n'),
      },
    ], {
      temperature: 0.3,
      maxTokens: 500,
    });

    if (!Array.isArray(response.actions) || response.actions.length === 0) {
      throw new Error('Invalid scene-actions schema');
    }

    return {
      actions: response.actions.map((action) => action.trim()).filter(Boolean).slice(0, 8),
    };
  } catch {
    return buildSceneActionsFromContent(content);
  }
}

export async function searchExternalVideos(draft: CourseDraft): Promise<ExternalVideoResult[]> {
  return executeTool('video-search-external', { draft });
}

export async function searchInternalVideoChunks(draft: CourseDraft): Promise<InternalVideoChunkResult[]> {
  return executeTool('video-search-internal', { draft });
}

/* ============================================================
   Co-Writer Patch Application — Phase 4
   Apply user edits from the Co-Writer back into scene content.
   ============================================================ */

export function applySceneEdits(content: SceneContentResult, patch: SceneContentPatch): SceneContentResult {
  if (!patch.edits || patch.edits.length === 0) return content;

  let title = content.title;
  let summary = content.summary;
  const beats = [...content.beats];

  for (const edit of patch.edits) {
    if (!edit.applied) continue;
    const target = edit.originalText.trim();
    const replacement = edit.editedText.trim();
    if (!target) continue;

    // Escape special regex characters for safe replacement
    const escaped = target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'g');

    if (title.includes(target)) {
      title = title.replace(regex, replacement);
    } else if (summary.includes(target)) {
      summary = summary.replace(regex, replacement);
    } else {
      for (let i = 0; i < beats.length; i++) {
        if (beats[i].includes(target)) {
          beats[i] = beats[i].replace(regex, replacement);
          break;
        }
      }
    }
  }

  return { title: title.trim(), summary: summary.trim(), beats: beats.map((b) => b.trim()).filter(Boolean) };
}

/* ============================================================
   Capability Registration — Phase 0
   Each pipeline function is also exposed as a registered Capability
   so that future orchestrators can discover and invoke them
   through the CapabilityRegistry rather than direct imports.
   ============================================================ */

registerCapability({
  id: 'pdf-parse',
  name: 'PDF Document Parse',
  description: 'Parse and summarize a PDF document referenced in a course draft.',
  domain: 'generation',
  requiredToolIds: [],
  execute: async (input: { draft: CourseDraft; userId?: string }) => parsePdfDocument(input.draft, { userId: input.userId }),
});

registerCapability({
  id: 'scene-content-generation',
  name: 'Scene Content Generation',
  description: 'Generate instructional scene content (title, summary, beats) from a draft.',
  domain: 'generation',
  requiredToolIds: [], // Future: may call 'web-search' or 'knowledge-search'
  execute: async (input: {
    draft: CourseDraft;
    sceneIndex: number;
    sources?: ResearchSource[];
  }) => generateSceneContent(input.draft, input.sceneIndex, input.sources),
});

registerCapability({
  id: 'scene-actions-generation',
  name: 'Scene Actions Generation',
  description: 'Generate classroom runtime actions from scene content.',
  domain: 'generation',
  requiredToolIds: [],
  execute: async (input: { content: SceneContentResult }) => generateSceneActions(input.content),
});

registerCapability({
  id: 'external-video-search',
  name: 'External Video Search',
  description: 'Search external video platforms for relevant educational videos.',
  domain: 'generation',
  requiredToolIds: ['video-search-external'],
  execute: async (input: { draft: CourseDraft }) => searchExternalVideos(input.draft),
});

registerCapability({
  id: 'internal-video-search',
  name: 'Internal Video Search',
  description: 'Search the internal video library for relevant chunks.',
  domain: 'generation',
  requiredToolIds: ['video-search-internal'],
  execute: async (input: { draft: CourseDraft }) => searchInternalVideoChunks(input.draft),
});

registerCapability({
  id: 'co-writer-apply',
  name: 'Co-Writer Apply Edits',
  description: 'Apply Co-Writer text edits back into scene content.',
  domain: 'generation',
  requiredToolIds: [],
  execute: async (input: { content: SceneContentResult; patch: SceneContentPatch }) =>
    applySceneEdits(input.content, input.patch),
});
