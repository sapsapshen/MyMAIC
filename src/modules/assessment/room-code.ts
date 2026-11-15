import { randomInt } from 'node:crypto';

// 去掉容易读错的 I/O/0/1，房间码要能被口述抄写在黑板上。
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_LENGTH = 6;

export function generateRoomCode() {
  let code = '';
  for (let index = 0; index < ROOM_CODE_LENGTH; index += 1) {
    code += ROOM_CODE_ALPHABET[randomInt(0, ROOM_CODE_ALPHABET.length)];
  }
  return code;
}

export function normalizeRoomCode(value: string) {
  return value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function isValidRoomCode(value: string) {
  const normalized = normalizeRoomCode(value);
  return (
    normalized.length === ROOM_CODE_LENGTH
    && [...normalized].every((char) => ROOM_CODE_ALPHABET.includes(char))
  );
}
