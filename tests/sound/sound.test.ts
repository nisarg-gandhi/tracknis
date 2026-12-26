import { describe, expect, it } from 'vitest';
import { GEARS, IDLE, SHIFT, pick, revs } from '../../src/race/gears';
import { REST, STEP_S, TOP, park, step } from '../../src/race/car';
import { Wheel } from '../../src/race/wheel';
import { ENGINE as v, Motor } from '../../src/sound/motor';
import { pilot } from '../race/pilot';

describe('the engine', () => {
  it('climbs through a gear and drops when the next one goes in', () => {
    GEARS.forEach((top, i) => { const from = GEARS[i - 1] ?? 0; expect(revs(top, i + 1, true)).toBeCloseTo(SHIFT); if (i) { expect(revs(from + 1, i + 1, true)).toBeLessThan(SHIFT * .92); expect(revs(from + 1, i + 1, true)).toBeGreaterThan(SHIFT * .6); } });
  });
  it('never stalls, never screams, and bites when pulling away', () => {
    for (let g = 0; g <= GEARS.length; g++) for (const v of [0, 5, 60, 200, 400]) for (const gas of [true, false]) { const r = revs(v, g, gas); expect(r).toBeGreaterThanOrEqual(IDLE); expect(r).toBeLessThanOrEqual(SHIFT + 300); }
    expect(revs(0, 1, true)).toBeGreaterThan(revs(0, 1, false) + 2000);
  });
  it('gives every gear time to climb: about a second at least on the way up, and no hunting', () => {
    let c = park(600), gear = 1, held = 0, t = 0, was = 0; const drive = (press: object, until: (v: number) => boolean, each: (g: number) => void) => { for (let n = 0; n < 1200 && !until(c.v * 3.6); n++) { const v = c.v; c = park(600); c.vx = v * Math.cos(c.a); c.vz = v * Math.sin(c.a); c.v = v; step(c, { ...REST, ...press }); t += STEP_S; const g = pick(gear, c.v * 3.6, held); held = g === gear ? held + STEP_S : 0; if (g !== gear) { gear = g; each(g); } } };
    const ups: number[] = []; drive({ gas: true }, (v) => v > 195, () => { ups.push(t - was); was = t; }); expect(ups).toHaveLength(GEARS.length - 1); for (const s of ups) expect(s).toBeGreaterThan(.9);
    // from top speed to walking pace: two or three changes, not one after the other in a rush; and lifting for a moment changes nothing
    const downs: number[] = []; drive({ brake: true }, (v) => v < 40, () => { downs.push(t - was); was = t; }); expect(downs.length).toBeLessThanOrEqual(3); for (const s of downs.slice(1)) expect(s).toBeGreaterThan(.4);
    expect(pick(3, 136, 9)).toBe(3); expect(pick(3, 128, 9)).toBe(3); expect(pick(4, 60, 9)).toBe(2); expect(pick(4, 100, .1)).toBe(4); expect(pick(2, -3, 9)).toBe(0); expect(pick(0, 0, 0)).toBe(1);
  });
  it('shows speeds that a real car reaches in that gear', () => {
    // where a Formula 1 car of those years changes up from first, second and third, and where fourth ends; give or take ten
    for (const [gear, slow] of [[2, 30], [3, 51], [4, 74]] as const) for (let v = 0; v < slow; v += 2) expect(pick(gear, v, 0)).toBeLessThan(gear); // also right after a crash
    [95, 135, 170, 207].forEach((real, i) => expect(Math.abs(GEARS[i]! - real)).toBeLessThan(10)); expect(TOP * 3.6).toBeLessThanOrEqual(GEARS[3] + .5); expect(TOP * 3.6).toBeGreaterThan(GEARS[2] + 20);
  });
  it('hears what the car does on a whole lap', () => {
    const w = new Wheel(-9, false, () => 0), press = pilot({ late: 14, brave: .85 }); w.timed(); w.press = { steer: 0, gas: true, brake: false }; w.advance(1 / 60);
    expect(w.report()).toMatchObject({ phase: 'lights', gas: true, kmh: 0 }); // the throttle can be blipped on the grid
    let slid = 0, n = 0, top = 0, last = 1, changes = 0; while (w.phase !== 'done' && n++ < 120 * 90) { w.press = w.phase === 'lights' ? { steer: 0, gas: false, brake: false } : press(w.car); w.advance(1 / 120); const r = w.report(); for (const x of [r.kerb, r.slide]) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(1); } slid = Math.max(slid, r.slide); top = Math.max(top, r.gear); if (r.gear !== last) { changes++; last = r.gear; } }
    expect(w.phase).toBe('done'); expect(slid).toBeGreaterThan(.3); expect(top).toBe(GEARS.length); expect(changes).toBeLessThan(20); expect(w.report().gas).toBe(false);
  });
});

/** How strong one pitch is in a sound. */
const at = (d: Float32Array, hz: number, rate: number) => { let a = 0, b = 0; for (let i = 0; i < d.length; i++) { const w = .5 - .5 * Math.cos(2 * Math.PI * i / d.length); a += w * d[i]! * Math.cos(2 * Math.PI * hz * i / rate); b += w * d[i]! * Math.sin(2 * Math.PI * hz * i / rate); } return Math.hypot(a, b) / d.length; };
/** In short stretches, as the browser asks for it. */
const run = (m: Motor, l: Float32Array, r = l.slice()) => { for (let i = 0; i < l.length; i += 128) m.run(l.subarray(i, i + 128), r.subarray(i, i + 128)); return l; };
describe('the sound of a 2018 to 2021 car', () => {
  const RATE = 44100, play = (k: number, load: number, seconds = 1.2) => { const m = new Motor(RATE, v), n = Math.round(RATE * seconds); m.rpm = v.idle + (v.top - v.idle) * k; m.load = load; return run(m, new Float32Array(n)).slice(-RATE / 4); };
  const loud = (d: Float32Array) => Math.sqrt(d.reduce((s, x) => s + x * x, 0) / d.length);
  it('is a V6 that fires in pairs, 90 and then 150 degrees apart, from one side and the other', () => { expect(v.fires.map((f, i) => (v.fires[(i + 1) % 6]! - f + 720) % 720)).toEqual([90, 150, 90, 150, 90, 150]); expect(v.side).toEqual([0, 1, 0, 1, 0, 1]); });
  it('has the notes measured from real cars: near the gear change the six puffs lead, and the three of one side follow', () => {
    const d = play(.96, 1), one = (v.idle + (v.top - v.idle) * .96) / 40, note = (k: number) => 20 * Math.log10(Math.max(...[-6, -3, 0, 3, 6].map((x) => at(d, one * k + x, RATE)))); const six = note(2), three = note(1);
    expect(six).toBeGreaterThan(three); expect(three).toBeGreaterThan(six - 8); for (const k of [1 / 3, 2 / 3, 4 / 3, 5 / 3, 4, 5, 6, 7, 8]) expect(note(k)).toBeLessThan(six - 5);
  });
  it('stays deep: flat out it fires less than 600 times a second, and it is no shriller than the real cars', () => {
    expect(v.top / 120 * v.fires.length).toBeLessThan(600); const d = play(1, 1); let low = 0, high = 0; for (let f = 30; f < 12000; f += 9) { const p = at(d, f, RATE) ** 2; if (f < 2000) low += p; else high += p; } expect(high / (low + high)).toBeLessThan(.135); });
  it('is louder with the throttle open, never clips, and sounds the same every time', () => { const open = play(.8, 1), shut = play(.8, 0); expect(loud(open)).toBeGreaterThan(loud(shut) * 1.3); for (const d of [open, shut, play(0, 0)]) { expect(loud(d)).toBeGreaterThan(.01); expect(d.every((x) => Math.abs(x) < .9)).toBe(true); } expect(play(.8, 1)).toEqual(open); });
  it('swells as it climbs, and lifting off is not a burst', () => {
    const m = new Motor(RATE, v), at = (k: number, load: number, s: number) => { m.rpm = v.idle + (v.top - v.idle) * k; m.load = load; run(m, new Float32Array(Math.round(RATE * s))); return loud(run(m, new Float32Array(Math.round(RATE * .2)))); };
    const low = at(.3, 1, .6), high = at(.95, 1, .6); expect(high).toBeGreaterThan(low * 1.12);
    const levels: number[] = []; m.load = 0; m.rpm = v.idle + (v.top - v.idle) * .8; for (let i = 0; i < 40; i++) levels.push(loud(run(m, new Float32Array(Math.round(RATE * .05))))); const jumps = levels.slice(1).filter((x, i) => Math.abs(20 * Math.log10(x / levels[i]!)) > 5).length; expect(jumps).toBeLessThan(5);
  });
  it('dips for a moment when a higher gear goes in, without falling silent', () => { const m = new Motor(RATE, v), next = (s: number) => loud(run(m, new Float32Array(Math.round(RATE * s)))); m.rpm = v.top * .9; m.load = 1; next(1); const before = next(.05); m.shift(true); next(.06); const gap = next(.03); next(.15); expect(gap).toBeLessThan(before * .8); expect(gap).toBeGreaterThan(before * .2); expect(next(.05)).toBeGreaterThan(before * .6); });
});
