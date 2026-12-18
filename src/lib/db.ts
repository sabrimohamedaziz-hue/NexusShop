import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

type DbParam = string | number | bigint | null | Uint8Array;

const globalForDb = globalThis as unknown as {
  nexusDb?: DatabaseSync;
  nexusDbInitialized?: boolean;
};

export const databasePath = path.resolve(
  /*turbopackIgnore: true*/ process.cwd(),
  process.env.DATABASE_PATH || "data/nexus.db",
);

function readSql(relativePath: string) {
  return fs.readFileSync(path.join(/*turbopackIgnore: true*/ process.cwd(), relativePath), "utf8");
}

function initialize(db: DatabaseSync) {
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA busy_timeout = 5000;");
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const migrationsDir = path.join(process.cwd(), "db", "migrations");
  const files = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith(".sql"))
    .sort();

  for (const file of files) {
    const applied = db
      .prepare("SELECT filename FROM schema_migrations WHERE filename = ?")
      .get(file);
    if (applied) continue;

    const sql = readSql(path.join("db", "migrations", file));
    db.exec("BEGIN;");
    try {
      db.exec(sql);
      db.prepare("INSERT INTO schema_migrations (filename) VALUES (?)").run(file);
      db.exec("COMMIT;");
    } catch (error) {
      db.exec("ROLLBACK;");
      throw error;
    }
  }

  const settingsCount = db
    .prepare("SELECT COUNT(*) AS count FROM store_settings")
    .get() as { count: number };

  if (Number(settingsCount.count) === 0) {
    db.exec("BEGIN;");
    try {
      db.exec(readSql(path.join("db", "seed.sql")));
      db.exec("COMMIT;");
    } catch (error) {
      db.exec("ROLLBACK;");
      throw error;
    }
  }
}

export function getDb(): DatabaseSync {
  if (!globalForDb.nexusDb) {
    fs.mkdirSync(path.dirname(databasePath), { recursive: true });
    globalForDb.nexusDb = new DatabaseSync(databasePath);
  }
  if (!globalForDb.nexusDbInitialized) {
    initialize(globalForDb.nexusDb);
    globalForDb.nexusDbInitialized = true;
  }
  return globalForDb.nexusDb;
}

export function queryAll<T>(sql: string, params: DbParam[] = []): T[] {
  const statement = getDb().prepare(sql);
  return statement.all(...params) as T[];
}

export function queryOne<T>(sql: string, params: DbParam[] = []): T | undefined {
  const statement = getDb().prepare(sql);
  return statement.get(...params) as T | undefined;
}

export function execute(sql: string, params: DbParam[] = []) {
  const result = getDb().prepare(sql).run(...params);
  return {
    changes: Number(result.changes),
    lastInsertRowid: Number(result.lastInsertRowid),
  };
}

export function transaction<T>(fn: () => T): T {
  const db = getDb();
  db.exec("BEGIN IMMEDIATE;");
  try {
    const value = fn();
    db.exec("COMMIT;");
    return value;
  } catch (error) {
    db.exec("ROLLBACK;");
    throw error;
  }
}
