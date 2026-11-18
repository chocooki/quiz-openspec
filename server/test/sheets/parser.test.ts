import type { SheetSnapshot } from '@quiz/shared';
import { describe, expect, it } from 'vitest';
import { parseGuidedNotes, summarize } from '../../src/sheets/parser.js';
import { loadExpected, loadSnapshot, prependSheet, removeMerges, setCell, shiftGrid } from '../helpers/fixtures.js';

function setCells(s: SheetSnapshot, cells: Record<string, string>): SheetSnapshot {
  return Object.entries(cells).reduce((acc, [a1, v]) => setCell(acc, a1, v), s);
}

const a1s = (r: ReturnType<typeof parseGuidedNotes>) => r.questions.flatMap((q) => q.slots.map((s) => s.a1));

describe('parseGuidedNotes', () => {
  it('UT-PARSE-01 範例 A 完整解析', () => {
    const result = parseGuidedNotes(loadSnapshot('template-a'));
    expect(result).toEqual(loadExpected('template-a'));
    // 不含任何題目敘述文字（FR-02）
    expect(JSON.stringify(result)).not.toContain('小明');
  });

  it('UT-PARSE-02 範例 B 完整解析', () => {
    expect(parseGuidedNotes(loadSnapshot('template-b'))).toEqual(loadExpected('template-b'));
  });

  it('UT-PARSE-05 表格整體下移 2 列、右移 1 欄 → 結構相同、位址跟著位移', () => {
    const result = parseGuidedNotes(shiftGrid(loadSnapshot('template-a'), 2, 1));
    const expected = loadExpected('template-a');
    expect(result.questions.map((q) => [q.number, q.isGroup, q.slots.length])).toEqual(
      expected.questions.map((q) => [q.number, q.isGroup, q.slots.length]),
    );
    expect(a1s(result)).toEqual(['H7', 'H8', 'H10', 'H11', 'H13', 'H15']);
    expect(result.headerRow).toBe(5);
    expect(result.numberCol).toBe(2);
    expect(result.answerCol).toBe(7);
  });

  it('UT-PARSE-06 前面插入無表頭的工作表「說明」→ 仍解析「學習單」', () => {
    const snap = prependSheet(loadSnapshot('template-a'), {
      sheetId: 99,
      title: '說明',
      values: [['請依下方學習單作答'], ['題號只是說明文字']],
      merges: [],
    });
    const result = parseGuidedNotes(snap);
    expect(result.sheetTitle).toBe('學習單');
    expect(result).toEqual(loadExpected('template-a'));
  });

  it('UT-PARSE-07 B4「題號」改為「編號」→ HEADER_NOT_FOUND', () => {
    expect(() => parseGuidedNotes(setCell(loadSnapshot('template-a'), 'B4', '編號'))).toThrowError(
      expect.objectContaining({ code: 'HEADER_NOT_FOUND' }),
    );
  });

  it('UT-PARSE-08 範例 B 清空所有題號 → NO_QUESTIONS', () => {
    const snap = setCells(loadSnapshot('template-b'), { B5: '', B7: '', B9: '', B11: '', B13: '', B15: '' });
    expect(() => parseGuidedNotes(snap)).toThrowError(expect.objectContaining({ code: 'NO_QUESTIONS' }));
  });

  it('UT-PARSE-09 範例 B 的 B9 由 3 改為 2 → DUPLICATE_QUESTION_NUMBER，message 含 2', () => {
    let error: unknown;
    try {
      parseGuidedNotes(setCell(loadSnapshot('template-b'), 'B9', '2'));
    } catch (e) {
      error = e;
    }
    expect(error).toEqual(expect.objectContaining({ code: 'DUPLICATE_QUESTION_NUMBER' }));
    expect((error as Error).message).toContain('2');
  });

  it('UT-PARSE-09 補充：多個重複題號都列在訊息中', () => {
    const snap = setCells(loadSnapshot('template-b'), { B9: '2', B15: '5' });
    expect(() => parseGuidedNotes(snap)).toThrowError('題號重複：第 2、5 題');
  });

  it('UT-PARSE-10 範例 B 清空 B11 → 5 題並含 1 個 NON_CONSECUTIVE_NUMBERS 警告', () => {
    const result = parseGuidedNotes(setCell(loadSnapshot('template-b'), 'B11', ''));
    expect(result.questions.map((q) => q.number)).toEqual([1, 2, 3, 5, 6]);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0].code).toBe('NON_CONSECUTIVE_NUMBERS');
    expect(result.warnings[0].message).toBe('題號不連續：缺少第 4 題。仍已匯入，請確認學習單是否正確。');
  });

  it("UT-PARSE-11 題號 '1.0'、' 2 ' 解析為 1、2；'1a'、'一' 略過", () => {
    const snap = setCells(loadSnapshot('template-b'), {
      B5: '1.0',
      B7: ' 2 ',
      B9: '1a',
      B11: '一',
      B13: '',
      B15: '',
    });
    const result = parseGuidedNotes(snap);
    expect(result.questions.map((q) => q.number)).toEqual([1, 2]);
    expect(a1s(result)).toEqual(['G5', 'G7']);
    expect(result.warnings).toEqual([]);
  });

  it('UT-PARSE-12 範例 A 移除所有合併 → 後備規則仍判定題組，結果同 01', () => {
    expect(parseGuidedNotes(removeMerges(loadSnapshot('template-a')))).toEqual(loadExpected('template-a'));
  });

  it('UT-PARSE-12 補充：後備規則遇到題號欄有值或前綴不連號就停止', () => {
    // 第 1 題 G5（1）之後的 G6 改為（3）→ 只吸收 1 列，視為單題；G6 所在列沒有題號，被略過
    const noMerge = removeMerges(loadSnapshot('template-a'));
    const r1 = parseGuidedNotes(setCell(noMerge, 'G6', '（3）'));
    expect(r1.questions[0]).toEqual(
      expect.objectContaining({ number: 1, isGroup: false }),
    );
    expect(r1.questions[0].slots.map((s) => [s.a1, s.subNo, s.prefix])).toEqual([['G5', 1, '（1）']]);
    // G6 所在列的題號欄有值 → 不吸收
    const r2 = parseGuidedNotes(setCell(noMerge, 'B6', '9'));
    expect(r2.questions.find((q) => q.number === 1)?.isGroup).toBe(false);
    expect(r2.questions.find((q) => q.number === 9)?.slots[0].a1).toBe('G6');
  });

  it('UT-PARSE-13 半形括號前綴 (1)、(2)', () => {
    const result = parseGuidedNotes(setCells(loadSnapshot('template-a'), { G5: '(1)', G6: '(2)' }));
    const slot = result.questions[0].slots[0];
    expect(slot.prefix).toBe('(1)');
    expect(slot.subNo).toBe(1);
    expect(result.questions[0].slots[1]).toEqual(expect.objectContaining({ prefix: '(2)', subNo: 2 }));
    expect(result.warnings).toEqual([]);
  });

  it('UT-PARSE-14 清空 G5、G6 → 仍為題組（合併），subNo 1、2，prefix 空字串', () => {
    const result = parseGuidedNotes(setCells(loadSnapshot('template-a'), { G5: '', G6: '' }));
    const q1 = result.questions[0];
    expect(q1.isGroup).toBe(true);
    expect(q1.slots.map((s) => [s.subNo, s.prefix])).toEqual([
      [1, ''],
      [2, ''],
    ]);
    expect(result.warnings).toEqual([]);
  });

  it('UT-PARSE-15 G5、G6 改為（2）（1）→ SUBNO_MISMATCH，subNo 重編為 1、2', () => {
    const result = parseGuidedNotes(setCells(loadSnapshot('template-a'), { G5: '（2）', G6: '（1）' }));
    expect(result.warnings).toEqual([
      expect.objectContaining({ code: 'SUBNO_MISMATCH', questionNumber: 1 }),
    ]);
    expect(result.questions[0].slots.map((s) => [s.subNo, s.prefix])).toEqual([
      [1, '（2）'],
      [2, '（1）'],
    ]);
  });

  it("UT-PARSE-16 範例 A 的 originalValue：G5 '（1）'、G11 ''", () => {
    const slots = parseGuidedNotes(loadSnapshot('template-a')).questions.flatMap((q) => q.slots);
    expect(slots.find((s) => s.a1 === 'G5')?.originalValue).toBe('（1）');
    expect(slots.find((s) => s.a1 === 'G11')?.originalValue).toBe('');
  });

  it("UT-PARSE-17 列長度短於作答欄 → 不丟例外，originalValue ''", () => {
    const snap = loadSnapshot('template-a');
    snap.sheets[0].values[4] = ['', '1'];
    const result = parseGuidedNotes(snap);
    expect(result.questions[0].slots[0]).toEqual(expect.objectContaining({ a1: 'G5', originalValue: '' }));
    // 範例 B 題目列本來就短於作答欄
    const b = parseGuidedNotes(loadSnapshot('template-b'));
    expect(b.questions.every((q) => q.slots[0].originalValue === '')).toBe(true);
  });

  it("UT-PARSE-18 表頭含空白 ' 題號 '、'作答 ' → 正常辨識", () => {
    const snap = setCells(loadSnapshot('template-a'), { B4: ' 題號 ', G4: '作答 ' });
    expect(parseGuidedNotes(snap)).toEqual(loadExpected('template-a'));
  });

  it('UT-PARSE-19 第 2 題在第 1 題上方 → 依題號升冪', () => {
    const result = parseGuidedNotes(setCells(loadSnapshot('template-b'), { B5: '2', B7: '1' }));
    expect(result.questions.map((q) => q.number)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(a1s(result).slice(0, 2)).toEqual(['G7', 'G5']);
    expect(result.warnings).toEqual([]);
  });

  it('UT-PARSE-20 只水平合併、不跨列的題號格 → 單題', () => {
    const snap = loadSnapshot('template-b');
    snap.sheets[0].merges.push({ sheetId: 0, startRowIndex: 4, endRowIndex: 5, startColumnIndex: 1, endColumnIndex: 2 });
    snap.sheets[0].merges.push({ sheetId: 0, startRowIndex: 6, endRowIndex: 7, startColumnIndex: 0, endColumnIndex: 2 });
    const result = parseGuidedNotes(snap);
    expect(result.questions[0].isGroup).toBe(false);
    expect(result.questions[1].isGroup).toBe(false);
    expect(result).toEqual(loadExpected('template-b'));
  });

  it('UT-PARSE-21 範例 B 的 B5 改為 0 → 6 題（0、2～6）並含 1 個 NON_CONSECUTIVE_NUMBERS', () => {
    const result = parseGuidedNotes(setCell(loadSnapshot('template-b'), 'B5', '0'));
    expect(result.questions.map((q) => q.number)).toEqual([0, 2, 3, 4, 5, 6]);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toEqual({
      code: 'NON_CONSECUTIVE_NUMBERS',
      message: '題號不連續：題號應為 1～6 的連續整數（目前為 0、2、3、4、5、6）。仍已匯入，請確認學習單是否正確。',
    });
    expect(result.questions[0].slots[0].a1).toBe('G5');
  });

  it("UT-PARSE-22 題號 '01'、'002'、'03.0' → 1、2、3，結果同 02", () => {
    const snap = setCells(loadSnapshot('template-b'), { B5: '01', B7: '002', B9: '03.0' });
    expect(parseGuidedNotes(snap)).toEqual(loadExpected('template-b'));
  });
});

describe('summarize', () => {
  it('UT-PARSE-03 範例 A 摘要', () => {
    expect(summarize(parseGuidedNotes(loadSnapshot('template-a')))).toEqual({
      questionCount: 4,
      groupCount: 2,
      singleCount: 2,
      subQuestionCount: 4,
      warnings: [],
    });
  });

  it('UT-PARSE-04 範例 B 摘要', () => {
    expect(summarize(parseGuidedNotes(loadSnapshot('template-b')))).toEqual({
      questionCount: 6,
      groupCount: 0,
      singleCount: 6,
      subQuestionCount: 0,
      warnings: [],
    });
  });
});
