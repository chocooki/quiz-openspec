import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ParseResult, SheetData, SheetSnapshot } from '@quiz/shared';

// TEST_SPEC §3：只讀取 fixtures/sheets 並產生變形版本（不寫檔，皆回新物件）。
// snapshot 檔名為 fixture-template-*.snapshot.json（design Open Question 1）。

const FIXTURE_DIR = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '../../../fixtures/sheets');

type FixtureName = 'template-a' | 'template-b';

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

function readJson<T>(file: string): T {
  return JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, file), 'utf8')) as T;
}

export function loadSnapshot(name: FixtureName): SheetSnapshot {
  return readJson<SheetSnapshot>(`fixture-${name}.snapshot.json`);
}

export function loadExpected(name: FixtureName): ParseResult {
  return readJson<ParseResult>(`${name}.expected.json`);
}

/** values 與 merges 一起位移（rows、cols ≥ 0） */
export function shiftGrid(s: SheetSnapshot, rows: number, cols: number): SheetSnapshot {
  const out = clone(s);
  for (const sheet of out.sheets) {
    const shifted: string[][] = [];
    for (let i = 0; i < rows; i++) shifted.push([]);
    for (const line of sheet.values) {
      shifted.push(line.length === 0 ? [] : [...Array<string>(cols).fill(''), ...line]);
    }
    sheet.values = shifted;
    sheet.merges = sheet.merges.map((m) => ({
      ...m,
      startRowIndex: m.startRowIndex + rows,
      endRowIndex: m.endRowIndex + rows,
      startColumnIndex: m.startColumnIndex + cols,
      endColumnIndex: m.endColumnIndex + cols,
    }));
  }
  return out;
}

export function removeMerges(s: SheetSnapshot): SheetSnapshot {
  const out = clone(s);
  for (const sheet of out.sheets) sheet.merges = [];
  return out;
}

function parseA1(a1: string): { row: number; col: number } {
  const m = /^([A-Z]+)(\d+)$/.exec(a1);
  if (!m) throw new Error(`bad A1: ${a1}`);
  let col = 0;
  for (const ch of m[1]) col = col * 26 + (ch.charCodeAt(0) - 64);
  return { row: Number(m[2]) - 1, col: col - 1 };
}

export function setCell(s: SheetSnapshot, a1: string, value: string, sheetIndex = 0): SheetSnapshot {
  const out = clone(s);
  const sheet = out.sheets[sheetIndex];
  const { row, col } = parseA1(a1);
  while (sheet.values.length <= row) sheet.values.push([]);
  const line = sheet.values[row];
  while (line.length <= col) line.push('');
  line[col] = value;
  return out;
}

export function prependSheet(s: SheetSnapshot, sheet: SheetData): SheetSnapshot {
  const out = clone(s);
  out.sheets = [clone(sheet), ...out.sheets];
  return out;
}
