-- 009: 回补要能记账
-- 原来 refundCredit 只把 remaining 加回去，不写流水，导致「流水合计 > 实际交付」，
-- 流水表失去审计价值。这里把 amount 的约束从「必须为正」放宽为「不得为零」，
-- 回补写 -1 的一条，流水用正负号表达方向。
ALTER TABLE credit_consumptions DROP CONSTRAINT IF EXISTS credit_consumptions_amount_check;
ALTER TABLE credit_consumptions
  ADD CONSTRAINT credit_consumptions_amount_check CHECK (amount <> 0);
