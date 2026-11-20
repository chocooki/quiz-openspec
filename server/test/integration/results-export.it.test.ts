import { describe, expect, it } from 'vitest';
import { startTestServer } from './helpers.js';

async function setup() {
  const server = await startTestServer();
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

describe('results export teacher routes', () => {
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
