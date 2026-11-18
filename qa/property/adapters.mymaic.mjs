// 把质检的三条性质绑到 MyMAIC 的**真实模块**上。
// 运行（仓库根目录）：
//   DATABASE_URL=<scratch 库> node --experimental-strip-types \
//     --import ./qa/property/register-loader.mjs \
//     qa/property/run-property.mjs --bind ./qa/property/adapters.mymaic.mjs
//
// 绑定说明（质检会看这个文件，所以写清楚每一条到底调了谁）：
//   grantOnce       -> src/modules/billing/credits.ts  grantCreditsForOrder()（真实发券 + 幂等）
//   ledgerRoundTrip -> src/lib/server/companion/ledger.ts canonicalJson()（真实稳定序列化）
//   deduct          -> 未绑定，原因见文件末尾 P1-NOTE
//
// 数据库：默认指向 scratch 库（mymaic_proptest），绝不写生产库。

const PACK_ID = 'pack_single_lesson';
const USER_ID = 'qa-property-user';
const USER_EMAIL = 'qa-property@example.invalid';

const db = await import('../../src/modules/kernel/db.ts');
const credits = await import('../../src/modules/billing/credits.ts');
const ledger = await import('../../src/lib/server/companion/ledger.ts');

async function ensureUser() {
  await db.query(
    `INSERT INTO app_users(id, email, password_hash) VALUES ($1, $2, 'not-a-real-hash')
     ON CONFLICT (id) DO NOTHING`,
    [USER_ID, USER_EMAIL],
  );
}

export default {
  async grantOnce({ orderId, calls }) {
    await ensureUser();
    await db.query(
      `INSERT INTO payment_orders(id, user_id, provider, status, amount_minor, currency, pack_id)
       VALUES ($1, $2, 'alipay', 'pending', 1990, 'CNY', $3)
       ON CONFLICT (id) DO NOTHING`,
      [orderId, USER_ID, PACK_ID],
    );

    const accepted = [];
    for (let i = 0; i < calls; i += 1) {
      // 真实回调路径里的发券函数：同一 order 只会返回 true 一次
      const granted = await credits.grantCreditsForOrder({
        userId: USER_ID,
        orderId,
        packId: PACK_ID,
        provider: 'alipay',
      });
      if (granted) accepted.push(`${orderId}#call${i}`);
    }

    const rows = await db.query(
      `SELECT id FROM credit_grants WHERE order_id = $1 ORDER BY created_at`,
      [orderId],
    );
    return { grants: rows.rows.map((r) => r.id) };
  },

  ledgerRoundTrip(event) {
    // 真实序列化：ledger.ts 里落盘用的同一函数（key 排序、稳定输出）
    const first = ledger.canonicalJson(event);
    const second = ledger.canonicalJson(JSON.parse(first));
    return { first, second };
  },
};

// ---------------------------------------------------------------------------
// P1-NOTE：为什么 deduct 没有绑定
//
// 质检的 P1 模型是「一笔余额，按 amountsCents[] 分多次批量扣款」，期望返回
// { remainingCents, consumedCents[] }。MyMAIC 的真实扣减 API 不是这个形状：
//
//   credits.consumeCredit({ userId, kind, reason, reference }) -> grantId | null
//
// 它**每次只扣 1 份额度**（SELECT ... FOR UPDATE SKIP LOCKED + UPDATE remaining - 1），
// 没有批量扣 N 的入口，也没有金额(cents)概念——额度单位是「课次」。
//
// 要按 P1 的输入域跑，amountsCents 最大 200000，意味着单次用例最多 20 万次真实 DB 事务；
// 400 runs 下是千万级调用，不可能在合理时间跑完。若我在适配器里把它改成批量算术，
// 那就是「适配器里重写一遍逻辑」，正是质检明令不认的做法。
//
// 所以这里**不绑**，让 runner 报 UNBOUND（exit 1），而不是拿一个假实现换绿灯。
// 请质检二选一：
//   (a) P1 换成「额度单位」模型：给定 N 份额度，连续 consumeCredit M 次，
//       要求 remaining 永不为负、且成功次数 == min(N, M)、consumed + remaining == N；
//   (b) 或让仓库提供一个真正的批量扣减函数，我再绑。
// ---------------------------------------------------------------------------
