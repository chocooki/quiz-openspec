// 由 fixtures/sheets/template-{a,b}.xlsx 產生 fixture-template-{a,b}.snapshot.json（design D8）。
// 模擬 Google Sheets API 的 FORMATTED_VALUE：合併範圍中非左上角的儲存格為 ''、數值轉字串、
// 以 A1 為原點、去除每列尾端空格與整體尾端空列；merges 轉為 0-based、end 不含的 GridRange。
// 用法：npm run fixtures（可重複執行，輸出固定）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ExcelJS from 'exceljs';

const root = fileURLToPath(new URL('..', import.meta.url));
const dir = path.join(root, 'fixtures', 'sheets');
const NAMES = ['template-a', 'template-b'];

/** 'B5' → { row: 4, col: 1 }（0-based） */
function parseA1(a1) {
  const m = /^([A-Z]+)(\d+)$/.exec(a1);
  if (!m) throw new Error(`無法解析儲存格位址：${a1}`);
  let col = 0;
  for (const ch of m[1]) col = col * 26 + (ch.charCodeAt(0) - 64);
  return { row: Number(m[2]) - 1, col: col - 1 };
}

/** 'B5:B6' → GridRange */
function toGridRange(sheetId, range) {
  const [a, b = a] = range.split(':');
  const s = parseA1(a);
  const e = parseA1(b);
  return {
    sheetId,
    startRowIndex: s.row,
    endRowIndex: e.row + 1,
    startColumnIndex: s.col,
    endColumnIndex: e.col + 1,
  };
}

/** exceljs 儲存格值 → Google FORMATTED_VALUE 風格的字串 */
function cellText(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') {
    if (Array.isArray(value.richText)) return value.richText.map((t) => t.text).join('');
    if ('result' in value) return cellText(value.result);
    if ('text' in value) return cellText(value.text);
  }
  return '';
}

async function convert(name) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(path.join(dir, `${name}.xlsx`));

  const sheets = workbook.worksheets.map((ws, index) => {
    const sheetId = index;
    const merges = (ws.model.merges ?? [])
      .map((r) => toGridRange(sheetId, r))
      .sort((x, y) => x.startRowIndex - y.startRowIndex || x.startColumnIndex - y.startColumnIndex);

    const isCovered = (row, col) =>
      merges.some(
        (m) =>
          row >= m.startRowIndex &&
          row < m.endRowIndex &&
          col >= m.startColumnIndex &&
          col < m.endColumnIndex &&
          !(row === m.startRowIndex && col === m.startColumnIndex),
      );

    const values = [];
    for (let r = 1; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const out = [];
      for (let c = 1; c <= row.cellCount; c++) {
        out.push(isCovered(r - 1, c - 1) ? '' : cellText(row.getCell(c).value));
      }
      while (out.length > 0 && out[out.length - 1] === '') out.pop();
      values.push(out);
    }
    while (values.length > 0 && values[values.length - 1].length === 0) values.pop();

    return { sheetId, title: ws.name, values, merges };
  });

  const snapshot = { spreadsheetId: `fixture-${name}`, sheets };
  const outFile = path.join(dir, `fixture-${name}.snapshot.json`);
  fs.writeFileSync(outFile, JSON.stringify(snapshot, null, 2) + '\n', 'utf8');
  console.log(`已產生 ${path.relative(root, outFile)}`);
}

for (const name of NAMES) {
  await convert(name);
}
