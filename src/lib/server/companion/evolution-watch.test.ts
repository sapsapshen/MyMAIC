/**
 * Regression tests for scoreboard classification.
 *
 * The real `evolve/bench/study-companion/scoreboard.jsonl` mixes two shapes for
 * `version`: the baseline round writes a number (`1`) and candidate rounds write
 * a string (`"2-cand"`). Classifying them with a bare `version.endsWith('-cand')`
 * threw `d.endsWith is not a function` inside the heartbeat tick, which took the
 * whole tick down with it — `runtime.tick` was never appended and the runtime log
 * stopped dead after `runtime.boot`. These tests pin the coercion.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyRound } from './evolution-watch.ts';

test('a numeric baseline version is coerced, not crashed on', () => {
  const round = classifyRound({ version: 1, mean: 29, runs: 1 });
  assert.equal(round.version, '1');
  assert.equal(round.isCandidate, false);
  assert.equal(round.mean, 29);
  assert.equal(round.runs, 1);
});

test('a string candidate version is detected as a candidate', () => {
  const round = classifyRound({ version: '5-cand', mean: 95, runs: 3 });
  assert.equal(round.version, '5-cand');
  assert.equal(round.isCandidate, true);
  assert.equal(round.mean, 95);
});

test('a promoted (non-candidate) string version is not a candidate', () => {
  const round = classifyRound({ version: '4', mean: 80, runs: 3 });
  assert.equal(round.isCandidate, false);
});

test('a missing version degrades to the placeholder instead of throwing', () => {
  const round = classifyRound({});
  assert.equal(round.version, '?');
  assert.equal(round.isCandidate, false);
  assert.equal(round.mean, 0);
  assert.equal(round.runs, null);
});

test('a non-numeric mean does not leak NaN into the score comparison', () => {
  const round = classifyRound({ version: 'x-cand', mean: undefined });
  assert.equal(round.mean, 0);
  assert.equal(round.isCandidate, true);
});
