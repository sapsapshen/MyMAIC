-- 008: 单节课付费包（prepaid credits）
-- 目的：在 ¥199/¥49 订阅之外，提供一个能立刻成交的低价入口。
-- 设计：credit_packs 是商品，credit_grants 是按订单发放的额度（order_id 唯一，保证回调重放不重复发券），
--       credit_consumptions 是扣减流水。权益不进 session 令牌，实时按余额判定，避免令牌过期带来的延迟。

CREATE TABLE IF NOT EXISTS credit_packs (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'CNY',
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  credits INTEGER NOT NULL CHECK (credits > 0),
  valid_days INTEGER NOT NULL DEFAULT 30 CHECK (valid_days > 0),
  kind TEXT NOT NULL DEFAULT 'classroom' CHECK (kind IN ('classroom')),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS credit_grants (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  order_id TEXT UNIQUE REFERENCES payment_orders(id) ON DELETE SET NULL,
  pack_id TEXT REFERENCES credit_packs(id) ON DELETE SET NULL,
  kind TEXT NOT NULL DEFAULT 'classroom',
  granted INTEGER NOT NULL CHECK (granted > 0),
  remaining INTEGER NOT NULL CHECK (remaining >= 0),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_credit_grants_user_kind
  ON credit_grants(user_id, kind, remaining, expires_at);

CREATE TABLE IF NOT EXISTS credit_consumptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  grant_id TEXT NOT NULL REFERENCES credit_grants(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL DEFAULT 1 CHECK (amount > 0),
  reason TEXT NOT NULL,
  reference TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_credit_consumptions_user
  ON credit_consumptions(user_id, created_at DESC);

-- 订单现在既可能买订阅（plan_id），也可能买额度包（pack_id）。
ALTER TABLE payment_orders ALTER COLUMN plan_id DROP NOT NULL;
ALTER TABLE payment_orders ADD COLUMN IF NOT EXISTS pack_id TEXT REFERENCES credit_packs(id) ON DELETE SET NULL;
ALTER TABLE payment_orders ADD COLUMN IF NOT EXISTS credit_units INTEGER;

INSERT INTO credit_packs (id, code, name, description, currency, amount_minor, credits, valid_days, kind, active, sort_order)
VALUES
  ('pack_single_lesson', 'single-lesson', '单节课', '生成 1 节完整课堂（含讲义与练习单），30 天内有效', 'CNY', 1990, 1, 30, 'classroom', TRUE, 10),
  ('pack_five_lessons', 'five-lessons', '5 节课', '生成 5 节完整课堂，单节约 ¥15.8，30 天内有效', 'CNY', 7900, 5, 30, 'classroom', TRUE, 20),
  ('pack_twenty_lessons', 'twenty-lessons', '20 节课', '生成 20 节完整课堂，单节约 ¥9.95，90 天内有效', 'CNY', 19900, 20, 90, 'classroom', TRUE, 30)
ON CONFLICT (id) DO NOTHING;
