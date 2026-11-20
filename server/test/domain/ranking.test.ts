import type { Submission, Team } from '@quiz/shared';
import { describe, expect, it } from 'vitest';
import { orderSubmissions, rankSubmissions, teamScores, winnerOf } from '../../src/domain/ranking.js';

function sub(id: string, over: Partial<Submission> = {}): Submission {
  return {
    id, sessionId: 's', questionId: 'q', teamId: id, memberId: `m-${id}`, answers: ['a'],
    serverTime: 1, seq: 1, status: 'active', orderKey: 1, withdrawnAt: null, ...over,
  };
}

describe('ranking', () => {
  it('UT-RANK-01 orderKey 排序：1、2、null', () => {
    expect(orderSubmissions([sub('two', { orderKey: 2 }), sub('none', { orderKey: null }), sub('one', { orderKey: 1 })]).map((x) => x.id))
      .toEqual(['one', 'two', 'none']);
  });
  it('UT-RANK-02、UT-RANK-03 orderKey 相同時依 serverTime、seq', () => {
    expect(orderSubmissions([
      sub('late', { orderKey: null, serverTime: 2, seq: 1 }),
      sub('early', { orderKey: null, serverTime: 1, seq: 2 }),
      sub('seq', { orderKey: null, serverTime: 1, seq: 1 }),
    ]).map((x) => x.id)).toEqual(['seq', 'early', 'late']);
  });
  it('UT-RANK-04 withdrawn 不列入順位', () => {
    expect(rankSubmissions([sub('a', { orderKey: 1 }), sub('w', { status: 'withdrawn', orderKey: 2 }), sub('b', { orderKey: 3 })])
      .map((x) => [x.id, x.rank])).toEqual([['a', 1], ['b', 2]]);
  });
  it('UT-RANK-05 rejected 第一名時由第二名得主', () => {
    const ranked = rankSubmissions([sub('rejected', { status: 'rejected', orderKey: 1 }), sub('winner', { orderKey: 2 })]);
    expect(ranked.map((x) => [x.id, x.rank, x.isWinner])).toEqual([
      ['rejected', 1, false], ['winner', 2, true],
    ]);
  });
  it('UT-RANK-06、UT-RANK-07 沒有有效已結算送出時無得主', () => {
    expect(winnerOf([sub('window', { orderKey: null })])).toBeNull();
    expect(winnerOf([sub('rejected', { status: 'rejected' }), sub('withdrawn', { status: 'withdrawn' })])).toBeNull();
  });
  it('UT-RANK-08、UT-RANK-09 teamScores 依每題得主計分並支援遞補', () => {
    const teams: Team[] = [
      { id: 'A', sessionId: 's', index: 1, name: '第 1 組' },
      { id: 'B', sessionId: 's', index: 2, name: '第 2 組' },
      { id: 'C', sessionId: 's', index: 3, name: '第 3 組' },
    ];
    const scores = teamScores(teams, new Map([
      ['q1', [sub('a1', { teamId: 'A', orderKey: 1 })]],
      ['q2', [sub('a2', { teamId: 'A', orderKey: 1 })]],
      ['q3', [sub('a3', { teamId: 'A', status: 'rejected', orderKey: 1 }), sub('b3', { teamId: 'B', orderKey: 2 })]],
    ]));
    expect([...scores.entries()]).toEqual([['A', 2], ['B', 1], ['C', 0]]);
  });
});
