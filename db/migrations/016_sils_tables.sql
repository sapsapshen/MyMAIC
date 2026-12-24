-- SILS (超智空间) tables in MyMAIC PostgreSQL. Pure-Next single-process merge.

CREATE TABLE IF NOT EXISTS sils_entries (
  seq BIGSERIAL PRIMARY KEY,
  id TEXT UNIQUE NOT NULL,
  chapter TEXT NOT NULL,
  user_id TEXT NOT NULL,
  user_name TEXT NOT NULL,
  kind TEXT NOT NULL,
  text TEXT NOT NULL DEFAULT '',
  quote TEXT NOT NULL DEFAULT '',
  block INTEGER NOT NULL DEFAULT 0,
  start_pos INTEGER NOT NULL DEFAULT 0,
  end_pos INTEGER NOT NULL DEFAULT 0,
  created BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS sils_entries_chapter_seq ON sils_entries(chapter, seq DESC);
CREATE INDEX IF NOT EXISTS sils_entries_user_created ON sils_entries(user_id, created);

CREATE TABLE IF NOT EXISTS sils_wishes (
  seq BIGSERIAL PRIMARY KEY,
  id TEXT UNIQUE NOT NULL,
  user_id TEXT NOT NULL,
  user_name TEXT NOT NULL,
  text TEXT NOT NULL,
  created BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS sils_wishes_seq ON sils_wishes(seq DESC);

CREATE TABLE IF NOT EXISTS sils_exercise_progress (
  user_id TEXT NOT NULL,
  chapter TEXT NOT NULL,
  exercise TEXT NOT NULL,
  code TEXT NOT NULL DEFAULT '',
  passed INTEGER NOT NULL DEFAULT 0,
  score DOUBLE PRECISION NOT NULL DEFAULT 0,
  self_assessed TEXT NOT NULL DEFAULT '',
  attempts INTEGER NOT NULL DEFAULT 0,
  updated BIGINT NOT NULL,
  PRIMARY KEY (user_id, chapter, exercise)
);
CREATE INDEX IF NOT EXISTS sils_progress_user_updated ON sils_exercise_progress(user_id, updated DESC);

CREATE TABLE IF NOT EXISTS sils_progress_writes (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS sils_progress_writes_user_created ON sils_progress_writes(user_id, created);

CREATE TABLE IF NOT EXISTS sils_leads (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  org TEXT NOT NULL DEFAULT '',
  size TEXT NOT NULL DEFAULT '',
  interest TEXT NOT NULL DEFAULT 'other',
  note TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'new',
  visitor_hash TEXT NOT NULL DEFAULT '',
  created BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS sils_leads_created ON sils_leads(created DESC);
CREATE INDEX IF NOT EXISTS sils_leads_visitor_created ON sils_leads(visitor_hash, created);

CREATE TABLE IF NOT EXISTS sils_grade_calls (
  id TEXT PRIMARY KEY,
  quota_hash TEXT NOT NULL,
  created BIGINT NOT NULL,
  outcome TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS sils_grade_calls_quota_created ON sils_grade_calls(quota_hash, created);

CREATE TABLE IF NOT EXISTS sils_analytics_page_daily (
  day TEXT NOT NULL,
  page TEXT NOT NULL,
  pv BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (day, page)
);
CREATE TABLE IF NOT EXISTS sils_analytics_visitor_daily (
  day TEXT NOT NULL,
  page TEXT NOT NULL,
  visitor_hash TEXT NOT NULL,
  PRIMARY KEY (day, page, visitor_hash)
);
CREATE TABLE IF NOT EXISTS sils_analytics_visitor_all (
  visitor_hash TEXT PRIMARY KEY,
  first_day TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sils_analytics_site_hourly (
  hour TEXT PRIMARY KEY,
  pv BIGINT NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS sils_analytics_visitor_hourly (
  hour TEXT NOT NULL,
  visitor_hash TEXT NOT NULL,
  PRIMARY KEY (hour, visitor_hash)
);
