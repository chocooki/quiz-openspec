import {
  AppError,
  type ImportSummary,
  type ParsedQuestion,
  type ParsedSlot,
  type ParseResult,
  type ParseWarning,
  type SheetData,
  type SheetSnapshot,
} from '@quiz/shared';
import { toA1 } from './a1.js';

// TECH_SPEC §7.3（design D2）：依「題號／作答」表頭辨識題號、題組與作答格。
// 純函式；不含任何寫死的儲存格位址（TECH_SPEC §0 第 5 點）。

const NUMBER_PATTERN = /^\d+(\.0+)?$/;
const PREFIX = /^\s*[（(]\s*(\d+)\s*[）)]/;

function cell(sheet: SheetData, r: number, c: number): string {
  return sheet.values[r]?.[c] ?? '';
}

function prefixNumber(value: string): number | null {
  const m = PREFIX.exec(value);
  return m ? Number(m[1]) : null;
}

interface Header { sheet: SheetData; headerRow: number; numberCol: number; answerCol: number }

/** 步驟 1：依工作表順序找第一個同一列同時有「題號」與「作答」的表頭 */
function findHeader(snapshot: SheetSnapshot): Header {
  for (const sheet of snapshot.sheets) {
    for (let r = 0; r < sheet.values.length; r++) {
      const line = sheet.values[r];
      const numberCol = line.findIndex((v) => v.trim() === '題號');
      const answerCol = line.findIndex((v) => v.trim() === '作答');
      if (numberCol >= 0 && answerCol >= 0) return { sheet, headerRow: r, numberCol, answerCol };
    }
  }
  throw new AppError('HEADER_NOT_FOUND');
}

/** 步驟 4、5：回傳此題的子題列 */
function questionRows(sheet: SheetData, r: number, numberCol: number, answerCol: number): number[] {
  const merge = sheet.merges.find(
    (m) =>
      m.startRowIndex <= r &&
      r < m.endRowIndex &&
      m.startColumnIndex <= numberCol &&
      numberCol < m.endColumnIndex,
  );
  if (merge && merge.endRowIndex - merge.startRowIndex > 1) {
    const rows: number[] = [];
    for (let i = merge.startRowIndex; i < merge.endRowIndex; i++) rows.push(i);
    return rows;
  }
  // 後備規則：合併資訊遺失時，以作答格前綴（1）（2）…向下吸收
  const rows = [r];
  if (prefixNumber(cell(sheet, r, answerCol)) === 1) {
    let k = 2;
    for (let next = r + 1; next < sheet.values.length; next++) {
      if (cell(sheet, next, numberCol).trim() !== '') break;
      if (prefixNumber(cell(sheet, next, answerCol)) !== k) break;
      rows.push(next);
      k++;
    }
  }
  return rows;
}

function nonConsecutiveMessage(numbers: number[]): string {
  const n = numbers.length;
  if (numbers.some((x) => x < 1)) {
    return `題號不連續：題號應為 1～${n} 的連續整數（目前為 ${numbers.join('、')}）。仍已匯入，請確認學習單是否正確。`;
  }
  const present = new Set(numbers);
  const max = numbers[numbers.length - 1];
  const missing: number[] = [];
  for (let i = 1; i <= max; i++) if (!present.has(i)) missing.push(i);
  return `題號不連續：缺少第 ${missing.join('、')} 題。仍已匯入，請確認學習單是否正確。`;
}

export function parseGuidedNotes(snapshot: SheetSnapshot): ParseResult {
  const { sheet, headerRow, numberCol, answerCol } = findHeader(snapshot);
  const sheetTitle = sheet.title;
  const questions: ParsedQuestion[] = [];
  const warnings: ParseWarning[] = [];

  // 步驟 2、3、8：逐列掃描
  let r = headerRow + 1;
  while (r < sheet.values.length) {
    const raw = cell(sheet, r, numberCol).trim();
    if (!NUMBER_PATTERN.test(raw)) {
      r++;
      continue;
    }
    const number = parseInt(raw, 10);
    const rows = questionRows(sheet, r, numberCol, answerCol);
    const isGroup = rows.length >= 2;

    // 步驟 6：建立 slot
    const slots: ParsedSlot[] = rows.map((row, i) => {
      const originalValue = cell(sheet, row, answerCol);
      const m = PREFIX.exec(originalValue);
      return {
        subNo: isGroup ? (m ? Number(m[1]) : i + 1) : 1,
        sheetTitle,
        row,
        col: answerCol,
        a1: toA1(row, answerCol),
        prefix: m ? m[0] : '',
        originalValue,
      };
    });

    // 步驟 7：題組子題編號不是 1..n
    if (isGroup && slots.some((s, i) => s.subNo !== i + 1)) {
      warnings.push({
        code: 'SUBNO_MISMATCH',
        questionNumber: number,
        message: `第 ${number} 題的子題編號與列序不符，已依列序重新編號`,
      });
      slots.forEach((s, i) => {
        s.subNo = i + 1;
      });
    }

    questions.push({ number, isGroup, slots });
    r = rows[rows.length - 1] + 1;
  }

  // 步驟 9：結束檢查
  if (questions.length === 0) throw new AppError('NO_QUESTIONS');
  const seen = new Set<number>();
  const duplicates = new Set<number>();
  for (const q of questions) {
    if (seen.has(q.number)) duplicates.add(q.number);
    seen.add(q.number);
  }
  if (duplicates.size > 0) {
    const list = [...duplicates].sort((a, b) => a - b).join('、');
    throw new AppError('DUPLICATE_QUESTION_NUMBER', `題號重複：第 ${list} 題`);
  }

  // 步驟 10：依題號升冪
  questions.sort((a, b) => a.number - b.number);
  const numbers = questions.map((q) => q.number);
  if (numbers.some((x, i) => x !== i + 1)) {
    warnings.push({ code: 'NON_CONSECUTIVE_NUMBERS', message: nonConsecutiveMessage(numbers) });
  }

  return { sheetTitle, headerRow, numberCol, answerCol, questions, warnings };
}

export function summarize(result: ParseResult): ImportSummary {
  const groups = result.questions.filter((q) => q.isGroup);
  return {
    questionCount: result.questions.length,
    groupCount: groups.length,
    singleCount: result.questions.length - groups.length,
    subQuestionCount: groups.reduce((sum, q) => sum + q.slots.length, 0),
    warnings: result.warnings,
  };
}
