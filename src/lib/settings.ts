import { execute, queryAll, queryOne } from "@/lib/db";

export async function getSettings(): Promise<Record<string, string>> {
  const rows = await queryAll<{ key: string; value: string }>(
    "SELECT key, value FROM store_settings",
  );
  return Object.fromEntries(rows.map((row) => [row.key, row.value]));
}

export async function getSetting(key: string, fallback = ""): Promise<string> {
  const row = await queryOne<{ value: string }>(
    "SELECT value FROM store_settings WHERE key = ?",
    [key],
  );
  return row?.value ?? fallback;
}

export async function updateSettings(
  values: Record<string, string>,
  updatedBy: number | null,
): Promise<void> {
  for (const [key, value] of Object.entries(values)) {
    await execute(
      `INSERT INTO store_settings (key, value, updated_by, updated_at)
       VALUES (?, ?, ?, NOW())
       ON CONFLICT (key) DO UPDATE SET
         value = excluded.value,
         updated_by = excluded.updated_by,
         updated_at = NOW()`,
      [key, value, updatedBy],
    );
  }
}

export async function settingIsTrue(key: string): Promise<boolean> {
  return (await getSetting(key)) === "true";
}
