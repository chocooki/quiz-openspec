import { describe, expect, it, vi } from 'vitest';
import { clearMember, clearTeacher, loadMember, loadTeacher, saveMember, saveTeacher } from '../src/storage';

describe('storage', () => {
  it('UT-UI-STORE-01 save → load 相同', () => {
    const member = { token: 'tok_1', roomCode: 'K7Q2MX', memberId: 'mem_1' };
    saveMember(member);
    expect(loadMember()).toEqual(member);
    expect(JSON.parse(window.localStorage.getItem('quiz.member')!)).toEqual(member);
    saveTeacher({ token: 'tt' });
    expect(loadTeacher()).toEqual({ token: 'tt' });
    expect(JSON.parse(window.sessionStorage.getItem('quiz.teacher')!)).toEqual({ token: 'tt' });
    clearMember();
    clearTeacher();
    expect(loadMember()).toBeNull();
    expect(loadTeacher()).toBeNull();
  });

  it('UT-UI-STORE-02 localStorage 中為壞 JSON → load 回傳 null 且已清除', () => {
    window.localStorage.setItem('quiz.member', '{not json');
    expect(loadMember()).toBeNull();
    expect(window.localStorage.getItem('quiz.member')).toBeNull();
    // 合法 JSON 但欄位不完整也視為壞資料
    window.localStorage.setItem('quiz.member', JSON.stringify({ token: 'x' }));
    expect(loadMember()).toBeNull();
    expect(window.localStorage.getItem('quiz.member')).toBeNull();
    window.sessionStorage.setItem('quiz.teacher', 'oops');
    expect(loadTeacher()).toBeNull();
    expect(window.sessionStorage.getItem('quiz.teacher')).toBeNull();
  });

  it('UT-UI-STORE-03 localStorage.getItem 丟例外 → 回傳 null，不丟例外', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    expect(loadMember()).toBeNull();
    expect(loadTeacher()).toBeNull();
    expect(() => saveMember({ token: 'a', roomCode: 'b', memberId: 'c' })).not.toThrow();
    expect(() => saveTeacher({ token: 'a' })).not.toThrow();
    expect(() => clearMember()).not.toThrow();
    expect(() => clearTeacher()).not.toThrow();
  });
});
