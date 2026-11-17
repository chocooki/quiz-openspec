import type { Socket } from 'socket.io-client';
import type { TeacherView, TeamView } from '@quiz/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { startTestServer, until, waitFor, type TestServer } from './helpers.js';

describe('IT 上線狀態', () => {
  let t: TestServer;
  beforeEach(async () => {
    t = await startTestServer();
  });
  afterEach(async () => {
    await t.close();
  });

  it('IT-ONLINE-01 同成員開 2 個 socket：關 1 個仍 online；兩個都關 → offline（並驗證連線後立即收到 team:state）', async () => {
    const teacherToken = await t.loginTeacher();
    const created = t.service.createSession({ teamCount: 2 });
    const sid = created.session.id;
    const teamId = created.teams[0].id;
    const joined = t.service.join(created.session.roomCode, { teamId, nickname: 'Amy' });
    const other = t.service.join(created.session.roomCode, { teamId: created.teams[1].id, nickname: 'SECRETNICKB' });

    // 老師端記錄最新的 teacher:state
    const teacher = t.connect({ token: teacherToken, sessionId: sid });
    let latest: TeacherView = await waitFor<TeacherView>(teacher, 'teacher:state');
    teacher.on('teacher:state', (v: TeacherView) => {
      latest = v;
    });
    const onlineOf = () => latest.teams[0].members.find((m) => m.id === joined.memberId)?.online;
    expect(onlineOf()).toBe(false);

    // 第 1 個分頁：連線後立即收到本組 team:state（realtime-sync「學生連線後收到本組快照」）
    const tab1: Socket = t.connect({ token: joined.token });
    const first = await waitFor<TeamView>(tab1, 'team:state');
    expect(first.team.id).toBe(teamId);
    expect(first.team.members).toEqual([{ id: joined.memberId, nickname: 'Amy', online: true }]);
    expect('cells' in first).toBe(false);
    expect(JSON.stringify(first)).not.toContain('SECRETNICKB');
    expect(JSON.stringify(first)).not.toContain(other.memberId);
    await until(() => onlineOf() === true);

    // 第 2 個分頁
    const tab2 = t.connect({ token: joined.token });
    const second = await waitFor<TeamView>(tab2, 'team:state');
    expect(second.team.members[0].online).toBe(true);

    // 關 1 個：仍上線
    tab1.disconnect();
    await new Promise((r) => setTimeout(r, 150)); // 等伺服器處理 disconnect
    expect(t.service.getTeacherView(sid).teams[0].members[0].online).toBe(true);
    expect(onlineOf()).toBe(true);

    // 兩個都關：老師端 teacher:state 顯示離線
    tab2.disconnect();
    await until(() => onlineOf() === false);
    expect(t.service.getTeacherView(sid).teams[0].members[0].online).toBe(false);
  });
});
