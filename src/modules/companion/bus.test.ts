import assert from 'node:assert/strict';
import test from 'node:test';
import {
  InMemoryBusTransport,
  createCompanionBus,
  type CompanionBusMessage,
} from './bus.ts';
import type { CompanionEvent, LearningState } from '@/lib/companion/types';

function state(learnerId: string, at = Date.now()): LearningState {
  return { learnerId, at } as LearningState;
}

function event(learnerId: string, id = 'evt_1'): CompanionEvent {
  return {
    id,
    learnerId,
    seq: 1,
    at: Date.now(),
    kind: 'nudge',
    source: 'nudge',
    payload: {},
    hash: 'hash',
  };
}

test('local subscribers receive messages for their learner only', () => {
  const bus = createCompanionBus(undefined, 'origin-a');
  const received: CompanionBusMessage[] = [];
  const unsubscribe = bus.subscribe('usr_1', (message) => received.push(message));

  assert.equal(bus.subscriberCount('usr_1'), 1);
  bus.publish({ learnerId: 'usr_1', state: state('usr_1', 10) });
  bus.publish({ learnerId: 'usr_2', state: state('usr_2', 20) });

  assert.equal(received.length, 1);
  assert.equal(received[0]?.learnerId, 'usr_1');
  unsubscribe();
  assert.equal(bus.subscriberCount('usr_1'), 0);
});

test('two instances exchange messages through the transport', () => {
  const transport = new InMemoryBusTransport();
  const left = createCompanionBus(transport, 'origin-left');
  const right = createCompanionBus(transport, 'origin-right');
  const received: CompanionBusMessage[] = [];

  right.subscribe('usr_1', (message) => received.push(message));
  left.publish({ learnerId: 'usr_1', event: event('usr_1') });

  assert.equal(received.length, 1);
  assert.equal(received[0]?.event?.id, 'evt_1');
});

test('messages from the same origin are not echoed back', () => {
  const transport = new InMemoryBusTransport();
  const bus = createCompanionBus(transport, 'origin-self');
  const received: CompanionBusMessage[] = [];

  bus.subscribe('usr_1', (message) => received.push(message));
  bus.publish({ learnerId: 'usr_1', event: event('usr_1') });

  assert.equal(received.length, 1);
});

test('oversized state messages fall back to event-only payloads', async () => {
  const published: string[] = [];
  const wrapped = {
    async publish(payload: string) {
      published.push(payload);
    },
    subscribe() {
      return () => {};
    },
  };
  const bus = createCompanionBus(wrapped, 'origin-a');
  const hugeState = state('usr_1');
  (hugeState as unknown as { padding: string }).padding = 'x'.repeat(9_000);

  bus.publish({ learnerId: 'usr_1', state: hugeState, event: event('usr_1') });
  await Promise.resolve();

  assert.equal(published.length, 1);
  const envelope = JSON.parse(published[0] ?? '{}') as { message: CompanionBusMessage };
  assert.equal(envelope.message.state, undefined);
  assert.equal(envelope.message.event?.id, 'evt_1');
});

test('messages larger than the notify budget are not broadcast', async () => {
  const published: string[] = [];
  const bus = createCompanionBus({
    async publish(payload: string) {
      published.push(payload);
    },
    subscribe() {
      return () => {};
    },
  }, 'origin-a');

  const hugeEvent = event('usr_1');
  hugeEvent.payload = { blob: 'x'.repeat(9_000) };
  bus.publish({ learnerId: 'usr_1', event: hugeEvent });
  await Promise.resolve();

  assert.deepEqual(published, []);
});

test('transport errors do not break local delivery', async () => {
  const bus = createCompanionBus({
    async publish() {
      throw new Error('database down');
    },
    subscribe() {
      return () => {};
    },
  }, 'origin-a');
  const received: CompanionBusMessage[] = [];
  bus.subscribe('usr_1', (message) => received.push(message));

  bus.publish({ learnerId: 'usr_1', event: event('usr_1') });
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(received.length, 1);
});
