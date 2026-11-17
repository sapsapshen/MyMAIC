/**
 * Learning Path — enum label layer (Phase 0)
 *
 * Study-Mate ships its enum values in Chinese, inline, everywhere: the JSON
 * schemas, the HTML templates, and the CSS class names (`--todo`, `--learning`,
 * `--done`, `--review`, `--verified`). MyMAIC renders in zh-CN / en-US / es-ES,
 * so this module is the single seam where the canonical English enum becomes
 * human text.
 *
 * Rules:
 * - Keys are always the canonical English enum. Never a translation.
 * - Never add a Chinese value here that does not correspond to a real enum key.
 * - `assertLabelsComplete()` is exported so a unit test can fail the build if a
 *   new enum member is added without labels, which is the failure mode that
 *   produced Study-Mate's untranslatable schema in the first place.
 */

import {
  type MisconceptionImportance,
  type NodeKind,
  type NodeStatus,
  type PracticeKind,
  type PracticeTier,
  type PracticeVerdict,
  type ResourceType,
  type SubjectSource,
  type SubjectStatus,
  MISCONCEPTION_IMPORTANCE,
  NODE_KINDS,
  NODE_STATUSES,
  PRACTICE_KINDS,
  PRACTICE_TIERS,
  PRACTICE_VERDICTS,
  RESOURCE_TYPES,
  SUBJECT_SOURCES,
  SUBJECT_STATUSES,
} from './schema.ts';
// Imported from the canonical i18n entrypoint rather than duplicated here —
// `UiLanguage` is currently re-declared in six places across the repo, and this
// layer must not become a seventh.
import type { UiLanguage } from '@/lib/i18n';

type Labels<T extends string> = Record<UiLanguage, Record<T, string>>;

const EN = 'en-US' satisfies UiLanguage;
const ZH = 'zh-CN' satisfies UiLanguage;
const ES = 'es-ES' satisfies UiLanguage;

// ============================================================
// Node status — the 6-level mastery ladder
// ============================================================

export const NODE_STATUS_LABELS: Labels<NodeStatus> = {
  [EN]: {
    not_started: 'Not started',
    learning: 'Learning',
    initial_understanding: 'Initial understanding',
    can_apply_independently: 'Can apply independently',
    needs_review: 'Needs review',
    project_verified: 'Verified by project',
  },
  [ZH]: {
    not_started: '未开始',
    learning: '学习中',
    initial_understanding: '初步理解',
    can_apply_independently: '能独立应用',
    needs_review: '需要复习',
    project_verified: '已通过项目验证',
  },
  [ES]: {
    not_started: 'Sin empezar',
    learning: 'Aprendiendo',
    initial_understanding: 'Comprensión inicial',
    can_apply_independently: 'Puede aplicarlo por su cuenta',
    needs_review: 'Necesita repaso',
    project_verified: 'Verificado por proyecto',
  },
};

// ============================================================
// Node kind — maps onto MyMAIC surfaces
// ============================================================

export const NODE_KIND_LABELS: Labels<NodeKind> = {
  [EN]: {
    concept: 'Concept',
    practice: 'Practice',
    lab: 'Lab',
  },
  [ZH]: {
    concept: '概念',
    practice: '实操',
    lab: '实验',
  },
  [ES]: {
    concept: 'Concepto',
    practice: 'Práctica',
    lab: 'Laboratorio',
  },
};

/** Which MyMAIC surface a node kind renders into. */
export const NODE_KIND_SURFACE: Record<NodeKind, 'scene' | 'quiz' | 'pbl'> = {
  concept: 'scene',
  practice: 'quiz',
  lab: 'pbl',
};

// ============================================================
// Practice tier / kind / verdict
// ============================================================

export const PRACTICE_TIER_LABELS: Labels<PracticeTier> = {
  [EN]: { L1: 'L1 · Recall', L2: 'L2 · Apply', L3: 'L3 · Analyse', L4: 'L4 · Produce' },
  [ZH]: { L1: 'L1 · 记忆', L2: 'L2 · 应用', L3: 'L3 · 分析', L4: 'L4 · 产出' },
  [ES]: { L1: 'L1 · Recordar', L2: 'L2 · Aplicar', L3: 'L3 · Analizar', L4: 'L4 · Producir' },
};

export const PRACTICE_KIND_LABELS: Labels<PracticeKind> = {
  [EN]: { concept: 'Concept question', hands_on: 'Hands-on task', evidence_check: 'Evidence check' },
  [ZH]: { concept: '概念题', hands_on: '实操题', evidence_check: '证据核验' },
  [ES]: { concept: 'Pregunta conceptual', hands_on: 'Tarea práctica', evidence_check: 'Verificación de evidencia' },
};

export const PRACTICE_VERDICT_LABELS: Labels<PracticeVerdict> = {
  [EN]: { pass: 'Pass', partial_pass: 'Partial pass', fail: 'Fail' },
  [ZH]: { pass: '通过', partial_pass: '部分通过', fail: '不通过' },
  [ES]: { pass: 'Aprobado', partial_pass: 'Aprobado parcial', fail: 'No aprobado' },
};

export const MISCONCEPTION_IMPORTANCE_LABELS: Labels<MisconceptionImportance> = {
  [EN]: { low: 'Low', medium: 'Medium', high: 'High' },
  [ZH]: { low: '低', medium: '中', high: '高' },
  [ES]: { low: 'Baja', medium: 'Media', high: 'Alta' },
};

// ============================================================
// Subject
// ============================================================

export const SUBJECT_STATUS_LABELS: Labels<SubjectStatus> = {
  [EN]: { in_progress: 'In progress', paused: 'Paused', completed: 'Completed' },
  [ZH]: { in_progress: '进行中', paused: '暂停', completed: '已完成' },
  [ES]: { in_progress: 'En curso', paused: 'En pausa', completed: 'Completado' },
};

export const SUBJECT_SOURCE_LABELS: Labels<SubjectSource> = {
  [EN]: {
    manual: 'Created manually',
    classroom_bootstrap: 'Derived from a classroom',
    llm_generated: 'Designed by the curriculum assistant',
  },
  [ZH]: {
    manual: '手动创建',
    classroom_bootstrap: '由课堂推导',
    llm_generated: '由课程助手设计',
  },
  [ES]: {
    manual: 'Creado manualmente',
    classroom_bootstrap: 'Derivado de un aula',
    llm_generated: 'Diseñado por el asistente de currículo',
  },
};

export const RESOURCE_TYPE_LABELS: Labels<ResourceType> = {
  [EN]: { official_doc: 'Official docs', book: 'Book', article: 'Article', video: 'Video' },
  [ZH]: { official_doc: '官方文档', book: '书籍', article: '文章', video: '视频' },
  [ES]: { official_doc: 'Docs oficiales', book: 'Libro', article: 'Artículo', video: 'Vídeo' },
};

// ============================================================
// Status -> visual token
//
// Study-Mate styles status via CSS classes (`--todo`, `--learning`, `--done`,
// `--review`, `--verified`) declared directly in its templates. We resolve a
// token name here instead and let CSS own the actual values, so a theme change
// does not require touching this module.
// ============================================================

export const NODE_STATUS_TONE: Record<NodeStatus, string> = {
  not_started: 'lp-tone-todo',
  learning: 'lp-tone-learning',
  initial_understanding: 'lp-tone-understanding',
  can_apply_independently: 'lp-tone-done',
  needs_review: 'lp-tone-review',
  project_verified: 'lp-tone-verified',
};

// ============================================================
// Accessors
// ============================================================

export function nodeStatusLabel(language: UiLanguage, status: NodeStatus): string {
  return NODE_STATUS_LABELS[language]?.[status] ?? NODE_STATUS_LABELS[EN][status];
}

export function nodeKindLabel(language: UiLanguage, kind: NodeKind): string {
  return NODE_KIND_LABELS[language]?.[kind] ?? NODE_KIND_LABELS[EN][kind];
}

export function practiceTierLabel(language: UiLanguage, tier: PracticeTier): string {
  return PRACTICE_TIER_LABELS[language]?.[tier] ?? PRACTICE_TIER_LABELS[EN][tier];
}

export function practiceKindLabel(language: UiLanguage, kind: PracticeKind): string {
  return PRACTICE_KIND_LABELS[language]?.[kind] ?? PRACTICE_KIND_LABELS[EN][kind];
}

export function practiceVerdictLabel(language: UiLanguage, verdict: PracticeVerdict): string {
  return PRACTICE_VERDICT_LABELS[language]?.[verdict] ?? PRACTICE_VERDICT_LABELS[EN][verdict];
}

export function misconceptionImportanceLabel(
  language: UiLanguage,
  importance: MisconceptionImportance,
): string {
  return MISCONCEPTION_IMPORTANCE_LABELS[language]?.[importance]
    ?? MISCONCEPTION_IMPORTANCE_LABELS[EN][importance];
}

export function subjectStatusLabel(language: UiLanguage, status: SubjectStatus): string {
  return SUBJECT_STATUS_LABELS[language]?.[status] ?? SUBJECT_STATUS_LABELS[EN][status];
}

export function subjectSourceLabel(language: UiLanguage, source: SubjectSource): string {
  return SUBJECT_SOURCE_LABELS[language]?.[source] ?? SUBJECT_SOURCE_LABELS[EN][source];
}

export function resourceTypeLabel(language: UiLanguage, type: ResourceType): string {
  return RESOURCE_TYPE_LABELS[language]?.[type] ?? RESOURCE_TYPE_LABELS[EN][type];
}

export function nodeStatusTone(status: NodeStatus): string {
  return NODE_STATUS_TONE[status];
}

// ============================================================
// Completeness assertion
// ============================================================

/**
 * Verify every enum member has a label in all three languages.
 *
 * This exists because the upstream project hit exactly this failure: enum values
 * were written once, in Chinese, at the point of definition, and translating
 * them later would have meant rewriting schemas. Here the enum and the label are
 * separate, so the only way to drift is to add an enum member and forget its
 * label — which this catches.
 */
export function assertLabelsComplete(): string[] {
  const problems: string[] = [];

  const check = <T extends string>(name: string, members: readonly T[], labels: Labels<T>) => {
    for (const language of [ZH, EN, ES] as const) {
      const table = labels[language];
      if (!table) {
        problems.push(`${name}: missing table for ${language}`);
        continue;
      }
      for (const member of members) {
        if (typeof table[member] !== 'string' || table[member].trim().length === 0) {
          problems.push(`${name}: missing "${language}" label for enum member "${member}"`);
        }
      }
    }
  };

  check('NODE_STATUS_LABELS', NODE_STATUSES, NODE_STATUS_LABELS);
  check('NODE_KIND_LABELS', NODE_KINDS, NODE_KIND_LABELS);
  check('PRACTICE_TIER_LABELS', PRACTICE_TIERS, PRACTICE_TIER_LABELS);
  check('PRACTICE_KIND_LABELS', PRACTICE_KINDS, PRACTICE_KIND_LABELS);
  check('PRACTICE_VERDICT_LABELS', PRACTICE_VERDICTS, PRACTICE_VERDICT_LABELS);
  check('MISCONCEPTION_IMPORTANCE_LABELS', MISCONCEPTION_IMPORTANCE, MISCONCEPTION_IMPORTANCE_LABELS);
  check('SUBJECT_STATUS_LABELS', SUBJECT_STATUSES, SUBJECT_STATUS_LABELS);
  check('SUBJECT_SOURCE_LABELS', SUBJECT_SOURCES, SUBJECT_SOURCE_LABELS);
  check('RESOURCE_TYPE_LABELS', RESOURCE_TYPES, RESOURCE_TYPE_LABELS);

  for (const status of NODE_STATUSES) {
    if (!NODE_STATUS_TONE[status]) {
      problems.push(`NODE_STATUS_TONE: missing tone for "${status}"`);
    }
  }

  for (const kind of NODE_KINDS) {
    if (!NODE_KIND_SURFACE[kind]) {
      problems.push(`NODE_KIND_SURFACE: missing surface for "${kind}"`);
    }
  }

  return problems;
}