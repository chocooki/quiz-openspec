import { describe, expect, it } from 'vitest';
import { AuthService } from '../../src/services/authService.js';
import { SeqIdGen } from '../helpers/seqIdGen.js';

const UNAUTHORIZED = expect.objectContaining({ code: 'UNAUTHORIZED' });

describe('AuthService', () => {
  it('UT-AUTH-01 正確密碼回傳 token，verifyTeacher 通過', () => {
    const auth = new AuthService('secret-pass', new SeqIdGen());
    const token = auth.login('secret-pass');
    expect(typeof token).toBe('string');
    expect(() => auth.verifyTeacher(token)).not.toThrow();
    expect(auth.isTeacher(token)).toBe(true);
  });

  it('UT-AUTH-02 錯誤密碼、長度不同的密碼 → UNAUTHORIZED', () => {
    const auth = new AuthService('secret-pass', new SeqIdGen());
    expect(() => auth.login('secret-pasS')).toThrowError(UNAUTHORIZED); // 同長度、內容不同
    expect(() => auth.login('short')).toThrowError(UNAUTHORIZED);       // 長度不同
    expect(() => auth.login('')).toThrowError(UNAUTHORIZED);
  });

  it('UT-AUTH-03 verifyTeacher(undefined)、未知 token → UNAUTHORIZED', () => {
    const auth = new AuthService('secret-pass', new SeqIdGen());
    expect(() => auth.verifyTeacher(undefined)).toThrowError(UNAUTHORIZED);
    expect(() => auth.verifyTeacher('tok_999')).toThrowError(UNAUTHORIZED);
    expect(auth.isTeacher(undefined)).toBe(false);
  });

  it('UT-AUTH-04 登入兩次得到兩個不同且皆有效的 token', () => {
    const auth = new AuthService('secret-pass', new SeqIdGen());
    const t1 = auth.login('secret-pass');
    const t2 = auth.login('secret-pass');
    expect(t1).not.toBe(t2);
    expect(() => auth.verifyTeacher(t1)).not.toThrow();
    expect(() => auth.verifyTeacher(t2)).not.toThrow();
  });
});
