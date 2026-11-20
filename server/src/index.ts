import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { ConfigError, createSheetsGateway, loadConfig } from './config.js';
import { openDb } from './db/db.js';
import { createRepo } from './db/repo.js';
import { systemClock } from './ports/clock.js';
import { cryptoIdGen } from './ports/ids.js';
import { timerScheduler } from './ports/scheduler.js';
import { recoverSession } from './boot/recover.js';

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

// 依 SHEETS_MODE 組裝 gateway；fake 模式另掛載 /api/dev（TECH_SPEC §7.4、§8.4）
const { sheets, devSheets } = createSheetsGateway(config);

const repo = createRepo(openDb(config.dbPath));
const { httpServer, service } = createApp({
  repo,
  clock: systemClock,
  scheduler: timerScheduler(systemClock),
  ids: cryptoIdGen,
  sheets,
  ...(devSheets ? { devSheets } : {}),
  teacherPassword: config.teacherPassword,
  clientDir,
});

recoverSession(service);
httpServer.listen(config.port, () => {
  console.log(`課堂搶答 server 已啟動：http://localhost:${config.port}（SHEETS_MODE=${config.sheetsMode}）`);
});
