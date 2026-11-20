import type { AnswerSlot, Member, Question, Session, Submission, Team } from '@quiz/shared';
import { describe, expect, it } from 'vitest';
import {
  projectTeacherView,
  projectTeamView,
  questionInfo,
  buildCsvRows,
  type SessionAggregate,
} from '../../src/domain/projections.js';

const NOW = 1_700_000_000_500;

function makeAgg(onlineIds: string[]): SessionAggregate {
  const session: Session = {
    id: 'ses_1', roomCode: 'K7Q2MX', phase: 'SETUP', spreadsheetId: null, sheetTitle: null,
    fairnessMode: 'fair', windowSec: 3, teamCount: 2, round: 1,
    createdAt: 1_700_000_000_000, startedAt: null, endedAt: null,
  };
  const teams: Team[] = [
    { id: 'team_B', sessionId: 'ses_1', index: 2, name: '第 2 組' },
    { id: 'team_A', sessionId: 'ses_1', index: 1, name: '第 1 組' },
  ];
  const members: Member[] = [
    { id: 'mem_A1', teamId: 'team_A', nickname: 'A1', token: 'tok_A1', joinedAt: 1, lastSeenAt: 1 },
    { id: 'mem_A2', teamId: 'team_A', nickname: 'A2', token: 'tok_A2', joinedAt: 2, lastSeenAt: 2 },
    { id: 'mem_B1', teamId: 'team_B', nickname: 'SECRETNICKB', token: 'tok_B1', joinedAt: 3, lastSeenAt: 3 },
  ];
  return {
    session, questions: [], slots: [], teams, members, drafts: [], submissions: [],
    onlineMemberIds: new Set(onlineIds),
  };
}

describe('projections', () => {
  it('UT-PROJ-09 題組送出展開為每個子題 CSV 列', () => {
    const agg = makeAgg([]);
    agg.questions = [question('q_csv', 1, true, 2)];
    agg.submissions = [{
      id: 'sub_csv', sessionId: 'ses_1', questionId: 'q_csv', teamId: 'team_A', memberId: 'mem_A1',
      answers: ['A', 'B'], serverTime: 10, seq: 1, status: 'active', orderKey: 1, withdrawnAt: null,
    }];
    expect(buildCsvRows(agg).map((row) => [row.questionNumber, row.subNo, row.answer])).toEqual([
      [1, 1, 'A'], [1, 2, 'B'],
    ]);
  });

  it('UT-PROJ-10 onlineMemberIds 只有 A1 → TeacherView 中 A1 online=true，其他 false', () => {
    const view = projectTeacherView(makeAgg(['mem_A1']), NOW);
    const online = view.teams.flatMap((t) => t.members.map((m) => [m.id, m.online]));
    expect(online).toEqual([
      ['mem_A1', true],
      ['mem_A2', false],
      ['mem_B1', false],
    ]);
  });

  it('UT-PROJ-10 TeacherView 001 範圍：題目、格子為空，importSummary null，score 0，組別依序', () => {
    const agg = makeAgg([]);
    const view = projectTeacherView(agg, NOW);
    expect(view.session).toEqual(agg.session);
    expect(view.questions).toEqual([]);
    expect(view.cells).toEqual([]);
    expect(view.importSummary).toBeNull();
    expect(view.serverNow).toBe(NOW);
    expect(view.teams.map((t) => [t.index, t.name, t.score])).toEqual([
      [1, '第 1 組', 0],
      [2, '第 2 組', 0],
    ]);
  });

  it('UT-PROJ-10 TeamView 只含本組成員與上線狀態，不含他組資料', () => {
    const view = projectTeamView(makeAgg(['mem_A1', 'mem_B1']), 'team_A', NOW);
    expect(view).toEqual({
      session: { roomCode: 'K7Q2MX', phase: 'SETUP', round: 1 },
      team: {
        id: 'team_A',
        name: '第 1 組',
        members: [
          { id: 'mem_A1', nickname: 'A1', online: true },
          { id: 'mem_A2', nickname: 'A2', online: false },
        ],
      },
      questions: [],
      drafts: {},
      mySubmissions: {},
      results: null,
      serverNow: NOW,
    });
    const json = JSON.stringify(view);
    expect(json).not.toContain('SECRETNICKB');
    expect(json).not.toContain('mem_B1');
    expect(json).not.toContain('tok_');
  });

  it('UT-PROJ-10 TeamView 指定不存在的組 → TEAM_NOT_FOUND', () => {
    expect(() => projectTeamView(makeAgg([]), 'team_X', NOW)).toThrowError(
      expect.objectContaining({ code: 'TEAM_NOT_FOUND' }),
    );
  });
});

function question(id: string, number: number, isGroup: boolean, subCount: number): Question {
  return { id, sessionId: 'ses_1', number, isGroup, subCount, state: 'open', windowEndsAt: null };
}

function slot(id: string, questionId: string, subNo: number, row: number, prefix: string): AnswerSlot {
  return {
    id, questionId, subNo, sheetTitle: '學習單', row, col: 6, a1: `G${row + 1}`, prefix, originalValue: prefix,
  };
}

describe('questionInfo', () => {
  // 題組有前綴（q_1）、題組無前綴（q_2）、單題（q_3）；slots 故意打亂順序
  const questions = [question('q_3', 3, false, 1), question('q_1', 1, true, 2), question('q_2', 2, true, 2)];
  const slots = [
    slot('slot_6', 'q_3', 1, 10, ''),
    slot('slot_2', 'q_1', 2, 5, '（2）'),
    slot('slot_1', 'q_1', 1, 4, '（1）'),
    slot('slot_4', 'q_2', 2, 8, ''),
    slot('slot_3', 'q_2', 1, 7, ''),
  ];

  it('UT-PROJ-01 subLabels：題組有前綴、題組無前綴、單題', () => {
    expect(questionInfo(questions[1], slots).subLabels).toEqual(['（1）', '（2）']);
    expect(questionInfo(questions[2], slots).subLabels).toEqual(['（1）', '（2）']);
    expect(questionInfo(questions[0], slots).subLabels).toEqual(['']);
    expect(questionInfo(questions[1], slots)).toEqual({
      id: 'q_1', number: 1, isGroup: true, subCount: 2, subLabels: ['（1）', '（2）'],
    });

    function submission(id: string, questionId: string, teamId: string, memberId: string, over: Partial<Submission> = {}): Submission {
      return {
        id, sessionId: 'ses_1', questionId, teamId, memberId, answers: [`ANS-${id}`],
        serverTime: 10, seq: 1, status: 'active', orderKey: 1, withdrawnAt: null, ...over,
      };
    }

    describe('live projections', () => {
      function liveAgg(phase: Session['phase'] = 'RUNNING'): SessionAggregate {
        const base = makeAgg([]);
        const questions = [
          question('q_1', 1, false, 1),
          question('q_2', 2, false, 1),
        ];
        const submissions = [
          submission('sub_A1', 'q_1', 'team_A', 'mem_A1'),
          submission('sub_B1', 'q_1', 'team_B', 'mem_B1', { id: 'sub_B1', orderKey: 2, seq: 2, answers: ['SECRET-ANS-B'] }),
          submission('sub_A2-old', 'q_2', 'team_A', 'mem_A1', { id: 'sub_A2-old', seq: 3, status: 'withdrawn', withdrawnAt: 20 }),
          submission('sub_A2', 'q_2', 'team_A', 'mem_A2', { id: 'sub_A2', seq: 4, serverTime: 20 }),
        ];
        return {
          ...base,
          session: { ...base.session, phase },
          questions,
          submissions,
          drafts: [{ teamId: 'team_A', questionId: 'q_2', answers: ['draft'], updatedBy: 'mem_A2', updatedAt: 21 }],
        };
      }

      it('UT-PROJ-02、UT-PROJ-03 TeacherView cells、winnerTeamId 與最新送出', () => {
        const view = projectTeacherView(liveAgg(), NOW);
        expect(view.cells).toHaveLength(4);
        expect(view.questions.map((q) => q.winnerTeamId)).toEqual(['team_A', 'team_A']);
        expect(view.cells.find((cell) => cell.questionId === 'q_2' && cell.teamId === 'team_A')?.submission?.id).toBe('sub_A2');
        expect(view.cells.find((cell) => cell.questionId === 'q_1' && cell.teamId === 'team_B')?.submission?.answers).toEqual(['SECRET-ANS-B']);
        expect(view.teams.map((team) => team.score)).toEqual([2, 0]);
      });

      it('UT-PROJ-04、UT-PROJ-05 RUNNING TeamView 僅包含本組草稿與最新送出', () => {
        const view = projectTeamView(liveAgg(), 'team_A', NOW);
        expect(view.drafts).toEqual({ q_2: { answers: ['draft'], updatedBy: 'mem_A2', updatedAt: 21 } });
        expect(view.mySubmissions.q_1?.id).toBe('sub_A1');
        const json = JSON.stringify(view);
        for (const forbidden of ['SECRETNICKB', 'SECRET-ANS-B', 'mem_B1', 'sub_B1', 'rank', 'isWinner', 'score', 'state', 'windowEndsAt', 'winnerTeamId']) {
          expect(json).not.toContain(forbidden);
        }
        expect(view.results).toBeNull();
      });

      it('UT-PROJ-06、UT-PROJ-07 ENDED results 與撤回期限', () => {
        const agg = liveAgg('ENDED');
        const view = projectTeamView(agg, 'team_A', NOW);
        expect(view.mySubmissions.q_1?.withdrawableUntil).toBe(10_010);
        expect(view.mySubmissions.q_2?.withdrawableUntil).toBe(10_020);
        expect(view.results?.questions).toHaveLength(2);
        expect(view.results?.scores[0]).toMatchObject({ teamId: 'team_A', score: 2 });
      });

      it('UT-PROJ-08 buildResults 依替補得主、分數降冪與組序排序', () => {
        const agg = liveAgg('ENDED');
        agg.submissions = [
          submission('rejected', 'q_1', 'team_A', 'mem_A1', { status: 'rejected', orderKey: 1 }),
          submission('winner', 'q_1', 'team_B', 'mem_B1', { id: 'winner', orderKey: 2, seq: 2 }),
        ];
        const results = projectTeamView(agg, 'team_A', NOW).results;
        expect(results?.questions[0].winner?.teamId).toBe('team_B');
        expect(results?.questions[0].ranking.map((item) => [item.teamId, item.status, item.isWinner])).toEqual([
          ['team_A', 'rejected', false], ['team_B', 'active', true],
        ]);
      });

      it('UT-PROJ-08 空題目與未知關聯仍產生完整結果投影', () => {
        const agg = liveAgg('ENDED');
        agg.questions.push(question('q_empty', 3, false, 1));
        agg.submissions.push(submission('orphan', 'q_empty', 'team_missing', 'mem_missing', {
          orderKey: 1,
        }));
        const results = projectTeamView(agg, 'team_A', NOW).results!;
        const empty = results.questions.find((item) => item.questionId === 'q_empty')!;
        expect(empty.winner).toMatchObject({ teamId: 'team_missing', teamName: '', submittedBy: '' });
        expect(results.scores.find((item) => item.teamId === 'team_A')?.score).toBe(2);
      });
    });

  });

  it('UT-PROJ-01 加做：TeamView.questions 只含 QuestionInfo 欄位；TeacherView 依題號並含狀態與 importSummary', () => {
    const agg: SessionAggregate = {
      ...makeAgg([]),
      questions,
      slots,
      importSummary: { questionCount: 3, groupCount: 2, singleCount: 1, subQuestionCount: 4, warnings: [] },
    };
    const team = projectTeamView(agg, 'team_A', NOW);
    expect(team.questions.map((q) => q.number)).toEqual([1, 2, 3]);
    for (const q of team.questions) {
      expect(Object.keys(q).sort()).toEqual(['id', 'isGroup', 'number', 'subCount', 'subLabels']);
    }
    expect(team.questions[0].subLabels).toEqual(['（1）', '（2）']);
    expect(team.questions[2].subLabels).toEqual(['']);

    const teacher = projectTeacherView(agg, NOW);
    expect(teacher.questions.map((q) => [q.number, q.state, q.windowEndsAt, q.winnerTeamId])).toEqual([
      [1, 'open', null, null],
      [2, 'open', null, null],
      [3, 'open', null, null],
    ]);
    expect(teacher.importSummary).toEqual(agg.importSummary);
  });

  it('UT-PROJ-08 buildResults 覆蓋得主、空結果與提交索引', () => {
    const agg = makeAgg([]);
    agg.session = { ...agg.session, phase: 'ENDED' };
    agg.questions = [question('q_result', 1, false, 1), question('q_empty', 2, false, 1)];
    agg.submissions = [{
      id: 'sub_result', sessionId: 'ses_1', questionId: 'q_result', teamId: 'team_A', memberId: 'mem_A1',
      answers: ['answer'], serverTime: 10, seq: 1, status: 'active', orderKey: 1, withdrawnAt: null,
    }, {
      id: 'sub_result_b', sessionId: 'ses_1', questionId: 'q_result', teamId: 'team_B', memberId: 'mem_B1',
      answers: ['answer-b'], serverTime: 11, seq: 2, status: 'active', orderKey: 2, withdrawnAt: null,
    }, {
      id: 'sub_orphan', sessionId: 'ses_1', questionId: 'q_empty', teamId: 'team_missing', memberId: 'mem_missing',
      answers: ['orphan'], serverTime: 12, seq: 3, status: 'active', orderKey: 1, withdrawnAt: null,
    }];
    const results = projectTeamView(agg, 'team_A', NOW).results!;
    expect(results.questions[0].winner).toMatchObject({
      teamId: 'team_A', teamName: '第 1 組', answers: ['answer'], submittedBy: 'A1',
    });
    expect(results.questions[1].winner).toMatchObject({ teamId: 'team_missing', teamName: '', submittedBy: '' });
    expect(results.scores.map((score) => score.teamId)).toEqual(['team_A', 'team_B']);
  });
});
