-- 数电票（全面数字化电子发票）开票申请。
-- 采购流程（学校 / 机构）需要抬头 + 税号开票，没有这张表就无法承接。
-- 状态机：pending（已登记待开）→ issued（已开出）→ canceled（作废）。
-- 实际开票走线下税控流程；这里负责收集与追踪申请本身。

CREATE TABLE IF NOT EXISTS billing_invoices (
  id           TEXT PRIMARY KEY,
  order_id     TEXT NOT NULL REFERENCES payment_orders(id) ON DELETE CASCADE,
  user_id      TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending', 'issued', 'canceled')),
  title_type   TEXT NOT NULL DEFAULT 'company'
               CHECK (title_type IN ('personal', 'company')),
  buyer_title  TEXT NOT NULL,
  tax_id       TEXT,
  email        TEXT NOT NULL,
  amount_minor INTEGER NOT NULL,
  currency     TEXT NOT NULL,
  remark       TEXT,
  issued_at    TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS billing_invoices_user_idx ON billing_invoices (user_id, created_at DESC);
