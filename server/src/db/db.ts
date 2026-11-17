import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

export type Db = DatabaseSync;

// src 與 dist 皆以相對位置找到 schema.sql（dist 由 scripts/copy-assets.mjs 複製）
const SCHEMA_PATH = fileURLToPath(new URL('./schema.sql', import.meta.url));

/** 開啟後執行 schema.sql；path 可為 ':memory:' */
export function openDb(dbPath: string): Db {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec(fs.readFileSync(SCHEMA_PATH, 'utf8'));
  return db;
}

/** BEGIN IMMEDIATE → fn() → COMMIT；例外時 ROLLBACK 後原樣丟出 */
export function withTransaction<T>(db: Db, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
