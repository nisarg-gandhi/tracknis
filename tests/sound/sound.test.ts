/// <reference types="node" />
import { existsSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MUSIC } from '../../src/data/music';
import { GEARS, IDLE, SHIFT, revs } from '../../src/race/gears';
import { Wheel } from '../../src/race/wheel';
import { ROUND, TRACKS, lengthOf, notesIn, rounds } from '../../tools/music/tracks';
import { pilot } from '../race/pilot';

describe('the engine', () => {
  it('climbs through a gear and drops when the next one goes in', () => {
    GEARS.forEach((top, i) => { const from = GEARS[i - 1] ?? 0; expect(revs(top, i + 1, true)).toBeCloseTo(SHIFT); if (i) { expect(revs(from + 1, i + 1, true)).toBeLessThan(SHIFT * .92); expect(revs(from + 1, i + 1, true)).toBeGreaterThan(SHIFT * .6); } });
  });
  it('never stalls, never screams, and bites when pulling away', () => {
    for (let g = 0; g <= 8; g++) for (const v of [0, 5, 60, 200, 400]) for (const gas of [true, false]) { const r = revs(v, g, gas); expect(r).toBeGreaterThanOrEqual(IDLE); expect(r).toBeLessThanOrEqual(SHIFT + 300); }
    expect(revs(0, 1, true)).toBeGreaterThan(revs(0, 1, false) + 2000);
  });
  it('hears what the car does on a whole lap', () => {
    const w = new Wheel(-9, false, () => 0), press = pilot({ late: 14, brave: .85 }); w.timed(); w.press = { steer: 0, gas: true, brake: false }; w.advance(1 / 60);
    expect(w.report()).toMatchObject({ phase: 'lights', gas: true, kmh: 0 }); // the throttle can be blipped on the grid
    let slid = 0, n = 0, top = 0; while (w.phase !== 'done' && n++ < 120 * 90) { w.press = w.phase === 'lights' ? { steer: 0, gas: false, brake: false } : press(w.car); w.advance(1 / 120); const r = w.report(); for (const x of [r.kerb, r.slide]) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(1); } slid = Math.max(slid, r.slide); top = Math.max(top, r.gear); }
    expect(w.phase).toBe('done'); expect(slid).toBeGreaterThan(.3); expect(top).toBeGreaterThanOrEqual(5); expect(top).toBeLessThanOrEqual(8); expect(w.report().gas).toBe(false);
  });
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
