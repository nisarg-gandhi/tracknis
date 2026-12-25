// Keeps times in memory, and tells `save` about every change. Enough for one computer; a public site needs a shared store behind the same functions.
import type { Store } from './server';
export type Kept = Record<string, { code: string; ms: number }>;
export function keep(times: Kept = {}, save: (times: Kept) => void = () => {}, now = Date.now, perMinute = 20): Store {
  const seen = new Map<string, number[]>(), sorted = () => Object.values(times).sort((a, b) => a.ms - b.ms);
  return {
    async allow(who) { const t = now(), last = (seen.get(who) ?? []).filter((x) => t - x < 60_000); last.push(t); seen.set(who, last); return last.length <= perMinute; },
    async best(driver) { return times[driver]?.ms ?? null; },
    async put(driver, code, ms) { times[driver] = { code, ms }; save(times); },
    async top(n) { return sorted().slice(0, n).map(({ code, ms }) => ({ code, ms })); },
    async quicker(ms) { return Object.values(times).filter((t) => t.ms < ms).length; },
  };
}
