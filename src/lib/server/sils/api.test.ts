import assert from 'node:assert/strict';
import test from 'node:test';
import { secondStamp, selfAssessmentState } from './api.ts';

test('secondStamp folds millisecond timestamps into seconds and keeps second stamps', () => {
  assert.equal(secondStamp(1750000000123), 1750000000);
  assert.equal(secondStamp(1750000000), 1750000000);
});

test('selfAssessmentState keeps valid states and drops unknown tokens', () => {
  assert.equal(selfAssessmentState('pass'), 'pass');
  assert.equal(selfAssessmentState('partial'), 'partial');
  assert.equal(selfAssessmentState('fail'), 'fail');
  assert.equal(selfAssessmentState('graded'), '');
  assert.equal(selfAssessmentState(1), '');
  assert.equal(selfAssessmentState(undefined), '');
});
