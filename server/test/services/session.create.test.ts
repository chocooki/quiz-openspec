import { describe, expect, it } from 'vitest';
import { makeTestService } from '../helpers/makeTestService.js';

const err = (code: string) => expect.objectContaining({ code });

describe('SessionService createSession／updateSettings', () => {
  it('UT-SVC-CREATE-01 createSession({}) 套用預設值', () => {
    const { service, clock } = makeTestService();
    const view = service.createSession({});
    expect(view.session.phase).toBe('SETUP');
    expect(view.session.round).toBe(1);
    expect(view.session.fairnessMode).toBe('fair');
    expect(view.session.windowSec).toBe(3);
    expect(view.session.teamCount).toBe(6);
    expect(view.session.createdAt).toBe(clock.now());
    expect(view.session.startedAt).toBeNull();
    expect(view.session.endedAt).toBeNull();
    expect(view.teams.map((t) => t.name)).toEqual(['第 1 組', '第 2 組', '第 3 組', '第 4 組', '第 5 組', '第 6 組']);
    expect(view.teams.map((t) => t.index)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(view.session.roomCode).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
  });

  it('UT-SVC-CREATE-02 房間碼重複時重抽', () => {
    const { service } = makeTestService({ roomCodes: ['AAAAA2', 'AAAAA2', 'AAAAA3'] });
    const first = service.createSession({});
    const second = service.createSession({});
    expect(first.session.roomCode).toBe('AAAAA2');
    expect(second.session.roomCode).toBe('AAAAA3');
  });

  it('UT-SVC-CREATE-02 連續 10 次都重複時丟出一般錯誤（→ 500）', () => {
    const { service } = makeTestService({ roomCodes: Array(11).fill('AAAAA2') });
    service.createSession({});
    expect(() => service.createSession({})).toThrowError(/房間碼/);
  });

  it('UT-SVC-CREATE-03 teamCount 1、21；windowSec 0、11 → INVALID_INPUT', () => {
    const { service, repo } = makeTestService();
    expect(() => service.createSession({ teamCount: 1 })).toThrowError(err('INVALID_INPUT'));
    expect(() => service.createSession({ teamCount: 21 })).toThrowError(err('INVALID_INPUT'));
    expect(() => service.createSession({ windowSec: 0 })).toThrowError(err('INVALID_INPUT'));
    expect(() => service.createSession({ windowSec: 11 })).toThrowError(err('INVALID_INPUT'));
    expect(() => service.createSession({ teamCount: 2.5 })).toThrowError(err('INVALID_INPUT'));
    expect(() =>
      service.createSession({ fairnessMode: 'slow' as unknown as 'fair' }),
    ).toThrowError(err('INVALID_INPUT'));
    expect(repo.getLatestSession()).toBeNull();
    // 邊界值可建立
    expect(service.createSession({ teamCount: 20, windowSec: 10, fairnessMode: 'speed' }).teams).toHaveLength(20);
    expect(service.createSession({ teamCount: 2, windowSec: 1 }).teams).toHaveLength(2);
  });

  it('UT-SVC-CREATE-04 6 → 8 組新增第 7、8 組', () => {
    const { service } = makeTestService();
    const sid = service.createSession({}).session.id;
    const view = service.updateSettings(sid, { teamCount: 8 });
    expect(view.session.teamCount).toBe(8);
    expect(view.teams.map((t) => t.name).slice(6)).toEqual(['第 7 組', '第 8 組']);
    expect(view.teams.map((t) => t.index)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('UT-SVC-CREATE-05 6 → 4 組：第 5 組有成員 → TEAM_HAS_MEMBERS；無成員時成功', () => {
    const { service } = makeTestService();
    const created = service.createSession({});
    const sid = created.session.id;
    service.join(created.session.roomCode, { teamId: created.teams[4].id, nickname: 'Amy' });
    expect(() => service.updateSettings(sid, { teamCount: 4 })).toThrowError(err('TEAM_HAS_MEMBERS'));
    expect(service.getTeacherView(sid).teams).toHaveLength(6);
    expect(service.getTeacherView(sid).session.teamCount).toBe(6);

    const other = makeTestService();
    const s2 = other.service.createSession({});
    const view = other.service.updateSettings(s2.session.id, { teamCount: 4 });
    expect(view.teams.map((t) => t.name)).toEqual(['第 1 組', '第 2 組', '第 3 組', '第 4 組']);
    expect(view.session.teamCount).toBe(4);
  });

  it('UT-SVC-CREATE-05 部分更新模式與秒數；範圍外 INVALID_INPUT；不存在的活動 SESSION_NOT_FOUND', () => {
    const { service } = makeTestService();
    const sid = service.createSession({}).session.id;
    const view = service.updateSettings(sid, { fairnessMode: 'speed', windowSec: 5 });
    expect(view.session.fairnessMode).toBe('speed');
    expect(view.session.windowSec).toBe(5);
    expect(view.session.teamCount).toBe(6);
    expect(service.updateSettings(sid, { teamCount: 6 }).teams).toHaveLength(6);
    expect(() => service.updateSettings(sid, { windowSec: 11 })).toThrowError(err('INVALID_INPUT'));
    expect(() => service.updateSettings('ses_x', {})).toThrowError(err('SESSION_NOT_FOUND'));
  });

  it('UT-SVC-CREATE-06 RUNNING 中 updateSettings → INVALID_PHASE', () => {
    const { service, repo } = makeTestService();
    const sid = service.createSession({}).session.id;
    repo.updateSession(sid, { phase: 'RUNNING' }); // 001 不實作 start，直接以 repo 設定（TECH_SPEC §14.1 補充）
    expect(() => service.updateSettings(sid, { teamCount: 8 })).toThrowError(err('INVALID_PHASE'));
  });

  it('UT-SVC-CREATE-07 成功操作後 broadcaster 記錄一次 publish（預設 scope）', () => {
    const { service, broadcaster } = makeTestService();
    const sid = service.createSession({}).session.id;
    expect(broadcaster.calls).toEqual([{ sessionId: sid }]);
    service.updateSettings(sid, { teamCount: 7 });
    expect(broadcaster.calls).toEqual([{ sessionId: sid }, { sessionId: sid }]);
  });

  it('UT-SVC-CREATE-07 失敗的操作不推播', () => {
    const { service, broadcaster } = makeTestService();
    expect(() => service.createSession({ teamCount: 1 })).toThrow();
    expect(broadcaster.calls).toEqual([]);
  });

  it('UT-SVC-CREATE-01 getCurrentSession：沒有活動回 null，有活動回最新建立的', () => {
    const { service, clock } = makeTestService();
    expect(service.getCurrentSession()).toBeNull();
    const first = service.createSession({});
    expect(service.getCurrentSession()?.session.id).toBe(first.session.id);
    const second = service.createSession({}); // FakeClock 時間相同時仍取後建立者
    expect(service.getCurrentSession()?.session.id).toBe(second.session.id);
    clock.advance(1000);
    expect(service.getCurrentSession()?.serverNow).toBe(clock.now());
    expect(() => service.getTeacherView('ses_x')).toThrowError(err('SESSION_NOT_FOUND'));
  });
});
