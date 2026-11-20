import type { AnswerSlot, Question, Submission } from '@quiz/shared';
import { describe, expect, it } from 'vitest';
import { buildExportWrites, buildRestoreWrites } from '../../src/sheets/exporter.js';

const questions: Question[] = [
  { id: 'q1', sessionId: 's', number: 1, isGroup: true, subCount: 2, state: 'settled', windowEndsAt: null },
  { id: 'q2', sessionId: 's', number: 2, isGroup: false, subCount: 1, state: 'settled', windowEndsAt: null },
];
const slots: AnswerSlot[] = [
  { id: 's2', questionId: 'q1', subNo: 2, sheetTitle: '學習單', row: 5, col: 6, a1: 'G6', prefix: '（2）', originalValue: 'old2' },
  { id: 's1', questionId: 'q1', subNo: 1, sheetTitle: '學習單', row: 4, col: 6, a1: 'G5', prefix: '（1）', originalValue: 'old1' },
  { id: 's3', questionId: 'q2', subNo: 1, sheetTitle: '學習單', row: 10, col: 6, a1: 'G11', prefix: '', originalValue: 'old3' },
];
const winner: Submission = {
  id: 'sub', sessionId: 's', questionId: 'q1', teamId: 't', memberId: 'm',
  answers: ['CPU', '作業系統'], serverTime: 0, seq: 1, status: 'active', orderKey: 1, withdrawnAt: null,
};

describe('exporter', () => {
  it('UT-EXP-01 題組得主依動態位置寫入前綴答案並排序', () => {
    expect(buildExportWrites(slots, questions, new Map([['q1', winner], ['q2', { ...winner, questionId: 'q2', answers: ['0'] }]]))).toEqual([
      { sheetTitle: '學習單', a1: 'G5', value: '（1）CPU' },
      { sheetTitle: '學習單', a1: 'G6', value: '（2）作業系統' },
      { sheetTitle: '學習單', a1: 'G11', value: '0' },
    ]);
  });

  it('UT-EXP-02 沒有得主時不產生寫入', () => {
    expect(buildExportWrites(slots, questions, new Map())).toEqual([]);
  });

  it('UT-EXP-03 單題空前綴直接寫入答案', () => {
    expect(buildExportWrites(slots.slice(2), questions.slice(1), new Map([['q2', { ...winner, questionId: 'q2', answers: ['0'] }]]))).toEqual([
      { sheetTitle: '學習單', a1: 'G11', value: '0' },
    ]);
    expect(buildExportWrites(slots.slice(2), questions.slice(1), new Map([['q2', { ...winner, questionId: 'q2', answers: [] }]]))).toEqual([
      { sheetTitle: '學習單', a1: 'G11', value: '' },
    ]);
  });

  it('UT-EXP-04 還原每個 slot 的原始值', () => {
    expect(buildRestoreWrites(slots)).toEqual([
      { sheetTitle: '學習單', a1: 'G6', value: 'old2' },
      { sheetTitle: '學習單', a1: 'G5', value: 'old1' },
      { sheetTitle: '學習單', a1: 'G11', value: 'old3' },
    ]);
  });
});
