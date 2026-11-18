// 绑定模板：把三条性质接到 MyMAIC 的真实实现上。复制成 adapters.mymaic.mjs 后填 TODO，
// 然后 `node qa/property/run-property.mjs --bind ./qa/property/adapters.mymaic.mjs`，
// 把原始输出（含 seed 和反例）贴给质检。
//
// 要求：这里的每个函数必须调用**仓库里真实的模块**，不许在适配器里重新实现一遍逻辑——
// 在适配器里写逻辑等于自己给自己判分，质检会看这个文件。

export default {
  // 真实来源：额度扣减（credit_consumptions / credit_grants 的扣减路径）
  // TODO: 用真实函数实现，输入输出保持下面的形状
  deduct({ balanceCents, amountsCents }) {
    throw new Error('TODO: bind to real deduction path');
    // 期望返回 { remainingCents, consumedCents: number[] }
  },

  // 真实来源：支付回调 → 发券（按 order_id 唯一，回调重放不得重复发券）
  // TODO: 直接调用真实回调处理函数（可以 mock provider 签名校验，但不能 mock 发券与幂等逻辑）
  grantOnce({ orderId, calls }) {
    throw new Error('TODO: bind to real webhook -> grant path');
    // 期望返回 { grants: string[] }：每次真正发出券就在数组里加一个 id
  },

  // 真实来源：账本写入的序列化逻辑（runtime / companion ledger 的 JSON 行）
  // TODO: 用真实的序列化函数，不要用 JSON.stringify 自己拼
  ledgerRoundTrip(event) {
    throw new Error('TODO: bind to real ledger serializer');
    // 期望返回 { first, second }：first = 首次序列化结果，second = 反序列化后再序列化的结果
  }
};
