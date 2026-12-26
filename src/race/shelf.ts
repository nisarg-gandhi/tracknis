// Keeps times in a small database, for the public site. The same functions as keep.ts, which keeps them in memory.
import { RULES } from './car';
import { keep } from './keep';
import type { Store } from './server';

/** The part of Cloudflare's database that is used here. */
export interface Sql { exec(query: string, ...values: (string | number)[]): { toArray(): Record<string, unknown>[] } }

export function shelf(sql: Sql): Store {
  const laps = `laps_${RULES}`; // other rules, another table: old times no longer compare
  sql.exec(`CREATE TABLE IF NOT EXISTS ${laps} (driver TEXT PRIMARY KEY, code TEXT NOT NULL, ms INTEGER NOT NULL)`);
  sql.exec(`CREATE INDEX IF NOT EXISTS ${laps}_ms ON ${laps} (ms)`);
  return {
    allow: keep().allow, // who sent how many is only held in memory
    async best(driver) { return (sql.exec(`SELECT ms FROM ${laps} WHERE driver = ?`, driver).toArray()[0]?.ms as number | undefined) ?? null; },
    async put(driver, code, ms) { sql.exec(`INSERT INTO ${laps} (driver, code, ms) VALUES (?, ?, ?) ON CONFLICT (driver) DO UPDATE SET code = excluded.code, ms = excluded.ms`, driver, code, ms); },
    async top(n) { return sql.exec(`SELECT code, ms FROM ${laps} ORDER BY ms LIMIT ?`, n).toArray().map(({ code, ms }) => ({ code: code as string, ms: ms as number })); },
    async quicker(ms) { return sql.exec(`SELECT COUNT(*) AS n FROM ${laps} WHERE ms < ?`, ms).toArray()[0]!.n as number; },
  };
}
