-- 014: classroom quiz attempts and public share links.
-- `practice_attempts` is keyed to a learning-path node, which a classroom quiz
-- does not have. Counting quiz answers needs its own table, otherwise the
-- dashboard's "practice attempts" stays at zero forever.

CREATE TABLE IF NOT EXISTS classroom_quiz_attempts (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  classroom_id TEXT NOT NULL,
  score DOUBLE PRECISION NOT NULL DEFAULT 0,
  total_points DOUBLE PRECISION NOT NULL DEFAULT 0,
  percentage INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_quiz_attempts_learner
  ON classroom_quiz_attempts(learner_id, created_at DESC);

ALTER TABLE classrooms ADD COLUMN IF NOT EXISTS share_token TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_classrooms_share_token
  ON classrooms(share_token) WHERE share_token IS NOT NULL;
