import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SERVER_ACTION_ID_LENGTH,
  isMalformedServerActionHeader,
} from './server-action-header';

test('non-POST requests are never treated as server actions', () => {
  assert.equal(isMalformedServerActionHeader('GET', 'x'), false);
  assert.equal(isMalformedServerActionHeader('HEAD', null), false);
});

test('POST without Next-Action passes through', () => {
  assert.equal(isMalformedServerActionHeader('POST', null), false);
});

test('POST with a 42-character action id passes through', () => {
  assert.equal(
    isMalformedServerActionHeader('POST', 'a'.repeat(SERVER_ACTION_ID_LENGTH)),
    false,
  );
});

test('POST with a short, long, or empty action id is rejected', () => {
  assert.equal(isMalformedServerActionHeader('POST', 'x'), true);
  assert.equal(isMalformedServerActionHeader('POST', 'a'.repeat(41)), true);
  assert.equal(isMalformedServerActionHeader('POST', 'a'.repeat(43)), true);
  assert.equal(isMalformedServerActionHeader('POST', ''), true);
});
