import type { CellWrite, SheetSnapshot } from '@quiz/shared';

// TECH_SPEC §7.1（實作屬於 002-guided-notes-import）
export interface SheetsGateway {
  fetchSnapshot(spreadsheetId: string): Promise<SheetSnapshot>;
  writeCells(spreadsheetId: string, writes: CellWrite[]): Promise<void>;
}
