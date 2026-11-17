import { AppError, type CellWrite, type ErrorCode, type SheetSnapshot } from '@quiz/shared';
import type { SheetsGateway } from '../../src/ports/sheetsGateway.js';

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

/** 'G5' → { row: 4, col: 6 }（測試替身內部使用） */
function parseA1(a1: string): { row: number; col: number } {
  const m = /^([A-Z]+)(\d+)$/.exec(a1);
  if (!m) throw new Error(`bad A1: ${a1}`);
  let col = 0;
  for (const ch of m[1]) col = col * 26 + (ch.charCodeAt(0) - 64);
  return { row: Number(m[2]) - 1, col: col - 1 };
}

// TEST_SPEC §3
export class InMemorySheetsGateway implements SheetsGateway {
  writes: { spreadsheetId: string; writes: CellWrite[] }[] = [];
  private readonly snapshots: Record<string, SheetSnapshot>;
  private nextFailure: ErrorCode | null = null;

  constructor(snapshots: Record<string, SheetSnapshot>) {
    this.snapshots = clone(snapshots);
  }

  /** 下一次呼叫丟出 AppError(code) */
  failNext(code: ErrorCode): void {
    this.nextFailure = code;
  }

  current(id: string): SheetSnapshot {
    const snap = this.snapshots[id];
    if (!snap) throw new AppError('SHEETS_NOT_FOUND');
    return clone(snap);
  }

  async fetchSnapshot(spreadsheetId: string): Promise<SheetSnapshot> {
    this.throwIfFailing();
    return this.current(spreadsheetId);
  }

  async writeCells(spreadsheetId: string, writes: CellWrite[]): Promise<void> {
    this.throwIfFailing();
    const snap = this.snapshots[spreadsheetId];
    if (!snap) throw new AppError('SHEETS_NOT_FOUND');
    this.writes.push({ spreadsheetId, writes: clone(writes) });
    for (const w of writes) {
      const sheet = snap.sheets.find((s) => s.title === w.sheetTitle);
      if (!sheet) continue;
      const { row, col } = parseA1(w.a1);
      while (sheet.values.length <= row) sheet.values.push([]);
      const line = sheet.values[row];
      while (line.length <= col) line.push('');
      line[col] = w.value;
    }
  }

  private throwIfFailing(): void {
    if (this.nextFailure) {
      const code = this.nextFailure;
      this.nextFailure = null;
      throw new AppError(code);
    }
  }
}
