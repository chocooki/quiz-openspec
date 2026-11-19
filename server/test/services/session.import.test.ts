import { describe, expect, it, vi } from 'vitest';
import { loadSnapshot, setCell } from '../helpers/fixtures.js';
import { makeTestService } from '../helpers/makeTestService.js';

const err = (code: string) => expect.objectContaining({ code });

const SUMMARY_A = { questionCount: 4, groupCount: 2, singleCount: 2, subQuestionCount: 4, warnings: [] };

function count(t: ReturnType<typeof makeTestService>, sql: string): number {
  return Number((t.repo.db.prepare(sql).get() as { n: number }).n);
}

describe('SessionService importSheet', () => {
  it('UT-SVC-IMPORT-01 匯入 fixture-template-a', async () => {
    const t = makeTestService();
    const { service, repo, broadcaster } = t;
    const created = service.createSession({});
    const sessionId = created.session.id;
    const callsBefore = broadcaster.calls.length;

    const { view, summary } = await service.importSheet(sessionId, 'fixture-template-a');

    expect(view.session.phase).toBe('READY');
    expect(repo.listQuestions(sessionId)).toHaveLength(4);
    expect(repo.listSlotsBySession(sessionId)).toHaveLength(6);
    expect(summary).toEqual(SUMMARY_A);
    expect(repo.getSession(sessionId)?.spreadsheetId).toBe('fixture-template-a');
    expect(repo.getSession(sessionId)?.sheetTitle).toBe('學習單');

    // 加做斷言：TeacherView 的題目與摘要、推播一次（預設範圍）
    expect(view.questions.map((q) => q.number)).toEqual([1, 2, 3, 4]);
    expect(view.questions.map((q) => q.isGroup)).toEqual([true, true, false, false]);
    expect(view.questions[0].subLabels).toEqual(['（1）', '（2）']);
    expect(view.questions[1].subLabels).toEqual(['（1）', '（2）']);
    expect(view.questions[2].subLabels).toEqual(['']);
    expect(view.questions[3].subLabels).toEqual(['']);
    expect(view.importSummary).toEqual(summary);
    expect(service.getTeacherView(sessionId).importSummary).toEqual(summary);
    expect(broadcaster.calls.slice(callsBefore)).toEqual([{ sessionId }]);

    // 作答格位置與原始值
    expect(repo.listSlotsBySession(sessionId).map((s) => [s.a1, s.subNo, s.prefix, s.originalValue])).toEqual([
      ['G5', 1, '（1）', '（1）'],
      ['G6', 2, '（2）', '（2）'],
      ['G8', 1, '（1）', '（1）'],
      ['G9', 2, '（2）', '（2）'],
      ['G11', 1, '', ''],
      ['G13', 1, '', ''],
    ]);
  });

  it('UT-SVC-IMPORT-02 READY 中再匯入 fixture-template-b → 6 題，舊題目、slot、草稿全部刪除', async () => {
    const t = makeTestService();
    const { service, repo } = t;
    const sessionId = service.createSession({}).session.id;
    await service.importSheet(sessionId, 'fixture-template-a');
    const oldQuestionIds = repo.listQuestions(sessionId).map((q) => q.id);
    const teamId = repo.listTeams(sessionId)[0].id;
    repo.db
      .prepare(
        `INSERT INTO drafts (team_id, question_id, answers, updated_by, updated_at)
         VALUES ($teamId, $questionId, '["CPU",""]', 'mem_x', 1)`,
      )
      .run({ $teamId: teamId, $questionId: oldQuestionIds[0] });
    expect(count(t, 'SELECT COUNT(*) AS n FROM drafts')).toBe(1);

    const { view, summary } = await service.importSheet(sessionId, 'fixture-template-b');

    expect(view.session.phase).toBe('READY');
    expect(summary.questionCount).toBe(6);
    const questions = repo.listQuestions(sessionId);
    expect(questions).toHaveLength(6);
    expect(questions.some((q) => oldQuestionIds.includes(q.id))).toBe(false);
    expect(repo.listSlotsBySession(sessionId)).toHaveLength(6);
    expect(count(t, 'SELECT COUNT(*) AS n FROM questions')).toBe(6);
    expect(count(t, 'SELECT COUNT(*) AS n FROM answer_slots')).toBe(6);
    expect(count(t, 'SELECT COUNT(*) AS n FROM drafts')).toBe(0);
    expect(repo.getSession(sessionId)?.spreadsheetId).toBe('fixture-template-b');
  });

  it('UT-SVC-IMPORT-03 RUNNING 中匯入 → INVALID_PHASE', async () => {
    const { service, repo } = makeTestService();
    const sessionId = service.createSession({}).session.id;
    repo.updateSession(sessionId, { phase: 'RUNNING' });
    await expect(service.importSheet(sessionId, 'fixture-template-a')).rejects.toEqual(err('INVALID_PHASE'));
    expect(repo.listQuestions(sessionId)).toEqual([]);
  });

  it('UT-SVC-IMPORT-04 gateway failNext(SHEETS_PERMISSION_DENIED) → 丟出該錯誤；phase 與題目不變', async () => {
    const { service, repo, gateway, broadcaster } = makeTestService();
    const sessionId = service.createSession({}).session.id;
    await service.importSheet(sessionId, 'fixture-template-a');
    const before = repo.listQuestions(sessionId);
    const callsBefore = broadcaster.calls.length;

    gateway.failNext('SHEETS_PERMISSION_DENIED');
    await expect(service.importSheet(sessionId, 'fixture-template-b')).rejects.toEqual(
      err('SHEETS_PERMISSION_DENIED'),
    );

    expect(repo.getSession(sessionId)?.phase).toBe('READY');
    expect(repo.listQuestions(sessionId)).toEqual(before);
    expect(repo.getSession(sessionId)?.spreadsheetId).toBe('fixture-template-a');
    // 加做斷言：失敗不推播
    expect(broadcaster.calls.length).toBe(callsBefore);
  });

  it("UT-SVC-IMPORT-05 輸入 'hello' → INVALID_SPREADSHEET_URL，gateway 未被呼叫", async () => {
    const { service, gateway } = makeTestService();
    const sessionId = service.createSession({}).session.id;
    const spy = vi.spyOn(gateway, 'fetchSnapshot');
    await expect(service.importSheet(sessionId, 'hello')).rejects.toEqual(err('INVALID_SPREADSHEET_URL'));
    expect(spy).not.toHaveBeenCalled();
  });

  it('UT-SVC-IMPORT-06 無表頭 snapshot → HEADER_NOT_FOUND，phase 仍為 SETUP', async () => {
    const noHeader = setCell(loadSnapshot('template-a'), 'B4', '編號');
    const { service, repo } = makeTestService({ snapshots: { 'no-header-sheet': noHeader } });
    const sessionId = service.createSession({}).session.id;
    await expect(service.importSheet(sessionId, 'no-header-sheet')).rejects.toEqual(err('HEADER_NOT_FOUND'));
    expect(repo.getSession(sessionId)?.phase).toBe('SETUP');
    expect(repo.listQuestions(sessionId)).toEqual([]);
    expect(service.getTeacherView(sessionId).importSummary).toBeNull();
  });

  it('UT-SVC-IMPORT-03 補充：await 期間 phase 被改為 RUNNING → 交易內再檢查並拒絕', async () => {
    const { service, repo, gateway } = makeTestService();
    const sessionId = service.createSession({}).session.id;
    const original = gateway.fetchSnapshot.bind(gateway);
    vi.spyOn(gateway, 'fetchSnapshot').mockImplementation(async (id) => {
      const snap = await original(id);
      repo.updateSession(sessionId, { phase: 'RUNNING' });
      return snap;
    });
    await expect(service.importSheet(sessionId, 'fixture-template-a')).rejects.toEqual(err('INVALID_PHASE'));
    expect(repo.listQuestions(sessionId)).toEqual([]);
  });
});
