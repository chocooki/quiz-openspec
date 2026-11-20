import { AppError, type GridRange, type SheetData, type SheetSnapshot } from '@quiz/shared';
import type { sheets_v4 } from 'googleapis';
import type { SheetsGateway } from '../ports/sheetsGateway.js';
import { quoteSheet, rangeA1 } from './a1.js';
import type { CellWrite } from '@quiz/shared';

// TECH_SPEC §7.4（design D3）：以注入的 sheets_v4.Sheets client 讀取試算表。

/** 'A'→0、'H'→7 */
function lettersToCol(letters: string): number {
  let col = 0;
  for (const ch of letters) col = col * 26 + (ch.charCodeAt(0) - 64);
  return col - 1;
}

/** "'學習單'!B2:H16" → { r0: 1, c0: 1 }；無法解析時視為 A1 */
export function rangeOrigin(range: string | null | undefined): { r0: number; c0: number } {
  const ref = (range ?? '').slice((range ?? '').lastIndexOf('!') + 1);
  const m = /^\$?([A-Z]+)\$?(\d*)/.exec(ref);
  if (!m) return { r0: 0, c0: 0 };
  return { r0: m[2] ? Number(m[2]) - 1 : 0, c0: lettersToCol(m[1]) };
}

function normalizeValues(range: sheets_v4.Schema$ValueRange | undefined): string[][] {
  const rows = range?.values ?? [];
  const { r0, c0 } = rangeOrigin(range?.range);
  const out: string[][] = [];
  for (let i = 0; i < r0; i++) out.push([]);
  for (const row of rows) {
    const line = (row ?? []).map((v: unknown) => (v === null || v === undefined ? '' : String(v)));
    out.push(line.length === 0 ? [] : [...Array<string>(c0).fill(''), ...line]);
  }
  return out;
}

function normalizeMerge(m: sheets_v4.Schema$GridRange, sheetId: number): GridRange {
  return {
    sheetId: m.sheetId ?? sheetId,
    startRowIndex: m.startRowIndex ?? 0,
    endRowIndex: m.endRowIndex ?? 0,
    startColumnIndex: m.startColumnIndex ?? 0,
    endColumnIndex: m.endColumnIndex ?? 0,
  };
}

function statusOf(err: unknown): number | null {
  const e = err as { response?: { status?: unknown }; status?: unknown; code?: unknown } | null;
  const raw = e?.response?.status ?? e?.status ?? e?.code;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

/** 403 → SHEETS_PERMISSION_DENIED、404 → SHEETS_NOT_FOUND、其他 → SHEETS_ERROR */
export function mapGoogleError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  const status = statusOf(err);
  if (status === 403) return new AppError('SHEETS_PERMISSION_DENIED');
  if (status === 404) return new AppError('SHEETS_NOT_FOUND');
  return new AppError('SHEETS_ERROR');
}

export function createGoogleGateway(client: sheets_v4.Sheets): SheetsGateway {
  return {
    async fetchSnapshot(spreadsheetId) {
      try {
        const meta = await client.spreadsheets.get({
          spreadsheetId,
          fields: 'sheets(properties(sheetId,title),merges)',
        });
        const sheetsMeta = meta.data.sheets ?? [];
        const titles = sheetsMeta.map((s) => s.properties?.title ?? '');
        const values = await client.spreadsheets.values.batchGet({
          spreadsheetId,
          ranges: titles.map((t) => quoteSheet(t)),
          valueRenderOption: 'FORMATTED_VALUE',
        });
        const valueRanges = values.data.valueRanges ?? [];
        const sheets: SheetData[] = sheetsMeta.map((s, i) => {
          const sheetId = s.properties?.sheetId ?? 0;
          return {
            sheetId,
            title: titles[i],
            values: normalizeValues(valueRanges[i]),
            merges: (s.merges ?? []).map((m) => normalizeMerge(m, sheetId)),
          };
        });
        const snapshot: SheetSnapshot = { spreadsheetId, sheets };
        return snapshot;
      } catch (err) {
        throw mapGoogleError(err);
      }
    },
    async writeCells(spreadsheetId: string, writes: CellWrite[]) {
      try {
        await client.spreadsheets.values.batchUpdate({
          spreadsheetId,
          requestBody: {
            valueInputOption: 'RAW',
            data: writes.map((write) => ({
              range: rangeA1(write.sheetTitle, write.a1),
              values: [[write.value]],
            })),
          },
        });
      } catch (err) {
        throw mapGoogleError(err);
      }
    },
  };
}
