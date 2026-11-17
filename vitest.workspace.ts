import { fileURLToPath } from 'node:url';
import { defineWorkspace } from 'vitest/config';
import type { Plugin } from 'vite';

// Vite 5／vite-node 的內建模組清單沒有 node:sqlite（只有 node: 前綴形式），會被當成一般套件解析而失敗；
// 只在測試設定中把它導向 shim，由 Node 原生 require 載入（design Risks 第 1 點；不改產品程式）。
const NODE_SQLITE_SHIM = fileURLToPath(new URL('./server/test/helpers/nodeSqliteShim.ts', import.meta.url));
const nodeSqliteExternal: Plugin = {
  name: 'node-sqlite-shim',
  enforce: 'pre',
  resolveId(id) {
    if (id === 'node:sqlite' || id === 'sqlite') return NODE_SQLITE_SHIM;
    return null;
  },
};

// shared、server 使用 node 環境；client 使用 jsdom（TEST_SPEC §1、§5.8）
export default defineWorkspace([
  {
    test: {
      name: 'shared',
      root: './shared',
      environment: 'node',
      include: ['test/**/*.test.ts'],
      passWithNoTests: true,
    },
  },
  {
    plugins: [nodeSqliteExternal],
    test: {
      name: 'server',
      root: './server',
      environment: 'node',
      include: ['test/**/*.test.ts'],
      passWithNoTests: true,
    },
  },
  {
    extends: './client/vite.config.ts',
    test: {
      name: 'client',
      root: './client',
      environment: 'jsdom',
      include: ['test/**/*.test.{ts,tsx}'],
      setupFiles: ['./test/setup.ts'],
      passWithNoTests: true,
    },
  },
]);
