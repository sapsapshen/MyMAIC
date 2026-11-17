/**
 * Learning Path — domain barrel (Phase 0)
 *
 * Study-Mate integration, Phase 0: the contract layer.
 *
 * Pedagogical contracts ported from Study-Mate
 * (MIT, (c) Cattofu — https://github.com/Miaotofu01/Study-Mate):
 *
 *   Study-Mate              ->  MyMAIC
 *   ------------------------     --------------------------------------------
 *   subject.yaml               learning_subjects
 *   curriculum.yaml nodes[]    curriculum_nodes
 *   curriculum.yaml edges[]    curriculum_edges
 *   progress.yaml nodes{}      node_progress
 *   assessment                 practice_attempts
 *   misconceptions[]           misconceptions
 *   MEMORY.md                  learner_teaching_prefs
 *   check_curriculum.py        validate.ts
 *   layered-practice skill     mastery.ts
 *
 * Deliberately NOT ported — see `docs/plans/` for the full rationale:
 * - the Sayo UI stylesheet, KaTeX bundle and HTML templates
 * - the 15 Python CLI scripts (gen_home.py, render_lesson.py, ...)
 * - the 11 SKILL.md files as-is (they hardcode DeepSeek Harness tool names)
 * - the DSH service-composition preset
 * - PR #43's FastAPI backend
 * - spaced-repetition scheduling (SM-2 / FSRS) — out of scope entirely
 */

// Contract
export * from './schema.ts';

// State machine
export * from './mastery.ts';

// Deterministic grading (no model dependency)
export * from './grading.ts';

// Tier rubric + question-kind rules (from the layered-practice skill)
export * from './rubric.ts';

// Evidence thresholds (from the evidence-check protocol)
export * from './evidence.ts';

// Misconception ledger analytics
export * from './ledger.ts';

// Roadmap layout + prompt context assembly
export * from './layout.ts';
export * from './prompt.ts';

// Validation (port of check_curriculum.py)
export * from './validate.ts';

// Draft -> persisted mapping
export * from './curriculum.ts';

// Deterministic classroom bootstrap
export * from './bootstrap.ts';

// i18n label seam
export * from './labels.ts';

// trilingual UI copy
export * from './copy.ts';