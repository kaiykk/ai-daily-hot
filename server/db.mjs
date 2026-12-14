import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { getDataDir } from './env.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.resolve(__dirname, '../drizzle');

class StatementWrapper {
  constructor(sqlite, sql, params = []) {
    this.sqlite = sqlite;
    this.sql = sql;
    this.params = params;
  }

  bind(...args) {
    return new StatementWrapper(this.sqlite, this.sql, args);
  }

  _exec(mode) {
    const stmt = this.sqlite.prepare(this.sql);
    if (mode === 'first') {
      const row = stmt.get(...this.params);
      return row === undefined ? null : row;
    }
    if (mode === 'all') {
      const results = stmt.all(...this.params);
      return { results };
    }
    const info = stmt.run(...this.params);
    return { meta: info };
  }

  async first() {
    return this._exec('first');
  }

  async all() {
    return this._exec('all');
  }

  async run() {
    return this._exec('run');
  }
}

export class LocalD1Adapter {
  constructor(dbPath) {
    this.dbPath = dbPath;
    this.sqlite = new DatabaseSync(dbPath);
    this.sqlite.exec('PRAGMA journal_mode = WAL;');
    this.sqlite.exec('PRAGMA busy_timeout = 5000;');
    this.sqlite.exec('PRAGMA synchronous = NORMAL;');
    this.applyMigrations();
  }

  applyMigrations() {
    this.sqlite.exec(`
      CREATE TABLE IF NOT EXISTS _migrations (
        name TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL
      );
    `);
    const appliedRows = this.sqlite.prepare('SELECT name FROM _migrations').all();
    const applied = new Set(appliedRows.map((r) => r.name));

    const files = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    for (const file of files) {
      if (applied.has(file)) continue;
      const rawSql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf-8');
      const statements = rawSql
        .split('--> statement-breakpoint')
        .map((s) => s.trim())
        .filter(Boolean);

      this.sqlite.exec('BEGIN');
      try {
        for (const sql of statements) {
          this.sqlite.exec(sql);
        }
        this.sqlite
          .prepare('INSERT INTO _migrations(name, applied_at) VALUES (?, ?)')
          .run(file, new Date().toISOString());
        this.sqlite.exec('COMMIT');
      } catch (err) {
        this.sqlite.exec('ROLLBACK');
        throw err;
      }
    }
  }

  prepare(sql) {
    return new StatementWrapper(this.sqlite, sql);
  }

  async batch(statements) {
    const out = [];
    this.sqlite.exec('BEGIN IMMEDIATE');
    try {
      for (const st of statements) {
        const trimmed = st.sql.trim().toUpperCase();
        if (trimmed.startsWith('SELECT') || trimmed.startsWith('WITH')) {
          out.push(st._exec('all'));
        } else {
          out.push(st._exec('run'));
        }
      }
      this.sqlite.exec('COMMIT');
      return out;
    } catch (err) {
      this.sqlite.exec('ROLLBACK');
      throw err;
    }
  }

  close() {
    this.sqlite.close();
  }
}

let singletonDb = null;

export function getDb(customPath) {
  if (customPath) return new LocalD1Adapter(customPath);
  if (!singletonDb) {
    const dbFile = path.join(getDataDir(), 'lens.db');
    singletonDb = new LocalD1Adapter(dbFile);
  }
  return singletonDb;
}
