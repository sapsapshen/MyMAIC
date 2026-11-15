import assert from 'node:assert/strict';
import test from 'node:test';
import { generateRoomCode, isValidRoomCode, normalizeRoomCode } from './room-code.ts';

test('房间码固定 6 位且不含易混字符 I/O/0/1', () => {
  for (let i = 0; i < 500; i += 1) {
    const code = generateRoomCode();
    assert.equal(code.length, 6);
    assert.equal(/[IO01]/.test(code), false, `ambiguous char in ${code}`);
    assert.equal(isValidRoomCode(code), true);
  }
});

test('归一化去掉空格与标点并转大写', () => {
  assert.equal(normalizeRoomCode(' ab-cd ef '), 'ABCDEF');
  assert.equal(normalizeRoomCode('a1b2c3'), 'A1B2C3');
});

test('校验只接受字母表内的 6 位码', () => {
  assert.equal(isValidRoomCode('ABCDEF'), true);
  assert.equal(isValidRoomCode('ABCDE'), false);
  assert.equal(isValidRoomCode('ABCDEFG'), false);
  // 归一化后留下的 1 不在字母表内：学生照抄的错码要在这里被挡掉。
  assert.equal(isValidRoomCode('A1B2C3'), false);
});
