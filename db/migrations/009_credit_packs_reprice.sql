-- 009: 课包改价 + 教师轻量月付
-- 定价口径：¥19.9/单节、¥79/12 节、¥199/20 节；5 节课包停售（保留历史订单引用）。
-- 教师分两档：¥99/月（非定制、认证教师自助）与 ¥199/月（含定制支持）。
-- 所有写入都是幂等 upsert，可重复执行。

INSERT INTO credit_packs (id, code, name, description, currency, amount_minor, credits, valid_days, kind, active, sort_order)
VALUES
  ('pack_single_lesson', 'single-lesson', '单节课', '生成 1 节完整课堂（含讲义与练习单），30 天内有效', 'CNY', 1990, 1, 30, 'classroom', TRUE, 10),
  ('pack_twelve_lessons', 'twelve-lessons', '12 节课', '生成 12 节完整课堂，单节约 ¥6.58，60 天内有效', 'CNY', 7900, 12, 60, 'classroom', TRUE, 20),
  ('pack_twenty_lessons', 'twenty-lessons', '20 节课', '生成 20 节完整课堂，单节约 ¥9.95，90 天内有效', 'CNY', 19900, 20, 90, 'classroom', TRUE, 30)
ON CONFLICT (id) DO UPDATE SET
  code = EXCLUDED.code,
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  currency = EXCLUDED.currency,
  amount_minor = EXCLUDED.amount_minor,
  credits = EXCLUDED.credits,
  valid_days = EXCLUDED.valid_days,
  kind = EXCLUDED.kind,
  active = EXCLUDED.active,
  sort_order = EXCLUDED.sort_order,
  updated_at = NOW();

-- 不要删除旧的 5 节课包：payment_orders / credit_grants 可能仍引用它。
UPDATE credit_packs
SET active = FALSE, updated_at = NOW()
WHERE code = 'five-lessons';

INSERT INTO billing_plans (id, code, audience, interval_unit, currency, amount_minor, name, description, active)
VALUES
  ('plan_teacher_lite', 'teacher-lite-monthly', 'teacher', 'month', 'CNY', 9900,
   'Teacher Lite', 'Non-customized monthly plan for certified teachers: lesson generation, mentoring, and classroom workflows without implementation support.', TRUE),
  ('plan_teacher_pro', 'teacher-monthly', 'teacher', 'month', 'CNY', 19900,
   'Teacher Pro', 'Full monthly access including custom support, classroom orchestration, and lesson generation.', TRUE)
ON CONFLICT (code) DO UPDATE SET
  audience = EXCLUDED.audience,
  interval_unit = EXCLUDED.interval_unit,
  currency = EXCLUDED.currency,
  amount_minor = EXCLUDED.amount_minor,
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  active = EXCLUDED.active,
  updated_at = NOW();
