import fs from 'node:fs';
import path from 'node:path';

// TECH_SPEC §3.4：啟動時驗證環境變數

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
