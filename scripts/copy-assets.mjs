// 跨平台複製建置所需的非 TypeScript 檔案（取代 Unix 的 cp）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const assets = [
  {
    from: path.join(repoRoot, 'server', 'src', 'db', 'schema.sql'),
    to: path.join(repoRoot, 'server', 'dist', 'db', 'schema.sql'),
  },
];

for (const { from, to } of assets) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.cpSync(from, to);
  console.log(`copied ${path.relative(repoRoot, from)} -> ${path.relative(repoRoot, to)}`);
}
