CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app_users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT,
  preferred_language TEXT NOT NULL DEFAULT 'en-US',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app_roles (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app_permissions (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id TEXT NOT NULL REFERENCES app_roles(id) ON DELETE CASCADE,
  permission_id TEXT NOT NULL REFERENCES app_permissions(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS user_roles (
  user_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  role_id TEXT NOT NULL REFERENCES app_roles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, role_id)
);

CREATE TABLE IF NOT EXISTS user_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON user_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_expires_at ON user_sessions(expires_at);

CREATE TABLE IF NOT EXISTS billing_plans (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  audience TEXT NOT NULL CHECK (audience IN ('teacher', 'student')),
  interval_unit TEXT NOT NULL CHECK (interval_unit IN ('month')),
  currency TEXT NOT NULL DEFAULT 'CNY',
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payment_orders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL REFERENCES billing_plans(id) ON DELETE RESTRICT,
  provider TEXT NOT NULL CHECK (provider IN ('paypal', 'alipay', 'wechat')),
  status TEXT NOT NULL CHECK (status IN ('pending', 'paid', 'failed', 'canceled')),
  amount_minor INTEGER NOT NULL,
  currency TEXT NOT NULL,
  checkout_url TEXT,
  external_order_id TEXT,
  provider_reference TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payment_orders_user_id ON payment_orders(user_id);
CREATE INDEX IF NOT EXISTS idx_payment_orders_status ON payment_orders(status);
CREATE INDEX IF NOT EXISTS idx_payment_orders_external_order_id ON payment_orders(external_order_id);

CREATE TABLE IF NOT EXISTS billing_subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL REFERENCES billing_plans(id) ON DELETE RESTRICT,
  provider TEXT NOT NULL CHECK (provider IN ('paypal', 'alipay', 'wechat')),
  status TEXT NOT NULL CHECK (status IN ('active', 'past_due', 'canceled', 'incomplete')),
  external_subscription_id TEXT,
  current_period_start TIMESTAMPTZ NOT NULL,
  current_period_end TIMESTAMPTZ NOT NULL,
  cancel_at_period_end BOOLEAN NOT NULL DEFAULT FALSE,
  canceled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_billing_subscriptions_user_id ON billing_subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_billing_subscriptions_status ON billing_subscriptions(status);

CREATE TABLE IF NOT EXISTS payment_webhook_events (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL CHECK (provider IN ('paypal', 'alipay', 'wechat')),
  external_event_id TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider, external_event_id)
);

CREATE TABLE IF NOT EXISTS classrooms (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  subject TEXT NOT NULL,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_classrooms_owner_user_id ON classrooms(owner_user_id);

INSERT INTO app_roles (id, code, name)
VALUES
  ('role_teacher', 'teacher', 'Teacher'),
  ('role_student', 'student', 'Student'),
  ('role_admin', 'admin', 'Administrator')
ON CONFLICT (id) DO NOTHING;

INSERT INTO app_permissions (id, code, description)
VALUES
  ('perm_teacher_workspace', 'teacher.workspace', 'Access teacher workspace and generation surfaces'),
  ('perm_student_workspace', 'student.workspace', 'Access mentor workspace and learning surfaces'),
  ('perm_billing_manage', 'billing.manage', 'View and manage billing state'),
  ('perm_admin_manage', 'admin.manage', 'Administrative control')
ON CONFLICT (id) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
VALUES
  ('role_teacher', 'perm_teacher_workspace'),
  ('role_teacher', 'perm_billing_manage'),
  ('role_student', 'perm_student_workspace'),
  ('role_student', 'perm_billing_manage'),
  ('role_admin', 'perm_teacher_workspace'),
  ('role_admin', 'perm_student_workspace'),
  ('role_admin', 'perm_billing_manage'),
  ('role_admin', 'perm_admin_manage')
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO billing_plans (id, code, audience, interval_unit, currency, amount_minor, name, description)
VALUES
  ('plan_teacher_monthly', 'teacher-monthly', 'teacher', 'month', 'CNY', 19900, 'Teacher Monthly', 'Monthly teacher subscription for generation, orchestration, and review tools'),
  ('plan_student_monthly', 'student-monthly', 'student', 'month', 'CNY', 4900, 'Student Monthly', 'Monthly student subscription for mentor, diagnosis, and practice tools')
ON CONFLICT (id) DO UPDATE
SET
  amount_minor = EXCLUDED.amount_minor,
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  active = TRUE,
  updated_at = NOW();