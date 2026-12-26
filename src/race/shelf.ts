// Keeps times in a small database, for the public site. The same functions as keep.ts, which keeps them in memory.
import { RULES } from './car';
import { keep } from './keep';
import type { Store } from './server';

/** The part of Cloudflare's database that is used here. */
export interface Sql { exec(query: string, ...values: (string | number | null)[]): { toArray(): Record<string, unknown>[] } }

export function shelf(sql: Sql): Store {
  const laps = `laps_${RULES}`; // other rules, another table: old times no longer compare
  sql.exec(`CREATE TABLE IF NOT EXISTS ${laps} (driver TEXT PRIMARY KEY, code TEXT NOT NULL, ms INTEGER NOT NULL, country TEXT)`);
  // the first times on the public site were kept without a country
  if (!sql.exec(`SELECT name FROM pragma_table_info('${laps}')`).toArray().some((c) => c.name === 'country')) sql.exec(`ALTER TABLE ${laps} ADD COLUMN country TEXT`);
  sql.exec(`CREATE INDEX IF NOT EXISTS ${laps}_ms ON ${laps} (ms)`);
  return {
    allow: keep().allow, // who sent how many is only held in memory
    async best(driver) { return (sql.exec(`SELECT ms FROM ${laps} WHERE driver = ?`, driver).toArray()[0]?.ms as number | undefined) ?? null; },
    async put(driver, code, ms, country) { sql.exec(`INSERT INTO ${laps} (driver, code, ms, country) VALUES (?, ?, ?, ?) ON CONFLICT (driver) DO UPDATE SET code = excluded.code, ms = excluded.ms, country = COALESCE(excluded.country, country)`, driver, code, ms, country || null); },
    async top(n) { return sql.exec(`SELECT code, ms, country FROM ${laps} ORDER BY ms LIMIT ?`, n).toArray().map(({ code, ms, country }) => ({ code: code as string, ms: ms as number, country: (country as string | null) ?? undefined })); },
    async quicker(ms) { return sql.exec(`SELECT COUNT(*) AS n FROM ${laps} WHERE ms < ?`, ms).toArray()[0]!.n as number; },
  };
}
