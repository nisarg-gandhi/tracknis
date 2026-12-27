// This visitor's own laps, kept in their browser, and the talk with the shared board.
import { RULES } from './car';
import { SHOWN, dayOf, goodCode, type Row, type Saved, type Times } from './board';

interface Own {
  driver: string; code: string; /** the board has had a lap from here before */ signed: boolean; /** the country the board noted with it, or null if it was never asked */ country: string | null;
  /** All below is from this day only. */
  day: number; laps: number[]; /** the best time the board has */ sent: number | null; /** the best lap whose sectors are known */ split: Split | null;
}
/** A lap and its three sectors, in thousandths of a second. */
export interface Split { ms: number; sectors: number[] }
const whole = (s: unknown): s is Split => { const { ms, sectors } = (s ?? {}) as Split; return Array.isArray(sectors) && sectors.length === 3 && [ms, ...sectors].every(Number.isFinite); };
const KEY = `laps-${RULES}`;
/** `crypto.randomUUID` is missing on plain http addresses, such as a phone looking at a laptop. */
const random = () => { const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6]! & 15) | 64; b[8] = (b[8]! & 63) | 128; const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join(''); return h.replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-'); };

export function times(address: string) {
  let own: Own = { driver: '', code: '', signed: false, country: null, day: 0, laps: [], sent: null, split: null };
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? '{}'), num = (n: unknown) => (Number.isFinite(n) ? (n as number) : null), sent = num(o.sent), split = whole(o.split) ? o.split : null;
    // from when times were kept for good: then only the time the board has from that day is sure to be from that day
    const old = o.signed === undefined, laps = old ? [sent] : Array.isArray(o.laps) ? o.laps : [];
    own = { driver: String(o.driver ?? ''), code: goodCode(o.code) ? o.code : '', signed: old ? sent !== null : !!o.signed, country: typeof o.country === 'string' ? o.country : null, day: num(o.day) ?? 0, laps: laps.filter(Number.isFinite), sent, split: old && split?.ms !== sent ? null : split };
  } catch { /* starts empty */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(own)); } catch { /* lasts for this visit only */ } };
  /** Everyone's fastest sectors of a day, as last heard from the board. */
  let heard: { at: number; day: number; sectors: (Row | null)[] } | null = null;
  const hear = <T extends Times>(t: T) => { if (Array.isArray(t.sectors)) heard = { at: Date.now(), day: dayOf(Date.now()), sectors: t.sectors }; return t; };
  const top = async (): Promise<Times> => { const r = await fetch(address, { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(`${r.status}`); return hear((await r.json()) as Times); };
  /** What is from today. A new day starts with nothing, like the board. */
  const today = () => { const day = dayOf(Date.now()); if (own.day !== day) own = { ...own, day, laps: [], sent: null, split: null }; return own; };
  return {
    shared: !!address,
    get code() { return own.code; }, get signed() { return own.signed; }, /** The best the board has from today. */ get sent() { return today().sent; }, get best() { return today().laps[0] ?? null; }, get laps() { return today().laps; }, /** What the sectors of the next lap are compared with: today's best lap, or the best whose sectors are known. */ get split() { return today().split; },
    /** Whether the board would learn something from this lap: the first or a better time of today, or a first one with a country. */
    news: (ms: number) => ms < (today().sent ?? Infinity) || own.country === null,
    /** Notes a lap and gives today's best time before it. */
    add(ms: number, sectors: number[]) { const t = today(), before = t.laps[0] ?? null, lap = { ms, sectors }; if (whole(lap) && ms < (t.split?.ms ?? Infinity)) t.split = lap; t.laps = [...t.laps, ms].sort((a, b) => a - b).slice(0, SHOWN); save(); return before; },
    top,
    /** Before a lap: hears what the fastest sectors are, unless that was only just asked. Without an answer nothing is purple. */
    async listen() { if (address && !(heard && Date.now() - heard.at < 20_000)) await top().catch(() => {}); },
    /** Whether nobody has been quicker in this sector today. */
    purple(i: number, ms: number) { if (heard?.day !== dayOf(Date.now())) return false; const r = heard.sectors[i]; return !r || ms < r.ms || ms === r.ms && r.code === own.code; },
    async send(code: string, tape: number[]): Promise<Saved> {
      own.code = code; own.driver ||= random(); save();
      const r = await fetch(address, { method: 'POST', body: JSON.stringify({ rules: RULES, driver: own.driver, code, tape }), signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error(String(((await r.json().catch(() => null)) as { why?: string } | null)?.why ?? r.status));
      const saved = hear((await r.json()) as Saved), t = today(); t.signed = true; t.country = saved.country ?? null; if (saved.day === t.day) t.sent = saved.best; save(); return saved;
    },
  };
}
