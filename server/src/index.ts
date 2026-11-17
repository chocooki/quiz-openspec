import { fileURLToPath } from 'node:url';
import { AppError } from '@quiz/shared';
import { createApp } from './app.js';
import { ConfigError, loadConfig } from './config.js';
import { openDb } from './db/db.js';
import { createRepo } from './db/repo.js';
import { systemClock } from './ports/clock.js';
import { cryptoIdGen } from './ports/ids.js';
import { timerScheduler } from './ports/scheduler.js';
import type { SheetsGateway } from './ports/sheetsGateway.js';

// src/index.ts 與 dist/index.js 都在 server/ 下一層，因此 ../../ 即為 repo 根目錄
const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const clientDir = fileURLToPath(new URL('../../client/dist', import.meta.url));

// 讀取 repo 根目錄的 .env（不存在時略過；已存在的環境變數不會被覆蓋）
try {
  process.loadEnvFile(fileURLToPath(new URL('../../.env', import.meta.url)));
} catch {
  /* 沒有 .env：使用環境變數 */
}

let config;
try {
  config = loadConfig(process.env, repoRoot);
} catch (err) {
  if (err instanceof ConfigError) {
    console.error(`[設定錯誤] ${err.message}`);
    process.exit(1);
  }
  throw err;
}

// 001 尚未實作 SheetsGateway（屬於 002）：注入 stub，任何呼叫都回 SHEETS_ERROR（design Open Question 4）
const stubSheets: SheetsGateway = {
  fetchSnapshot: () => Promise.reject(new AppError('SHEETS_ERROR')),
  writeCells: () => Promise.reject(new AppError('SHEETS_ERROR')),
};

const repo = createRepo(openDb(config.dbPath));
const { httpServer } = createApp({
  repo,
  clock: systemClock,
  scheduler: timerScheduler(systemClock),
  ids: cryptoIdGen,
  sheets: stubSheets,
  teacherPassword: config.teacherPassword,
  clientDir,
});

httpServer.listen(config.port, () => {
  console.log(`課堂搶答 server 已啟動：http://localhost:${config.port}（SHEETS_MODE=${config.sheetsMode}）`);
});
