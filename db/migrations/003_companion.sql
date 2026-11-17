-- 003_companion.sql
--
-- Study-Mate 学习伴侣 Agent：运行日志 + 状态快照 + 进化版本台账。
--
-- 设计要点（承 002 的约定，勿回退）：
--   * 枚举列只存英文 ASCII；中文只存在于呈现层（src/lib/companion/copy.ts）。
--   * 显式"不间断"证据 = seq 单调 + prev_hash 哈希链。
--   * 唯一真相是 append-only JSONL 文件（承 PenguinHarness §0/§8「文件即真相」），
--     本表是它的可查询镜像，用于状态推导与 UI 读取。
--
-- 幂等：全部 IF NOT EXISTS，可重复执行。

-- ============================================================
-- companion_events — 显式运行日志（文件镜像）
-- ============================================================
CREATE TABLE IF NOT EXISTS companion_events (
  id          TEXT PRIMARY KEY,                 -- evt_<uuid>
  learner_id  TEXT NOT NULL,                    -- '*' 表示系统级事件
  seq         BIGINT NOT NULL,                  -- 每个 learner 内单调 +1，证明"未断档"
  at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  kind        TEXT NOT NULL,                    -- runtime.* / presence.* / signal.* / state.* / nudge.* / evolution.*
  phase       TEXT,                             -- 进化阶段，仅 evolution.* 使用
  source      TEXT NOT NULL DEFAULT 'heartbeat'
              CHECK (source IN ('heartbeat','presence','signal','nudge','evolution','runtime')),
  payload     JSONB NOT NULL DEFAULT '{}'::jsonb,
  prev_hash   TEXT,                             -- 上一行 hash（哈希链）
  hash        TEXT NOT NULL,                    -- sha256(prev_hash|seq|at|kind|canonical(payload))
  run_id      TEXT,                             -- 与 evolve 的 run_id 对齐，跨链路回溯
  UNIQUE (learner_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_companion_events_learner_at
  ON companion_events(learner_id, at DESC);
CREATE INDEX IF NOT EXISTS idx_companion_events_kind
  ON companion_events(kind, at DESC);

-- ============================================================
-- companion_state_snapshots — 推导出的 LearningState（仅变化时落库）
-- ============================================================
CREATE TABLE IF NOT EXISTS companion_state_snapshots (
  id              TEXT PRIMARY KEY,
  learner_id      TEXT NOT NULL,
  at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  engagement      TEXT NOT NULL
                  CHECK (engagement IN ('focused','idle','away','returning','offline')),
  presence_state  TEXT NOT NULL DEFAULT 'offline'
                  CHECK (presence_state IN ('online','idle','away','offline')),
  subject_id      TEXT,
  node_id         TEXT,
  weakest_node_id TEXT,
  due_review      JSONB NOT NULL DEFAULT '[]'::jsonb,
  momentum        INTEGER NOT NULL DEFAULT 0
                  CHECK (momentum BETWEEN -100 AND 100),
  session_minutes INTEGER NOT NULL DEFAULT 0,
  suggested_action JSONB NOT NULL DEFAULT '{}'::jsonb,
  payload         JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_companion_states_learner_at
  ON companion_state_snapshots(learner_id, at DESC);

-- ============================================================
-- companion_agent_versions — 运行时可见的进化版本台账（镜像 evolve/snapshots）
-- ============================================================
CREATE TABLE IF NOT EXISTS companion_agent_versions (
  agent_id     TEXT NOT NULL,
  version      INTEGER NOT NULL,
  file_hash    TEXT NOT NULL,                  -- AGENTS.md + skills 合并 hash
  captured_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  changed_note TEXT NOT NULL DEFAULT '',
  run_id       TEXT,
  PRIMARY KEY (agent_id, version)
);
