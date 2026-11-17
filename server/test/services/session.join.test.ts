import { describe, expect, it } from 'vitest';
import { makeTestService } from '../helpers/makeTestService.js';

const err = (code: string) => expect.objectContaining({ code });

function setup() {
  const t = makeTestService();
  const view = t.service.createSession({ teamCount: 3 });
  return { ...t, view, sid: view.session.id, room: view.session.roomCode, teams: view.teams.map((x) => x.id) };
}

function countOf(t: ReturnType<typeof setup>, teamId: string): number {
  return t.service.getPublicInfo(t.room).teams.find((x) => x.id === teamId)!.memberCount;
}

describe('SessionService join', () => {
  it('UT-SVC-JOIN-01 正常加入：回傳 token，該組 memberCount 1', () => {
    const t = setup();
    const r = t.service.join(t.room, { teamId: t.teams[0], nickname: ' 小明 ' });
    expect(r).toEqual({ token: expect.any(String), memberId: expect.any(String), teamId: t.teams[0], sessionId: t.sid });
    expect(countOf(t, t.teams[0])).toBe(1);
    expect(countOf(t, t.teams[1])).toBe(0);
    const info = t.service.getPublicInfo(t.room);
    expect(info.roomCode).toBe(t.room);
    expect(info.phase).toBe('SETUP');
    expect(info.teams.map((x) => x.name)).toEqual(['第 1 組', '第 2 組', '第 3 組']);
    expect(t.service.resolveMember(r.token).nickname).toBe('小明');
  });

  it('UT-SVC-JOIN-01 加入後推播給老師與該組', () => {
    const t = setup();
    t.broadcaster.calls = [];
    t.service.join(t.room, { teamId: t.teams[1], nickname: 'Amy' });
    expect(t.broadcaster.calls).toEqual([{ sessionId: t.sid, scope: { teacher: true, teamIds: [t.teams[1]] } }]);
  });

  it('UT-SVC-JOIN-02 roomCode 小寫可加入', () => {
    const t = setup();
    const r = t.service.join(` ${t.room.toLowerCase()} `, { teamId: t.teams[0], nickname: 'Amy' });
    expect(r.sessionId).toBe(t.sid);
    expect(t.service.getPublicInfo(t.room.toLowerCase()).roomCode).toBe(t.room);
  });

  it('UT-SVC-JOIN-03 不存在的房間碼 → SESSION_NOT_FOUND', () => {
    const t = setup();
    expect(() => t.service.join('ZZZZZZ', { teamId: t.teams[0], nickname: 'Amy' })).toThrowError(err('SESSION_NOT_FOUND'));
    expect(() => t.service.join('bad', { teamId: t.teams[0], nickname: 'Amy' })).toThrowError(err('SESSION_NOT_FOUND'));
    expect(() => t.service.getPublicInfo('ZZZZZZ')).toThrowError(err('SESSION_NOT_FOUND'));
  });

  it('UT-SVC-JOIN-04 teamId 屬於別的活動 → TEAM_NOT_FOUND', () => {
    const t = setup();
    const other = t.service.createSession({});
    expect(() => t.service.join(t.room, { teamId: other.teams[0].id, nickname: 'Amy' })).toThrowError(err('TEAM_NOT_FOUND'));
    expect(() => t.service.join(t.room, { teamId: 'team_nope', nickname: 'Amy' })).toThrowError(err('TEAM_NOT_FOUND'));
  });

  it('UT-SVC-JOIN-05 同組 Amy 後再 amy → NICKNAME_TAKEN；其他組可用 amy', () => {
    const t = setup();
    t.service.join(t.room, { teamId: t.teams[0], nickname: 'Amy' });
    expect(() => t.service.join(t.room, { teamId: t.teams[0], nickname: 'amy' })).toThrowError(err('NICKNAME_TAKEN'));
    expect(countOf(t, t.teams[0])).toBe(1);
    expect(() => t.service.join(t.room, { teamId: t.teams[1], nickname: 'amy' })).not.toThrow();
  });

  it('UT-SVC-JOIN-06 resolveMember(bad) → UNAUTHORIZED', () => {
    const t = setup();
    expect(() => t.service.resolveMember('bad')).toThrowError(err('UNAUTHORIZED'));
    expect(() => t.service.resolveMember('')).toThrowError(err('UNAUTHORIZED'));
    expect(() => t.service.getTeamView('bad')).toThrowError(err('UNAUTHORIZED'));
  });

  it('UT-SVC-JOIN-07 RUNNING、ENDED 中加入成功', () => {
    const t = setup();
    t.repo.updateSession(t.sid, { phase: 'RUNNING' }); // 001 不實作 start（TECH_SPEC §14.1 補充）
    expect(() => t.service.join(t.room, { teamId: t.teams[0], nickname: 'Amy' })).not.toThrow();
    t.repo.updateSession(t.sid, { phase: 'ENDED' });
    expect(() => t.service.join(t.room, { teamId: t.teams[0], nickname: 'Bob' })).not.toThrow();
    expect(countOf(t, t.teams[0])).toBe(2);
  });

  it('UT-SVC-JOIN-08 以原 token 再次 getTeamView 回到同一組，資料一致', () => {
    const t = setup();
    const r = t.service.join(t.room, { teamId: t.teams[1], nickname: 'Amy' });
    t.service.join(t.room, { teamId: t.teams[0], nickname: 'SECRETNICKB' });
    const v1 = t.service.getTeamView(r.token);
    const v2 = t.service.getTeamView(r.token);
    expect(v1).toEqual(v2);
    expect(v1.team.id).toBe(t.teams[1]);
    expect(v1.team.name).toBe('第 2 組');
    expect(v1.team.members).toEqual([{ id: r.memberId, nickname: 'Amy', online: false }]);
    expect(v1.session).toEqual({ roomCode: t.room, phase: 'SETUP', round: 1 });
    expect(JSON.stringify(v1)).not.toContain('SECRETNICKB');
    const me = t.service.resolveMember(r.token);
    expect(me).toEqual(expect.objectContaining({ id: r.memberId, teamId: t.teams[1], sessionId: t.sid, nickname: 'Amy' }));
  });

  it('UT-SVC-JOIN-09 暱稱 小明😀 → INVALID_NICKNAME，memberCount 不變', () => {
    const t = setup();
    expect(() => t.service.join(t.room, { teamId: t.teams[0], nickname: '小明😀' })).toThrowError(err('INVALID_NICKNAME'));
    expect(countOf(t, t.teams[0])).toBe(0);
  });

  it('UT-SVC-JOIN-10 同一組連續加入 25 位成員全部成功（不設上限）', () => {
    const t = setup();
    for (let i = 1; i <= 25; i++) {
      t.service.join(t.room, { teamId: t.teams[2], nickname: `Student${i}` });
    }
    expect(countOf(t, t.teams[2])).toBe(25);
  });

  it('UT-SVC-JOIN-08 setOnline：狀態改變時推播並更新 lastSeenAt，狀態沒變時不推播', () => {
    const t = setup();
    const r = t.service.join(t.room, { teamId: t.teams[0], nickname: 'Amy' });
    t.broadcaster.calls = [];
    t.clock.advance(500);
    t.service.setOnline(r.memberId, true);
    expect(t.service.getTeamView(r.token).team.members[0].online).toBe(true);
    expect(t.repo.getMemberById(r.memberId)?.lastSeenAt).toBe(t.clock.now());
    t.service.setOnline(r.memberId, true);
    expect(t.broadcaster.calls).toEqual([{ sessionId: t.sid, scope: { teacher: true, teamIds: [t.teams[0]] } }]);
    t.service.setOnline(r.memberId, false);
    expect(t.service.getTeacherView(t.sid).teams[0].members[0].online).toBe(false);
    expect(t.broadcaster.calls).toHaveLength(2);
    t.service.setOnline('mem_nope', true); // 不存在的成員：忽略
    expect(t.broadcaster.calls).toHaveLength(2);
  });
});
