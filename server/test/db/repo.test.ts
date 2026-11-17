import type { Session } from '@quiz/shared';
import { describe, expect, it } from 'vitest';
import { openDb, withTransaction } from '../../src/db/db.js';
import { createRepo } from '../../src/db/repo.js';

const TABLES = ['sessions', 'questions', 'answer_slots', 'teams', 'members', 'drafts', 'submissions'];

function sampleSession(over: Partial<Session> = {}): Session {
  return {
    id: 'ses_1',
    roomCode: 'K7Q2MX',
    phase: 'SETUP',
    spreadsheetId: null,
    sheetTitle: null,
    fairnessMode: 'fair',
    windowSec: 3,
    teamCount: 6,
    round: 1,
    createdAt: 1_700_000_000_000,
    startedAt: null,
    endedAt: null,
    ...over,
  };
}

describe('repo', () => {
  it('UT-REPO-01 建立並讀回 session，欄位值相同', () => {
    const repo = createRepo(openDb(':memory:'));
    const s = sampleSession({ spreadsheetId: 'fixture-template-a', sheetTitle: '學習單', startedAt: 5, endedAt: 6 });
    repo.insertSession(s);
    expect(repo.getSession('ses_1')).toEqual(s);
    expect(repo.getSessionByRoomCode('K7Q2MX')).toEqual(s);
    expect(repo.getLatestSession()).toEqual(s);
    expect(repo.roomCodeExists('K7Q2MX')).toBe(true);
    expect(repo.roomCodeExists('AAAAAA')).toBe(false);
    expect(repo.getSession('nope')).toBeNull();

    repo.updateSession('ses_1', { phase: 'RUNNING', windowSec: 5 });
    expect(repo.getSession('ses_1')).toEqual({ ...s, phase: 'RUNNING', windowSec: 5 });
  });

  it('UT-REPO-01 teams 與 members 讀回相同；同組暱稱重複轉為 NICKNAME_TAKEN', () => {
    const repo = createRepo(openDb(':memory:'));
    repo.insertSession(sampleSession());
    repo.insertTeam({ id: 'team_1', sessionId: 'ses_1', index: 1, name: '第 1 組' });
    repo.insertTeam({ id: 'team_2', sessionId: 'ses_1', index: 2, name: '第 2 組' });
    expect(repo.listTeams('ses_1')).toEqual([
      { id: 'team_1', sessionId: 'ses_1', index: 1, name: '第 1 組' },
      { id: 'team_2', sessionId: 'ses_1', index: 2, name: '第 2 組' },
    ]);
    const m = { id: 'mem_1', teamId: 'team_1', nickname: 'Amy', token: 'tok_1', joinedAt: 1, lastSeenAt: 1 };
    repo.insertMember(m, 'amy');
    expect(repo.getMemberByToken('tok_1')).toEqual({ ...m, sessionId: 'ses_1' });
    expect(repo.countMembers('team_1')).toBe(1);
    expect(() =>
      repo.insertMember({ ...m, id: 'mem_2', nickname: 'amy', token: 'tok_2' }, 'amy'),
    ).toThrowError(expect.objectContaining({ code: 'NICKNAME_TAKEN' }));
    repo.insertMember({ ...m, id: 'mem_3', teamId: 'team_2', nickname: 'amy', token: 'tok_3' }, 'amy');
    expect(repo.listMembersBySession('ses_1').map((x) => x.id)).toEqual(['mem_1', 'mem_3']);
    repo.updateMemberLastSeen('mem_1', 99);
    expect(repo.getMemberById('mem_1')?.lastSeenAt).toBe(99);
    repo.deleteTeams(['team_2']);
    expect(repo.listTeams('ses_1').map((t) => t.id)).toEqual(['team_1']);
  });

  it('UT-REPO-07 openDb(:memory:) 建立全部資料表', () => {
    const db = openDb(':memory:');
    const rows = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[];
    expect(rows.map((r) => r.name).sort()).toEqual([...TABLES].sort());
  });

  it('UT-REPO-07 withTransaction 中途丟出例外：寫入全部回復，例外原樣丟出', () => {
    const repo = createRepo(openDb(':memory:'));
    const boom = new Error('boom');
    let caught: unknown;
    try {
      withTransaction(repo.db, () => {
        repo.insertSession(sampleSession());
        repo.insertTeam({ id: 'team_1', sessionId: 'ses_1', index: 1, name: '第 1 組' });
        throw boom;
      });
    } catch (e) {
      caught = e;
    }
    expect(caught).toBe(boom);
    expect(repo.getSession('ses_1')).toBeNull();
    expect(repo.listTeams('ses_1')).toEqual([]);
    // 交易結束後仍可正常寫入
    expect(repo.transaction(() => {
      repo.insertSession(sampleSession());
      return 'ok';
    })).toBe('ok');
    expect(repo.getSession('ses_1')).not.toBeNull();
  });
});
