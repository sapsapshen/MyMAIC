import assert from 'node:assert/strict';
import { generateKeyPairSync, sign as rsaSign } from 'node:crypto';
import test from 'node:test';
import {
  buildAlipaySignContent,
  parseAlipayNotification,
  processPaymentNotification,
  verifyAlipaySignature,
  type PaymentOrderRecord,
  type PaymentWebhookRepository,
} from '@/modules/billing';
import { InMemoryBusTransport, createCompanionBus } from '@/modules/companion';
import {
  generateClassroom,
  parseDuckDuckGoHtml,
  performWebSearch,
  scoreVideoRelevance,
  type ClassroomGenerationInput,
} from '@/modules/generation';
import type { CompanionEvent } from '@/lib/companion/types';
import type { LlmClient } from '@/modules/kernel';
import type { CourseDraft } from '@/lib/types';

function env(values: Record<string, string> = {}): NodeJS.ProcessEnv {
  return { NODE_ENV: 'test', ...values };
}

function draft(): CourseDraft {
  return {
    requirement: '用披萨模型讲分数的加法，包含同分母与异分母两个层次',
    language: 'zh-CN',
    webSearch: true,
    includeVoice: false,
    includeVideoSearch: true,
    includeVideoGeneration: false,
  };
}

function generationInput(id: string): ClassroomGenerationInput {
  return {
    classroomId: id,
    classroomTitle: '分数加法',
    draft: draft(),
    sources: [
      { id: 'web-1', title: 'Fraction addition', url: 'https://example.edu/fractions', kind: 'web' },
      { id: 'web-2', title: 'Pizza model', url: 'https://example.org/pizza', kind: 'web' },
    ],
  };
}

function fakeLlm(): Pick<LlmClient, 'json'> {
  return {
    json: (async () => ({
      subject: '分数的加法',
      scenes: [
        { title: '导入', summary: '从披萨情境进入。', beats: ['展示披萨', '提出问题', '明确目标'] },
        { title: '讲解', summary: '同分母加法规则。', beats: ['解释分母不变', '分子相加', '示范例题'] },
        { title: '练习', summary: '异分母先通分。', beats: ['寻找公分母', '通分计算', '同伴互评'] },
      ],
      agents: [
        { role: 'teacher', name: '林老师', persona: '擅长用食物模型讲分数。' },
        { role: 'assistant', name: '小助教', persona: '负责补充步骤。' },
        { role: 'student', name: '小问号', persona: '不断追问为什么。' },
      ],
    })) as LlmClient['json'],
  };
}

function stats(values: number[]) {
  const sorted = [...values].sort((left, right) => left - right);
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const percentile = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
  return { mean, p50: percentile(0.5), p95: percentile(0.95), max: sorted[sorted.length - 1] ?? 0 };
}

function report(label: string, values: number[], totalMs: number) {
  const s = stats(values);
  const throughput = values.length / (totalMs / 1000);
  console.log(
    `[perf] ${label}: n=${values.length} mean=${s.mean.toFixed(2)}ms p50=${s.p50.toFixed(2)}ms `
    + `p95=${s.p95.toFixed(2)}ms max=${s.max.toFixed(2)}ms throughput=${throughput.toFixed(1)}/s`,
  );
  return { ...s, throughput };
}

const alipayKeyPair = generateKeyPairSync('rsa', { modulusLength: 2048 });
const alipayPublicKey = alipayKeyPair.publicKey.export({ type: 'spki', format: 'pem' }).toString();

function signedAlipayParams(eventId: string): Record<string, string> {
  const params: Record<string, string> = {
    app_id: '2021000000000000',
    out_trade_no: 'ord_perf_1',
    trade_no: `trade-${eventId}`,
    trade_status: 'TRADE_SUCCESS',
    total_amount: '99.00',
    notify_id: eventId,
    gmt_payment: '2026-10-21 09:30:00',
    sign_type: 'RSA2',
  };
  params.sign = rsaSign(
    'RSA-SHA256',
    Buffer.from(buildAlipaySignContent(params), 'utf8'),
    alipayKeyPair.privateKey,
  ).toString('base64');
  return params;
}

function paidOrder(): PaymentOrderRecord {
  return {
    id: 'ord_perf_1',
    userId: 'perf-teacher',
    provider: 'alipay',
    status: 'pending',
    amountMinor: 9_900,
    currency: 'CNY',
    planId: 'teacher-pro',
  };
}

function repositoryFor(order: PaymentOrderRecord): PaymentWebhookRepository {
  let current = order;
  const events = new Set<string>();
  return {
    async recordEvent(notification) {
      const key = `${notification.provider}:${notification.externalEventId}`;
      if (events.has(key)) return false;
      events.add(key);
      return true;
    },
    async markEventProcessed() {},
    async deleteEventRecord(notification) {
      events.delete(`${notification.provider}:${notification.externalEventId}`);
    },
    async findOrder(provider, reference) {
      return provider === current.provider && reference === current.id ? current : null;
    },
    async activateOrder(target) {
      if (current.status === 'paid') return false;
      current = { ...target, status: 'paid' };
      return true;
    },
  };
}

test('deterministic classroom generation sustains interactive latency', async () => {
  const iterations = 40;
  const durations: number[] = [];
  const started = performance.now();

  for (let index = 0; index < iterations; index += 1) {
    const start = performance.now();
    const result = await generateClassroom(generationInput(`cls_perf_${index}`), { env: env() });
    durations.push(performance.now() - start);
    assert.equal(result.engine, 'deterministic');
    assert.equal(result.classroom.scenes.length > 0, true);
  }

  const summary = report('deterministic classroom', durations, performance.now() - started);
  assert.ok(summary.p95 < 100, `p95 ${summary.p95.toFixed(2)}ms exceeded 100ms`);
  assert.ok(summary.throughput > 100, `throughput ${summary.throughput.toFixed(1)}/s below 100/s`);
});

test('LLM-backed classroom generation keeps overhead below a frame budget', async () => {
  const iterations = 30;
  const durations: number[] = [];
  const started = performance.now();

  for (let index = 0; index < iterations; index += 1) {
    const start = performance.now();
    const result = await generateClassroom(generationInput(`cls_perf_llm_${index}`), {
      env: env({ DEEPSEEK_API_KEY: 'perf-key' }),
      llm: fakeLlm(),
    });
    durations.push(performance.now() - start);
    assert.equal(result.engine, 'llm');
    assert.equal(result.classroom.agents.length, 3);
  }

  const summary = report('LLM classroom (fake provider)', durations, performance.now() - started);
  assert.ok(summary.p95 < 150, `p95 ${summary.p95.toFixed(2)}ms exceeded 150ms`);
});

test('web research normalizes provider payloads quickly', async () => {
  const iterations = 50;
  const fetchImpl = (async () => new Response(JSON.stringify({
    results: Array.from({ length: 6 }, (_, index) => ({
      title: `Fraction result ${index}`,
      url: `https://example.edu/fractions/${index}`,
      content: 'Add numerators and keep the denominator when the denominators match.',
    })),
  }), { status: 200 })) as typeof fetch;

  const durations: number[] = [];
  const started = performance.now();

  for (let index = 0; index < iterations; index += 1) {
    const start = performance.now();
    const result = await performWebSearch(draft(), {
      env: env({ TAVILY_API_KEY: 'perf-key' }),
      fetchImpl,
      timeoutMs: 2_000,
    });
    durations.push(performance.now() - start);
    assert.equal(result.sources.length, 6);
  }

  const summary = report('web research (fake provider)', durations, performance.now() - started);
  assert.ok(summary.p95 < 50, `p95 ${summary.p95.toFixed(2)}ms exceeded 50ms`);
});

test('signed payment callbacks verify and process within budget', async () => {
  const iterations = 30;
  const durations: number[] = [];
  const order = paidOrder();
  const repository = repositoryFor(order);
  const started = performance.now();

  for (let index = 0; index < iterations; index += 1) {
    const start = performance.now();
    const params = signedAlipayParams(`notify-perf-${index}`);
    assert.equal(verifyAlipaySignature(params, alipayPublicKey), true);
    const notification = parseAlipayNotification(params);
    const status = await processPaymentNotification(notification, repository);
    durations.push(performance.now() - start);
    assert.ok(status === 'activated' || status === 'already-paid');
  }

  const summary = report('signed payment callback', durations, performance.now() - started);
  assert.ok(summary.p95 < 150, `p95 ${summary.p95.toFixed(2)}ms exceeded 150ms`);
  assert.ok(summary.throughput > 20, `throughput ${summary.throughput.toFixed(1)}/s below 20/s`);
});

test('companion bus fans out events at high throughput', async () => {
  const transport = new InMemoryBusTransport();
  const bus = createCompanionBus(transport, 'perf-origin');
  const messages = 2_000;
  const subscribers = 5;
  let deliveries = 0;

  for (let index = 0; index < subscribers; index += 1) {
    bus.subscribe('learner-perf', () => {
      deliveries += 1;
    });
  }

  const started = performance.now();
  for (let index = 0; index < messages; index += 1) {
    const event: CompanionEvent = {
      id: `evt-perf-${index}`,
      learnerId: 'learner-perf',
      seq: index,
      at: Date.now(),
      kind: 'heartbeat',
      source: 'heartbeat',
      payload: { index },
      hash: `hash-${index}`,
    };
    bus.publish({ learnerId: 'learner-perf', event });
  }
  const elapsed = performance.now() - started;

  const expectedDeliveries = messages * subscribers;
  assert.equal(deliveries, expectedDeliveries);
  const perSecond = expectedDeliveries / (elapsed / 1000);
  console.log(
    `[perf] companion bus: messages=${messages} subscribers=${subscribers} deliveries=${deliveries} `
    + `elapsed=${elapsed.toFixed(2)}ms throughput=${perSecond.toFixed(0)}/s`,
  );
  assert.ok(elapsed < 2_000, `fan-out took ${elapsed.toFixed(2)}ms`);
  assert.ok(perSecond > 10_000, `fan-out throughput ${perSecond.toFixed(0)}/s below 10k/s`);
});

test('search result parsing and relevance scoring stay cheap', () => {
  const html = Array.from({ length: 20 }, (_, index) => `
    <div class="result">
      <a class="result__a" href="https://example.com/result-${index}">Fraction lesson ${index}</a>
      <a class="result__snippet">A pizza model explains fraction addition for lesson ${index}.</a>
    </div>`).join('');
  const query = 'fraction addition pizza model lesson';

  const durations: number[] = [];
  const started = performance.now();

  for (let index = 0; index < 200; index += 1) {
    const start = performance.now();
    const hits = parseDuckDuckGoHtml(html);
    const score = scoreVideoRelevance(hits[index % hits.length]?.title ?? '', query);
    durations.push(performance.now() - start);
    assert.equal(hits.length, 20);
    assert.ok(score >= 0);
  }

  const summary = report('html parse + relevance', durations, performance.now() - started);
  assert.ok(summary.p95 < 10, `p95 ${summary.p95.toFixed(2)}ms exceeded 10ms`);
});
