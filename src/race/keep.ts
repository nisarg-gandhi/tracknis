// Keeps times in memory, and tells `save` about every change. Enough for one computer; the public site uses shelf.ts.
import type { Row } from './board';
import type { Store } from './server';
/** `ms` is a driver's best of all, `today` their best of the day `day`. */
export type Kept = Record<string, Row & { day?: number; today?: number }>;
export function keep(times: Kept = {}, save: (times: Kept) => void = () => {}, now = Date.now, perMinute = 20): Store {
  const seen = new Map<string, number[]>(), row = (code: string, ms: number, country?: string): Row => ({ code, ms, country }), of = (day: number) => Object.values(times).filter((t) => t.day === day);
  return {
    async allow(who) { const t = now(), last = (seen.get(who) ?? []).filter((x) => t - x < 60_000); last.push(t); seen.set(who, last); return last.length <= perMinute; },
    async best(driver, day) { const t = times[driver]; return { ever: t?.ms ?? null, today: (t?.day === day ? t.today : null) ?? null }; },
    async put(driver, code, country, ms, day, today) { times[driver] = { code, ms, country: country || times[driver]?.country, day, today }; save(times); },
    async top(n, day) { return of(day).sort((a, b) => a.today! - b.today!).slice(0, n).map((t) => row(t.code, t.today!, t.country)); },
    async record() { const t = Object.values(times).sort((a, b) => a.ms - b.ms)[0]; return t ? row(t.code, t.ms, t.country) : null; },
    async quicker(ms, day) { return of(day).filter((t) => t.today! < ms).length; },
  };
}
