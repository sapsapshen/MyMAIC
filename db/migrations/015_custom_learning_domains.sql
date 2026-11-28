-- User-defined learning domains live beside the curated list. Each entry is
-- { id, groupId, label, description } and is selected through the same
-- preferred_domains array, so the practice dropdown can include it without a
-- second join.
ALTER TABLE app_users
  ADD COLUMN IF NOT EXISTS custom_domains JSONB NOT NULL DEFAULT '[]'::jsonb;
