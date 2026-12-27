// Keeps times in a small database, for the public site. The same functions as keep.ts, which keeps them in memory.
import { RULES } from './car';
import type { Row } from './board';
import { keep } from './keep';
import type { Store } from './server';

/** The part of Cloudflare's database that is used here. */
export interface Sql { exec(query: string, ...values: (string | number | null)[]): { toArray(): Record<string, unknown>[] } }

const row = ({ code, ms, country }: Record<string, unknown>): Row => ({ code: code as string, ms: ms as number, country: (country as string | null) ?? undefined });

/** One row for each driver: `ms` is their best of all, `today` their best of the day `day`. And one row for each sector of a day: the quickest anyone was in it. */
export function shelf(sql: Sql): Store {
  const laps = `laps_${RULES}`, parts = `sectors_${RULES}`; // other rules, another table: old times no longer compare
  sql.exec(`CREATE TABLE IF NOT EXISTS ${laps} (driver TEXT PRIMARY KEY, code TEXT NOT NULL, ms INTEGER NOT NULL)`);
  // the first times on the public site were kept without these
  const there = sql.exec(`SELECT name FROM pragma_table_info('${laps}')`).toArray().map((c) => c.name);
  for (const [name, kind] of [['country', 'TEXT'], ['day', 'INTEGER'], ['today', 'INTEGER']] as const) if (!there.includes(name)) sql.exec(`ALTER TABLE ${laps} ADD COLUMN ${name} ${kind}`);
  sql.exec(`CREATE INDEX IF NOT EXISTS ${laps}_ms ON ${laps} (ms)`); sql.exec(`CREATE INDEX IF NOT EXISTS ${laps}_today ON ${laps} (day, today)`);
  sql.exec(`CREATE TABLE IF NOT EXISTS ${parts} (day INTEGER NOT NULL, sector INTEGER NOT NULL, driver TEXT NOT NULL, code TEXT NOT NULL, ms INTEGER NOT NULL, country TEXT, PRIMARY KEY (day, sector))`);
  return {
    allow: keep().allow, // who sent how many is only held in memory
    async best(driver, day) { const t = sql.exec(`SELECT ms, day, today FROM ${laps} WHERE driver = ?`, driver).toArray()[0]; return { ever: (t?.ms as number | undefined) ?? null, today: t?.day === day ? (t.today as number) : null }; },
    async put(driver, code, country, ever, day, today) { sql.exec(`INSERT INTO ${laps} (driver, code, ms, country, day, today) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (driver) DO UPDATE SET code = excluded.code, ms = excluded.ms, country = COALESCE(excluded.country, country), day = excluded.day, today = excluded.today`, driver, code, ever, country || null, day, today); },
    async top(n, day) { return sql.exec(`SELECT code, today AS ms, country FROM ${laps} WHERE day = ? ORDER BY today LIMIT ?`, day, n).toArray().map(row); },
    async record() { return sql.exec(`SELECT code, ms, country FROM ${laps} ORDER BY ms LIMIT 1`).toArray().map(row)[0] ?? null; },
    async split(driver, code, from, day, sectors) {
      const country = from || ((sql.exec(`SELECT country FROM ${laps} WHERE driver = ?`, driver).toArray()[0]?.country as string | null | undefined) ?? null);
      sectors.forEach((ms, i) => sql.exec(`INSERT INTO ${parts} (day, sector, driver, code, ms, country) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (day, sector) DO UPDATE SET driver = excluded.driver, code = excluded.code, ms = excluded.ms, country = excluded.country WHERE excluded.ms < ms`, day, i, driver, code, ms, country));
      sql.exec(`UPDATE ${parts} SET code = ?, country = COALESCE(?, country) WHERE driver = ? AND day = ?`, code, country, driver, day);
    },
    async fastest(day) { const all = sql.exec(`SELECT sector, code, ms, country FROM ${parts} WHERE day = ?`, day).toArray(); return [0, 1, 2].map((i) => { const r = all.find((x) => x.sector === i); return r ? row(r) : null; }); },
    async quicker(ms, day) { return sql.exec(`SELECT COUNT(*) AS n FROM ${laps} WHERE day = ? AND today < ?`, day, ms).toArray()[0]!.n as number; },
  };
}
