import { describe, expect, it } from 'vitest';
import { makeTestService } from '../helpers/makeTestService.js';

const err = (code: string) => expect.objectContaining({ code });

async function readyService(options: { fairnessMode?: 'speed' | 'fair'; teamCount?: number } = {}) {
  const t = makeTestService();
  const view = t.service.createSession({ teamCount: options.teamCount ?? 2, fairnessMode: options.fairnessMode ?? 'speed' });
  await t.service.importSheet(view.session.id, 'fixture-template-a');
  return { ...t, sessionId: view.session.id };
}

async function runningService(options: { fairnessMode?: 'speed' | 'fair'; teamCount?: number } = {}) {
  const t = await readyService(options);
  const teams = t.repo.listTeams(t.sessionId);
  const members = teams.map((team, index) => t.service.join(t.repo.getSession(t.sessionId)!.roomCode, {
    teamId: team.id,
    nickname: `Student${index + 1}`,
  }));
  t.service.start(t.sessionId);
  return { ...t, teams, members };
}

describe('SessionService live quiz', () => {
  it('UT-SVC-PHASE-01、UT-SVC-PHASE-04 非法 start/end 階段拒絕', async () => {
    const t = makeTestService();
    const sid = t.service.createSession({}).session.id;
    expect(() => t.service.start(sid)).toThrowError(err('INVALID_PHASE'));
    const ready = await readyService();
    expect(() => ready.service.end(ready.sessionId)).toThrowError(err('INVALID_PHASE'));
  });

  it('UT-SVC-PHASE-02 READY start 設為 RUNNING 並開啟所有題目', async () => {
    const t = await readyService();
    const view = t.service.start(t.sessionId);
    expect(view.session.phase).toBe('RUNNING');
    expect(t.repo.listQuestions(t.sessionId).every((question) => question.state === 'open')).toBe(true);
    expect(t.repo.getSession(t.sessionId)?.startedAt).toBe(t.clock.now());
  });

  it('UT-SVC-PHASE-03 end 先結算視窗再進入 ENDED 並取消排程', async () => {
    const t = await runningService({ fairnessMode: 'fair' });
    const questionId = t.repo.listQuestions(t.sessionId).find((question) => !question.isGroup)!.id;
    t.service.submit(t.members[0].token, questionId, [' answer ']);
    expect(t.scheduler.pending()).toHaveLength(1);
    const view = t.service.end(t.sessionId);
    expect(view.session.phase).toBe('ENDED');
    expect(t.scheduler.pending()).toEqual([]);
    expect(t.repo.listSubmissionsByQuestion(questionId)[0].orderKey).toBe(1);
  });

  it('UT-SVC-PHASE-05 ENDED reset 清除作答但保留題目與成員', async () => {
    const t = await runningService();
    const questionId = t.repo.listQuestions(t.sessionId).find((question) => !question.isGroup)!.id;
    t.service.submit(t.members[0].token, questionId, ['answer']);
    t.service.end(t.sessionId);
    const view = t.service.reset(t.sessionId);
    expect(view.session).toMatchObject({ phase: 'READY', round: 2 });
    expect(t.repo.listQuestions(t.sessionId)).not.toHaveLength(0);
    expect(t.repo.listMembersBySession(t.sessionId)).toHaveLength(2);
    expect(t.repo.listSubmissionsBySession(t.sessionId)).toEqual([]);
    expect(t.repo.listDraftsBySession(t.sessionId)).toEqual([]);
  });

  it('UT-SVC-DRAFT-01、UT-SVC-DRAFT-05 同組可見且只推播本組', async () => {
    const t = await runningService();
    const questionId = t.repo.listQuestions(t.sessionId)[0].id;
    t.broadcaster.calls = [];
    t.service.updateDraft(t.members[0].token, questionId, ['', 'draft']);
    expect(t.service.getTeamView(t.members[0].token).drafts[questionId]?.answers).toEqual(['', 'draft']);
    expect(t.service.getTeamView(t.members[1].token).drafts[questionId]).toBeUndefined();
    expect(t.broadcaster.calls.at(-1)).toEqual({
      sessionId: t.sessionId,
      scope: { teacher: false, teamIds: [t.teams[0].id] },
    });
  });

  it('UT-SVC-DRAFT-02、UT-SVC-DRAFT-03、UT-SVC-DRAFT-04、UT-SVC-DRAFT-06 驗證草稿與送出清除', async () => {
    const t = await runningService();
    const question = t.repo.listQuestions(t.sessionId)[0];
    t.service.end(t.sessionId);
    expect(() => t.service.updateDraft(t.members[0].token, question.id, ['', ''])).toThrowError(err('INVALID_PHASE'));
    const running = await runningService();
    const q = running.repo.listQuestions(running.sessionId)[0];
    expect(() => running.service.updateDraft(running.members[0].token, q.id, ['x'])).toThrowError(err('INVALID_INPUT'));
    expect(() => running.service.updateDraft(running.members[0].token, q.id, ['x'.repeat(201), 'y'])).toThrowError(err('ANSWER_TOO_LONG'));
    running.service.updateDraft(running.members[0].token, q.id, ['x', 'y']);
    running.service.submit(running.members[0].token, q.id, ['x', 'y']);
    expect(running.repo.getDraft(running.teams[0].id, q.id)).toBeNull();
    expect(() => running.service.updateDraft(running.members[0].token, q.id, ['a', 'b'])).toThrowError(err('ALREADY_SUBMITTED'));
  });

  it('UT-SVC-SUB-01、UT-SVC-SUB-05、UT-SVC-SUB-06、UT-SVC-SUB-07 驗證階段、trim、題組與題目', async () => {
    const t = await runningService();
    const group = t.repo.listQuestions(t.sessionId).find((question) => question.isGroup)!;
    const single = t.repo.listQuestions(t.sessionId).find((question) => !question.isGroup)!;
    expect(() => t.service.submit(t.members[0].token, group.id, ['only', ''])).toThrowError(err('GROUP_INCOMPLETE'));
    expect(() => t.service.submit(t.members[0].token, single.id, ['   '])).toThrowError(err('ANSWER_REQUIRED'));
    expect(() => t.service.submit(t.members[0].token, 'q_missing', ['answer'])).toThrowError(err('QUESTION_NOT_FOUND'));
    const result = t.service.submit(t.members[0].token, single.id, [' answer ']);
    expect(result.serverTime).toBe(t.clock.now());
    expect(t.repo.getSubmission(result.submissionId)?.answers).toEqual(['answer']);
  });

  it('UT-SVC-SUB-02、UT-SVC-SUB-03、UT-SVC-SUB-04、UT-SVC-SUB-08、UT-SVC-SUB-10 speed 依 seq 排名且禁止重送', async () => {
    const t = await runningService();
    const questionId = t.repo.listQuestions(t.sessionId).find((question) => !question.isGroup)!.id;
    const first = t.service.submit(t.members[0].token, questionId, ['a']);
    expect(first.withdrawableUntil).toBe(first.serverTime + 10_000);
    expect(() => t.service.submit(t.members[0].token, questionId, ['b'])).toThrowError(err('ALREADY_SUBMITTED'));
    const secondQuestionId = t.repo.listQuestions(t.sessionId).find((question) => question.id !== questionId && !question.isGroup)!.id;
    t.service.submit(t.members[0].token, secondQuestionId, ['a']);
    const second = t.service.submit(t.members[1].token, questionId, ['b']);
    expect(t.service.getTeacherView(t.sessionId).cells.find((cell) => cell.submission?.id === first.submissionId)?.submission?.isWinner).toBe(true);
    expect(t.service.getTeacherView(t.sessionId).cells.find((cell) => cell.submission?.id === second.submissionId)?.submission?.rank).toBe(2);
  });

  it('UT-SVC-SUB-09 多組同毫秒送出仍只有唯一得主', async () => {
    const t = await runningService({ teamCount: 6 });
    const questionId = t.repo.listQuestions(t.sessionId).find((question) => !question.isGroup)!.id;
    for (const [index, member] of t.members.entries()) t.service.submit(member.token, questionId, [`a${index}`]);
    const cells = t.service.getTeacherView(t.sessionId).cells.filter((cell) => cell.questionId === questionId && cell.submission);
    expect(cells.filter((cell) => cell.submission!.isWinner)).toHaveLength(1);
    expect(cells.map((cell) => cell.submission!.rank).sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('UT-SVC-FAIR-01、UT-SVC-FAIR-03、UT-SVC-FAIR-04、UT-SVC-FAIR-06 公平視窗開啟、結算與後續送出', async () => {
    const t = await runningService({ fairnessMode: 'fair' });
    const questionId = t.repo.listQuestions(t.sessionId).find((question) => !question.isGroup)!.id;
    t.service.submit(t.members[0].token, questionId, ['a']);
    expect(t.repo.listQuestions(t.sessionId).find((question) => question.id === questionId)).toMatchObject({
      state: 'window', windowEndsAt: t.clock.now() + 3000,
    });
    t.clock.advance(500);
    t.service.submit(t.members[1].token, questionId, ['b']);
    t.scheduler.advance(2500);
    expect(t.repo.listSubmissionsByQuestion(questionId).map((submission) => submission.orderKey)).toEqual([1, 2]);
    const third = await runningService({ fairnessMode: 'fair' });
    const q = third.repo.listQuestions(third.sessionId).find((question) => !question.isGroup)!.id;
    third.service.submit(third.members[0].token, q, ['a']);
    third.scheduler.advance(3000);
    third.service.submit(third.members[1].token, q, ['b']);
    expect(third.repo.listSubmissionsByQuestion(q).at(-1)?.orderKey).toBe(2);
  });

  it('UT-SVC-FAIR-02、UT-SVC-FAIR-05、UT-SVC-FAIR-07 公平結算採結算當下分數與截止邊界', async () => {
    const t = await runningService({ fairnessMode: 'fair' });
    const questions = t.repo.listQuestions(t.sessionId).filter((question) => !question.isGroup);
    t.service.submit(t.members[0].token, questions[0].id, ['score']);
    t.scheduler.advance(3000);
    t.service.submit(t.members[0].token, questions[1].id, ['a']);
    t.clock.set(t.repo.listQuestions(t.sessionId).find((question) => question.id === questions[1].id)!.windowEndsAt!);
    t.service.submit(t.members[1].token, questions[1].id, ['b']);
    t.scheduler.advance(1);
    const ranked = t.service.getTeacherView(t.sessionId).cells
      .filter((cell) => cell.questionId === questions[1].id && cell.submission)
      .sort((a, b) => (a.submission!.rank ?? 99) - (b.submission!.rank ?? 99));
    expect(ranked[0].teamId).toBe(t.teams[1].id);
  });

  it('UT-SVC-FAIR-08、UT-SVC-FAIR-09 同截止時間依題號結算且重複結算冪等', async () => {
    const t = await runningService({ fairnessMode: 'fair' });
    const questions = t.repo.listQuestions(t.sessionId).filter((question) => !question.isGroup);
    t.service.submit(t.members[0].token, questions[0].id, ['a']);
    t.service.submit(t.members[1].token, questions[1].id, ['b']);
    const calls = t.broadcaster.calls.length;
    t.service.settleWindow(questions[1].id);
    t.service.settleWindow(questions[0].id);
    expect(t.broadcaster.calls.length).toBe(calls + 2);
    const after = t.broadcaster.calls.length;
    t.service.settleWindow(questions[0].id);
    expect(t.broadcaster.calls.length).toBe(after);
  });

  it('UT-SVC-FAIR-10 視窗唯一候選撤回後回到 open 並可重新開窗', async () => {
    const t = await runningService({ fairnessMode: 'fair' });
    const questionId = t.repo.listQuestions(t.sessionId).find((question) => !question.isGroup)!.id;
    const submission = t.service.submit(t.members[0].token, questionId, ['a']);
    t.service.withdraw(t.members[0].token, submission.submissionId);
    expect(t.repo.listQuestions(t.sessionId).find((question) => question.id === questionId)).toMatchObject({ state: 'open', windowEndsAt: null });
    expect(t.scheduler.pending()).toEqual([]);
    t.service.submit(t.members[1].token, questionId, ['b']);
    expect(t.scheduler.pending()).toHaveLength(1);
  });

  it('UT-SVC-WD-01 UT-SVC-WD-02 UT-SVC-WD-03 UT-SVC-WD-04 UT-SVC-WD-05 UT-SVC-WD-06 撤回期限、權限、遞補與重送', async () => {
    const t = await runningService();
    const questionId = t.repo.listQuestions(t.sessionId).find((question) => !question.isGroup)!.id;
    const first = t.service.submit(t.members[0].token, questionId, ['a']);
    const second = t.service.submit(t.members[1].token, questionId, ['b']);
    expect(() => t.service.withdraw(t.members[1].token, first.submissionId)).toThrowError(err('SUBMISSION_NOT_FOUND'));
    t.clock.advance(10_000);
    t.service.withdraw(t.members[0].token, first.submissionId);
    expect(t.repo.getSubmission(first.submissionId)?.status).toBe('withdrawn');
    expect(t.service.getTeacherView(t.sessionId).cells.find((cell) => cell.submission?.id === second.submissionId)?.submission?.isWinner).toBe(true);
    expect(() => t.service.withdraw(t.members[0].token, first.submissionId)).toThrowError(err('INVALID_STATE'));
    const replacement = t.service.submit(t.members[0].token, questionId, ['c']);
    expect(t.repo.getSubmission(replacement.submissionId)?.status).toBe('active');
    const ended = await runningService();
    const endedQuestion = ended.repo.listQuestions(ended.sessionId).find((question) => !question.isGroup)!.id;
    const endedSubmission = ended.service.submit(ended.members[0].token, endedQuestion, ['a']);
    ended.service.end(ended.sessionId);
    expect(() => ended.service.withdraw(ended.members[0].token, endedSubmission.submissionId)).toThrowError(err('INVALID_PHASE'));
  });

  it('UT-SVC-RECOVER-01 UT-SVC-RECOVER-02 UT-SVC-RECOVER-03 recover 結算逾期視窗、重排未到期視窗並清空 online', async () => {
    const t = await runningService({ fairnessMode: 'fair' });
    const question = t.repo.listQuestions(t.sessionId).find((candidate) => !candidate.isGroup)!;
    t.service.submit(t.members[0].token, question.id, ['a']);
    t.service.setOnline(t.members[0].memberId, true);
    t.clock.advance(4000);
    t.scheduler.cancelAll();
    t.service.recover();
    expect(t.repo.listQuestions(t.sessionId).find((candidate) => candidate.id === question.id)?.state).toBe('settled');
    expect(t.service.getTeamView(t.members[0].token).team.members[0].online).toBe(false);
    const future = await runningService({ fairnessMode: 'fair' });
    const futureQuestion = future.repo.listQuestions(future.sessionId).find((candidate) => !candidate.isGroup)!;
    future.service.submit(future.members[0].token, futureQuestion.id, ['a']);
    const futureWindowEndsAt = future.repo.listQuestions(future.sessionId).find((candidate) => candidate.id === futureQuestion.id)!.windowEndsAt;
    future.scheduler.cancelAll();
    future.service.recover();
    expect(future.scheduler.pending()).toEqual([{ key: `window:${futureQuestion.id}`, at: futureWindowEndsAt }]);
  });
});
