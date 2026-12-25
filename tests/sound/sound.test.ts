/// <reference types="node" />
import { existsSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MUSIC } from '../../src/data/music';
import { GEARS, IDLE, SHIFT, pick, revs } from '../../src/race/gears';
import { REST, STEP_S, park, step } from '../../src/race/car';
import { Wheel } from '../../src/race/wheel';
import { Motor, VOICES } from '../../src/sound/motor';
import { ROUND, TRACKS, lengthOf, notesIn, rounds } from '../../tools/music/tracks';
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
    const ups: number[] = []; drive({ gas: true }, (v) => v > 290, () => { ups.push(t - was); was = t; }); expect(ups).toHaveLength(GEARS.length - 1); for (const s of ups) expect(s).toBeGreaterThan(.9);
    // from top speed to walking pace: two or three changes, not one after the other in a rush; and lifting for a moment changes nothing
    const downs: number[] = []; drive({ brake: true }, (v) => v < 40, () => { downs.push(t - was); was = t; }); expect(downs.length).toBeLessThanOrEqual(3); for (const s of downs.slice(1)) expect(s).toBeGreaterThan(.79);
    expect(pick(3, 199, 9)).toBe(3); expect(pick(3, 190, 9)).toBe(3); expect(pick(4, 90, 9)).toBe(2); expect(pick(4, 90, .1)).toBe(4); expect(pick(2, -3, 9)).toBe(0); expect(pick(0, 0, 0)).toBe(1);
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
describe.each(VOICES)('$name', (v) => {
  const RATE = 44100, play = (k: number, load: number, seconds = 1.2) => { const m = new Motor(RATE, v), n = Math.round(RATE * seconds); m.rpm = v.idle + (v.top - v.idle) * k; m.load = load; return run(m, new Float32Array(n)).slice(-RATE / 4); };
  const loud = (d: Float32Array) => Math.sqrt(d.reduce((s, x) => s + x * x, 0) / d.length);
  it('is a V8 or a V10 with half its cylinders on each side', () => { expect([8, 10]).toContain(v.fires.length); expect(v.side.filter((s) => s === 1)).toHaveLength(v.fires.length / 2); expect(new Set(v.fires).size).toBe(v.fires.length); expect(Math.max(...v.fires)).toBeLessThan(720); });
  it('stays deep: flat out it fires less than 600 times a second, and little lies above 2 kHz', () => {
    expect(v.top / 120 * v.fires.length).toBeLessThan(600); const d = play(1, 1); let low = 0, high = 0; for (let f = 30; f < 12000; f += 9) { const p = at(d, f, RATE) ** 2; if (f < 2000) low += p; else high += p; } expect(high / (low + high)).toBeLessThan(.12); });
  it('is louder with the throttle open, never clips, and sounds the same every time', () => { const open = play(.8, 1), shut = play(.8, 0); expect(loud(open)).toBeGreaterThan(loud(shut) * 1.3); for (const d of [open, shut, play(0, 0)]) { expect(loud(d)).toBeGreaterThan(.01); expect(d.every((x) => Math.abs(x) < .9)).toBe(true); } expect(play(.8, 1)).toEqual(open); });
  it('swells as it climbs, and lifting off is not a burst', () => {
    const m = new Motor(RATE, v), at = (k: number, load: number, s: number) => { m.rpm = v.idle + (v.top - v.idle) * k; m.load = load; run(m, new Float32Array(Math.round(RATE * s))); return loud(run(m, new Float32Array(Math.round(RATE * .2)))); };
    const low = at(.3, 1, .6), high = at(.95, 1, .6); expect(high).toBeGreaterThan(low * 1.12);
    const levels: number[] = []; m.load = 0; m.rpm = v.idle + (v.top - v.idle) * .8; for (let i = 0; i < 40; i++) levels.push(loud(run(m, new Float32Array(Math.round(RATE * .05))))); const jumps = levels.slice(1).filter((x, i) => Math.abs(20 * Math.log10(x / levels[i]!)) > 5).length; expect(jumps).toBeLessThan(5);
  });
  it('dips for a moment when a higher gear goes in, without falling silent', () => { const m = new Motor(RATE, v), next = (s: number) => loud(run(m, new Float32Array(Math.round(RATE * s)))); m.rpm = v.top * .9; m.load = 1; next(1); const before = next(.05); m.shift(true); next(.06); const gap = next(.03); next(.15); expect(gap).toBeLessThan(before * .8); expect(gap).toBeGreaterThan(before * .2); expect(next(.05)).toBeGreaterThan(before * .6); });
});

describe('the songs', () => {
  it.each(TRACKS)('$id: notes are in key, in order, and the same every time', (t) => {
    // every note has to belong to one major scale, and the scale is found from the notes
    const all = Array.from({ length: rounds(t) }, (_, r) => notesIn(t, r)), tones = new Set(all.flat().filter((n) => !['kick', 'snare', 'hat'].includes(n.voice)).map((n) => n.pitch % 12));
    expect([...Array(12).keys()].some((k) => [...tones].every((p) => [0, 2, 4, 5, 7, 9, 11].includes((p - k + 12) % 12)))).toBe(true);
    all.forEach((notes, r) => { expect(notes.length).toBeGreaterThan(20); expect(notesIn(t, r)).toEqual(notes); notes.forEach((n, i) => { expect(n.t).toBeGreaterThanOrEqual(r * ROUND); expect(n.t).toBeLessThan((r + 1) * ROUND); expect(n.v).toBeGreaterThan(0); expect(n.v).toBeLessThan(1.2); if (i) expect(n.t).toBeGreaterThanOrEqual(notes[i - 1]!.t); }); });
  });
  it('are all there, named with their real length, and small', () => {
    expect(MUSIC.map((m) => m.id)).toEqual(TRACKS.map((t) => t.id));
    for (const m of MUSIC) { const s = Math.round(lengthOf(TRACKS.find((t) => t.id === m.id)!) + 4.5), file = `public/music/${m.id}.mp3`; expect(m.time).toBe(`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`); expect(existsSync(file)).toBe(true); expect(statSync(file).size).toBeLessThan(2.6e6); }
  });
});
