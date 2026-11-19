import { AppError } from '@quiz/shared';

// TECH_SPEC §7.2（design D1）：A1 位址換算與試算表輸入解析。

/** 0-based 欄號 → 欄字母：0→'A'、25→'Z'、26→'AA' */
export function colToLetters(col: number): string {
  let n = col + 1;
  let out = '';
  while (n > 0) {
    n--;
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26);
  }
  return out;
}

/** (4,6) → 'G5' */
export function toA1(row: number, col: number): string {
  return `${colToLetters(col)}${row + 1}`;
}

/** 學習單 → "'學習單'"；名稱內的 ' 改為 '' */
export function quoteSheet(title: string): string {
  return `'${title.replaceAll("'", "''")}'`;
}

/** "'學習單'!G5" */
export function rangeA1(sheetTitle: string, a1: string): string {
  return `${quoteSheet(sheetTitle)}!${a1}`;
}

/** 網址取出 id；合法 id 原樣；其他 → INVALID_SPREADSHEET_URL */
export function parseSpreadsheetInput(input: string): string {
  const s = input.trim();
  const m = /\/spreadsheets\/d\/([A-Za-z0-9_-]+)/.exec(s);
  if (m) return m[1];
  if (/^[A-Za-z0-9_-]{10,}$/.test(s)) return s;
  throw new AppError('INVALID_SPREADSHEET_URL');
}
