import { describe, expect, it } from 'vitest';
import { GOAL, REST, RULES, STEP_S, TOP, grid, inPit, park, step, type Car, type Pedals } from '../../src/race/car';
import { clock, dayOf, goodCode, tidyCode } from '../../src/race/board';
import { keep } from '../../src/race/keep';
import { SECTORS, TimedLap, replay, sectors } from '../../src/race/lap';
import { handle, type Store } from '../../src/race/server';
import { shelf } from '../../src/race/shelf';
import { DatabaseSync } from 'node:sqlite';
import { BEND, PIT, POLE, lane, near0, read, walls } from '../../src/world/circuit';
import { pilot, type Skill } from './pilot';

function drive(skill: Skill) { const lap = new TimedLap(), press = pilot(skill); let hits = 0, seenPit = false, top = 0; while (!lap.over) { lap.go(press(lap.car)); hits += lap.car.hit ? 1 : 0; seenPit ||= inPit(lap.car); top = Math.max(top, lap.car.v); } return { lap, hits, seenPit, top }; }
const go = (c: Car, p: Partial<Pedals>, seconds: number) => { for (let i = 0; i < seconds / STEP_S; i++) step(c, { ...REST, ...p }); return c; };
const quick = drive({ late: 12, brave: 1 }), calm = drive({ late: 30, brave: .4 });

describe('driving', () => {
  it('starts in the front box of the grid, straight and behind its line, and the scrolled car does too', () => {
    const c = grid(), nose = c.s + 2.6; expect(c.off).toBeCloseTo(POLE.off, 2); expect(nose).toBeLessThan(POLE.front); expect(nose).toBeGreaterThan(POLE.front - 1.5);
    for (const s of [-14, -9, -5]) expect(lane(s)).toBeCloseTo(POLE.off, 2); expect(Math.abs(lane(50))).toBeLessThan(.6); expect(lane(PIT.box, true)).toBeCloseTo(PIT.lane, 2);
  });
  it('stands still on the grid until something is pressed', () => { const c = grid(), x = c.x; go(c, {}, 2); expect(c.x).toBe(x); expect(c.v).toBe(0); });
  it('pulls away, brakes, and backs up slowly', () => { const c = go(grid(), { gas: true }, 2); expect(c.v).toBeGreaterThan(25); expect(c.v).toBeLessThan(32); go(c, { brake: true }, 1.2); expect(c.v).toBeLessThan(1); go(c, { brake: true }, 3); expect(c.v).toBeLessThan(-5); expect(c.v).toBeGreaterThan(-9); go(c, { gas: true }, 1.5); expect(c.v).toBeGreaterThan(5); });
  it('turns right to the right and left to the left', () => { for (const side of [1, -1]) { const c = go(grid(), { gas: true }, .8), before = c.off; go(c, { gas: true, steer: 8 * side }, .4); expect((c.off - before) * side).toBeGreaterThan(.5); } });
  it('can be lapped cleanly by a quick and by a careful driver, and the quick one is quicker', () => { expect(quick.hits).toBe(0); expect(calm.hits).toBe(0); expect(quick.lap.ms!).toBeGreaterThan(42_000); expect(quick.top).toBeLessThan(TOP); expect(quick.lap.ms!).toBeLessThan(calm.lap.ms! - 8000); expect(calm.lap.ms!).toBeLessThan(70_000); });
  it('can go through the pit lane, at no more than 80 there', () => { const c = grid(), press = pilot({ late: 14, brave: .8, pit: true }); let inside = 0, fast = 0; while (c.s < GOAL) { step(c, press(c)); if (inPit(c)) { inside++; if (near0(c.s) > PIT.from + 25) fast = Math.max(fast, c.v * 3.6); } } expect(inside * STEP_S).toBeGreaterThan(2); expect(fast).toBeLessThan(81); });
  it('never leaves the track, whatever is pressed', () => {
    let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const from of [-9, 100, 300, 700, 1020, 1395, 1600, 1665]) { const c = park(from); let p = REST;
      for (let i = 0; i < 120 * 40; i++) { if (i % 30 === 0) p = { steer: Math.round(rnd() * 16) - 8, gas: rnd() < .8, brake: rnd() < .15 }; step(c, p); if (!(Number.isFinite(c.x + c.z + c.a + c.v) && c.off < read(walls.right, c.s) && c.off > -read(walls.left, c.s))) throw new Error(`left the track at ${c.s.toFixed(1)}, ${c.off.toFixed(1)}`); } }
  });
  it('slides along a wall instead of sticking to it', () => { const c = park(20); c.a += .5; go(c, { gas: true }, 3); expect(c.v).toBeGreaterThan(17); });
  it.each([[80, 15], [150, 8], [150, -20], [150, 35], [190, 12], [200, -25], [60, 60], [120, 80]])('swings round when it hits a wall at %i km/h and %i degrees, and never jumps', (kmh, angle) => {
    const c = park(30), v = kmh / 3.6; c.a += angle * Math.PI / 180; c.vx = v * Math.cos(c.a); c.vz = v * Math.sin(c.a); c.v = v; let hit = 0, turned = 0, moved = 0;
    for (let n = 0; n < 240; n++) { const was = { ...c }; go(c, { gas: true }, 1 / 60); const d = c.a - was.a; turned = Math.max(turned, Math.abs(d - 2 * Math.PI * Math.round(d / (2 * Math.PI)))); moved = Math.max(moved, Math.hypot(c.x - was.x, c.z - was.z) - Math.max(Math.hypot(was.vx, was.vz), Math.hypot(c.vx, c.vz)) / 60); hit = Math.max(hit, c.hit); }
    // in one picture: less than ten degrees, and hardly further than its speed takes it. Four seconds later it is on its way again
    expect(turned * 180 / Math.PI).toBeLessThan(10); expect(moved).toBeLessThan(.12); expect(c.v).toBeGreaterThan(10);
  });
  it('rewards braking over leaning on the walls', () => { const c = grid(), press = pilot({ late: 12, brave: 1 }); let n = 0; while (c.s < GOAL && n < 120 * 120) { step(c, { ...press(c), gas: true, brake: false }); n++; } expect(n * STEP_S * 1000).toBeGreaterThan(quick.lap.ms! + 2500); });
  it('does not count a lap driven backwards', () => { const lap = new TimedLap(); for (let i = 0; i < 120 * 6; i++) lap.go({ steer: 0, gas: false, brake: true }); expect(lap.car.s).toBeLessThan(-20); expect(lap.ms).toBeNull(); });
});

describe('the tape', () => {
  it('gives the same time again', () => { expect(replay(JSON.parse(JSON.stringify(quick.lap.tape)))).toBe(quick.lap.ms); });
  it('is small', () => expect(JSON.stringify(quick.lap.tape).length).toBeLessThan(8000));
  it('is refused when it is cut short, too long or nonsense', () => { const t = quick.lap.tape; for (const bad of [null, {}, [], [40], t.slice(0, -2), [...t, 40, 1], [40, 1e9], [200, 5], [40, -1], [40.5, 3], ['40', 3], [31, 5]]) expect(replay(bad)).toBeNull(); });
});

describe('the three sectors', () => {
  it('add up to the lap, to the thousandth, and are the same when the tape is played again', () => { for (const { lap } of [quick, calm]) {
    const parts = sectors(lap.ends); expect(parts).toHaveLength(3); expect(parts.reduce((a, b) => a + b)).toBe(lap.ms); for (const ms of parts) { expect(Number.isInteger(ms)).toBe(true); expect(ms / lap.ms!).toBeGreaterThan(.25); expect(ms / lap.ms!).toBeLessThan(.42); }
  } });
  it('are each quicker for the quick driver', () => { const a = sectors(quick.lap.ends), b = sectors(calm.lap.ends); a.forEach((ms, i) => expect(ms).toBeLessThan(b[i]!)); });
  it('end where they do in Singapore: on the way to a left turn, and on the way to a right turn', () => { const turn = (s: number) => read(BEND, s); for (const [at, side] of [[SECTORS[0], -1], [SECTORS[1], 1]] as const) { expect(Math.abs(turn(at))).toBeLessThan(1 / 60); let s = at; while (Math.abs(turn(s)) < 1 / 30) s++; expect(s - at).toBeLessThan(65); expect(Math.sign(turn(s))).toBe(side); } });
  it('are known one after the other while the lap is driven, and backing over a line changes nothing', () => {
    const lap = new TimedLap(), press = pilot({ late: 30, brave: .4 }); expect(lap.ends).toEqual([]); while (lap.car.s < SECTORS[0]) lap.go(press(lap.car)); const first = [...lap.ends]; expect(first).toHaveLength(1); expect(first[0]!).toBeLessThanOrEqual(lap.running + 9);
    while (lap.car.s > SECTORS[0] - 6) lap.go({ steer: 0, gas: false, brake: true }); while (lap.car.s < SECTORS[0] + 6) lap.go({ steer: 0, gas: true, brake: false }); expect(lap.ends).toEqual(first);
  });
});

describe('the board', () => {
  const A = '00000000-0000-4000-8000-00000000000a', B = '00000000-0000-4000-8000-00000000000b';
  const NOON = Date.UTC(2026, 11, 26, 6, 30), TODAY = dayOf(NOON), DAY = 86_400_000;
  const post = (store = keep(), body: unknown = {}, who = 'x', where = '', now = NOON) => handle(new Request('http://x/api/laps', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify({ rules: RULES, driver: A, code: 'NSG', tape: quick.lap.tape, ...(body as object) }) }), store, who, where, now);
  const look = async (store: Store, now = NOON) => (await handle(new Request('http://x/api/laps'), store, 'x', '', now)).json();
  const base = (db = new DatabaseSync(':memory:')) => shelf({ exec: (q, ...v) => { const rows = db.prepare(q).all(...v) as Record<string, unknown>[]; return { toArray: () => rows }; } });
  const NOBODY = [null, null, null], parts = (d: typeof quick) => sectors(d.lap.ends), held = (code: string, d: typeof quick, country?: string) => parts(d).map((ms) => ({ code, ms, country }));
  it('works out the time itself, and ranks', async () => {
    const store = keep(); expect(await (await post(store, { driver: B, code: 'ABC', tape: calm.lap.tape, ms: 1 })).json()).toMatchObject({ ms: calm.lap.ms, place: 1 });
    const out = await (await post(store)).json(); expect(out).toEqual({ ms: quick.lap.ms, best: quick.lap.ms, day: TODAY, place: 1, country: '', laps: [{ code: 'NSG', ms: quick.lap.ms }, { code: 'ABC', ms: calm.lap.ms }], sectors: held('NSG', quick) });
    const got = await (await handle(new Request('http://x/api/laps'), store, 'x', '', NOON)).text(); expect(JSON.parse(got).laps).toHaveLength(2); expect(got).not.toContain('0000');
  });
  it('keeps the better of two laps by one driver', async () => { const store = keep(); await post(store); expect(await (await post(store, { tape: calm.lap.tape })).json()).toMatchObject({ ms: calm.lap.ms, best: quick.lap.ms, place: 1 }); expect(await store.top(9, TODAY)).toHaveLength(1); });
  it('ranks the same from the database of the public site, and finds the times again later', async () => {
    const db = new DatabaseSync(':memory:'), open = () => base(db), store = open();
    expect(await store.best(A, TODAY)).toBeNull(); expect(await (await post(store, { driver: B, code: 'ABC', tape: calm.lap.tape })).json()).toMatchObject({ ms: calm.lap.ms, place: 1 });
    expect(await (await post(store)).json()).toEqual({ ms: quick.lap.ms, best: quick.lap.ms, day: TODAY, place: 1, country: '', laps: [{ code: 'NSG', ms: quick.lap.ms }, { code: 'ABC', ms: calm.lap.ms }], sectors: held('NSG', quick) });
    expect(await (await post(store, { tape: calm.lap.tape, code: 'NEW' })).json()).toMatchObject({ ms: calm.lap.ms, best: quick.lap.ms, place: 1 }); expect(await open().top(9, TODAY)).toEqual([{ code: 'NEW', ms: quick.lap.ms }, { code: 'ABC', ms: calm.lap.ms }]);
  });
  it('notes the country the host names, keeps it when the next one is not known, and never takes one from the visitor', async () => {
    for (const store of [keep(), base()]) {
      expect(await (await post(store, { country: 'FR' }, 'x', 'IN')).json()).toMatchObject({ country: 'IN' }); expect(await store.top(9, TODAY)).toEqual([{ code: 'NSG', ms: quick.lap.ms, country: 'IN' }]);
      for (const where of ['', 'XX', 'T1', '<b>']) { expect(await (await post(store, {}, where, where)).json()).toMatchObject({ country: '' }); expect((await store.top(9, TODAY)).at(-1)).toMatchObject({ country: 'IN' }); }
      await post(store, { tape: calm.lap.tape }, 'y', 'IT'); expect(await store.top(9, TODAY)).toEqual([{ code: 'NSG', ms: quick.lap.ms, country: 'IT' }]);
    }
  });
  it('keeps the fastest of everyone today in each sector: a slow lap adds its quick sector and nothing else', async () => {
    // one lap quick in the first and last sector, one quick only in the second: slower as a lap
    const part = (quickIn: number[]) => { const lap = new TimedLap(), fast = pilot({ late: 12, brave: 1 }), slow = pilot({ late: 30, brave: .4 }); while (!lap.over) lap.go((quickIn.includes(lap.ends.length) ? fast : slow)(lap.car)); return lap; }, one = part([0, 2]), two = part([1]), a = sectors(one.ends), b = sectors(two.ends), q = parts(quick);
    expect(two.ms!).toBeGreaterThan(one.ms!); expect(b[1]!).toBeLessThan(a[1]!); expect(b[0]!).toBeGreaterThan(a[0]!); expect(b[2]!).toBeGreaterThan(a[2]!);
    for (const store of [keep(), base()]) {
      await post(store, { tape: one.tape }, 'x', 'IN'); const out = await (await post(store, { tape: two.tape }, 'x', 'IN')).json(), lap = { code: 'NSG', ms: one.ms, country: 'IN' }; expect(out).toMatchObject({ ms: two.ms, best: one.ms, place: 1 });
      expect(await look(store)).toEqual({ laps: [lap], sectors: [a[0], b[1], a[2]].map((ms) => ({ ...lap, ms })) }); expect(await look(store, NOON + DAY)).toMatchObject({ sectors: NOBODY });
    }
    for (const store of [keep(), base()]) {
      const bits = async (driver: string, code: string, ...ms: number[]) => { await store.split(driver, code, 'IN', TODAY, ms); return (await store.fastest(TODAY)).map((r) => r && `${r.code} ${r.ms}`); };
      await post(store, {}, 'x', 'IN'); const laps = await store.top(9, TODAY); expect(await bits(B, 'ABC', q[0]! + 5, q[1]! - 5, q[2]!)).toEqual([`NSG ${q[0]}`, `ABC ${q[1]! - 5}`, `NSG ${q[2]}`]); expect(await store.top(9, TODAY)).toEqual(laps); expect(await store.best(B, TODAY)).toBeNull();
      // the first to drive a time keeps it, new letters go with the driver, and yesterday stays yesterday
      expect(await bits(A, 'NEW', 99_000, 99_000, 99_000)).toEqual([`NEW ${q[0]}`, `ABC ${q[1]! - 5}`, `NEW ${q[2]}`]); expect(await store.fastest(TODAY - 1)).toEqual(NOBODY);
      // no country with it: the one known for this driver
      await store.split(A, 'NEW', '', TODAY, [1, 99_000, 99_000]); expect((await store.fastest(TODAY))[0]).toEqual({ code: 'NEW', ms: 1, country: 'IN' });
    }
    expect(JSON.stringify(await look(await (async () => { const s = keep(); await post(s); return s; })()))).not.toContain('0000');
  });
  it('starts a new day at midnight in India', () => { const night = Date.UTC(2026, 11, 26, 18, 30); expect(dayOf(night - 1)).toBe(TODAY); expect(dayOf(night)).toBe(TODAY + 1); expect(dayOf(night + DAY - 1)).toBe(TODAY + 1); });
  it('is empty again every day: a lap counts for the day it was driven, for everybody', async () => {
    for (const store of [keep(), base()]) {
      const fast = { code: 'NSG', ms: quick.lap.ms, country: 'IN' }, slow = { code: 'ABC', ms: calm.lap.ms, country: 'SG' }, next = NOON + DAY;
      expect(await look(store)).toEqual({ laps: [], sectors: NOBODY });
      await post(store, {}, 'x', 'IN'); await post(store, { driver: B, code: 'ABC', tape: calm.lap.tape }, 'x', 'SG'); expect(await look(store)).toEqual({ laps: [fast, slow], sectors: held('NSG', quick, 'IN') });
      expect(await look(store, next)).toEqual({ laps: [], sectors: NOBODY }); expect(await store.best(A, TODAY + 1)).toBeNull();
      // the slower one of yesterday is first today
      expect(await (await post(store, { driver: B, code: 'ABC', tape: calm.lap.tape }, 'x', 'SG', next)).json()).toEqual({ ms: calm.lap.ms, best: calm.lap.ms, day: TODAY + 1, place: 1, country: 'SG', laps: [slow], sectors: held('ABC', calm, 'SG') });
      // and nobody's better lap of yesterday comes back
      expect(await (await post(store, { tape: calm.lap.tape }, 'x', 'IN', next)).json()).toMatchObject({ ms: calm.lap.ms, best: calm.lap.ms, place: 1 });
      expect(await (await post(store, {}, 'x', 'IN', next)).json()).toMatchObject({ best: quick.lap.ms, place: 1, laps: [fast, slow] });
      expect(await look(store, next + DAY)).toEqual({ laps: [], sectors: NOBODY });
    }
  });
  it('goes on from the times that were there before, whatever they were kept with, and shows none from another day', async () => {
    const old = `laps_${RULES}`;
    for (const columns of ['', ', country TEXT']) {
      const db = new DatabaseSync(':memory:'); db.exec(`CREATE TABLE ${old} (driver TEXT PRIMARY KEY, code TEXT NOT NULL, ms INTEGER NOT NULL${columns})`); db.exec(`INSERT INTO ${old} (driver, code, ms) VALUES ('${B}', 'OLD', 1000), ('${A}', 'NSG', 90000)`); base(db); const store = base(db);
      expect(await look(store)).toEqual({ laps: [], sectors: NOBODY }); expect(await store.best(A, TODAY)).toBeNull();
      expect(await (await post(store, {}, 'x', 'IN')).json()).toMatchObject({ best: quick.lap.ms, place: 1, laps: [{ code: 'NSG', ms: quick.lap.ms, country: 'IN' }] });
    }
    // as the public site has them now: a best of all and a best of the day
    const db = new DatabaseSync(':memory:'); base(db); db.exec(`INSERT INTO ${old} (driver, code, ms, country, day, today) VALUES ('${A}', 'NSG', 1000, 'IN', ${TODAY}, 70000), ('${B}', 'OLD', 900, 'CA', ${TODAY - 1}, 900)`); const store = base(db);
    expect(await look(store)).toEqual({ laps: [{ code: 'NSG', ms: 70000, country: 'IN' }], sectors: NOBODY }); expect(await (await post(store)).json()).toMatchObject({ best: quick.lap.ms, place: 1 }); expect(await look(store)).toMatchObject({ laps: [{ code: 'NSG', ms: quick.lap.ms, country: 'IN' }] });
    // nothing that was there is lost by it
    expect(db.prepare(`SELECT code, ms FROM ${old} ORDER BY ms`).all().map((r) => ({ ...r }))).toEqual([{ code: 'OLD', ms: 900 }, { code: 'NSG', ms: 1000 }]);
    expect(await look(keep({ [B]: { code: 'OLD', ms: 1000 } }))).toEqual({ laps: [], sectors: NOBODY });
  });
  it('turns away anything that is not a real lap', async () => { for (const [body, status] of [['{', 400], ['null', 400], [{ rules: 99 }, 409], [{ driver: 'me' }, 400], [{ code: 'KKK' }, 400], [{ code: 'nsg' }, 400], [{ code: '<b>' }, 400], [{ tape: [40, 500] }, 422], [' '.repeat(200_001), 413]] as const) expect((await post(keep(), body)).status).toBe(status); });
  it('slows down someone who sends too many', async () => { const store = keep({}, () => {}, () => 1000, 2); expect((await post(store)).status).toBe(200); expect((await post(store)).status).toBe(200); expect((await post(store)).status).toBe(429); expect((await post(store, {}, 'other')).status).toBe(200); });
  it('reads all that was sent before it says no: on Cloudflare the answer would not arrive otherwise', async () => {
    const send = async (store = keep(), parts = 3) => { let left = parts; const body = new ReadableStream({ pull(c) { if (left-- > 0) c.enqueue(new Uint8Array(90_000).fill(32)); else c.close(); } }, { highWaterMark: 0 }); return [(await handle(new Request('http://x/', { method: 'POST', body, duplex: 'half' } as RequestInit), store, 'x')).status, left]; };
    expect(await send()).toEqual([413, -1]); expect(await send(keep({}, () => {}, () => 1000, 0), 1)).toEqual([429, -1]); expect(await send(keep({}, () => {}, () => 1000, 0), 40)).toEqual([429, -1]);
  });
  it('writes times and codes plainly', () => { expect(clock(62483)).toBe('1:02.483'); expect(clock(40060, 1)).toBe('0:40.0'); expect(tidyCode('n s-g2x')).toBe('NSG'); expect(goodCode('NSG')).toBe(true); expect(goodCode('NS')).toBe(false); });
});
