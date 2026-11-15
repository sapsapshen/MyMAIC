-- 007_organization_acceptance.sql
--
-- 机构（学校 / 院系 / 培训机构 / 企业）席位与验收报告。
--
-- 为什么单独建表而不是复用 billing_plans.audience：
--   audience 只是"教师价 / 学生价"的分层标签，不能承载席位、有效期与
--   验收结论。成交过的机构客户需要一个可续费的实体，否则续约只能靠邮件。
--
-- 席位语义（勿放宽）：
--   seat_quota 统计的是 status='assigned' 的成员数，revoked 不占位；
--   这样"离职教师"不会继续吃掉机构的额度。
--
-- 验收报告：
--   metrics 与 coverage 一起落库。coverage 明确记录哪些指标真的算出来了、
--   哪些当前无数据源 —— 报告不能把"没接的埋点"说成"机构没用起来"。
--
-- 幂等：全部 IF NOT EXISTS，可重复执行。枚举列只存英文 ASCII。

CREATE TABLE IF NOT EXISTS organizations (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  org_type      TEXT NOT NULL CHECK (org_type IN ('school', 'department', 'training_institute', 'enterprise')),
  contact_email TEXT NOT NULL DEFAULT '',
  plan_code     TEXT NOT NULL DEFAULT 'org-standard',
  seat_quota    INTEGER NOT NULL DEFAULT 0 CHECK (seat_quota >= 0),
  status        TEXT NOT NULL DEFAULT 'trial' CHECK (status IN ('trial', 'active', 'expired')),
  valid_from    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  valid_until   TIMESTAMPTZ,
  notes         TEXT NOT NULL DEFAULT '',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_organizations_status ON organizations(status);

CREATE TABLE IF NOT EXISTS organization_members (
  id          TEXT PRIMARY KEY,
  org_id      TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id     TEXT REFERENCES app_users(id) ON DELETE SET NULL,
  -- 席位可以先发给还没注册的人，首次登录前用邮箱占位。
  email       TEXT NOT NULL,
  display_name TEXT NOT NULL DEFAULT '',
  role        TEXT NOT NULL CHECK (role IN ('admin', 'teacher', 'student')),
  status      TEXT NOT NULL DEFAULT 'assigned' CHECK (status IN ('assigned', 'revoked')),
  assigned_by TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at  TIMESTAMPTZ,
  UNIQUE (org_id, email)
);

CREATE INDEX IF NOT EXISTS idx_organization_members_org_status
  ON organization_members(org_id, status);
CREATE INDEX IF NOT EXISTS idx_organization_members_user ON organization_members(user_id);

CREATE TABLE IF NOT EXISTS acceptance_reports (
  id           TEXT PRIMARY KEY,
  org_id       TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  period_start TIMESTAMPTZ NOT NULL,
  period_end   TIMESTAMPTZ NOT NULL,
  -- pass / conditional / fail 对应采购文件里的"验收合格 / 挂待定项 / 不合格"。
  verdict      TEXT NOT NULL CHECK (verdict IN ('pass', 'conditional', 'fail')),
  metrics      JSONB NOT NULL DEFAULT '{}'::jsonb,
  coverage     JSONB NOT NULL DEFAULT '{}'::jsonb,
  status       TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'issued')),
  notes        TEXT NOT NULL DEFAULT '',
  issued_by    TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (org_id, period_start, period_end)
);

CREATE INDEX IF NOT EXISTS idx_acceptance_reports_org_period
  ON acceptance_reports(org_id, period_end DESC);
