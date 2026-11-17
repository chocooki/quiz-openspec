import { describe, expect, it } from 'vitest';
import type { ErrorCode } from '../src/errors.js';
import { nicknameKey, normalizeNickname, normalizeRoomCode, validateAnswers } from '../src/validation.js';

function codeOf(fn: () => unknown): ErrorCode | undefined {
  try {
    fn();
  } catch (e) {
    return (e as { code?: ErrorCode }).code;
  }
  return undefined;
}

describe('validation', () => {
  it('UT-VAL-01 normalizeNickname 去除前後空白', () => {
    expect(normalizeNickname(' 小明 ')).toBe('小明');
  });

  it('UT-VAL-02 空字串與純空白暱稱 → INVALID_NICKNAME', () => {
    expect(codeOf(() => normalizeNickname(''))).toBe('INVALID_NICKNAME');
    expect(codeOf(() => normalizeNickname('   '))).toBe('INVALID_NICKNAME');
  });

  it('UT-VAL-03 暱稱 20 字通過、21 字 INVALID_NICKNAME', () => {
    expect(normalizeNickname('a'.repeat(20))).toBe('a'.repeat(20));
    expect(normalizeNickname('明'.repeat(20))).toBe('明'.repeat(20));
    expect(codeOf(() => normalizeNickname('a'.repeat(21)))).toBe('INVALID_NICKNAME');
  });

  it('UT-VAL-04 nicknameKey 不分大小寫與前後空白', () => {
    expect(nicknameKey('Amy')).toBe(nicknameKey(' amy '));
  });

  it('UT-VAL-05 normalizeRoomCode 去空白並轉大寫', () => {
    expect(normalizeRoomCode(' k7q2mx ')).toBe('K7Q2MX');
  });

  it('UT-VAL-06 房間碼 5 碼或含 0 → SESSION_NOT_FOUND', () => {
    expect(codeOf(() => normalizeRoomCode('K7Q2M'))).toBe('SESSION_NOT_FOUND');
    expect(codeOf(() => normalizeRoomCode('K7Q2M0'))).toBe('SESSION_NOT_FOUND');
  });

  it('UT-VAL-07 validateAnswers 回傳 trim 後的答案', () => {
    expect(validateAnswers([' CPU '], 1, false)).toEqual(['CPU']);
  });

  it('UT-VAL-08 答案陣列長度不等於 subCount → INVALID_INPUT', () => {
    expect(codeOf(() => validateAnswers(['a'], 2, true))).toBe('INVALID_INPUT');
    expect(codeOf(() => validateAnswers(['a', 'b'], 1, false))).toBe('INVALID_INPUT');
  });

  it('UT-VAL-09 單題空白 → ANSWER_REQUIRED', () => {
    expect(codeOf(() => validateAnswers(['  '], 1, false))).toBe('ANSWER_REQUIRED');
  });

  it('UT-VAL-10 題組有空白子題 → GROUP_INCOMPLETE', () => {
    expect(codeOf(() => validateAnswers(['CPU', ''], 2, true))).toBe('GROUP_INCOMPLETE');
  });

  it('UT-VAL-11 答案 200 字通過、201 字 ANSWER_TOO_LONG', () => {
    expect(validateAnswers(['x'.repeat(200)], 1, false)).toEqual(['x'.repeat(200)]);
    expect(codeOf(() => validateAnswers(['x'.repeat(201)], 1, false))).toBe('ANSWER_TOO_LONG');
  });

  it('UT-VAL-12 不允許的暱稱字元 → INVALID_NICKNAME', () => {
    for (const s of ['小 明', 'Amy_01', '小明😀', 'ＡＢ', '𠀀']) {
      expect(codeOf(() => normalizeNickname(s)), s).toBe('INVALID_NICKNAME');
    }
  });

  it('UT-VAL-13 允許的暱稱字元回傳原字串', () => {
    for (const s of ['Amy01', '小明2', '㐀']) {
      expect(normalizeNickname(s)).toBe(s);
    }
  });
});
