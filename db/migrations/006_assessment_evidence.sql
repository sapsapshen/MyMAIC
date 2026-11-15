-- 006_assessment_evidence.sql
--
-- AI 抗性测评（Assessment）与过程证据（Evidence Chain）。
--
-- 为什么需要这三张表（承可决策版报告 P0-1）：
--   * 课后作业已可被 AI 一次性完成，教师需要的不是"检测 AI"，而是
--     课堂内可完成、过程可留痕的替代测评。
--   * 证据必须能自证完整：沿用 003 的做法 —— 每个参与者一条单调 seq +
--     prev_hash 哈希链，任何一行被改写都会让链校验断裂。
--
-- 隐私边界（勿加回）：
--   * participant_ref 是教师/学生自报的标签（学号、昵称、分组名），
--     本模块不采集摄像头、人脸、注意力或任何行为监控数据。
--   * 唯一真相是这些行本身；报告是纯函数推导出来的，不落库，
--     这样重跑同一区间总能得到同一结论。
--
-- 幂等：全部 IF NOT EXISTS，可重复执行。枚举列只存英文 ASCII。

CREATE TABLE IF NOT EXISTS assessment_plans (
  id               TEXT PRIMARY KEY,
  owner_user_id    TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  classroom_id     TEXT,
  room_code        TEXT NOT NULL UNIQUE,
  title            TEXT NOT NULL,
  subject          TEXT NOT NULL DEFAULT '',
  kind             TEXT NOT NULL CHECK (kind IN ('in_class_process', 'draft_chain', 'oral_probe')),
  duration_minutes INTEGER NOT NULL DEFAULT 20
                   CHECK (duration_minutes > 0 AND duration_minutes <= 240),
  -- AssessmentItem[]：题干、期望产物、限时、AI 政策、评分要点、追问。
  items            JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- 整卷默认的 AI 使用政策；单个 item 可以在 items 里覆盖。
  ai_policy        TEXT NOT NULL DEFAULT 'disclose'
                   CHECK (ai_policy IN ('forbidden', 'disclose', 'allowed_cite')),
  status           TEXT NOT NULL DEFAULT 'draft'
                   CHECK (status IN ('draft', 'published', 'closed')),
  -- 'template' 表示没有可用 LLM 或 LLM 输出不合契约，走了确定性兜底。
  generated_by     TEXT NOT NULL CHECK (generated_by IN ('llm', 'template')),
  warnings         JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_assessment_plans_owner_updated
  ON assessment_plans(owner_user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_assessment_plans_status ON assessment_plans(status);

-- ============================================================
-- assessment_responses — 学生分步提交的追加式修订流水
--
-- 每次保存都插入新行（revision_no 递增），不就地改写：草稿链的
-- "改了 4 次、每次相隔多久"本身就是要交付的证据，就地 UPDATE 会让
-- 哈希链失去意义。读最新稿用 DISTINCT ON (participant_ref, step_index)。
-- ============================================================
CREATE TABLE IF NOT EXISTS assessment_responses (
  id               TEXT PRIMARY KEY,
  plan_id          TEXT NOT NULL REFERENCES assessment_plans(id) ON DELETE CASCADE,
  participant_ref  TEXT NOT NULL,
  step_index       INTEGER NOT NULL CHECK (step_index >= 0),
  revision_no      INTEGER NOT NULL DEFAULT 1 CHECK (revision_no >= 1),
  content          TEXT NOT NULL DEFAULT '',
  -- started_at 由服务端在该步骤第一次落库时写入，之后不随修订改变：
  -- 客户端时钟可以伪造，而"限时内完成"正是这份证据的核心主张。
  started_at       TIMESTAMPTZ NOT NULL,
  submitted_at     TIMESTAMPTZ NOT NULL,
  -- {used: boolean, tools: string[], notes: string}
  ai_declaration   JSONB NOT NULL DEFAULT '{"used": false, "tools": [], "notes": ""}'::jsonb,
  seq              BIGINT NOT NULL,
  prev_hash        TEXT,
  hash             TEXT NOT NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (plan_id, participant_ref, seq)
);

CREATE INDEX IF NOT EXISTS idx_assessment_responses_plan_participant
  ON assessment_responses(plan_id, participant_ref, step_index, seq DESC);

-- ============================================================
-- assessment_observations — 教师现场追问记录（口头证据）
-- ============================================================
CREATE TABLE IF NOT EXISTS assessment_observations (
  id               TEXT PRIMARY KEY,
  plan_id          TEXT NOT NULL REFERENCES assessment_plans(id) ON DELETE CASCADE,
  participant_ref  TEXT NOT NULL,
  item_id          TEXT NOT NULL,
  verdict          TEXT NOT NULL CHECK (verdict IN ('independent', 'assisted', 'unable', 'absent')),
  note             TEXT NOT NULL DEFAULT '',
  recorded_by      TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- 同一参与者的同一道题只保留最新一次口径；历史追问写进 note。
  UNIQUE (plan_id, participant_ref, item_id)
);

CREATE INDEX IF NOT EXISTS idx_assessment_observations_plan
  ON assessment_observations(plan_id, participant_ref);
