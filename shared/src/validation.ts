import {
  MAX_ANSWER_LENGTH,
  MAX_NICKNAME_LENGTH,
  NICKNAME_PATTERN,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
} from './constants.js';
import { AppError } from './errors.js';

/** trim；長度 1–20 且符合 NICKNAME_PATTERN，否則 throw INVALID_NICKNAME */
export function normalizeNickname(s: string): string {
  const v = typeof s === 'string' ? s.trim() : '';
  // 以 code point 計算長度（擴充 A 皆在 BMP，但保持一致）
  const length = [...v].length;
  if (length < 1 || length > MAX_NICKNAME_LENGTH || !NICKNAME_PATTERN.test(v)) {
    throw new AppError('INVALID_NICKNAME');
  }
  return v;
}

/** normalizeNickname(s).toLowerCase() */
export function nicknameKey(s: string): string {
  return normalizeNickname(s).toLowerCase();
}

/** trim + toUpperCase；需為 6 碼且字元在 ROOM_CODE_ALPHABET，否則 SESSION_NOT_FOUND */
export function normalizeRoomCode(s: string): string {
  const v = typeof s === 'string' ? s.trim().toUpperCase() : '';
  if (v.length !== ROOM_CODE_LENGTH || [...v].some((ch) => !ROOM_CODE_ALPHABET.includes(ch))) {
    throw new AppError('SESSION_NOT_FOUND');
  }
  return v;
}

/** 回傳 trim 後的答案；錯誤碼依 TECH_SPEC §7.9 submit 步驟 4–5 */
export function validateAnswers(answers: string[], subCount: number, isGroup: boolean): string[] {
  if (!Array.isArray(answers) || answers.length !== subCount || answers.some((a) => typeof a !== 'string')) {
    throw new AppError('INVALID_INPUT');
  }
  const trimmed = answers.map((a) => a.trim());
  if (trimmed.some((a) => a === '')) {
    throw new AppError(isGroup ? 'GROUP_INCOMPLETE' : 'ANSWER_REQUIRED');
  }
  if (trimmed.some((a) => a.length > MAX_ANSWER_LENGTH)) {
    throw new AppError('ANSWER_TOO_LONG');
  }
  return trimmed;
}
