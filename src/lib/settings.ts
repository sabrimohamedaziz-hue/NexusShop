import { execute, queryAll, queryOne } from "@/lib/db";

export function getSettings(): Record<string, string> {
  const rows = queryAll<{ key: string; value: string }>(
    "SELECT key, value FROM store_settings",
  );
  return Object.fromEntries(rows.map((row) => [row.key, row.value]));
}

export function getSetting(key: string, fallback = ""): string {
  const row = queryOne<{ value: string }>(
    "SELECT value FROM store_settings WHERE key = ?",
    [key],
  );
  return row?.value ?? fallback;
}

export function updateSettings(
  values: Record<string, string>,
  updatedBy: number | null,
) {
  for (const [key, value] of Object.entries(values)) {
    execute(
      `INSERT INTO store_settings (key, value, updated_by, updated_at)
       VALUES (?, ?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET
         value = excluded.value,
         updated_by = excluded.updated_by,
         updated_at = datetime('now')`,
      [key, value, updatedBy],
    );
  }
}

export function settingIsTrue(key: string): boolean {
  return getSetting(key) === "true";
}
