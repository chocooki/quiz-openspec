import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';

// 專案為 ESM（"type": "module"），不得使用 __dirname
const repoRoot = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..');

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1, // 共用同一個 server 與記憶體 DB
  reporter: [['list']],
  outputDir: path.join(repoRoot, 'test-results'),
  use: { baseURL: 'http://localhost:3100', channel: 'msedge', testIdAttribute: 'data-testid' },
  // 使用系統已簽章的 Microsoft Edge，不下載 Playwright 瀏覽器（TEST_SPEC §1）
  projects: [{ name: 'msedge', use: { ...devices['Desktop Edge'], channel: 'msedge' } }],
  webServer: {
    command: 'npm run build && npm start',
    cwd: repoRoot,
    url: 'http://localhost:3100',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: {
      SHEETS_MODE: 'fake',
      DB_PATH: ':memory:',
      TEACHER_PASSWORD: 'e2e-pass',
      PORT: '3100',
      FAKE_SHEETS_DIR: './fixtures/sheets',
    },
  },
});
