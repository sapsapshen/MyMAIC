-- Preferred practice/learning domains chosen at sign-up and editable in Settings.
-- Stored as an array of learning-domain ids; an empty array means "show all presets".
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS preferred_domains JSONB NOT NULL DEFAULT '[]'::jsonb;
