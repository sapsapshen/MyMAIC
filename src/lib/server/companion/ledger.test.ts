/**
 * Companion ledger — 不间断性单测。
 *
 * 断言的核心是用户要求的那条："显式、持久、不间断"：
 *   * seq 在每个 learner 内严格 +1（无缺口）
 *   * prev_hash 形成连续哈希链（缺行/篡改可检出）
 *   * 缓存清空后从文件重建仍成立（持久性）
 */

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { appendEvent, canonicalJson, resetLedgerCaches, verifyChain } from './ledger.ts';

function freshLearnerId(): string {
  return `test_chain_${randomUUID()}`;
}

test('canonicalJson sorts keys deterministically', () => {
  assert.equal(canonicalJson({ b: 1, a: 2 }), '{"a":2,"b":1}');
  assert.equal(canonicalJson({ a: [3, { y: 1, x: 2 }] }), '{"a":[3,{"x":2,"y":1}]}');
  assert.equal(canonicalJson(null), 'null');
});

test('appendEvent allocates a dense, verifiable sequence', async () => {
  const learnerId = freshLearnerId();

  const first = await appendEvent({ learnerId, kind: 'runtime.boot', source: 'runtime', payload: { pid: 1 } });
  const second = await appendEvent({ learnerId, kind: 'runtime.tick', source: 'heartbeat', payload: { tickIndex: 1 } });
  const third = await appendEvent({ learnerId, kind: 'presence.enter', source: 'presence', payload: { route: '/mentor' } });

  assert.equal(first.seq, 1);
  assert.equal(second.seq, 2);
  assert.equal(third.seq, 3);

  // 哈希链：后一条的 prevHash 必须等于前一条的 hash
  assert.equal(second.prevHash, first.hash);
  assert.equal(third.prevHash, second.hash);
  assert.equal(first.prevHash, null);

  const report = await verifyChain(learnerId);
  assert.equal(report.ok, true);
  assert.equal(report.totalEvents, 3);
  assert.equal(report.firstSeq, 1);
  assert.equal(report.lastSeq, 3);
  assert.deepEqual(report.gaps, []);
  assert.deepEqual(report.brokenLinks, []);
});

test('chain survives a cold cache rebuild from disk', async () => {
  const learnerId = freshLearnerId();
  await appendEvent({ learnerId, kind: 'runtime.boot', source: 'runtime', payload: {} });

  // 模拟进程重启：内存里的 chain/queue 全丢，只靠文件。
  resetLedgerCaches();

  const next = await appendEvent({ learnerId, kind: 'runtime.tick', source: 'heartbeat', payload: { tickIndex: 1 } });
  assert.equal(next.seq, 2, 'seq must continue from the persisted chain, not restart at 1');

  const report = await verifyChain(learnerId);
  assert.equal(report.ok, true);
  assert.equal(report.totalEvents, 2);
});

test('concurrent appends never duplicate a sequence number', async () => {
  const learnerId = freshLearnerId();

  await Promise.all(
    Array.from({ length: 12 }, (_, i) =>
      appendEvent({ learnerId, kind: 'runtime.tick', source: 'heartbeat', payload: { i } }),
    ),
  );

  const report = await verifyChain(learnerId);
  assert.equal(report.totalEvents, 12);
  assert.deepEqual(report.gaps, [], 'no sequence gaps under concurrency');
  assert.deepEqual(report.brokenLinks, []);
  assert.equal(report.ok, true);
});

test('evolution events carry a phase and land on the system ledger', async () => {
  const learnerId = freshLearnerId();
  const event = await appendEvent({
    learnerId,
    kind: 'evolution.accepted',
    source: 'evolution',
    phase: 'accept',
    runId: 'run-abc',
    payload: { agentId: 'study-companion', version: 3, mean: 92 },
  });

  assert.equal(event.phase, 'accept');
  assert.equal(event.runId, 'run-abc');
  assert.equal(event.source, 'evolution');
});
