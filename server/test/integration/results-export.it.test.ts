import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createFakeGateway } from '../../src/sheets/fakeGateway.js';
import { startTestServer } from './helpers.js';

async function setup() {
  const fakeSheets = createFakeGateway(path.resolve(fileURLToPath(new URL('.', import.meta.url)), '../../../fixtures/sheets'));
  await fakeSheets.reset('fixture-template-a');
  const server = await startTestServer({ gateway: fakeSheets, devSheets: fakeSheets });
  const teacherToken = await server.loginTeacher();
  const created = await server.request.post('/api/teacher/sessions')
    .set('Authorization', `Bearer ${teacherToken}`)
    .send({ teamCount: 2, fairnessMode: 'speed' })
    .expect(201);
  const sessionId = created.body.session.id as string;
  await server.request.post(`/api/teacher/sessions/${sessionId}/import`)
    .set('Authorization', `Bearer ${teacherToken}`)
    .send({ spreadsheet: 'fixture-template-a' })
    .expect(200);
  const members = await Promise.all((created.body.teams as { id: string }[]).map(async (team, index) => {
    const joined = await server.request.post(`/api/public/sessions/${created.body.session.roomCode}/join`)
      .send({ teamId: team.id, nickname: `RouteStudent${index + 1}` })
      .expect(201);
    return joined.body as { token: string };
  }));
  await server.request.post(`/api/teacher/sessions/${sessionId}/start`)
    .set('Authorization', `Bearer ${teacherToken}`)
    .expect(200);
  const state = await server.request.get(`/api/teacher/sessions/${sessionId}`)
    .set('Authorization', `Bearer ${teacherToken}`)
    .expect(200);
  const questionId = state.body.questions.find((question: { isGroup: boolean }) => !question.isGroup).id as string;
  return { server, teacherToken, sessionId, members, questionId, roomCode: created.body.session.roomCode as string };
}

async function setupFlow() {
  const fakeSheets = createFakeGateway(path.resolve(fileURLToPath(new URL('.', import.meta.url)), '../../../fixtures/sheets'));
  await fakeSheets.reset('fixture-template-a');
  const server = await startTestServer({ gateway: fakeSheets, devSheets: fakeSheets });
  const teacherToken = await server.loginTeacher();
  const created = await server.request.post('/api/teacher/sessions')
    .set('Authorization', `Bearer ${teacherToken}`)
    .send({ teamCount: 3, fairnessMode: 'speed' })
    .expect(201);
  const sessionId = created.body.session.id as string;
  const roomCode = created.body.session.roomCode as string;
  await server.request.post(`/api/teacher/sessions/${sessionId}/import`)
    .set('Authorization', `Bearer ${teacherToken}`)
    .send({ spreadsheet: 'fixture-template-a' })
    .expect(200);
  const teams = created.body.teams as { id: string }[];
  const members = await Promise.all(teams.map(async (team, index) => {
    const joined = await server.request.post(`/api/public/sessions/${roomCode}/join`)
      .send({ teamId: team.id, nickname: `FlowStudent${index + 1}` })
      .expect(201);
    return joined.body as { token: string };
  }));
  const state = await server.request.get(`/api/teacher/sessions/${sessionId}`)
    .set('Authorization', `Bearer ${teacherToken}`)
    .expect(200);
  const groupQuestion = state.body.questions.find((question: { number: number }) => question.number === 1).id as string;
  const singleQuestion = state.body.questions.find((question: { number: number }) => question.number === 3).id as string;
  return { server, teacherToken, sessionId, members, groupQuestion, singleQuestion, roomCode };
}

describe('results export teacher routes', () => {
  it('IT-FLOW-01 登入建立匯入加入送出結束查詢匯出並驗證 fake sheet 與 CSV', async () => {
    const t = await setupFlow();
    try {
      await t.server.request.post(`/api/teacher/sessions/${t.sessionId}/start`)
        .set('Authorization', `Bearer ${t.teacherToken}`).expect(200);
      await t.server.request.post('/api/play/submissions').set('Authorization', `Bearer ${t.members[0].token}`)
        .send({ questionId: t.groupQuestion, answers: ['CPU', '作業系統'] }).expect(201);
      await t.server.request.post('/api/play/submissions').set('Authorization', `Bearer ${t.members[1].token}`)
        .send({ questionId: t.singleQuestion, answers: ['0'] }).expect(201);
      await t.server.request.post(`/api/teacher/sessions/${t.sessionId}/end`)
        .set('Authorization', `Bearer ${t.teacherToken}`).expect(200);
      const current = await t.server.request.get(`/api/teacher/sessions/${t.sessionId}`)
        .set('Authorization', `Bearer ${t.teacherToken}`).expect(200);
      expect(current.body.session.phase).toBe('ENDED');
      await t.server.request.post(`/api/teacher/sessions/${t.sessionId}/export`)
        .set('Authorization', `Bearer ${t.teacherToken}`).expect(200);
      const sheet = await t.server.request.get('/api/dev/fake-sheets/fixture-template-a').expect(200);
      expect(sheet.body.sheets[0].values[4][6]).toBe('（1）CPU');
      expect(sheet.body.sheets[0].values[5][6]).toBe('（2）作業系統');
      expect(sheet.body.sheets[0].values[10][6]).toBe('0');
      expect(sheet.body.sheets[0].values[7][6]).toBe('（1）');
      const csv = await t.server.request.get(`/api/teacher/sessions/${t.sessionId}/export.csv`)
        .set('Authorization', `Bearer ${t.teacherToken}`).expect(200);
      expect(csv.text.startsWith('\uFEFF')).toBe(true);
    } finally {
      await t.server.close();
    }
  });

  it('IT-CSV-01 CSV HTTP 回應包含正確 Content-Type 與房間碼 round 檔名', async () => {
    const t = await setup();
    try {
      const before = await t.server.request.get(`/api/teacher/sessions/${t.sessionId}`)
        .set('Authorization', `Bearer ${t.teacherToken}`).expect(200);
      expect(before.body.session.phase).toBe('RUNNING');
      await t.server.request.post('/api/play/submissions').set('Authorization', `Bearer ${t.members[0].token}`)
        .send({ questionId: t.questionId, answers: ['csv-answer'] }).expect(201);
      await t.server.request.post(`/api/teacher/sessions/${t.sessionId}/end`)
        .set('Authorization', `Bearer ${t.teacherToken}`).expect(200);
      const csv = await t.server.request.get(`/api/teacher/sessions/${t.sessionId}/export.csv`)
        .set('Authorization', `Bearer ${t.teacherToken}`).expect(200);
      expect(csv.headers['content-type']).toBe('text/csv; charset=utf-8');
      expect(csv.headers['content-disposition']).toContain(`results-${t.roomCode}-r1.csv`);
    } finally {
      await t.server.close();
    }
  });

  it('IT-VIS-02 結束後全部學生收到含得主答案的 results', async () => {
    const t = await setup();
    try {
      const before = await t.server.request.get(`/api/teacher/sessions/${t.sessionId}`)
        .set('Authorization', `Bearer ${t.teacherToken}`).expect(200);
      expect(before.body.session.phase).toBe('RUNNING');
      const studentSockets = t.members.map((member) => t.server.connect({ token: member.token }));
      await Promise.all(studentSockets.map((socket) => new Promise<void>((resolve) => socket.once('connect', () => resolve()))));
      const results = studentSockets.map((socket) => new Promise<{ results: { questions: { winner: { answers: string[] } | null }[] } }>((resolve) => {
        socket.on('team:state', (payload) => {
          if (payload.session.phase === 'ENDED') resolve(payload);
        });
      }));
      await t.server.request.post('/api/play/submissions').set('Authorization', `Bearer ${t.members[0].token}`)
        .send({ questionId: t.questionId, answers: ['visible-answer'] }).expect(201);
      await t.server.request.post(`/api/teacher/sessions/${t.sessionId}/end`)
        .set('Authorization', `Bearer ${t.teacherToken}`).expect(200);
      const payloads = await Promise.all(results);
      expect(payloads.every((payload) => payload.results.questions.some((question) => question.winner?.answers.includes('visible-answer')))).toBe(true);
    } finally {
      await t.server.close();
    }
  });

  it('004 teacher routes reject winner, export, restore and CSV with teacher token', async () => {
    const t = await setup();
    try {
      await t.server.request.post(`/api/play/submissions`).set('Authorization', `Bearer ${t.members[0].token}`)
        .send({ questionId: t.questionId, answers: ['first'] }).expect(201);
      await t.server.request.post(`/api/play/submissions`).set('Authorization', `Bearer ${t.members[1].token}`)
        .send({ questionId: t.questionId, answers: ['second'] }).expect(201);
      await t.server.request.post(`/api/teacher/sessions/${t.sessionId}/end`)
        .set('Authorization', `Bearer ${t.teacherToken}`).expect(200);
      await t.server.request.post(`/api/teacher/sessions/${t.sessionId}/questions/${t.questionId}/reject-winner`)
        .set('Authorization', `Bearer ${t.teacherToken}`).expect(200);
      const exported = await t.server.request.post(`/api/teacher/sessions/${t.sessionId}/export`)
        .set('Authorization', `Bearer ${t.teacherToken}`).expect(200);
      expect(exported.body.updatedCells).toBe(1);
      const restored = await t.server.request.post(`/api/teacher/sessions/${t.sessionId}/restore`)
        .set('Authorization', `Bearer ${t.teacherToken}`).expect(200);
      expect(restored.body.updatedCells).toBe(6);
      const csv = await t.server.request.get(`/api/teacher/sessions/${t.sessionId}/export.csv`)
        .set('Authorization', `Bearer ${t.teacherToken}`).expect(200);
      expect(csv.headers['content-type']).toBe('text/csv; charset=utf-8');
      expect(csv.headers['content-disposition']).toContain(`results-${t.roomCode}-r1.csv`);
      expect(csv.text.startsWith('\uFEFF')).toBe(true);
    } finally {
      await t.server.close();
    }
  });

  it('004 teacher routes require teacher token for all result actions', async () => {
    const t = await setup();
    try {
      for (const request of [
        t.server.request.post(`/api/teacher/sessions/${t.sessionId}/questions/${t.questionId}/reject-winner`),
        t.server.request.post(`/api/teacher/sessions/${t.sessionId}/export`),
        t.server.request.post(`/api/teacher/sessions/${t.sessionId}/restore`),
        t.server.request.get(`/api/teacher/sessions/${t.sessionId}/export.csv`),
      ]) {
        await request.expect(401);
      }
    } finally {
      await t.server.close();
    }
  });
});
