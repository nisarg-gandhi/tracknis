import { describe, expect, it } from 'vitest';
import { Crew, LIMBS, type Stood } from '../../src/race/crew';
import { Wheel } from '../../src/race/wheel';
import { mark, room } from '../../src/world/garages';
import { PIT, beside, heading } from '../../src/world/circuit';

const STEP = 1 / 60, sees = (n: number, w: Wheel): Stood => { const f = room(n), v = w.view(), dx = v.x - f.x, dz = v.z - f.z; return { x: f.c * dx + f.s * dz, z: -f.s * dx + f.c * dz, a: v.a - Math.atan2(f.s, f.c) }; };
/** A whole visit, with a look at the crew after every step. */
function visit(n: number, look: (crew: Crew, car: Stood, part: string | null, t: number) => void, hurried = false) {
  const w = new Wheel(mark(n), true), crew = new Crew(), h = heading(mark(n)), p = beside(mark(n), PIT.lane); expect(Math.hypot(...h)).toBeCloseTo(1); expect(p).toHaveLength(2); w.approach(n); let since = 0, inside = 0;
  for (let t = 0; t < 20 && (w.view().stay || t < 1); t += STEP) { if (hurried) w.hurry(); w.advance(STEP); const s = w.view().stay; if (!s) break; const more = s.since - since; since = s.since; crew.step(more > STEP ? more : STEP, s.part, sees(n, w)); look(crew, sees(n, w), s.part, t); if (s.part === 'still' && (inside += STEP) > 3) w.leave(); }
}

describe('the crew of a garage', () => {
  it.each([0, 1, 2, 3])('garage %i: nobody stands in the car, runs into a wall or jumps', (n) => {
    let was: number[][] | null = null, touched = 0;
    visit(n, (crew, car, part) => {
      const now = crew.people.map((p) => [p.x, p.z]);
      for (const [i, [x, z]] of now.entries()) {
        const dx = x! - car.x, dz = z! - car.z, ahead = Math.cos(car.a) * dx + Math.sin(car.a) * dz, side = -Math.sin(car.a) * dx + Math.cos(car.a) * dz;
        expect(Math.abs(side) > .98 || ahead > 2.9 || ahead < -2.6, `person ${i} in the car while ${part}: ${ahead.toFixed(2)}, ${side.toFixed(2)}`).toBe(true);
        if (z! < -.4) { expect(Math.abs(x!)).toBeLessThan(4.3); expect(z!).toBeGreaterThan(-8.7); }
        if (was) expect(Math.hypot(x! - was[i]![0]!, z! - was[i]![1]!), `person ${i} jumps while ${part}`).toBeLessThan(.16);
      }
      was = now; if (part === 'in' && crew.people.every((p) => p.on)) touched++;
    });
    expect(touched * STEP).toBeGreaterThan(1.6); // all four have their hands on it for most of the way
  });
  it('bodies stay whole: feet above the floor, hands where they hold the car, no stretched arms or legs', () => {
    visit(0, (crew, car, part) => {
      const limbs = crew.limbs(car, 1, 0); expect(limbs).toHaveLength(4 * LIMBS);
      for (const [k, l] of limbs.entries()) { for (const v of [...l.a, ...l.b]) expect(Number.isFinite(v)).toBe(true); expect(Math.min(l.a[1] - l.ra, l.b[1] - l.rb)).toBeGreaterThan(-.03); const long = Math.hypot(...l.a.map((v, i) => v - l.b[i]!)); if (k % LIMBS > 2) expect(long).toBeLessThan(.45); }
      if (part === 'in') crew.people.forEach((p, i) => { if (p.held < .97) return; const wrist = limbs[i * LIMBS + 5]!.b, d = Math.hypot(wrist[0] - car.x, wrist[2] - car.z); expect(d).toBeLessThan(2.75); expect(wrist[1]).toBeGreaterThan(.6); });
    });
  });
  it('keeps up when the visitor is in a hurry', () => { let last = 0; visit(1, (crew, car, part) => { if (part === 'still' && !last) last = Math.max(...crew.people.map((p) => Math.hypot(p.x - car.x, p.z - car.z))); }, true); expect(last).toBeLessThan(6); });
});
