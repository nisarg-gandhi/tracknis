import { describe, expect, it } from 'vitest';
import { STEP_S } from '../../src/race/car';
import { keep } from '../../src/race/keep';
import { TimedLap, again } from '../../src/race/lap';
import { handle } from '../../src/race/server';
import { Wheel } from '../../src/race/wheel';
import { pilot } from './pilot';

const GO = { steer: 0, gas: true, brake: false }, OFF = { steer: 0, gas: false, brake: false };
/** On the grid. `pass` lets time go by in pictures, sixty a second. */
const grid = (chance = 0) => { const w = new Wheel(-9, false, () => chance); w.timed(); return { w, pass: (s: number) => { for (let t = 0; t < s - 1e-9; t += 1 / 60) w.advance(1 / 60); }, untilGo: () => { let t = 0; while (w.phase === 'lights' && t < 20) { w.advance(1 / 60); t += 1 / 60; } return t; } }; };

describe('the start', () => {
  it('whoever holds Go never gets away, and the lights begin again once it is let go', () => {
    const { w, pass, untilGo } = grid(); w.press = GO; pass(30); expect(w.phase).toBe('lights'); expect(w.report()).toMatchObject({ early: true, lights: 0, kmh: 0, reaction: null });
    w.press = OFF; pass(1.2); expect(w.report()).toMatchObject({ early: true, lights: 0 }); pass(.8); expect(w.report()).toMatchObject({ early: false, lights: 1 }); expect(untilGo()).toBeGreaterThan(2.5); expect(w.phase).toBe('timed');
  });
  it('Go pressed while the lights are on is a false start, however short and however late', () => { for (const at of [.95, 2, 3.9]) { const { w, pass } = grid(); pass(at); expect(w.report().lights).toBeGreaterThan(0); w.press = GO; pass(1 / 60); w.press = OFF; expect(w.report()).toMatchObject({ phase: 'lights', early: true, lights: 0 }); pass(1); expect(w.phase).toBe('lights'); } });
  it('before the first light Go may still be down, and blipped', () => { const { w, pass, untilGo } = grid(); w.press = GO; pass(.7); expect(w.report().early).toBe(false); w.press = OFF; untilGo(); expect(w.phase).toBe('timed'); });
  it('a new lap forgets the false start', () => { const { w, pass } = grid(); pass(2); w.press = GO; pass(.1); w.press = OFF; w.timed(); expect(w.report().early).toBe(false); });
  it('the last light stays on for a different time every lap', () => { const a = grid(0).untilGo(), b = grid(.999).untilGo(); expect(a).toBeGreaterThan(3.9); expect(b - a).toBeGreaterThan(1.9); expect(b).toBeLessThan(6.2); });
  it('the reaction is measured from the lights, and is part of the lap', () => {
    const { w, pass, untilGo } = grid(); untilGo(); expect(w.report().reaction).toBeNull(); pass(.25); w.press = GO; pass(.1); const r = w.report(); expect(r.reaction).toBeGreaterThan(230); expect(r.reaction).toBeLessThan(285); expect(r.ms).toBeGreaterThan(r.reaction!); pass(1); w.press = OFF; pass(.3); w.press = GO; pass(.1); expect(w.report().reaction).toBe(r.reaction);
  });
  it('even a press right after the lights comes after them', () => { for (let k = 0; k < 9; k++) { const w = new Wheel(-9, false, () => k / 90); w.timed(); while (w.phase === 'lights') w.advance(1 / 144); w.press = GO; for (let n = 0; n < 9; n++) w.advance(1 / 144); expect(w.lap!.reaction).toBeGreaterThan(0); } });
  it('the board takes no lap that began with Go down', async () => {
    const lap = (early: boolean) => { const l = new TimedLap(), press = pilot({ late: 14, brave: .85 }); while (!l.over) { const p = press(l.car); l.go(early && l.steps < 14 ? GO : p); } return l; };
    const post = (tape: number[]) => handle(new Request('http://x/api/laps', { method: 'POST', body: JSON.stringify({ rules: 3, driver: '00000000-0000-4000-8000-000000000001', code: 'NIS', tape }) }), store, 'x'), store = keep();
    const cheat = lap(true), fair = lap(false); expect(cheat.reaction).toBe(0); expect(fair.reaction).toBe(Math.round(14 * STEP_S * 1000)); expect(again(fair.tape)!.reaction).toBe(fair.reaction);
    const no = await post(cheat.tape); expect(no.status).toBe(409); expect(await no.json()).toEqual({ why: 'rules' }); expect((await post(fair.tape)).status).toBe(200);
  });
});
