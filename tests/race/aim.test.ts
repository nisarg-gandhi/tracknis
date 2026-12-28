import { describe, expect, it } from 'vitest';
import { aim } from '../../src/race/aim';
import { STEP_S, park, step, type Car, type Pedals } from '../../src/race/car';
import { replay } from '../../src/race/lap';
import { Wheel } from '../../src/race/wheel';
import { beside, heading } from '../../src/world/circuit';
import { novice, pilot } from './pilot';

/** A whole timed lap at the wheel of the page. `raw`: the keys go to the car as they are, as it was before. */
function lap(press: (c: Car) => Pedals, raw = false) {
  const w = new Wheel(-9, false, () => 0); w.timed(); while (w.phase === 'lights') w.advance(STEP_S);
  let walls = 0, quiet = 99, n = 0; while (w.phase === 'timed' && n++ < 180 / STEP_S) { w.press = press(w.car); if (raw) w.lap!.go(w.press); else w.advance(STEP_S); if (raw && w.lap!.over) break; if (w.car.hit > .4) { if (quiet > 60) walls++; quiet = 0; } else quiet++; }
  return { walls, ms: w.lap?.ms ?? 180_000, tape: w.lap?.tape ?? [] };
}
/** Where the nose points, seen along the road: right is more than 0. */
const across = (c: Car) => { const h = heading(c.s), d = c.a - Math.atan2(h[1], h[0]); return d - 2 * Math.PI * Math.round(d / (2 * Math.PI)); };
/** On the straight at the first project, at 180 km/h. */
const rolling = (v = 50) => { const c = park(STRAIGHT); c.vx = Math.cos(c.a) * v; c.vz = Math.sin(c.a) * v; c.v = v; return c; };
const STRAIGHT = 432;

describe('help at the wheel', () => {
  const now = lap(novice()), before = lap(novice(), true);
  it('keeps a careful newcomer off the walls, who used to go from one to the other', () => { expect(before.walls).toBeGreaterThan(20); expect(now.walls).toBeLessThan(4); expect(now.ms).toBeLessThan(before.ms * .75); });
  it('does not drive for anybody: with no hands at the wheel the corners end in the wall', () => { expect(lap(novice(false)).walls).toBeGreaterThan(8); });
  it('costs a good driver nothing', () => { for (const skill of [{ late: 8, brave: 1.15 }, { late: 12, brave: 1 }, { late: 14, brave: .85 }]) expect(lap(pilot(skill)).ms).toBeLessThan(lap(pilot(skill), true).ms + 60); });
  it('is as kind to a newcomer who tilts the phone, whether they do it a little or a lot, with quiet hands or not', () => { for (const tilts of [{ strong: 12, shake: 1 }, { strong: 20, shake: 3 }, { strong: 30, shake: 3 }]) { const l = lap(novice(true, tilts)); expect(l.walls).toBeLessThan(4); expect(l.ms).toBeLessThan(now.ms * 1.08); expect(replay(l.tape)).toBe(l.ms); } });
  it('straightens the car after a short press, and does not turn it further than a lane change while a key is held', () => {
    for (const side of [-8, 8]) {
      const c = rolling(); let most = 0; for (let n = 0; n < 18; n++) step(c, { steer: aim(c, side), gas: true, brake: false }); for (let n = 0; n < 100; n++) { step(c, { steer: aim(c, 0), gas: true, brake: false }); }
      expect(Math.abs(across(c))).toBeLessThan(.03); expect(c.hit).toBe(0);
      const d = rolling(40); for (let n = 0; n < 45; n++) { step(d, { steer: aim(d, side), gas: true, brake: false }); most = Math.max(most, Math.abs(across(d))); } expect(most).toBeGreaterThan(.12); expect(most).toBeLessThan(.36); }
  });
  it('leaves the wheel alone when slow, in the pits and when the car stands across the road', () => {
    for (const asked of [-8, -3, 0, 5, 8]) { expect(aim(rolling(6), asked)).toBe(asked); const c = rolling(); c.a += 1.6; expect(aim(c, asked)).toBe(asked); const p = park(-60, true), [x, z] = beside(-60, -16.8); Object.assign(p, { x, z, off: -16.8, v: 20 }); expect(aim(p, asked)).toBe(asked); }
  });
  it('is part of the tape, so the board works out the same time', () => { expect(now.ms).toBeLessThan(180_000); expect(replay(now.tape)).toBe(now.ms); expect(now.tape.length).toBeLessThan(6000); });
});
