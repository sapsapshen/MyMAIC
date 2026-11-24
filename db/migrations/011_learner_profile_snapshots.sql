-- 011_learner_profile_snapshots.sql
--
-- 学习者画像快照：`src/lib/server/learner-profile.ts` 的第二层缓存。
--
-- 设计口径（与派单一致）：
--   1. 进程内 Map 是第一层（TTL 默认 60 秒，`LEARNER_PROFILE_TTL_MS` 可覆盖）；
--      本表是重启后仍然有效的第二层，避免每个生成点冷启动都重查三张表。
--   2. `payload` 存**聚合后的三源原始数据**（prefs / misconceptions / graph），
--      不存拼接好的 prompt 文本：文本随 UI 语言变化，读完再由 buildLearnerContext 生成。
--   3. `invalidated_at` 是失效标记，不是删除：写行为发生时标记过期，下次读会重新聚合并覆盖。
--   4. 与 `companion_state_snapshots`（003）语义不同，**不复用**：那张表是伴侣 agent 的状态镜像，
--      全仓 0 处使用；本表只服务画像缓存。
--
-- 幂等：`CREATE TABLE IF NOT EXISTS` / `CREATE INDEX IF NOT EXISTS`，重复执行不报错。
CREATE TABLE IF NOT EXISTS learner_profile_snapshots (
  learner_id TEXT PRIMARY KEY,
  payload JSONB NOT NULL,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  version INTEGER NOT NULL DEFAULT 1,
  invalidated_at TIMESTAMPTZ
);

-- 排查用：看最近有哪些画像被重算（也用于「TTL 是否在生效」的观测）。
CREATE INDEX IF NOT EXISTS idx_learner_profile_snapshots_computed_at
  ON learner_profile_snapshots(computed_at DESC);

-- 失效标记查找：写行为之后按 learner 标过期。
CREATE INDEX IF NOT EXISTS idx_learner_profile_snapshots_invalidated_at
  ON learner_profile_snapshots(invalidated_at)
  WHERE invalidated_at IS NOT NULL;
