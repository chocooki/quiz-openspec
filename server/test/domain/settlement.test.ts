import type { Submission } from '@quiz/shared';
import { describe, expect, it } from 'vitest';
import { assignOrderKeys, nextOrderKey, sortFairCandidates } from '../../src/domain/settlement.js';

function sub(id: string, over: Partial<Submission> = {}): Submission {
  return {
    id, sessionId: 's', questionId: 'q', teamId: id, memberId: `m-${id}`, answers: ['a'],
    serverTime: 1, seq: 1, status: 'active', orderKey: null, withdrawnAt: null, ...over,
  };
}

describe('settlement', () => {
  it('UT-SETTLE-01、UT-SETTLE-04 分數低者優先，缺少分數視為 0', () => {
    expect(sortFairCandidates([
      sub('A', { teamId: 'A', serverTime: 1 }), sub('B', { teamId: 'B', serverTime: 2 }),
    ], new Map([['A', 2]])).map((x) => x.id)).toEqual(['B', 'A']);
  });
  it('UT-SETTLE-02、UT-SETTLE-03 同分依 serverTime、seq', () => {
    expect(sortFairCandidates([
      sub('late', { serverTime: 2, seq: 1 }), sub('early', { serverTime: 1, seq: 2 }), sub('seq', { serverTime: 1, seq: 1 }),
    ], new Map()).map((x) => x.id)).toEqual(['seq', 'early', 'late']);
  });
  it('UT-SETTLE-05 assignOrderKeys 產生連續鍵值', () => {
    expect([...assignOrderKeys([sub('a'), sub('b'), sub('c')], 3).values()]).toEqual([3, 4, 5]);
  });
  it('UT-SETTLE-06 nextOrderKey 無資料為 1，忽略 null', () => {
    expect(nextOrderKey([])).toBe(1);
    expect(nextOrderKey([sub('a', { orderKey: 1 }), sub('b', { orderKey: 2 }), sub('c', { orderKey: null })])).toBe(3);
  });
});
