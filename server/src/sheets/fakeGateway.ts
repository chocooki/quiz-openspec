import fs from 'node:fs';
import path from 'node:path';
import { AppError, type SheetSnapshot } from '@quiz/shared';
import type { SheetsGateway } from '../ports/sheetsGateway.js';

// TECH_SPEC §7.4（design D3）：SHEETS_MODE=fake 時以 `${dir}/${id}.snapshot.json` 作為試算表內容；
// 第一次讀取後以記憶體中的副本為準。writeCells 屬於 004，本次為佔位。

/** 開發用介面（TECH_SPEC §8.4 devRoutes 使用） */
export interface FakeSheetsDev {
  getSnapshot(spreadsheetId: string): Promise<SheetSnapshot>;
  reset(spreadsheetId: string): Promise<void>;
}

export type FakeSheetsGateway = SheetsGateway & FakeSheetsDev;

const ID_PATTERN = /^[A-Za-z0-9_-]+$/;

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

export function createFakeGateway(dir: string): FakeSheetsGateway {
  const memory = new Map<string, SheetSnapshot>();

  function loadFromFile(id: string): SheetSnapshot {
    if (!ID_PATTERN.test(id)) throw new AppError('SHEETS_NOT_FOUND');
    const file = path.join(dir, `${id}.snapshot.json`);
    let text: string;
    try {
      text = fs.readFileSync(file, 'utf8');
    } catch {
      throw new AppError('SHEETS_NOT_FOUND');
    }
    try {
      return JSON.parse(text) as SheetSnapshot;
    } catch {
      throw new AppError('SHEETS_ERROR');
    }
  }

  function current(id: string): SheetSnapshot {
    if (!ID_PATTERN.test(id)) throw new AppError('SHEETS_NOT_FOUND');
    let snap = memory.get(id);
    if (!snap) {
      snap = loadFromFile(id);
      memory.set(id, snap);
    }
    return clone(snap);
  }

  return {
    async fetchSnapshot(spreadsheetId) {
      return current(spreadsheetId);
    },
    async writeCells() {
      throw new AppError('SHEETS_ERROR');
    },
    async getSnapshot(spreadsheetId) {
      return current(spreadsheetId);
    },
    async reset(spreadsheetId) {
      const snap = loadFromFile(spreadsheetId);
      memory.set(spreadsheetId, snap);
    },
  };
}
