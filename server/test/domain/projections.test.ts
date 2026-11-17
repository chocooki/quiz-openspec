import type { Member, Session, Team } from '@quiz/shared';
import { describe, expect, it } from 'vitest';
import { projectTeacherView, projectTeamView, type SessionAggregate } from '../../src/domain/projections.js';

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
