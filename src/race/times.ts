// This visitor's own laps, kept in their browser, and the talk with the shared board.
import { RULES } from './car';
import { SHOWN, dayOf, goodCode, type Saved, type Times } from './board';

interface Own { driver: string; code: string; laps: number[]; /** best time the shared board has from `day` */ sent: number | null; day: number | null; /** and the best of all it has */ ever: number | null; /** the country the board noted with it, or null if it was never asked */ country: string | null; /** the best lap whose sectors are known. Laps from before there were sectors only have a time */ split: Split | null }
/** A lap and its three sectors, in thousandths of a second. */
export interface Split { ms: number; sectors: number[] }
const whole = (s: unknown): s is Split => { const { ms, sectors } = (s ?? {}) as Split; return Array.isArray(sectors) && sectors.length === 3 && [ms, ...sectors].every(Number.isFinite); };
const KEY = `laps-${RULES}`;
/** `crypto.randomUUID` is missing on plain http addresses, such as a phone looking at a laptop. */
const random = () => { const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6]! & 15) | 64; b[8] = (b[8]! & 63) | 128; const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join(''); return h.replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-'); };

export function times(address: string) {
  let own: Own = { driver: '', code: '', laps: [], sent: null, day: null, ever: null, country: null, split: null };
  // before the board had days, `sent` was the best of all
  try { const o = JSON.parse(localStorage.getItem(KEY) ?? '{}'), num = (n: unknown) => (Number.isFinite(n) ? (n as number) : null); own = { driver: String(o.driver ?? ''), code: goodCode(o.code) ? o.code : '', laps: Array.isArray(o.laps) ? o.laps.filter(Number.isFinite) : [], sent: num(o.sent), day: num(o.day), ever: num(o.ever) ?? num(o.sent), country: typeof o.country === 'string' ? o.country : null, split: whole(o.split) ? o.split : null }; } catch { /* starts empty */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(own)); } catch { /* lasts for this visit only */ } };
  const sent = () => (own.day === dayOf(Date.now()) ? own.sent : null);
  return {
    shared: !!address,
    get code() { return own.code; }, /** The best the board has from today, and of all. */ get sent() { return sent(); }, get ever() { return own.ever; }, get best() { return own.laps[0] ?? null; }, get laps() { return own.laps; }, /** What the sectors of the next lap are compared with. */ get split() { return own.split; },
    /** Whether the board would learn something from this lap: the first or a better time of today, or a first one with a country. */
    news: (ms: number) => ms < (sent() ?? Infinity) || own.country === null,
    /** Notes a lap and gives the best time before it. */
    add(ms: number, sectors: number[]) { const before = own.laps[0] ?? null, lap = { ms, sectors }; if (whole(lap) && ms < (own.split?.ms ?? Infinity)) own.split = lap; own.laps = [...own.laps, ms].sort((a, b) => a - b).slice(0, SHOWN); save(); return before; },
    async top(): Promise<Times> { const r = await fetch(address, { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(`${r.status}`); return (await r.json()) as Times; },
    async send(code: string, tape: number[]): Promise<Saved> {
      own.code = code; own.driver ||= random(); save();
      const r = await fetch(address, { method: 'POST', body: JSON.stringify({ rules: RULES, driver: own.driver, code, tape }), signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error(String(((await r.json().catch(() => null)) as { why?: string } | null)?.why ?? r.status));
      const saved = (await r.json()) as Saved; own.sent = saved.best; own.day = saved.day; own.ever = saved.ever; own.country = saved.country ?? null; save(); return saved;
    },
  };
}
