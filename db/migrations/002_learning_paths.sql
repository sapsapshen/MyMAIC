-- 002_learning_paths.sql
--
-- Study-Mate integration: the "learning path" contract layer.
--
-- Ported pedagogical contracts (MIT, (c) Cattofu — https://github.com/Miaotofu01/Study-Mate):
--   - subject.yaml      -> learning_subjects
--   - curriculum.yaml   -> curriculum_nodes + curriculum_edges (validated DAG)
--   - progress.yaml     -> node_progress
--   - assessment        -> practice_attempts
--   - misconceptions    -> misconceptions
--   - MEMORY.md         -> learner_teaching_prefs
--
-- Porting note (do not regress): every enum in this migration is stored in
-- English. Study-Mate hardcodes Chinese enum values in its JSON schemas
-- (未开始 / 概念 / 通过 ...). Chinese is presentation-only and lives in
-- src/lib/learning-path/labels.ts. Never write a non-ASCII literal into an
-- enum column or a CHECK constraint here.

-- ============================================================
-- learning_subjects — one subject being learned (Study-Mate "subject")
-- ============================================================

CREATE TABLE IF NOT EXISTS learning_subjects (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  goal TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'in_progress'
    CHECK (status IN ('in_progress', 'paused', 'completed')),
  -- Owning classroom when the subject was bootstrapped from generated content.
  source_classroom_id TEXT,
  source TEXT NOT NULL DEFAULT 'manual'
    CHECK (source IN ('manual', 'classroom_bootstrap', 'llm_generated')),
  -- TRUE when the curriculum had to be degraded (e.g. LLM emitted an invalid
  -- DAG and we fell back to a linear chain). Surfaced in the UI.
  degraded BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (learner_id, slug)
);

CREATE INDEX IF NOT EXISTS idx_learning_subjects_learner_id ON learning_subjects(learner_id);
CREATE INDEX IF NOT EXISTS idx_learning_subjects_source_classroom_id
  ON learning_subjects(source_classroom_id);

-- ============================================================
-- curriculum_nodes — knowledge points (Study-Mate curriculum.yaml nodes[])
--
-- kind maps onto MyMAIC surfaces:
--   concept -> scene            practice -> quiz            lab -> PBL
-- ============================================================

CREATE TABLE IF NOT EXISTS curriculum_nodes (
  id TEXT PRIMARY KEY,
  subject_id TEXT NOT NULL REFERENCES learning_subjects(id) ON DELETE CASCADE,
  -- Sort/display index within the subject (Study-Mate's zero-padded lesson number).
  ordinal INTEGER NOT NULL CHECK (ordinal >= 0),
  node_key TEXT NOT NULL,
  title TEXT NOT NULL,
  kind TEXT NOT NULL
    CHECK (kind IN ('concept', 'practice', 'lab')),
  objective TEXT NOT NULL DEFAULT '',
  problem TEXT NOT NULL DEFAULT '',
  concepts TEXT[] NOT NULL DEFAULT '{}',
  practice TEXT NOT NULL DEFAULT '',
  pitfalls TEXT[] NOT NULL DEFAULT '{}',
  real_world TEXT NOT NULL DEFAULT '',
  resources JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- Link back to the generated classroom scene this node was derived from.
  scene_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (subject_id, node_key)
);

CREATE INDEX IF NOT EXISTS idx_curriculum_nodes_subject_id
  ON curriculum_nodes(subject_id, ordinal);

-- ============================================================
-- curriculum_edges — prerequisite DAG (Study-Mate curriculum.yaml edges[])
--
-- `reason` is the core intellectual property carried over from Study-Mate:
-- every prerequisite link must be explainable in one sentence. An edge with
-- an empty reason is rejected by validateCurriculum().
-- ============================================================

CREATE TABLE IF NOT EXISTS curriculum_edges (
  id TEXT PRIMARY KEY,
  subject_id TEXT NOT NULL REFERENCES learning_subjects(id) ON DELETE CASCADE,
  from_node_id TEXT NOT NULL REFERENCES curriculum_nodes(id) ON DELETE CASCADE,
  to_node_id TEXT NOT NULL REFERENCES curriculum_nodes(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (from_node_id, to_node_id),
  CHECK (from_node_id <> to_node_id)
);

CREATE INDEX IF NOT EXISTS idx_curriculum_edges_subject_id ON curriculum_edges(subject_id);
CREATE INDEX IF NOT EXISTS idx_curriculum_edges_to_node_id ON curriculum_edges(to_node_id);

-- ============================================================
-- node_progress — per-learner mastery state (Study-Mate progress.yaml nodes{})
--
-- 6-level status enum + continuous mastery 0..1. Both are stored; status is
-- derived by deriveNodeStatus() from mastery + verdicts but persisted so the
-- dashboard can filter without recomputation.
-- ============================================================

CREATE TABLE IF NOT EXISTS node_progress (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL,
  subject_id TEXT NOT NULL REFERENCES learning_subjects(id) ON DELETE CASCADE,
  node_id TEXT NOT NULL REFERENCES curriculum_nodes(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'not_started'
    CHECK (status IN (
      'not_started',
      'learning',
      'initial_understanding',
      'can_apply_independently',
      'needs_review',
      'project_verified'
    )),
  mastery DOUBLE PRECISION NOT NULL DEFAULT 0
    CHECK (mastery >= 0 AND mastery <= 1),
  notes TEXT NOT NULL DEFAULT '',
  last_practiced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (learner_id, node_id)
);

CREATE INDEX IF NOT EXISTS idx_node_progress_learner_id ON node_progress(learner_id);
CREATE INDEX IF NOT EXISTS idx_node_progress_subject_id ON node_progress(subject_id, status);

-- ============================================================
-- practice_attempts — L1..L4 graded assessments (Study-Mate assessment)
--
-- verdict is 3-level. `note` is mandatory for partial_pass/fail — enforced in
-- advanceMastery()/buildPracticeAttempt() and asserted by unit tests, because
-- a graded attempt without a reason is the main way practice loses signal.
-- ============================================================

CREATE TABLE IF NOT EXISTS practice_attempts (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL,
  subject_id TEXT NOT NULL REFERENCES learning_subjects(id) ON DELETE CASCADE,
  node_id TEXT NOT NULL REFERENCES curriculum_nodes(id) ON DELETE CASCADE,
  tier TEXT NOT NULL CHECK (tier IN ('L1', 'L2', 'L3', 'L4')),
  kind TEXT NOT NULL DEFAULT 'concept'
    CHECK (kind IN ('concept', 'hands_on', 'evidence_check')),
  verdict TEXT NOT NULL CHECK (verdict IN ('pass', 'partial_pass', 'fail')),
  mastery_delta DOUBLE PRECISION NOT NULL DEFAULT 0,
  -- QuizQuestion[] rendered by quiz-scene.tsx; see src/lib/learning-path/schema.ts
  questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- Per-question verdicts, aligned by question id with `questions`.
  results JSONB NOT NULL DEFAULT '[]'::jsonb,
  feedback TEXT NOT NULL DEFAULT '',
  -- Free-form runnable evidence the learner produced (code output, artifact).
  evidence TEXT NOT NULL DEFAULT '',
  evidence_verified BOOLEAN NOT NULL DEFAULT FALSE,
  next_step TEXT NOT NULL DEFAULT '',
  -- Mandatory when verdict is partial_pass or fail: a graded attempt without a
  -- written reason is the main way layered practice loses its signal.
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- The mandatory-note rule cannot be a CHECK because it must allow all three
-- verdicts when the note is absent, and reject only the two weak verdicts.
CREATE OR REPLACE FUNCTION practice_attempts_require_note()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.verdict IN ('partial_pass', 'fail') AND length(btrim(NEW.note)) = 0 THEN
    RAISE EXCEPTION
      'practice_attempts.note is required for verdict % (attempt %)',
      NEW.verdict, NEW.id
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS practice_attempts_require_note_trg ON practice_attempts;

CREATE TRIGGER practice_attempts_require_note_trg
  BEFORE INSERT OR UPDATE ON practice_attempts
  FOR EACH ROW EXECUTE FUNCTION practice_attempts_require_note();

-- ============================================================
-- misconceptions — structured misconception ledger
--                       (Study-Mate progress.yaml misconceptions[])
--
-- Study-Mate kept weakConcepts as a flat string[]; this promotes it to a
-- ledger that can be re-surfaced into prompt context on later sessions.
-- ============================================================

CREATE TABLE IF NOT EXISTS misconceptions (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL,
  subject_id TEXT NOT NULL REFERENCES learning_subjects(id) ON DELETE CASCADE,
  node_id TEXT REFERENCES curriculum_nodes(id) ON DELETE SET NULL,
  topic TEXT NOT NULL,
  question TEXT NOT NULL,
  misunderstanding TEXT NOT NULL,
  answer_summary TEXT NOT NULL DEFAULT '',
  follow_up TEXT NOT NULL DEFAULT '',
  importance TEXT NOT NULL DEFAULT 'medium'
    CHECK (importance IN ('low', 'medium', 'high')),
  resolved BOOLEAN NOT NULL DEFAULT FALSE,
  -- How many times this misconception has been re-observed. Drives the
  -- review nudge ordering in the guided-learning workspace.
  occurrence_count INTEGER NOT NULL DEFAULT 1 CHECK (occurrence_count >= 1),
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  -- Dedupe key for re-observations.
  --
  -- A plain UNIQUE (learner_id, subject_id, topic, node_id) would not work:
  -- `node_id` is nullable for subject-level misconceptions, and NULLs never
  -- compare equal in a unique index, so those rows would never conflict and
  -- re-diagnosing the same gap would insert a duplicate every time. Coalescing
  -- node_id to '' in a stored generated column makes the constraint fire for
  -- both shapes. lower(btrim(...)) is IMMUTABLE, which generated columns require.
  dedupe_key TEXT GENERATED ALWAYS AS (
    COALESCE(node_id, '') || '|' || lower(btrim(topic))
  ) STORED,
  CONSTRAINT misconceptions_dedupe_key UNIQUE (learner_id, subject_id, dedupe_key)
);

CREATE INDEX IF NOT EXISTS idx_misconceptions_learner_id
  ON misconceptions(learner_id, resolved, importance);
CREATE INDEX IF NOT EXISTS idx_misconceptions_node_id ON misconceptions(node_id);

-- ============================================================
-- learner_teaching_prefs — cross-subject shared memory (Study-Mate MEMORY.md)
--
-- Four fixed sections. Every field is nullable/empty by default; the layer is
-- loaded into prompt context with higher precedence than generic guidance.
-- ============================================================

CREATE TABLE IF NOT EXISTS learner_teaching_prefs (
  learner_id TEXT PRIMARY KEY,
  -- "我是谁" — existing skills, per-domain level
  identity_summary TEXT NOT NULL DEFAULT '',
  existing_skills TEXT[] NOT NULL DEFAULT '{}',
  domain_levels JSONB NOT NULL DEFAULT '{}'::jsonb,
  -- "教学偏好" — pedagogy that works / that annoys the learner
  teaching_style TEXT NOT NULL DEFAULT '',
  effective_methods TEXT[] NOT NULL DEFAULT '{}',
  ineffective_methods TEXT[] NOT NULL DEFAULT '{}',
  example_preference TEXT NOT NULL DEFAULT '',
  -- "学习习惯" — available time, pace, recurring sticking points
  available_hours_per_week DOUBLE PRECISION NOT NULL DEFAULT 0
    CHECK (available_hours_per_week >= 0),
  pace TEXT NOT NULL DEFAULT '',
  common_sticking_points TEXT[] NOT NULL DEFAULT '{}',
  -- "跨科目观察" — cross-subject observations
  cross_subject_observations TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- Deliberately NO classroom backfill here.
--
-- An earlier revision of this file inserted a `learning_subjects` row per
-- classroom, on the theory that the curriculum could be filled in afterwards.
-- That was wrong, and it shipped to production before it was caught:
--
--   * SQL cannot derive a curriculum. The rows it created had zero nodes and
--     zero edges, so every learner's roadmap rendered permanently empty while
--     the subject row claimed a path existed.
--   * The slug was built with `regexp_replace(subject, '[^a-zA-Z0-9]+', '-')`,
--     which yields 'ai-' for the subject "AI 课堂" — a trailing separator that
--     violates SLUG_PATTERN in schema.ts. A later runtime bootstrap computing the
--     correct slug 'ai' would then have inserted a SECOND subject for the same
--     learner instead of updating the existing one.
--
-- A learning subject is only meaningful together with its curriculum, and the
-- curriculum is derived by curriculumFromClassroom() in
-- src/lib/learning-path/bootstrap.ts. So the backfill lives in application
-- code, where it can call the real derivation:
--
--     npm run db:backfill-learning-paths
--
-- That script is idempotent (ids are derived, writes are upserts) and is also
-- the correct way to populate subjects for classrooms generated before this
-- feature existed.
-- ============================================================