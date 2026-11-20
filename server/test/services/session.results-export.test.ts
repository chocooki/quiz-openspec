import { describe, expect, it } from 'vitest';
import { makeTestService } from '../helpers/makeTestService.js';

async function readyService(teamCount = 2) {
  const t = makeTestService();
  const view = t.service.createSession({ teamCount, fairnessMode: 'speed' });
  await t.service.importSheet(view.session.id, 'fixture-template-a');
  return { ...t, sessionId: view.session.id };
}

async function runningService(teamCount = 2) {
  const t = await readyService(teamCount);
  const session = t.repo.getSession(t.sessionId)!;
  const teams = t.repo.listTeams(t.sessionId);
  const members = teams.map((team, index) => t.service.join(session.roomCode, {
    teamId: team.id,
    nickname: `Student${index + 1}`,
  }));
  t.service.start(t.sessionId);
  return { ...t, teams, members };
}

function singleQuestion(t: Awaited<ReturnType<typeof runningService>>) {
  return t.repo.listQuestions(t.sessionId).find((question) => !question.isGroup)!;
}

describe('SessionService results export', () => {
  it('UT-SVC-REJ-01 得主判錯後遞補第二名並重算分數', async () => {
    const t = await runningService();
    const question = singleQuestion(t);
    t.service.submit(t.members[0].token, question.id, ['first']);
    t.service.submit(t.members[1].token, question.id, ['second']);
    const view = t.service.rejectWinner(t.sessionId, question.id);
    expect(t.repo.listSubmissionsByQuestion(question.id).map((s) => s.status)).toEqual(['rejected', 'active']);
    expect(view.questions.find((q) => q.id === question.id)?.winnerTeamId).toBe(t.teams[1].id);
  });

  it('UT-SVC-REJ-02 再次判錯由第三名遞補', async () => {
    const t = await runningService(3);
    const question = singleQuestion(t);
    for (const [index, member] of t.members.entries()) t.service.submit(member.token, question.id, [`answer-${index}`]);
    t.service.rejectWinner(t.sessionId, question.id);
    const view = t.service.rejectWinner(t.sessionId, question.id);
    expect(view.questions.find((q) => q.id === question.id)?.winnerTeamId).toBe(t.teams[2].id);
  });

  it('UT-SVC-REJ-03 沒有遞補者仍保留判錯並回 NO_WINNER', async () => {
    const t = await runningService();
    const question = singleQuestion(t);
    t.service.submit(t.members[0].token, question.id, ['only']);
    expect(() => t.service.rejectWinner(t.sessionId, question.id)).toThrowError(
      expect.objectContaining({ code: 'NO_WINNER' }),
    );
    expect(t.repo.listSubmissionsByQuestion(question.id)[0].status).toBe('rejected');
    expect(t.service.getTeacherView(t.sessionId).questions.find((q) => q.id === question.id)?.winnerTeamId).toBeNull();
  });

  it('UT-SVC-REJ-04 READY 階段不允許判錯', async () => {
    const t = await readyService();
    const question = t.repo.listQuestions(t.sessionId)[0];
    expect(() => t.service.rejectWinner(t.sessionId, question.id)).toThrowError(
      expect.objectContaining({ code: 'INVALID_PHASE' }),
    );
  });

  it('UT-SVC-REJ-05 判錯組再次送出同題回 ALREADY_SUBMITTED', async () => {
    const t = await runningService();
    const question = singleQuestion(t);
    t.service.submit(t.members[0].token, question.id, ['answer']);
    t.service.submit(t.members[1].token, question.id, ['replacement']);
    t.service.rejectWinner(t.sessionId, question.id);
    expect(() => t.service.submit(t.members[0].token, question.id, ['retry'])).toThrowError(
      expect.objectContaining({ code: 'ALREADY_SUBMITTED' }),
    );
  });

  it('UT-SVC-REJ-06 ENDED 判錯後匯出使用遞補者答案', async () => {
    const t = await runningService();
    const question = singleQuestion(t);
    t.service.submit(t.members[0].token, question.id, ['original']);
    t.service.submit(t.members[1].token, question.id, ['replacement']);
    t.service.end(t.sessionId);
    t.service.rejectWinner(t.sessionId, question.id);
    await t.service.exportToSheet(t.sessionId);
    expect(t.gateway.writes.at(-1)?.writes.some((write) => write.value.includes('replacement'))).toBe(true);
    expect(t.gateway.writes.at(-1)?.writes.some((write) => write.value.includes('original'))).toBe(false);
  });

  it('UT-SVC-EXPORT-01 ENDED 寫回有得主題目的動態作答格', async () => {
    const t = await runningService();
    const questions = t.repo.listQuestions(t.sessionId);
    const group = questions.find((question) => question.isGroup)!;
    const single = questions.find((question) => !question.isGroup)!;
    t.service.submit(t.members[0].token, group.id, ['one', 'two']);
    t.service.submit(t.members[1].token, single.id, ['answer']);
    t.service.end(t.sessionId);
    const result = await t.service.exportToSheet(t.sessionId);
    expect(result.updatedCells).toBe(3);
    expect(t.gateway.writes.at(-1)?.writes).toHaveLength(3);
  });

  it('UT-SVC-EXPORT-02 RUNNING 不可寫回試算表', async () => {
    const t = await runningService();
    await expect(t.service.exportToSheet(t.sessionId)).rejects.toThrowError(
      expect.objectContaining({ code: 'INVALID_PHASE' }),
    );
    expect(t.gateway.writes).toEqual([]);
  });

  it('UT-SVC-EXPORT-03 還原所有匯入作答格', async () => {
    const t = await readyService();
    const result = await t.service.restoreSheet(t.sessionId);
    expect(result.updatedCells).toBe(6);
    expect(t.gateway.writes.at(-1)?.writes).toHaveLength(6);
  });

  it('UT-SVC-EXPORT-04 ENDED CSV 包含表頭及每個送出子題列', async () => {
    const t = await runningService();
    const group = t.repo.listQuestions(t.sessionId).find((question) => question.isGroup)!;
    t.service.submit(t.members[0].token, group.id, ['one', 'two']);
    t.service.end(t.sessionId);
    const csv = t.service.exportCsv(t.sessionId);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv.split('\r\n').filter(Boolean)).toHaveLength(3);
  });

  it('UT-SVC-EXPORT-05 RUNNING 不可匯出 CSV', async () => {
    const t = await runningService();
    expect(() => t.service.exportCsv(t.sessionId)).toThrowError(
      expect.objectContaining({ code: 'INVALID_PHASE' }),
    );
  });

  it('UT-SVC-EXPORT-06 sheets gateway 失敗回傳 SHEETS_ERROR', async () => {
    const t = await runningService();
    const question = singleQuestion(t);
    t.service.submit(t.members[0].token, question.id, ['answer']);
    t.service.end(t.sessionId);
    t.gateway.failNext('SHEETS_ERROR');
    await expect(t.service.exportToSheet(t.sessionId)).rejects.toThrowError(
      expect.objectContaining({ code: 'SHEETS_ERROR' }),
    );

    const ready = await readyService();
    ready.gateway.failNext('SHEETS_ERROR');
    await expect(ready.service.restoreSheet(ready.sessionId)).rejects.toThrowError(
      expect.objectContaining({ code: 'SHEETS_ERROR' }),
    );
  });

  it('IT-VIS-02 判錯推播全部組且匯出還原 CSV 不推播', async () => {
    const t = await runningService();
    const question = singleQuestion(t);
    t.service.submit(t.members[0].token, question.id, ['first']);
    t.service.submit(t.members[1].token, question.id, ['second']);
    t.service.end(t.sessionId);
    t.broadcaster.calls = [];
    t.service.rejectWinner(t.sessionId, question.id);
    expect(t.broadcaster.calls).toEqual([{ sessionId: t.sessionId }]);
    await t.service.exportToSheet(t.sessionId);
    await t.service.restoreSheet(t.sessionId);
    t.service.exportCsv(t.sessionId);
    expect(t.broadcaster.calls).toHaveLength(1);
  });

});
