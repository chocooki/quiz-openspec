import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { startTestServer, waitFor, type TestServer } from './helpers.js';

const UNAUTHORIZED_BODY = { error: { code: 'UNAUTHORIZED', message: '驗證失敗，請重新登入或加入' } };

describe('IT 身分驗證', () => {
  let t: TestServer;
  beforeEach(async () => {
    t = await startTestServer();
  });
  afterEach(async () => {
    await t.close();
  });

  it('IT-AUTH-01 不帶 token 呼叫 /api/teacher/sessions → 401，本文 {error:{code,message}}', async () => {
    const post = await t.request.post('/api/teacher/sessions').send({});
    expect(post.status).toBe(401);
    expect(post.body).toEqual(UNAUTHORIZED_BODY);
    // design Open Question 2：GET 也在比對路由之前回 401
    const get = await t.request.get('/api/teacher/sessions');
    expect(get.status).toBe(401);
    expect(get.body).toEqual(UNAUTHORIZED_BODY);
    // 錯誤 token 同樣 401
    const bad = await t.request.get('/api/teacher/sessions/current').set('Authorization', 'Bearer nope');
    expect(bad.status).toBe(401);
    expect(bad.body).toEqual(UNAUTHORIZED_BODY);
  });

  it('IT-AUTH-01 登入：密碼錯誤 401；本文格式錯誤 422 INVALID_INPUT', async () => {
    const wrong = await t.request.post('/api/teacher/login').send({ password: 'wrong' });
    expect(wrong.status).toBe(401);
    expect(wrong.body).toEqual(UNAUTHORIZED_BODY);
    const invalid = await t.request.post('/api/teacher/login').send({ password: 123 });
    expect(invalid.status).toBe(422);
    expect(invalid.body.error.code).toBe('INVALID_INPUT');
    const broken = await t.request.post('/api/teacher/login').set('Content-Type', 'application/json').send('{bad');
    expect(broken.status).toBe(422);
    expect(broken.body.error.code).toBe('INVALID_INPUT');
  });

  it('IT-AUTH-02 member token 呼叫老師 API、teacher token 呼叫 /api/play/state → 皆 401', async () => {
    const teacher = await t.loginTeacher();
    const created = await t.request.post('/api/teacher/sessions').set('Authorization', `Bearer ${teacher}`).send({});
    expect(created.status).toBe(201);
    const room = created.body.session.roomCode as string;
    const joined = await t.request
      .post(`/api/public/sessions/${room.toLowerCase()}/join`)
      .send({ teamId: created.body.teams[0].id, nickname: 'Amy' });
    expect(joined.status).toBe(201);
    const member = joined.body.token as string;

    const asMember = await t.request.get('/api/teacher/sessions/current').set('Authorization', `Bearer ${member}`);
    expect(asMember.status).toBe(401);
    expect(asMember.body).toEqual(UNAUTHORIZED_BODY);

    const asTeacher = await t.request.get('/api/play/state').set('Authorization', `Bearer ${teacher}`);
    expect(asTeacher.status).toBe(401);
    expect(asTeacher.body).toEqual(UNAUTHORIZED_BODY);

    // 正確的身分可通過
    const state = await t.request.get('/api/play/state').set('Authorization', `Bearer ${member}`);
    expect(state.status).toBe(200);
    expect(state.body.me).toEqual({ id: joined.body.memberId, nickname: 'Amy' });
    expect(state.body.team.id).toBe(created.body.teams[0].id);
    expect('cells' in state.body).toBe(false);
  });

  it('IT-AUTH-02 REST 錯誤碼與狀態：404 SESSION_NOT_FOUND、422、409', async () => {
    const teacher = await t.loginTeacher();
    const auth = { Authorization: `Bearer ${teacher}` };
    const none = await t.request.get('/api/teacher/sessions/current').set(auth);
    expect(none.status).toBe(404);
    expect(none.body.error.code).toBe('SESSION_NOT_FOUND');
    const badRange = await t.request.post('/api/teacher/sessions').set(auth).send({ teamCount: 21 });
    expect(badRange.status).toBe(422);
    expect(badRange.body.error.code).toBe('INVALID_INPUT');
    const created = await t.request.post('/api/teacher/sessions').set(auth).send({ teamCount: 3 });
    const sid = created.body.session.id as string;
    expect((await t.request.get('/api/teacher/sessions/current').set(auth)).body.session.id).toBe(sid);
    expect((await t.request.get(`/api/teacher/sessions/${sid}`).set(auth)).body.teams).toHaveLength(3);
    const patched = await t.request.patch(`/api/teacher/sessions/${sid}/settings`).set(auth).send({ fairnessMode: 'speed' });
    expect(patched.status).toBe(200);
    expect(patched.body.session.fairnessMode).toBe('speed');
    const room = created.body.session.roomCode as string;
    const pub = await t.request.get(`/api/public/sessions/${room}`);
    expect(pub.status).toBe(200);
    expect(pub.body.teams.map((x: { memberCount: number }) => x.memberCount)).toEqual([0, 0, 0]);
    expect((await t.request.get('/api/public/sessions/ZZZZZZ')).status).toBe(404);
    const teamId = created.body.teams[0].id as string;
    await t.request.post(`/api/public/sessions/${room}/join`).send({ teamId, nickname: 'Amy' }).expect(201);
    const dup = await t.request.post(`/api/public/sessions/${room}/join`).send({ teamId, nickname: 'amy' });
    expect(dup.status).toBe(409);
    expect(dup.body.error).toEqual({ code: 'NICKNAME_TAKEN', message: '這個暱稱在組內已被使用' });
    const shrink = await t.request.patch(`/api/teacher/sessions/${sid}/settings`).set(auth).send({ teamCount: 2.5 });
    expect(shrink.status).toBe(422);
  });

  it('IT-AUTH-03 Socket 以錯誤 token 連線 → connect_error.message === UNAUTHORIZED', async () => {
    const wrong = t.connect({ token: 'nope' });
    const err = await waitFor<Error>(wrong, 'connect_error');
    expect(err.message).toBe('UNAUTHORIZED');

    const empty = t.connect({});
    expect((await waitFor<Error>(empty, 'connect_error')).message).toBe('UNAUTHORIZED');

    // teacher token 但沒有帶有效 sessionId 也被拒絕
    const teacher = await t.loginTeacher();
    const noSession = t.connect({ token: teacher });
    expect((await waitFor<Error>(noSession, 'connect_error')).message).toBe('UNAUTHORIZED');
    const badSession = t.connect({ token: teacher, sessionId: 'ses_nope' });
    expect((await waitFor<Error>(badSession, 'connect_error')).message).toBe('UNAUTHORIZED');

    // 正確的老師連線立即收到 teacher:state
    const view = t.service.createSession({});
    const ok = t.connect({ token: teacher, sessionId: view.session.id });
    const state = await waitFor<{ session: { id: string } }>(ok, 'teacher:state');
    expect(state.session.id).toBe(view.session.id);
  });
});
