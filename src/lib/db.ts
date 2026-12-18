import { AsyncLocalStorage } from "node:async_hooks";
import { Pool, types, type PoolClient, type QueryResultRow } from "pg";

type DbParam = string | number | bigint | boolean | null | Uint8Array | Date;

// Match SQLite's JS number semantics for BIGINT/COUNT/SUM results (safe up to 2^53 - 1).
types.setTypeParser(20, (value: string) => {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : value;
});
types.setTypeParser(1700, (value: string) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : value;
});
// Serialize TIMESTAMPTZ consistently as UTC ISO-8601 strings for Server/Client props.
types.setTypeParser(1184, (value: string) => new Date(value).toISOString());
// Keep DATE values as plain YYYY-MM-DD strings.
types.setTypeParser(1082, (value: string) => value);

const globalForDb = globalThis as unknown as {
  nexusPgPool?: Pool;
  nexusPgTx?: AsyncLocalStorage<PoolClient>;
};

const txStorage = globalForDb.nexusPgTx ?? new AsyncLocalStorage<PoolClient>();
globalForDb.nexusPgTx = txStorage;

function getConnectionString(): string {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || "";
  if (!url) {
    throw new Error(
      "DATABASE_URL is not configured. Set it to your Supabase Postgres connection string (Transaction pooler port 6543 on Vercel).",
    );
  }
  return url;
}

function getPool(): Pool {
  if (!globalForDb.nexusPgPool) {
    const rawConnectionString = getConnectionString();
    const isLocal =
      /localhost|127\.0\.0\.1|\[::1\]/i.test(rawConnectionString) ||
      /[?&]sslmode=disable\b/i.test(rawConnectionString);
    const wantsStrictVerify = /[?&]sslmode=(verify-ca|verify-full)\b/i.test(
      rawConnectionString,
    );

    let connectionString = rawConnectionString;
    if (!isLocal && !wantsStrictVerify) {
      try {
        const parsed = new URL(rawConnectionString);
        if (parsed.searchParams.has("sslmode")) {
          parsed.searchParams.delete("sslmode");
          connectionString = parsed.toString();
        }
      } catch {
        // Leave connectionString as-is if URL parsing fails.
      }
    }

    globalForDb.nexusPgPool = new Pool({
      connectionString,
      max: process.env.VERCEL ? 3 : 10,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 15_000,
      ssl: isLocal ? false : wantsStrictVerify ? undefined : { rejectUnauthorized: false },
    });
  }
  return globalForDb.nexusPgPool;
}

export function getDbLabel(): string {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) return "PostgreSQL (unconfigured)";
  try {
    const parsed = new URL(url);
    return `PostgreSQL (${parsed.host}${parsed.pathname})`;
  } catch {
    return "PostgreSQL";
  }
}

export function getDb(): Pool {
  return getPool();
}

export async function closeDb(): Promise<void> {
  if (globalForDb.nexusPgPool) {
    const pool = globalForDb.nexusPgPool;
    globalForDb.nexusPgPool = undefined;
    await pool.end();
  }
}

/**
 * Convert positional `?` placeholders outside SQL string literals and quoted
 * identifiers to Postgres `$1, $2, ...` syntax. Queries are executed unnamed
 * so Supavisor transaction pooling (port 6543) never hits prepared-statement errors.
 */
function normalizePlaceholders(sql: string): string {
  let index = 0;
  let out = "";
  let inSingle = false;
  let inDouble = false;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'" && !inDouble) {
      out += ch;
      if (inSingle && sql[i + 1] === "'") {
        out += "'";
        i++;
      } else {
        inSingle = !inSingle;
      }
      continue;
    }
    if (ch === '"' && !inSingle) {
      out += ch;
      if (inDouble && sql[i + 1] === '"') {
        out += '"';
        i++;
      } else {
        inDouble = !inDouble;
      }
      continue;
    }
    if (ch === "?" && !inSingle && !inDouble) {
      index += 1;
      out += `$${index}`;
      continue;
    }
    out += ch;
  }
  return out;
}

function activeExecutor(): Pool | PoolClient {
  return txStorage.getStore() ?? getPool();
}

export async function queryAll<T = QueryResultRow>(
  sql: string,
  params: DbParam[] = [],
): Promise<T[]> {
  const result = await activeExecutor().query(normalizePlaceholders(sql), params);
  return result.rows as T[];
}

export async function queryOne<T = QueryResultRow>(
  sql: string,
  params: DbParam[] = [],
): Promise<T | undefined> {
  const result = await activeExecutor().query(normalizePlaceholders(sql), params);
  return result.rows[0] as T | undefined;
}

export async function execute(
  sql: string,
  params: DbParam[] = [],
): Promise<{ changes: number; lastInsertRowid: number }> {
  const result = await activeExecutor().query(normalizePlaceholders(sql), params);
  const firstRow = result.rows[0] as { id?: number | string } | undefined;
  return {
    changes: result.rowCount ?? 0,
    lastInsertRowid: firstRow?.id !== undefined ? Number(firstRow.id) : 0,
  };
}

export async function execSql(sql: string): Promise<void> {
  await activeExecutor().query(sql);
}

export async function transaction<T>(fn: () => Promise<T>): Promise<T> {
  if (txStorage.getStore()) {
    return fn();
  }
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const value = await txStorage.run(client, fn);
    await client.query("COMMIT");
    return value;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Preserve the original failure.
    }
    throw error;
  } finally {
    client.release();
  }
}
