// This visitor's own laps, kept in their browser, and the talk with the shared board.
import { RULES } from './car';
import { SHOWN, goodCode, type Row, type Saved } from './board';

interface Own { driver: string; code: string; laps: number[]; /** best time the shared board has */ sent: number | null; /** the country the board noted with it, or null if it was never asked */ country: string | null }
const KEY = `laps-${RULES}`;
/** `crypto.randomUUID` is missing on plain http addresses, such as a phone looking at a laptop. */
const random = () => { const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6]! & 15) | 64; b[8] = (b[8]! & 63) | 128; const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join(''); return h.replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-'); };

export function times(address: string) {
  let own: Own = { driver: '', code: '', laps: [], sent: null, country: null };
  try { const o = JSON.parse(localStorage.getItem(KEY) ?? '{}'); own = { driver: String(o.driver ?? ''), code: goodCode(o.code) ? o.code : '', laps: Array.isArray(o.laps) ? o.laps.filter(Number.isFinite) : [], sent: Number.isFinite(o.sent) ? o.sent : null, country: typeof o.country === 'string' ? o.country : null }; } catch { /* starts empty */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(own)); } catch { /* lasts for this visit only */ } };
  return {
    shared: !!address,
    get code() { return own.code; }, get sent() { return own.sent; }, get best() { return own.laps[0] ?? null; }, get laps() { return own.laps; },
    /** Whether the board would learn something from this lap: a better time, or a first one with a country. */
    news: (ms: number) => own.sent === null || ms < own.sent || own.country === null,
    /** Notes a lap and gives the best time before it. */
    add(ms: number) { const before = own.laps[0] ?? null; own.laps = [...own.laps, ms].sort((a, b) => a - b).slice(0, SHOWN); save(); return before; },
    async top(): Promise<Row[]> { const r = await fetch(address, { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(`${r.status}`); return ((await r.json()) as { laps: Row[] }).laps; },
    async send(code: string, tape: number[]): Promise<Saved> {
      own.code = code; own.driver ||= random(); save();
      const r = await fetch(address, { method: 'POST', body: JSON.stringify({ rules: RULES, driver: own.driver, code, tape }), signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error(String(((await r.json().catch(() => null)) as { why?: string } | null)?.why ?? r.status));
      const saved = (await r.json()) as Saved; own.sent = saved.best; own.country = saved.country ?? null; save(); return saved;
    },
  };
}
