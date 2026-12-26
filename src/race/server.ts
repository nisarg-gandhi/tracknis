// The leaderboard. Works wherever a Request comes in and a Response goes out; `Store` is the only part that knows where times are kept.
// It never trusts a time: it is sent the keys that were pressed, drives the lap itself and keeps what comes out.
import { RULES } from './car';
import { SHOWN, goodCode, type Row, type Saved } from './board';
import { replay } from './lap';

/** `driver` is a random id made by the visitor's browser. It is never sent back out. */
export interface Store {
  /** Counts a visit from `who`, and says whether they may send another lap just now. */
  allow(who: string): Promise<boolean>;
  best(driver: string): Promise<number | null>;
  put(driver: string, code: string, ms: number): Promise<void>;
  top(n: number): Promise<Row[]>;
  /** How many drivers are quicker than this. */
  quicker(ms: number): Promise<number>;
}

const HEAD = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET, POST', 'cache-control': 'no-store' };
const answer = (body: unknown, status = 200) => Response.json(body, { status, headers: HEAD });
const no = (status: number, why: string) => answer({ why }, status);

export async function handle(request: Request, store: Store, who: string): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: HEAD });
  if (request.method === 'GET') return answer({ laps: await store.top(SHOWN) });
  if (request.method !== 'POST') return no(405, 'method');
  if (!(await store.allow(who))) return no(429, 'busy');
  if (Number(request.headers.get('content-length')) > 200_000) return no(413, 'size');
  const text = await request.text(); if (text.length > 200_000) return no(413, 'size');
  let sent: { rules?: unknown; driver?: unknown; code?: unknown; tape?: unknown } | null = null; try { sent = JSON.parse(text); } catch { /* answered below */ }
  if (!sent || typeof sent !== 'object') return no(400, 'shape');
  if (sent.rules !== RULES) return no(409, 'rules');
  if (typeof sent.driver !== 'string' || !/^[0-9a-f-]{36}$/.test(sent.driver)) return no(400, 'driver');
  if (!goodCode(sent.code)) return no(400, 'code');
  const ms = replay(sent.tape); if (ms === null) return no(422, 'lap');
  const before = await store.best(sent.driver), best = before === null ? ms : Math.min(before, ms);
  await store.put(sent.driver, sent.code, best);
  return answer({ ms, best, place: (await store.quicker(best)) + 1, laps: await store.top(SHOWN) } satisfies Saved);
}
