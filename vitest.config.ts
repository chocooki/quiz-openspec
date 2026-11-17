import { defineConfig } from 'vitest/config';

// 根目錄設定：覆蓋率與門檻（TEST_SPEC §2.3）。各專案的環境設定見 vitest.workspace.ts。
export default defineConfig({
  test: {
    passWithNoTests: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'json-summary'],
      reportsDirectory: './coverage',
      include: ['shared/src/**', 'server/src/**', 'client/src/**'],
      // 排除清單（README 與 docs/test-report.md 同步列出）
      exclude: ['server/src/index.ts', 'client/src/main.tsx', '**/test/**', '**/*.d.ts'],
      thresholds: {
        // 全專案
        lines: 80,
        branches: 75,
        'server/src/domain/**': { lines: 95, branches: 90 },
        'server/src/sheets/parser.ts': { lines: 95, branches: 90 },
        'server/src/sheets/exporter.ts': { lines: 95, branches: 90 },
        'server/src/export/**': { lines: 95, branches: 90 },
        'server/src/services/**': { lines: 90, branches: 85 },
        'shared/src/**': { lines: 90, branches: 85 },
      },
    },
  },
});
