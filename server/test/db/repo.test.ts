import type { Session, Submission } from '@quiz/shared';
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

  it('UT-REPO-02、UT-REPO-05、UT-REPO-06 drafts 與 submissions JSON、seq 可往返並遞增', () => {
    const repo = createRepo(openDb(':memory:'));
    repo.insertSession(sampleSession({ phase: 'RUNNING' }));
    repo.insertTeam({ id: 'team_1', sessionId: 'ses_1', index: 1, name: '第 1 組' });
    repo.insertMember({ id: 'mem_1', teamId: 'team_1', nickname: 'Amy', token: 'tok_1', joinedAt: 1, lastSeenAt: 1 }, 'amy');
    repo.insertQuestion({ id: 'q_1', sessionId: 'ses_1', number: 1, isGroup: true, subCount: 2, state: 'open', windowEndsAt: null });
    repo.upsertDraft({ teamId: 'team_1', questionId: 'q_1', answers: ['a"b', '第二格'], updatedBy: 'mem_1', updatedAt: 2 });
    expect(repo.getDraft('team_1', 'q_1')?.answers).toEqual(['a"b', '第二格']);
    const base: Submission = {
      id: 'sub_1', sessionId: 'ses_1', questionId: 'q_1', teamId: 'team_1', memberId: 'mem_1',
      answers: ['a"b', '第二格'], serverTime: 3, seq: repo.nextSubmissionSeq(), status: 'active',
      orderKey: 1, withdrawnAt: null,
    };
    repo.insertSubmission(base);
    expect(repo.nextSubmissionSeq()).toBe(2);
    expect(repo.getSubmission('sub_1')).toEqual(base);
    repo.updateSubmission('sub_1', { status: 'withdrawn', withdrawnAt: 4, orderKey: null });
    expect(repo.getSubmission('sub_1')).toMatchObject({ status: 'withdrawn', withdrawnAt: 4, orderKey: null });
  });

  it('UT-REPO-03、UT-REPO-04 partial unique index 衝突轉為 ALREADY_SUBMITTED，撤回後可重送', () => {
    const repo = createRepo(openDb(':memory:'));
    repo.insertSession(sampleSession());
    repo.insertTeam({ id: 'team_1', sessionId: 'ses_1', index: 1, name: '第 1 組' });
    repo.insertMember({ id: 'mem_1', teamId: 'team_1', nickname: 'Amy', token: 'tok_1', joinedAt: 1, lastSeenAt: 1 }, 'amy');
    repo.insertQuestion({ id: 'q_1', sessionId: 'ses_1', number: 1, isGroup: false, subCount: 1, state: 'open', windowEndsAt: null });
    const sub: Submission = {
      id: 'sub_1', sessionId: 'ses_1', questionId: 'q_1', teamId: 'team_1', memberId: 'mem_1',
      answers: ['answer'], serverTime: 1, seq: 1, status: 'active', orderKey: 1, withdrawnAt: null,
    };
    repo.insertSubmission(sub);
    expect(() => repo.insertSubmission({ ...sub, id: 'sub_2', seq: 2 })).toThrowError(
      expect.objectContaining({ code: 'ALREADY_SUBMITTED' }),
    );
    repo.updateSubmission('sub_1', { status: 'withdrawn', withdrawnAt: 2 });
    expect(() => repo.insertSubmission({ ...sub, id: 'sub_2', seq: 2 })).not.toThrow();
  });

  it('UT-REPO-04 reset CRUD 清除草稿與送出並重設題目狀態', () => {
    const repo = createRepo(openDb(':memory:'));
    repo.insertSession(sampleSession());
    repo.insertTeam({ id: 'team_1', sessionId: 'ses_1', index: 1, name: '第 1 組' });
    repo.insertMember({ id: 'mem_1', teamId: 'team_1', nickname: 'Amy', token: 'tok_1', joinedAt: 1, lastSeenAt: 1 }, 'amy');
    repo.insertQuestion({ id: 'q_1', sessionId: 'ses_1', number: 1, isGroup: false, subCount: 1, state: 'settled', windowEndsAt: 9 });
    repo.upsertDraft({ teamId: 'team_1', questionId: 'q_1', answers: ['a'], updatedBy: 'mem_1', updatedAt: 1 });
    repo.insertSubmission({
      id: 'sub_1', sessionId: 'ses_1', questionId: 'q_1', teamId: 'team_1', memberId: 'mem_1',
      answers: ['a'], serverTime: 1, seq: 1, status: 'active', orderKey: 1, withdrawnAt: null,
    });
    repo.deleteDraftsBySession('ses_1');
    repo.deleteSubmissionsBySession('ses_1');
    repo.updateQuestion('q_1', { state: 'open', windowEndsAt: null });
    expect(repo.listDraftsBySession('ses_1')).toEqual([]);
    expect(repo.listSubmissionsBySession('ses_1')).toEqual([]);
    expect(repo.listQuestions('ses_1')[0]).toMatchObject({ state: 'open', windowEndsAt: null });
  });
});
