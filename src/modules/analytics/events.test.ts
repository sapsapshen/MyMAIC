import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CLIENT_EVENT_NAMES,
  EVENTS_MAX_BODY_BYTES,
  EVENTS_MAX_PROPS_KEYS,
  EVENTS_MAX_PROP_VALUE_LENGTH,
  buildPurchaseEvent,
  validateClientEvent,
} from './events.ts';

/**
 * 事件校验 + purchase 行数据的验收测试。
 *
 * 覆盖三类：
 *   1. 反向断言（EV-04/05/06 对应的红线：purchase、未知事件名、无身份）；
 *   2. 属性测试（随机生成合法 payload：校验后 props 往返不变、去重键稳定）；
 *   3. 不变量（客户端入口永不产生 purchase 行、敏感字段永不入库）。
 * 数据库层的幂等（dedupe_key 唯一）由 scripts/verify-events-db.mjs 在真实库上验。
 */

/** 确定性伪随机，避免引入依赖；同一个种子永远给同一序列，失败可复现。 */
function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

function pick<T>(rng: () => number, list: readonly T[]): T {
  return list[Math.floor(rng() * list.length)];
}

function randomProps(rng: () => number): Record<string, string | number | boolean | null> {
  const keys = ['plan', 'page', 'source', 'value', 'currency', 'step', 'ok'];
  const count = 1 + Math.floor(rng() * Math.min(keys.length, EVENTS_MAX_PROPS_KEYS));
  const props: Record<string, string | number | boolean | null> = {};
  for (let i = 0; i < count; i += 1) {
    const key = keys[i];
    const kind = Math.floor(rng() * 4);
    if (kind === 0) props[key] = `v${Math.floor(rng() * 1000)}`;
    else if (kind === 1) props[key] = Math.floor(rng() * 100000) / 100;
    else if (kind === 2) props[key] = rng() > 0.5;
    else props[key] = null;
  }
  return props;
}

test('匿名 login 事件通过校验，身份与 props 原样保留', () => {
  const result = validateClientEvent({ name: 'login', anon_id: 'qa-anon-20261118' });
  assert.equal(result.ok, true);
  assert.ok(result.ok);
  assert.equal(result.value.name, 'login');
  assert.equal(result.value.anonId, 'qa-anon-20261118');
  assert.equal(result.value.userId, null);
  assert.deepEqual(result.value.props, {});
});

test('EV-04 红线：客户端直达 purchase 一律拒（任意大小写/空白都不放过）', () => {
  const attempts = [
    { name: 'purchase', anon_id: 'anon-1', transaction_id: 'qa-txn-1' },
    { name: 'purchase', anon_id: 'anon-1' },
    { name: ' purchase ', anon_id: 'anon-1' },
    { name: 'purchase', user_id: 'usr_1', props: { value: 19.9, currency: 'CNY' } },
    { name: 'PURCHASE', anon_id: 'anon-1' },
  ];

  for (const payload of attempts) {
    const result = validateClientEvent(payload);
    assert.equal(result.ok, false, `payload 必须被拒：${JSON.stringify(payload)}`);
    assert.ok(!result.ok);
    assert.ok(result.status >= 400 && result.status < 500);
  }

  // 契约写的是 purchase 走专门错误码；大小写变体进不了白名单，走白名单错误码。
  const exact = validateClientEvent({ name: 'purchase', anon_id: 'anon-1' });
  assert.ok(!exact.ok);
  assert.equal(exact.code, 'EVENTS_PURCHASE_SERVER_ONLY');
});

test('EV-05：白名单外的事件名必须拒', () => {
  for (const name of ['qa_unknown_event', 'view_item', 'begin_checkout_started', '']) {
    const result = validateClientEvent({ name, anon_id: 'anon-1' });
    assert.equal(result.ok, false, `事件名 ${JSON.stringify(name)} 必须被拒`);
  }
});

test('EV-06：既无 user_id 也无 anon_id 必须拒；空串等同没带', () => {
  for (const payload of [
    { name: 'login' },
    { name: 'login', user_id: '', anon_id: '' },
    { name: 'login', user_id: '   ' },
    { name: 'login', anon_id: null },
  ]) {
    const result = validateClientEvent(payload);
    assert.equal(result.ok, false, `payload 必须被拒：${JSON.stringify(payload)}`);
    assert.ok(!result.ok);
    assert.equal(result.code, 'EVENTS_IDENTITY_REQUIRED');
  }
});

test('敏感字段机械拒收：顶层未知字段、props 里的 email/password/token 都进不了库', () => {
  const payloads = [
    { name: 'login', anon_id: 'anon-1', email: 'a@b.com' },
    { name: 'login', anon_id: 'anon-1', password: 'secret' },
    { name: 'sign_up', anon_id: 'anon-1', props: { email: 'a@b.com' } },
    { name: 'sign_up', anon_id: 'anon-1', props: { access_token: 'abc' } },
    { name: 'sign_up', anon_id: 'anon-1', props: { user_password: 'abc' } },
    { name: 'sign_up', anon_id: 'anon-1', props: { card_number: '4242' } },
    { name: 'sign_up', anon_id: 'anon-1', props: { phone: '13800000000' } },
  ];

  for (const payload of payloads) {
    const result = validateClientEvent(payload);
    assert.equal(result.ok, false, `payload 必须被拒：${JSON.stringify(payload)}`);
    assert.ok(!result.ok);
    assert.ok(result.status >= 400 && result.status < 500);
  }
});

test('props 约束：超过 20 个字段、嵌套对象、超长字符串、非有限数字都拒', () => {
  const tooMany = Object.fromEntries(Array.from({ length: EVENTS_MAX_PROPS_KEYS + 1 }, (_, i) => [`k${i}`, i]));
  assert.equal(validateClientEvent({ name: 'login', anon_id: 'a', props: tooMany }).ok, false);
  assert.equal(validateClientEvent({ name: 'login', anon_id: 'a', props: { nested: { a: 1 } } }).ok, false);
  assert.equal(validateClientEvent({ name: 'login', anon_id: 'a', props: { list: [1, 2] } }).ok, false);
  assert.equal(
    validateClientEvent({
      name: 'login',
      anon_id: 'a',
      props: { big: 'x'.repeat(EVENTS_MAX_PROP_VALUE_LENGTH + 1) },
    }).ok,
    false,
  );
  assert.equal(validateClientEvent({ name: 'login', anon_id: 'a', props: { inf: Infinity } }).ok, false);
});

test('64KB 上限与契约常量一致（路由层按同一常量返回 413）', () => {
  assert.equal(EVENTS_MAX_BODY_BYTES, 65536);
});

test('属性：随机合法 payload 校验后 props 往返不变（JSON 序列化再解析仍相等）', () => {
  const rng = createRng(20261118);

  for (let i = 0; i < 200; i += 1) {
    const payload = {
      name: pick(rng, CLIENT_EVENT_NAMES),
      anon_id: `anon-${i}`,
      props: randomProps(rng),
    };

    const result = validateClientEvent(payload);
    assert.ok(result.ok, `第 ${i} 次随机 payload 应通过：${JSON.stringify(payload)}`);

    const roundTripped = JSON.parse(JSON.stringify(result.value.props)) as Record<string, unknown>;
    assert.deepEqual(roundTripped, payload.props, 'props 不应被改写、丢弃或类型漂移');
  }
});

test('属性：客户端入口永不产生 purchase 行或 purchase 去重键', () => {
  const rng = createRng(42);

  for (let i = 0; i < 100; i += 1) {
    const payload = {
      name: pick(rng, CLIENT_EVENT_NAMES),
      anon_id: `anon-${i}`,
      event_id: `evt-${i}`,
      // 即使客户端试图把 purchase 塞进 props，name 仍然只能是白名单内的三个。
      props: { action: 'purchase' },
    };
    const result = validateClientEvent(payload);
    assert.ok(result.ok);
    assert.notEqual(result.value.name, 'purchase');
    assert.ok(!(result.value.dedupeKey ?? '').startsWith('purchase:'));
  }
});

test('属性：同一 event_id 的去重键稳定，不同 event_id 不碰撞', () => {
  const rng = createRng(7);
  const seen = new Set<string>();

  for (let i = 0; i < 100; i += 1) {
    const eventId = `evt-${Math.floor(rng() * 1_000_000)}`;
    const first = validateClientEvent({ name: 'login', anon_id: 'anon-1', event_id: eventId });
    const second = validateClientEvent({ name: 'sign_up', user_id: 'usr-1', event_id: eventId });
    assert.ok(first.ok && second.ok);
    assert.equal(first.value.dedupeKey, second.value.dedupeKey, '同一 event_id 必须给同一去重键');
    seen.add(first.value.dedupeKey ?? '');
  }

  assert.ok(seen.size > 1, '不同 event_id 应产生不同去重键');
});

test('purchase 行数据：按订单幂等、金额转元、流水号留档在 props', () => {
  const base = {
    userId: 'usr_1',
    orderId: 'ord_1',
    amountMinor: 1990,
    currency: 'cny',
    provider: 'alipay',
    transactionId: 'trade_9',
  };

  const first = buildPurchaseEvent(base);
  const replay = buildPurchaseEvent({ ...base, amountMinor: 1990 });

  assert.equal(first.name, 'purchase');
  assert.equal(first.source, 'server');
  assert.equal(first.dedupeKey, 'purchase:order:ord_1');
  assert.equal(replay.dedupeKey, first.dedupeKey, '同一订单重放必须命中同一去重键');

  // 回调重放可能带来不同的流水号/事件号，但订单级去重键不能变。
  const differentTransaction = buildPurchaseEvent({ ...base, transactionId: 'trade_other' });
  assert.equal(differentTransaction.dedupeKey, first.dedupeKey);

  assert.deepEqual(first.props, {
    value: 19.9,
    currency: 'CNY',
    order_id: 'ord_1',
    provider: 'alipay',
    transaction_id: 'trade_9',
  });
});

test('purchase 行数据：没有 transaction_id 时为 null，不写空串', () => {
  const row = buildPurchaseEvent({
    userId: 'usr_1',
    orderId: 'ord_2',
    amountMinor: 0,
    currency: 'CNY',
    provider: 'wechat',
  });
  assert.equal(row.props.transaction_id, null);
  assert.equal(row.props.value, 0);
  assert.equal(row.dedupeKey, 'purchase:order:ord_2');
});

test('purchase 行数据：非法金额不产生 NaN（JSONB 不接受 NaN）', () => {
  const row = buildPurchaseEvent({
    userId: 'usr_1',
    orderId: 'ord_3',
    amountMinor: Number.NaN,
    currency: 'CNY',
    provider: 'paypal',
  });
  assert.equal(row.props.value, 0);
});
