// 只在 Vitest 中使用：Vite 5／vite-node 會把 `node:sqlite` 的 `node:` 前綴去掉後當成一般套件解析而失敗，
// 這裡改由 Node 原生的 require 載入，再轉出相同的 API（產品程式仍直接 import 'node:sqlite'）。
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const sqlite = require('node:sqlite') as typeof import('node:sqlite');

export const DatabaseSync = sqlite.DatabaseSync;
export const StatementSync = sqlite.StatementSync;
