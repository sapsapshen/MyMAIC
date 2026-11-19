import { randomUUID } from 'node:crypto';
import { query } from '@/modules/kernel';

/**
 * GA4 口径的埋点事件（服务端存储）。
 *
 * 三条硬约束，改代码前先看 contracts/api.md 的「POST /api/events」一节：
 *   1. purchase 只能由支付回调在服务端写，客户端直送一律拒（EV-04 红线）；
 *   2. 只收 user_id / anon_id；email / password / token 这类字段一律拒收；
 *   3. 未登录也能上报（begin_checkout 是匿名场景），由路由层限流兜底。
 *
 * 这里只做「校验 + 落库」，不做 HTTP 状态码决策；错误编码由路由层映射成响应。
 */

export const CLIENT_EVENT_NAMES = ['sign_up', 'login', 'begin_checkout'] as const;

export type ClientEventName = (typeof CLIENT_EVENT_NAMES)[number];

export const PURCHASE_EVENT_NAME = 'purchase';

/** 与 qa/run.mjs EV-08 对齐：超过 64KB 必须 4xx。 */
export const EVENTS_MAX_BODY_BYTES = 64 * 1024;

export const EVENTS_MAX_ID_LENGTH = 128;
export const EVENTS_MAX_PROPS_KEYS = 20;
export const EVENTS_MAX_PROP_KEY_LENGTH = 64;
export const EVENTS_MAX_PROP_VALUE_LENGTH = 500;

const MAX_EVENT_ID_LENGTH = 128;

const ALLOWED_TOP_LEVEL_KEYS = new Set(['name', 'user_id', 'anon_id', 'props', 'event_id', 'ts']);

/**
 * 敏感字段名（整词匹配，避免把 `monetary` 当成 `token`）。
 * 只匹配 key，不扫 value：value 里出现 "token" 是用户自己的文本，不是凭证。
 */
const SENSITIVE_KEY_PATTERN =
  /(^|_)(email|e_mail|mail|password|passwd|pwd|token|secret|authorization|auth|cookie|session|api_?key|card|card_number|cvv|cvc|ssn|id_card|id_number|phone|mobile|address)(_|$)/i;

export type Props = Record<string, string | number | boolean | null>;

export interface ValidatedClientEvent {
  name: ClientEventName;
  userId: string | null;
  anonId: string | null;
  props: Props;
  /** 客户端自带的 event_id，用于重发去重；没有就为 null。 */
  dedupeKey: string | null;
}

export type ClientEventRejection = {
  ok: false;
  status: 400 | 413;
  code: string;
  message: string;
  details: Record<string, string>;
};

type Validation<T> = { ok: true; value: T } | ClientEventRejection;

export type ClientEventValidation = Validation<ValidatedClientEvent>;

function reject(
  code: string,
  message: string,
  details: Record<string, string> = {},
  status: 400 | 413 = 400,
): ClientEventRejection {
  return { ok: false, status, code, message, details };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEY_PATTERN.test(key);
}

function normalizeIdentifier(value: unknown, field: 'user_id' | 'anon_id'): Validation<string | null> {
  if (value === undefined || value === null) return { ok: true, value: null };
  if (typeof value !== 'string') {
    return reject('EVENTS_INVALID_PAYLOAD', '事件标识必须是字符串', { [field]: '必须是字符串' });
  }

  const trimmed = value.trim();
  if (trimmed.length === 0) return { ok: true, value: null };
  if (trimmed.length > EVENTS_MAX_ID_LENGTH) {
    return reject('EVENTS_INVALID_PAYLOAD', '事件标识过长', {
      [field]: `最长 ${EVENTS_MAX_ID_LENGTH} 个字符`,
    });
  }
  // 控制字符会把日志和 CSV 导出搞坏，标识里不允许出现。
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) {
    return reject('EVENTS_INVALID_PAYLOAD', '事件标识含非法字符', { [field]: '不能包含控制字符' });
  }

  return { ok: true, value: trimmed };
}

function validateProps(value: unknown): Validation<Props> {
  if (value === undefined || value === null) return { ok: true, value: {} };
  if (!isPlainObject(value)) {
    return reject('EVENTS_INVALID_PAYLOAD', 'props 必须是对象', { props: '必须是对象，不能是数组或字符串' });
  }

  const entries = Object.entries(value);
  if (entries.length > EVENTS_MAX_PROPS_KEYS) {
    return reject('EVENTS_INVALID_PAYLOAD', 'props 字段过多', {
      props: `最多 ${EVENTS_MAX_PROPS_KEYS} 个字段`,
    });
  }

  const normalized: Props = {};
  for (const [key, propValue] of entries) {
    if (key.length === 0 || key.length > EVENTS_MAX_PROP_KEY_LENGTH) {
      return reject('EVENTS_INVALID_PAYLOAD', 'props 字段名长度非法', {
        props: `字段名长度须在 1–${EVENTS_MAX_PROP_KEY_LENGTH} 之间`,
      });
    }
    if (isSensitiveKey(key)) {
      return reject('EVENTS_SENSITIVE_FIELD', '事件里不允许出现敏感字段', {
        [key]: '该字段不允许上报（email / password / token 等一律拒收）',
      });
    }

    if (propValue === null || typeof propValue === 'string' || typeof propValue === 'number' || typeof propValue === 'boolean') {
      if (typeof propValue === 'string' && propValue.length > EVENTS_MAX_PROP_VALUE_LENGTH) {
        return reject('EVENTS_INVALID_PAYLOAD', 'props 字段值过长', {
          [key]: `最长 ${EVENTS_MAX_PROP_VALUE_LENGTH} 个字符`,
        });
      }
      if (typeof propValue === 'number' && !Number.isFinite(propValue)) {
        return reject('EVENTS_INVALID_PAYLOAD', 'props 字段值非法', { [key]: '必须是有限数字' });
      }
      normalized[key] = propValue;
      continue;
    }

    // 嵌套结构不做校验直接存会把任意大对象塞进库里，也让清理变复杂。
    return reject('EVENTS_INVALID_PAYLOAD', 'props 只支持一层标量值', {
      [key]: '只能是字符串、数字、布尔或 null，不支持嵌套对象/数组',
    });
  }

  return { ok: true, value: normalized };
}

/**
 * 校验客户端上送的事件。纯函数，不碰数据库，方便单测与属性测试。
 * 注意：purchase 永远在这里被拒，服务端入口只走 recordPurchaseEvent。
 */
export function validateClientEvent(input: unknown): ClientEventValidation {
  if (!isPlainObject(input)) {
    return reject('EVENTS_INVALID_PAYLOAD', '请求体必须是 JSON 对象', { body: '需要一个 JSON 对象' });
  }

  for (const key of Object.keys(input)) {
    if (!ALLOWED_TOP_LEVEL_KEYS.has(key)) {
      return reject('EVENTS_UNEXPECTED_FIELD', '请求体包含未知字段', {
        [key]: '该字段不允许出现在事件里',
      });
    }
  }

  const name = input.name;
  if (typeof name !== 'string' || name.trim().length === 0) {
    return reject('EVENTS_INVALID_PAYLOAD', '缺少事件名', {
      name: '必填，取值为 sign_up / login / begin_checkout',
    });
  }

  const normalizedName = name.trim();
  if (normalizedName === PURCHASE_EVENT_NAME) {
    return reject(
      'EVENTS_PURCHASE_SERVER_ONLY',
      'purchase 只能由支付回调在服务端上报，客户端不得直达',
      { name: 'purchase 由服务端在支付成功回调里写入，客户端不要发' },
    );
  }
  if (!(CLIENT_EVENT_NAMES as readonly string[]).includes(normalizedName)) {
    return reject('EVENTS_EVENT_NAME_NOT_ALLOWED', '事件名不在白名单内', {
      name: `只允许 ${CLIENT_EVENT_NAMES.join(' / ')}`,
    });
  }

  const userId = normalizeIdentifier(input.user_id, 'user_id');
  if (!userId.ok) return userId;

  const anonId = normalizeIdentifier(input.anon_id, 'anon_id');
  if (!anonId.ok) return anonId;

  if (!userId.value && !anonId.value) {
    return reject('EVENTS_IDENTITY_REQUIRED', '事件必须带 user_id 或 anon_id', {
      user_id: '登录用户由服务端从会话补；未登录请带 anon_id',
      anon_id: '本地生成的 uuid，未登录时必填',
    });
  }

  const props = validateProps(input.props);
  if (!props.ok) return props;

  let dedupeKey: string | null = null;
  if (input.event_id !== undefined && input.event_id !== null) {
    if (typeof input.event_id !== 'string' || input.event_id.trim().length === 0) {
      return reject('EVENTS_INVALID_PAYLOAD', 'event_id 非法', { event_id: '必须是非空字符串' });
    }
    const eventId = input.event_id.trim();
    if (eventId.length > MAX_EVENT_ID_LENGTH || /[\u0000-\u001f\u007f]/.test(eventId)) {
      return reject('EVENTS_INVALID_PAYLOAD', 'event_id 非法', {
        event_id: `最长 ${MAX_EVENT_ID_LENGTH} 个字符，且不能含控制字符`,
      });
    }
    dedupeKey = `client:${eventId}`;
  }

  return {
    ok: true,
    value: {
      name: normalizedName as ClientEventName,
      userId: userId.value,
      anonId: anonId.value,
      props: props.value,
      dedupeKey,
    },
  };
}

/**
 * 落库。dedupe_key 冲突时静默跳过（重发/重放不产生第二行），不报错。
 */
export async function recordClientEvent(event: ValidatedClientEvent): Promise<{ id: string; inserted: boolean }> {
  const id = `evt_${randomUUID()}`;
  const result = await query(
    `
      INSERT INTO analytics_events (id, name, user_id, anon_id, props, source, dedupe_key)
      VALUES ($1, $2, $3, $4, $5::jsonb, 'client', $6)
      ON CONFLICT (dedupe_key) DO NOTHING
      RETURNING id
    `,
    [id, event.name, event.userId, event.anonId, JSON.stringify(event.props), event.dedupeKey],
  );

  return { id, inserted: (result.rowCount ?? 0) > 0 };
}

export interface PurchaseEventInput {
  userId: string;
  orderId: string;
  amountMinor: number;
  currency: string;
  provider: string;
  transactionId?: string | null;
}

export interface PurchaseEventRow {
  id: string;
  name: typeof PURCHASE_EVENT_NAME;
  userId: string;
  anonId: null;
  props: Props;
  source: 'server';
  dedupeKey: string;
}

/**
 * 支付成功 → purchase 事件的行数据。纯函数，属性测试直接断言它。
 *
 * 幂等键按订单（不是按流水号）：同一订单即使回调带不同的 transaction_id，
 * 也只会有一行 purchase；流水号只作为 props 留档。
 */
export function buildPurchaseEvent(input: PurchaseEventInput): PurchaseEventRow {
  const amount = Number.isFinite(input.amountMinor) ? input.amountMinor : 0;

  return {
    id: `evt_${randomUUID()}`,
    name: PURCHASE_EVENT_NAME,
    userId: input.userId,
    anonId: null,
    props: {
      value: amount / 100,
      currency: input.currency.trim().toUpperCase(),
      order_id: input.orderId,
      provider: input.provider,
      transaction_id: input.transactionId?.trim() || null,
    },
    source: 'server',
    dedupeKey: `purchase:order:${input.orderId}`,
  };
}

/**
 * 服务端写 purchase。只允许支付回调调用；返回 false 表示该订单已记过（幂等跳过）。
 */
export async function recordPurchaseEvent(input: PurchaseEventInput): Promise<boolean> {
  const row = buildPurchaseEvent(input);
  const result = await query(
    `
      INSERT INTO analytics_events (id, name, user_id, anon_id, props, source, dedupe_key)
      VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7)
      ON CONFLICT (dedupe_key) DO NOTHING
      RETURNING id
    `,
    [row.id, row.name, row.userId, row.anonId, JSON.stringify(row.props), row.source, row.dedupeKey],
  );

  return (result.rowCount ?? 0) > 0;
}
