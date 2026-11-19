-- 010_analytics_events.sql
--
-- 埋点事件表。契约见 contracts/api.md「POST /api/events」一节，验收见 qa/run.mjs EV-01..EV-09。
--
-- 设计口径：
--   1. purchase 只能由支付回调在服务端写（source = 'server'），客户端直送一律 400 拒；
--   2. 只有 user_id / anon_id 两个标识，不存 IP、UA、邮箱；
--   3. dedupe_key 唯一：支付回调重放 / 客户端 event_id 重发都不会产生第二行。
--      可空（NULL 不参与唯一冲突），所以普通事件不需要去重键。
CREATE TABLE IF NOT EXISTS analytics_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  user_id TEXT,
  anon_id TEXT,
  props JSONB NOT NULL DEFAULT '{}'::jsonb,
  source TEXT NOT NULL CHECK (source IN ('client', 'server')),
  dedupe_key TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 按事件名回看最近事件（运营/排查用）
CREATE INDEX IF NOT EXISTS idx_analytics_events_name_created_at
  ON analytics_events(name, created_at DESC);

-- 按人回看：登录用户
CREATE INDEX IF NOT EXISTS idx_analytics_events_user_id_created_at
  ON analytics_events(user_id, created_at DESC)
  WHERE user_id IS NOT NULL;

-- 按人回看：匿名用户
CREATE INDEX IF NOT EXISTS idx_analytics_events_anon_id_created_at
  ON analytics_events(anon_id, created_at DESC)
  WHERE anon_id IS NOT NULL;
