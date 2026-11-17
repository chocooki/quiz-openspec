import { ERROR_CODES, MESSAGES } from '@quiz/shared';
import { describe, expect, it } from 'vitest';
import { DEFAULT_ERROR_MESSAGE, messageFor, toErrorView } from '../src/messages';

describe('messages', () => {
  it('UT-UI-MSG-01 每個 ErrorCode 皆有中文訊息；未知碼回傳預設訊息', () => {
    expect(ERROR_CODES.length).toBe(24);
    for (const code of ERROR_CODES) {
      const msg = messageFor(code);
      expect(msg).toBe(MESSAGES[code]);
      expect(msg).toMatch(/[一-鿿]/);
    }
    expect(messageFor('WHATEVER')).toBe('發生未預期錯誤，請重新整理');
    expect(messageFor('NETWORK')).toBe(DEFAULT_ERROR_MESSAGE);
    expect(messageFor('INTERNAL')).toBe(DEFAULT_ERROR_MESSAGE);
  });

  it('UT-UI-MSG-01 toErrorView 依代碼轉換，非預期錯誤回預設訊息', () => {
    expect(toErrorView({ code: 'NICKNAME_TAKEN' })).toEqual({ code: 'NICKNAME_TAKEN', message: '這個暱稱在組內已被使用' });
    expect(toErrorView(new Error('x'))).toEqual({ code: 'UNKNOWN', message: DEFAULT_ERROR_MESSAGE });
    expect(toErrorView(null)).toEqual({ code: 'UNKNOWN', message: DEFAULT_ERROR_MESSAGE });
  });
});
