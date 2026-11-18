import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { TeacherView } from '@quiz/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { createFakeGateway } from '../../src/sheets/fakeGateway.js';
import { loadSnapshot } from '../helpers/fixtures.js';
import { startTestServer, until, type TestServer } from './helpers.js';

// 002 匯入 API 與 devRoutes 的整合測試（無對應測試 ID；design 測試策略）

const FIXTURE_DIR = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '../../../fixtures/sheets');

describe('IT 匯入 API 與 fake sheet 開發 API', () => {
  let t: TestServer | null = null;
  afterEach(async () => {
    await t?.close();
    t = null;
  });

  it('IT 匯入：老師 token 匯入 fixture-template-a 回 200 { view, summary }，老師 Socket 收到 READY', async () => {
    t = await startTestServer();
    const teacher = await t.loginTeacher();
    const auth = { Authorization: `Bearer ${teacher}` };
    const created = await t.request.post('/api/teacher/sessions').set(auth).send({});
    const sid = created.body.session.id as string;

    const states: TeacherView[] = [];
    const socket = t.connect({ token: teacher, sessionId: sid });
    socket.on('teacher:state', (v: TeacherView) => states.push(v));
    await until(() => states.length > 0);

    const res = await t.request.post(`/api/teacher/sessions/${sid}/import`).set(auth).send({ spreadsheet: 'fixture-template-a' });
    expect(res.status).toBe(200);
    expect(res.body.summary).toEqual({ questionCount: 4, groupCount: 2, singleCount: 2, subQuestionCount: 4, warnings: [] });
    expect(res.body.view.session.phase).toBe('READY');
    expect(res.body.view.questions).toHaveLength(4);
    expect(res.body.view.importSummary).toEqual(res.body.summary);

    await until(() => states.some((s) => s.session.phase === 'READY'));
    const ready = states.find((s) => s.session.phase === 'READY')!;
    expect(ready.importSummary).not.toBeNull();
    expect(ready.questions.map((q) => q.number)).toEqual([1, 2, 3, 4]);

    // 重新整理（GET current）仍有題目與摘要
    const current = await t.request.get('/api/teacher/sessions/current').set(auth);
    expect(current.body.importSummary).toEqual(res.body.summary);
  });

  it('IT 匯入：本文缺 spreadsheet → 422 INVALID_INPUT；錯誤碼對照 HTTP 狀態', async () => {
    t = await startTestServer();
    const teacher = await t.loginTeacher();
    const auth = { Authorization: `Bearer ${teacher}` };
    const sid = (await t.request.post('/api/teacher/sessions').set(auth).send({})).body.session.id as string;

    const missing = await t.request.post(`/api/teacher/sessions/${sid}/import`).set(auth).send({});
    expect(missing.status).toBe(422);
    expect(missing.body.error.code).toBe('INVALID_INPUT');

    const badUrl = await t.request.post(`/api/teacher/sessions/${sid}/import`).set(auth).send({ spreadsheet: 'hello' });
    expect(badUrl.status).toBe(422);
    expect(badUrl.body.error.code).toBe('INVALID_SPREADSHEET_URL');

    const notFound = await t.request
      .post(`/api/teacher/sessions/${sid}/import`)
      .set(auth)
      .send({ spreadsheet: 'no-such-spreadsheet' });
    expect(notFound.status).toBe(404);
    expect(notFound.body.error.code).toBe('SHEETS_NOT_FOUND');

    const noToken = await t.request.post(`/api/teacher/sessions/${sid}/import`).send({ spreadsheet: 'fixture-template-a' });
    expect(noToken.status).toBe(401);
  });

  it('IT devRoutes：GET 回 200、reset 回 204、nope 回 404', async () => {
    t = await startTestServer({ devSheets: createFakeGateway(FIXTURE_DIR) });
    const get = await t.request.get('/api/dev/fake-sheets/fixture-template-a');
    expect(get.status).toBe(200);
    expect(get.body).toEqual(loadSnapshot('template-a'));
    const reset = await t.request.post('/api/dev/fake-sheets/fixture-template-a/reset');
    expect(reset.status).toBe(204);
    expect((await t.request.get('/api/dev/fake-sheets/fixture-template-a')).body).toEqual(loadSnapshot('template-a'));
    const nope = await t.request.get('/api/dev/fake-sheets/nope');
    expect(nope.status).toBe(404);
    expect(nope.body.error.code).toBe('SHEETS_NOT_FOUND');
    expect((await t.request.post('/api/dev/fake-sheets/nope/reset')).status).toBe(404);
  });

  it('IT devRoutes：未提供 devSheets（google 模式）時 /api/dev/... 回 404', async () => {
    t = await startTestServer();
    expect((await t.request.get('/api/dev/fake-sheets/fixture-template-a')).status).toBe(404);
    expect((await t.request.post('/api/dev/fake-sheets/fixture-template-a/reset')).status).toBe(404);
  });
});
