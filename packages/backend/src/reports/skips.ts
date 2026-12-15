// Persistent markers for due daily windows that had no valid judged material.
// These are not published reports and never fill a content quota.
import { isValidDate } from "@aihot/contracts/time";
import { sql } from "../db.ts";

const PREFIX = "reports.daily.skipped.";

export interface DailySkip {
  reason: "no_judged_material";
  skippedAt: string;
}

export async function skippedDailyIssues(): Promise<Map<string, DailySkip>> {
  const rows = await sql<{ key: string; value: DailySkip }[]>`SELECT key, value FROM settings WHERE key LIKE ${PREFIX + "%"} ORDER BY key`;
  return new Map(rows.flatMap((row) => {
    const date = row.key.slice(PREFIX.length);
    return isValidDate(date) ? [[date, row.value] as const] : [];
  }));
}

export async function skipDailyIssue(date: string): Promise<void> {
  if (!isValidDate(date)) throw new Error("invalid daily issue date");
  const value: DailySkip = { reason: "no_judged_material", skippedAt: new Date().toISOString() };
  await sql`INSERT INTO settings (key, value, updated_by) VALUES (${PREFIX + date}, ${sql.json(value as never)}, 'worker')
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = 'worker', updated_at = now()`;
}

export async function clearDailySkip(date: string): Promise<void> {
  await sql`DELETE FROM settings WHERE key = ${PREFIX + date}`;
}
