import fs from 'node:fs';
import path from 'node:path';
import { google } from 'googleapis';
import type { SheetsGateway } from './ports/sheetsGateway.js';
import { createFakeGateway, type FakeSheetsDev } from './sheets/fakeGateway.js';
import { createGoogleGateway } from './sheets/googleGateway.js';

// TECH_SPEC §3.4：啟動時驗證環境變數；002 起另提供 createSheetsGateway（design D4）

const SHEETS_SCOPE = 'https://www.googleapis.com/auth/spreadsheets';

/**
 * 依 SHEETS_MODE 組裝 SheetsGateway（TECH_SPEC §14.1、§7.4；由 index.ts 呼叫）。
 * fake → 讀 fakeSheetsDir 的 fixture，並作為 devRoutes 的 devSheets；google → 服務帳號 client，devSheets = null。
 */
export function createSheetsGateway(config: Config): { sheets: SheetsGateway; devSheets: FakeSheetsDev | null } {
  if (config.sheetsMode === 'fake') {
    const fake = createFakeGateway(config.fakeSheetsDir);
    return { sheets: fake, devSheets: fake };
  }
  /* v8 ignore start -- 建立 Google client 需要真實金鑰檔（TEST_SPEC §2.3 允許排除，見 docs/test-report.md） */
  const auth = new google.auth.GoogleAuth({
    keyFile: config.googleCredentials ?? undefined,
    scopes: [SHEETS_SCOPE],
  });
  const client = google.sheets({ version: 'v4', auth });
  return { sheets: createGoogleGateway(client), devSheets: null };
  /* v8 ignore stop */
}

export type SheetsMode = 'google' | 'fake';

export interface Config {
  port: number;
  teacherPassword: string;
  dbPath: string;                         // ':memory:' 或絕對路徑
  sheetsMode: SheetsMode;
  googleCredentials: string | null;       // 絕對路徑
  fakeSheetsDir: string;                  // 絕對路徑
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

/**
 * 讀取並驗證設定；相對路徑一律以 baseDir（repo 根目錄）為基準，
 * 讓 `npm run dev`（cwd = server/）與 `npm start`（cwd = repo 根目錄）行為一致。
 * 驗證失敗丟出 ConfigError（index.ts 印出訊息後以 exit code 1 結束）。
 */
export function loadConfig(env: NodeJS.ProcessEnv, baseDir: string): Config {
  const resolvePath = (p: string): string => (path.isAbsolute(p) ? p : path.resolve(baseDir, p));

  const portRaw = env.PORT?.trim() || '3000';
  const port = Number(portRaw);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new ConfigError(`PORT 必須是 1–65535 的整數（目前為「${portRaw}」）`);
  }

  const teacherPassword = env.TEACHER_PASSWORD ?? '';
  if (teacherPassword.trim() === '') {
    throw new ConfigError('TEACHER_PASSWORD 未設定：請在 .env 設定老師的管理密碼（可參考 .env.example）');
  }

  const dbRaw = env.DB_PATH?.trim() || './data/quiz.db';
  const dbPath = dbRaw === ':memory:' ? dbRaw : resolvePath(dbRaw);

  const modeRaw = (env.SHEETS_MODE?.trim() || 'fake').toLowerCase();
  if (modeRaw !== 'google' && modeRaw !== 'fake') {
    throw new ConfigError(`SHEETS_MODE 只能是 google 或 fake（目前為「${env.SHEETS_MODE}」）`);
  }
  const sheetsMode: SheetsMode = modeRaw;

  const credRaw = env.GOOGLE_APPLICATION_CREDENTIALS?.trim() || '';
  const googleCredentials = credRaw ? resolvePath(credRaw) : null;
  if (sheetsMode === 'google' && (!googleCredentials || !fs.existsSync(googleCredentials))) {
    throw new ConfigError(
      `SHEETS_MODE=google 但找不到服務帳號金鑰檔：${googleCredentials ?? '（GOOGLE_APPLICATION_CREDENTIALS 未設定）'}`,
    );
  }

  const fakeSheetsDir = resolvePath(env.FAKE_SHEETS_DIR?.trim() || './fixtures/sheets');

  return { port, teacherPassword, dbPath, sheetsMode, googleCredentials, fakeSheetsDir };
}
