// 三条性质测试（质检的独立判分工具）。零依赖、带种子、可复现。
//
// 用法（在 MyMAIC 仓库根目录）：
//   node qa/property/run-property.mjs --bind ./qa/property/adapters.mymaic.mjs
//   node qa/property/run-property.mjs --self-test     # 自检：故意写错的实现必须被抓出来
//
// adapters 需要导出三个函数（保真绑定到仓库真实模块）：
//   deduct({ balanceCents, amountsCents })  -> { remainingCents, consumedCents[] }
//   grantOnce({ orderId, calls })           -> { grants: string[] }   // grants 里每次发券产生一个 id
//   ledgerRoundTrip(event)                  -> { first: string, second: string }  // 先序列化再反序列化再序列化
//
// 退出码：0 = 全部性质通过；1 = 有反例（打印种子与最小反例）；2 = 未绑定 / 绑定不完整。

import { pathToFileURL } from 'node:url';
import path from 'node:path';

const argv = process.argv.slice(2);
const arg = flag => { const i = argv.indexOf(flag); return i >= 0 ? argv[i + 1] : null; };
const MODE = argv.includes('--self-test') ? 'self' : 'bind';
const BIND = arg('--bind');
const RUNS = Number(arg('--runs') || 400);
const SEED = Number(arg('--seed') || 20261117);

// ---------- 确定性随机（mulberry32） ----------
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const int = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
const pick = (r, arr) => arr[int(r, 0, arr.length - 1)];
const id = (r, prefix) => prefix + int(r, 1, 1e9).toString(36) + int(r, 1, 1e9).toString(36);

// ---------- 性质 1：扣减后 remaining 永不为负 ----------
export async function property1Deduct(impl, r) {
  const balanceCents = int(r, 0, 500000) / 100 * 100; // 0..5000 元，分成
  const n = int(r, 1, 8);
  const amountsCents = Array.from({ length: n }, () => int(r, 1, 200000));
  const out = await impl({ balanceCents, amountsCents });
  const consumed = out.consumedCents || [];
  const violations = [];
  if (!Number.isFinite(out.remainingCents)) violations.push(`remaining 非数：${out.remainingCents}`);
  if (out.remainingCents < 0) violations.push(`remaining 为负：${out.remainingCents}`);
  if (out.remainingCents > balanceCents) violations.push(`remaining 超过初始余额：${out.remainingCents} > ${balanceCents}`);
  const sumConsumed = consumed.reduce((a, b) => a + b, 0);
  if (sumConsumed + out.remainingCents !== balanceCents) violations.push(`守恒被破坏：consumed ${sumConsumed} + remaining ${out.remainingCents} != ${balanceCents}`);
  if (consumed.some(c => c < 0)) violations.push('consumed 含负值');
  if (consumed.length > amountsCents.length) violations.push('消耗条数多于请求条数');
  return { violations, input: { balanceCents, amountsCents }, output: out };
}

// ---------- 性质 2：同一 order_id 重复回调只发一次券 ----------
export async function property2Idempotent(impl, r) {
  const orderId = id(r, 'order_');
  const calls = int(r, 2, 10);
  const out = await impl({ orderId, calls });
  const grants = out.grants || [];
  const violations = [];
  const unique = new Set(grants);
  if (unique.size !== grants.length) violations.push(`同一发券 id 出现多次：${grants.join(',')}`);
  if (grants.length !== 1) violations.push(`收到 ${calls} 次同一 order 回调，产生 ${grants.length} 次发券（应为 1）`);
  return { violations, input: { orderId, calls }, output: out };
}

// ---------- 性质 3：账本 JSON 序列化往返逐字节还原 ----------
export async function property3RoundTrip(impl, r) {
  const event = {
    id: id(r, 'evt_'),
    learnerId: pick(r, ['*', id(r, 'usr_')]),
    seq: int(r, 1, 2 ** 31),
    at: int(r, 1600000000000, 1800000000000) + int(r, 0, 999),
    kind: pick(r, ['runtime.tick', 'presence', 'credit.grant', 'order.paid', '中文事件名']),
    payload: {
      durMs: int(r, 0, 5000),
      tickIndex: int(r, 0, 500000),
      activeLearners: int(r, 0, 50),
      note: pick(r, ['', '含中文的备注', 'emoji 🧪', 'quote " and \\ backslash', 'nullish']),
      nested: { a: int(r, -1e6, 1e6), b: pick(r, [null, true, false, 0, 'x']) }
    }
  };
  const out = await impl(event);
  const violations = [];
  if (out.first !== out.second) violations.push('往返后字节不一致');
  if (typeof out.first !== 'string' || !out.first.length) violations.push('first 不是非空字符串');
  // 额外约束：必须是合法 JSON，且键顺序稳定（逐字节还原的充分条件）
  try { JSON.parse(out.first); } catch (e) { violations.push('first 不是合法 JSON'); }
  return { violations, input: event, output: out };
}

// ---------- 参考实现（用于自检：good 必须过、buggy 必须被抓） ----------
const goodAdapters = {
  deduct({ balanceCents, amountsCents }) {
    let remaining = balanceCents;
    const consumed = [];
    for (const a of amountsCents) { const take = Math.min(a, remaining); remaining -= take; consumed.push(take); }
    return { remainingCents: remaining, consumedCents: consumed };
  },
  grantOnce({ orderId, calls }) {
    const seen = new Map();
    for (let i = 0; i < calls; i++) if (!seen.has(orderId)) seen.set(orderId, 'grant_' + orderId);
    return { grants: [...seen.values()] };
  },
  ledgerRoundTrip(event) {
    const first = JSON.stringify(event);
    const second = JSON.stringify(JSON.parse(first));
    return { first, second };
  }
};

const buggyAdapters = {
  deduct({ balanceCents, amountsCents }) { // 不夹到 0：余额会变负
    let remaining = balanceCents; const consumed = [];
    for (const a of amountsCents) { remaining -= a; consumed.push(a); }
    return { remainingCents: remaining, consumedCents: consumed };
  },
  grantOnce({ orderId, calls }) { // 不幂等：每次都发
    return { grants: Array.from({ length: calls }, (_, i) => 'grant_' + orderId + '_' + i) };
  },
  ledgerRoundTrip(event) { // 用 JSON.parse(JSON.stringify()) 之外再加一个会丢字段/改顺序的步骤
    const first = JSON.stringify(event);
    const mutated = { ...JSON.parse(first) };
    delete mutated.kind; // 丢字段
    return { first, second: JSON.stringify(mutated) };
  }
};

const props = [
  ['P1 扣减后 remaining 永不为负', property1Deduct],
  ['P2 同一 order_id 重复回调只发一次券', property2Idempotent],
  ['P3 账本 JSON 往返逐字节还原', property3RoundTrip]
];

async function runAll(adapters, runs, seed) {
  const summary = [];
  for (const [name, prop] of props) {
    const key = name.startsWith('P1') ? 'deduct' : name.startsWith('P2') ? 'grantOnce' : 'ledgerRoundTrip';
    const impl = adapters[key];
    if (typeof impl !== 'function') { summary.push({ name, status: 'UNBOUND' }); continue; }
    let failure = null;
    for (let i = 0; i < runs; i++) {
      const r = rng(seed + i);
      const res = await prop(impl, r);
      if (res.violations.length) { failure = { seed: seed + i, ...res }; break; }
    }
    summary.push({ name, status: failure ? 'FAIL' : 'PASS', failure });
  }
  return summary;
}

const print = summary => {
  for (const s of summary) {
    console.log(`${s.status === 'PASS' ? '✓' : s.status === 'FAIL' ? '✗' : '-'} ${s.name} ${s.status}`);
    if (s.status === 'FAIL') {
      console.log(`    seed: ${s.failure.seed}`);
      console.log(`    input: ${JSON.stringify(s.failure.input).slice(0, 300)}`);
      console.log(`    output: ${JSON.stringify(s.failure.output).slice(0, 300)}`);
      console.log(`    violations: ${s.failure.violations.join(' | ')}`);
    }
  }
};

if (MODE === 'self') {
  console.log(`=== 自检（seed ${SEED}, runs ${RUNS}）===`);
  const good = await runAll(goodAdapters, RUNS, SEED);
  console.log('\n[参考实现 good：应全部 PASS]');
  print(good);
  const buggy = await runAll(buggyAdapters, RUNS, SEED);
  console.log('\n[故意写错的实现 buggy：应全部 FAIL —— 这是"工具真能抓错"的证明]');
  print(buggy);
  const goodOk = good.every(s => s.status === 'PASS');
  const buggyCaught = buggy.every(s => s.status === 'FAIL');
  console.log(`\n自检结果：good 全过=${goodOk} / buggy 全被抓=${buggyCaught}`);
  process.exit(goodOk && buggyCaught ? 0 : 1);
}

if (!BIND) {
  console.error('未绑定实现：请用 --bind <adapters.mjs>，或 --self-test 自检工具本身。');
  process.exit(2);
}
const mod = await import(pathToFileURL(path.resolve(BIND)).href);
const adapters = mod.default || mod;
const summary = await runAll(adapters, RUNS, SEED);
console.log(`=== 性质测试（bind=${BIND}, seed ${SEED}, runs ${RUNS}）===`);
print(summary);
const unbound = summary.filter(s => s.status === 'UNBOUND');
const failed = summary.filter(s => s.status === 'FAIL');
console.log(`\n=== PASS ${summary.filter(s => s.status === 'PASS').length} / FAIL ${failed.length} / UNBOUND ${unbound.length} ===`);
process.exit(failed.length || unbound.length ? 1 : 0);
