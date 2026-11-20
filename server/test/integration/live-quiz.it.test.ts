import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { FakeClock } from '../helpers/fakeClock.js';
import { systemClock } from '../../src/ports/clock.js';
import { startTestServer, until, waitFor } from './helpers.js';

async function setup(
  options: { fairnessMode?: 'speed' | 'fair'; teamCount?: number; realTime?: boolean } = {},
) {
  const server = await startTestServer(options.realTime ? { clock: systemClock } : undefined);
  const teacherToken = await server.loginTeacher();
  const created = await server.request
    .post('/api/teacher/sessions')
    .set('Authorization', `Bearer ${teacherToken}`)
    .send({ fairnessMode: options.fairnessMode ?? 'speed', teamCount: options.teamCount ?? 2 })
    .expect(201);
  await server.request
    .post(`/api/teacher/sessions/${created.body.session.id}/import`)
    .set('Authorization', `Bearer ${teacherToken}`)
    .send({ spreadsheet: 'fixture-template-a' })
    .expect(200);
  const teams = created.body.teams as { id: string }[];
  const members = await Promise.all(teams.map(async (team, index) => {
    const response = await server.request
      .post(`/api/public/sessions/${created.body.session.roomCode}/join`)
      .send({ teamId: team.id, nickname: `Student${index + 1}` })
      .expect(201);
    return response.body as { token: string; memberId: string; teamId: string };
  }));
  return { server, teacherToken, sessionId: created.body.session.id as string, teams, members };
}

describe('live quiz HTTP and realtime integration', () => {
  it('IT-PHASE-01 READY 中禁止學生送出', async () => {
    const { server, members } = await setup();
    try {
      await server.request
        .post('/api/play/submissions')
        .set('Authorization', `Bearer ${members[0].token}`)
        .send({ questionId: 'missing', answers: ['answer'] })
        .expect(409)
        .expect(({ body }) => expect(body.error.code).toBe('INVALID_PHASE'));
    } finally {
      await server.close();
    }
  });

  it('IT-VAL-01 缺少 answers 回傳 INVALID_INPUT', async () => {
    const { server, members, sessionId, teacherToken } = await setup();
    try {
      await server.request
        .post(`/api/teacher/sessions/${sessionId}/start`)
        .set('Authorization', `Bearer ${teacherToken}`)
        .expect(200);
      await server.request
        .post('/api/play/submissions')
        .set('Authorization', `Bearer ${members[0].token}`)
        .send({ questionId: 'q_missing' })
        .expect(422)
        .expect(({ body }) => expect(body.error.code).toBe('INVALID_INPUT'));
    } finally {
      await server.close();
    }
  });

  it('IT-VIS-01 學生封包隔離且老師可見送出內容', async () => {
    const { server, members, sessionId, teacherToken } = await setup();
    try {
      await server.request
        .post(`/api/teacher/sessions/${sessionId}/start`)
        .set('Authorization', `Bearer ${teacherToken}`)
        .expect(200);
      const teacherSocket = server.connect({ token: teacherToken, sessionId });
      const socketA = server.connect({ token: members[0].token });
      const socketB = server.connect({ token: members[1].token });
      await Promise.all([waitFor(teacherSocket, 'connect'), waitFor(socketA, 'connect'), waitFor(socketB, 'connect')]);
      const questionId = (await server.request
        .get(`/api/teacher/sessions/${sessionId}`)
        .set('Authorization', `Bearer ${teacherToken}`)
        .expect(200)).body.questions[0].id as string;
      const bPayloads: unknown[] = [];
      socketB.on('team:state', (payload) => bPayloads.push(payload));
      const teacherUpdate = waitFor<Record<string, unknown>>(teacherSocket, 'teacher:state');
      await server.request
        .put(`/api/play/drafts/${questionId}`)
        .set('Authorization', `Bearer ${members[0].token}`)
        .send({ answers: ['SECRET-DRAFT-A', ''] })
        .expect(204);
      await server.request
        .post('/api/play/submissions')
        .set('Authorization', `Bearer ${members[0].token}`)
        .send({ questionId, answers: ['SECRET-A-123', 'answer-b'] })
        .expect(201);
      await until(() => bPayloads.length > 0);
      expect(JSON.stringify(bPayloads)).not.toContain('SECRET-DRAFT-A');
      expect(JSON.stringify(bPayloads)).not.toContain('SECRET-A-123');
      expect(JSON.stringify(bPayloads)).not.toContain(members[0].memberId);
      const teacherPayload = await teacherUpdate;
      expect(JSON.stringify(teacherPayload)).toContain('SECRET-A-123');
    } finally {
      await server.close();
    }
  });

  it('IT-SYNC-01 start 與 end 同步到老師及所有學生 socket', async () => {
    const { server, members, sessionId, teacherToken } = await setup();
    try {
      const teacherSocket = server.connect({ token: teacherToken, sessionId });
      const studentSockets = members.map((member) => server.connect({ token: member.token }));
      await Promise.all([waitFor(teacherSocket, 'connect'), ...studentSockets.map((socket) => waitFor(socket, 'connect'))]);
      const phases = studentSockets.map((socket) => {
        const received: string[] = [];
        socket.on('team:state', (payload: { session: { phase: string } }) => received.push(payload.session.phase));
        return received;
      });
      await server.request.post(`/api/teacher/sessions/${sessionId}/start`)
        .set('Authorization', `Bearer ${teacherToken}`).expect(200);
      await Promise.all(phases.map((received) => until(() => received.includes('RUNNING'))));
      await server.request.post(`/api/teacher/sessions/${sessionId}/end`)
        .set('Authorization', `Bearer ${teacherToken}`).expect(200);
      await Promise.all(phases.map((received) => until(() => received.includes('ENDED'))));
    } finally {
      await server.close();
    }
  });

  it('IT-RT-01 老師在 500ms 內收到送出快照', async () => {
    const { server, members, sessionId, teacherToken } = await setup();
    try {
      await server.request.post(`/api/teacher/sessions/${sessionId}/start`)
        .set('Authorization', `Bearer ${teacherToken}`).expect(200);
      const teacherSocket = server.connect({ token: teacherToken, sessionId });
      await waitFor(teacherSocket, 'connect');
      const state = await server.request.get(`/api/teacher/sessions/${sessionId}`)
        .set('Authorization', `Bearer ${teacherToken}`).expect(200);
      const questionId = state.body.questions.find((question: { isGroup: boolean }) => !question.isGroup).id as string;
      const started = Date.now();
      const update = waitFor<Record<string, unknown>>(teacherSocket, 'teacher:state');
      await server.request.post('/api/play/submissions')
        .set('Authorization', `Bearer ${members[0].token}`)
        .send({ questionId, answers: ['answer'] }).expect(201);
      const payload = JSON.stringify(await update);
      expect(Date.now() - started).toBeLessThan(500);
      expect(payload).toContain('answer');
    } finally {
      await server.close();
    }
  });

  it('IT-CONC-01 並行送出只有一位得主', async () => {
    const { server, members, sessionId, teacherToken } = await setup({ teamCount: 2 });
    try {
      await server.request.post(`/api/teacher/sessions/${sessionId}/start`)
        .set('Authorization', `Bearer ${teacherToken}`).expect(200);
      const state = await server.request.get(`/api/teacher/sessions/${sessionId}`)
        .set('Authorization', `Bearer ${teacherToken}`).expect(200);
      const questionId = state.body.questions.find((question: { isGroup: boolean }) => !question.isGroup).id as string;
      const results = await Promise.all(members.map((member, index) => server.request.post('/api/play/submissions')
        .set('Authorization', `Bearer ${member.token}`)
        .send({ questionId, answers: [`answer-${index}`] })));
      expect(results.map((result) => result.status).sort()).toEqual([201, 201]);
      const teacherView = await server.request.get(`/api/teacher/sessions/${sessionId}`)
        .set('Authorization', `Bearer ${teacherToken}`).expect(200);
      const submissions = teacherView.body.cells
        .filter((cell: { questionId: string; submission: unknown }) => cell.questionId === questionId && cell.submission)
        .map((cell: { submission: { isWinner: boolean; rank: number } }) => cell.submission);
      expect(submissions.filter((submission: { isWinner: boolean }) => submission.isWinner)).toHaveLength(1);
      expect(submissions.map((submission: { rank: number }) => submission.rank).sort()).toEqual([1, 2]);
    } finally {
      await server.close();
    }
  });

  it('IT-RECON-01、IT-RECON-02 重連取得草稿、送出與最新階段', async () => {
    const { server, members, sessionId, teacherToken } = await setup();
    try {
      await server.request.post(`/api/teacher/sessions/${sessionId}/start`)
        .set('Authorization', `Bearer ${teacherToken}`).expect(200);
      const state = await server.request.get(`/api/teacher/sessions/${sessionId}`)
        .set('Authorization', `Bearer ${teacherToken}`).expect(200);
      const questionId = state.body.questions.find((question: { isGroup: boolean }) => !question.isGroup).id as string;
      await server.request.put(`/api/play/drafts/${questionId}`)
        .set('Authorization', `Bearer ${members[0].token}`)
        .send({ answers: ['draft'] }).expect(204);
      const first = server.connect({ token: members[0].token });
      await waitFor(first, 'connect');
      first.disconnect();
      await server.request.post(`/api/teacher/sessions/${sessionId}/end`)
        .set('Authorization', `Bearer ${teacherToken}`).expect(200);
      const second = server.connect({ token: members[0].token });
      const snapshotPromise = new Promise<{ session: { phase: string }; drafts: Record<string, unknown> }>((resolve) => {
        second.once('team:state', resolve);
      });
      await waitFor(second, 'connect');
      const snapshot = await snapshotPromise;
      expect(snapshot.session.phase).toBe('ENDED');
      expect(snapshot.drafts[questionId]).toBeDefined();
    } finally {
      await server.close();
    }
  });

  it('IT-RESTART-01 重建 app 後 recover 到期公平視窗', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quiz-restart-'));
    const dbPath = path.join(tempDir, 'quiz.sqlite');
    const clock = new FakeClock();
    const first = await startTestServer({ dbPath, clock });
    try {
      const teacherToken = await first.loginTeacher();
      const created = await first.request.post('/api/teacher/sessions')
        .set('Authorization', `Bearer ${teacherToken}`)
        .send({ fairnessMode: 'fair', teamCount: 2 }).expect(201);
      await first.request.post(`/api/teacher/sessions/${created.body.session.id}/import`)
        .set('Authorization', `Bearer ${teacherToken}`).send({ spreadsheet: 'fixture-template-a' }).expect(200);
      const join = await first.request.post(`/api/public/sessions/${created.body.session.roomCode}/join`)
        .send({ teamId: created.body.teams[0].id, nickname: 'RestartStudent' }).expect(201);
      await first.request.post(`/api/teacher/sessions/${created.body.session.id}/start`)
        .set('Authorization', `Bearer ${teacherToken}`).expect(200);
      const questionId = (await first.request.get(`/api/teacher/sessions/${created.body.session.id}`)
        .set('Authorization', `Bearer ${teacherToken}`).expect(200)).body.questions
        .find((question: { isGroup: boolean }) => !question.isGroup).id as string;
      await first.request.post('/api/play/submissions').set('Authorization', `Bearer ${join.body.token}`)
        .send({ questionId, answers: ['restart-answer'] }).expect(201);
      const restartTime = clock.now() + 5000;
      await first.close();
      const restarted = await startTestServer({ dbPath, clock: new FakeClock(restartTime), recover: true });
      try {
        const view = restarted.service.getTeacherView(created.body.session.id);
        expect(view.questions.find((question) => question.id === questionId)?.state).toBe('settled');
      } finally {
        await restarted.close();
      }
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('IT-PERF-01 40 位學生連續送出時教師更新 p95 小於 500ms', async () => {
    const { server, sessionId, teacherToken, teams, members: initialMembers } = await setup({ teamCount: 20, realTime: true });
    try {
      const stateBeforeStart = await server.request.get(`/api/teacher/sessions/${sessionId}`)
        .set('Authorization', `Bearer ${teacherToken}`).expect(200);
      const roomCode = stateBeforeStart.body.session.roomCode as string;
      const submissions: { token: string; questionOffset: number }[] = initialMembers.map((member, index) => ({
        token: member.token, questionOffset: index % 2,
      }));
      for (const [teamIndex, team] of teams.entries()) {
        const joined = await server.request
          .post(`/api/public/sessions/${roomCode}/join`)
          .send({ teamId: team.id, nickname: `Perf${teamIndex + 1}x2` })
          .expect(201);
        submissions.push({ token: joined.body.token, questionOffset: (teamIndex + 1) % 2 });
      }
      await server.request.post(`/api/teacher/sessions/${sessionId}/start`)
        .set('Authorization', `Bearer ${teacherToken}`).expect(200);
      const state = await server.request.get(`/api/teacher/sessions/${sessionId}`)
        .set('Authorization', `Bearer ${teacherToken}`).expect(200);
      const questionId = state.body.questions.find((question: { isGroup: boolean }) => !question.isGroup).id as string;
      const teacherSocket = server.connect({ token: teacherToken, sessionId });
      await waitFor(teacherSocket, 'connect');
      const latencies: number[] = [];
      const receivedIds = new Set<string>();
      const batchStartedAt = Date.now();
      teacherSocket.on('teacher:state', (payload: { cells?: { submission?: { id: string } | null }[] }) => {
        for (const cell of payload.cells ?? []) {
          const id = cell.submission?.id;
          if (id && !receivedIds.has(id)) {
            receivedIds.add(id);
            latencies.push(Date.now() - batchStartedAt);
          }
        }
      });
      const secondQuestionId = state.body.questions.find((question: { id: string; isGroup: boolean }) => !question.isGroup && question.id !== questionId).id as string;
      await Promise.all(submissions.map(async (member, index) => {
        const q = member.questionOffset === 0 ? questionId : secondQuestionId;
        const request = server.request.post('/api/play/submissions')
          .set('Authorization', `Bearer ${member.token}`)
          .send({ questionId: q, answers: [`perf-${index}`] });
        const response = await request;
        expect(response.status).toBe(201);
      }));
      await until(() => latencies.length >= 40);
      latencies.sort((a, b) => a - b);
      expect(latencies[Math.ceil(latencies.length * 0.95) - 1]).toBeLessThan(500);
    } finally {
      await server.close();
    }
  });
});
