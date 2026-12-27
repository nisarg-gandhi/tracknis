// Keeps times in memory, and tells `save` about every change. Enough for one computer; the public site uses shelf.ts.
import type { Row } from './board';
import type { Store } from './server';
/** `ms` is a driver's best of all, `today` their best of the day `day`. */
export type Kept = Record<string, Row & { day?: number; today?: number }>;
export function keep(times: Kept = {}, save: (times: Kept) => void = () => {}, now = Date.now, perMinute = 20): Store {
  // the sectors are only held in memory: here they may start afresh with the program
  const held = new Map<number, (Row & { driver: string })[]>(), seen = new Map<string, number[]>(), row = (code: string, ms: number, country?: string): Row => ({ code, ms, country }), of = (day: number) => Object.values(times).filter((t) => t.day === day);
  return {
    async allow(who) { const t = now(), last = (seen.get(who) ?? []).filter((x) => t - x < 60_000); last.push(t); seen.set(who, last); return last.length <= perMinute; },
    async best(driver, day) { const t = times[driver]; return { ever: t?.ms ?? null, today: (t?.day === day ? t.today : null) ?? null }; },
    async put(driver, code, country, ms, day, today) { times[driver] = { code, ms, country: country || times[driver]?.country, day, today }; save(times); },
    async top(n, day) { return of(day).sort((a, b) => a.today! - b.today!).slice(0, n).map((t) => row(t.code, t.today!, t.country)); },
    async record() { const t = Object.values(times).sort((a, b) => a.ms - b.ms)[0]; return t ? row(t.code, t.ms, t.country) : null; },
    async split(driver, code, from, day, sectors) {
      const now = held.get(day) ?? [], country = from || times[driver]?.country; held.set(day, now);
      sectors.forEach((ms, i) => { if (!now[i] || ms < now[i].ms) now[i] = { driver, code, ms, country }; }); for (const r of now) if (r.driver === driver) Object.assign(r, { code, country: country || r.country });
    },
    async fastest(day) { return [0, 1, 2].map((i) => { const r = held.get(day)?.[i]; return r ? row(r.code, r.ms, r.country) : null; }); },
    async quicker(ms, day) { return of(day).filter((t) => t.today! < ms).length; },
  };
}
