import { describe, expect, it } from 'vitest';
import * as c from '../../src/world/circuit';
import { Wheel } from '../../src/race/wheel';
import { AT, HOLD, SCREENS, SECONDS, mapped, run, share } from '../../src/world/drive';
const { hypot, abs, max, min } = Math;
describe('the circuit', () => {
  it('is long enough to drive and closes on itself', () => {
    expect(c.LENGTH).toBeGreaterThan(1500); expect(c.LENGTH).toBeLessThan(2000);
    const a = c.centre(0), b = c.centre(c.LENGTH - .01); expect(hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(.1);
  });
  it('has corners a wide road fits round', () => { expect(1 / max(...Array.from(c.BEND, abs))).toBeGreaterThan(12); });
  it('keeps the walls outside the road and away from other parts of the lap', () => {
    for (let i = 0; i < c.N; i++) { expect(c.walls.left[i]).toBeGreaterThan(c.ROAD + .6); expect(c.walls.right[i]).toBeGreaterThan(c.ROAD + .6); }
    for (let i = 0; i < c.N; i += 8) for (const o of [-c.walls.left[i], c.walls.right[i]]) { const p = c.beside(i * c.STEP, o); for (let j = 0; j < c.N; j += 4) { if (min(abs(i - j), c.N - abs(i - j)) * c.STEP < 45) continue; expect(hypot(p[0] - c.POINTS[j][0], p[1] - c.POINTS[j][1])).toBeGreaterThan(c.ROAD + .3); } }
  });
  it('keeps the car on the road all the way round, except in the pit lane', () => {
    for (let s = 0; s < c.LENGTH; s += 2) { expect(abs(c.lane(s))).toBeLessThan(c.ROAD - 1); const q = c.near0(s); if (q < c.PIT.in[0] || q > c.PIT.out[1]) expect(c.lane(s, true)).toBe(c.lane(s)); }
    expect(c.lane(c.PIT.box, true)).toBeCloseTo(c.PIT.lane, 5);
  });
  it('never turns the car sharply sideways', () => { let last = c.car(0, true); for (let s = 1; s <= c.LENGTH; s++) { const n = c.car(s, true); expect(last.c * n.c + last.s * n.s).toBeGreaterThan(.985); last = n; } });
});
describe('the drive', () => {
  const legs = SECONDS.map((_, i) => i), speed = (i: number, t: number) => (run(i, t + .002) - run(i, t - .002)) / (.004 * SECONDS[i]!);
  it('stops where the stops are and only ever goes forward', () => { for (const i of legs) { expect(run(i, 0)).toBeCloseTo(AT[i]!); expect(run(i, 1)).toBeCloseTo(AT[i + 1]!); expect(share(i, 1)).toBeCloseTo(1); for (let t = .01; t <= 1; t += .01) expect(run(i, t)).toBeGreaterThan(run(i, t - .01)); } });
  it('is slow in tight corners and quick on straights', () => {
    const tight: number[] = [], free: number[] = []; for (const i of legs.slice(0, 4)) for (let t = .15; t < .85; t += .01) { const b = abs(c.read(c.BEND, run(i, t))); if (b > 1 / 22) tight.push(speed(i, t)); else if (b < 1 / 400) free.push(speed(i, t)); }
    expect(max(...tight)).toBeLessThan(50); expect(max(...free)).toBeGreaterThan(70); expect(max(...free)).toBeLessThan(100);
  });
  it('pulls away and stops gently', () => { for (const i of legs.slice(0, 4)) { expect(speed(i, .01)).toBeLessThan(12); expect(speed(i, .99)).toBeLessThan(14); } });
  // Parked exactly on the first stop, the car is a hair in front of it in one picture and a hair behind in the next. That made the map and the fence blink.
  it('keeps its place on the map while the car stands still', () => {
    for (const i of [0, 1, 2, 3, 4]) { const w = new Wheel(AT[i]!, i > 3), seen: number[] = []; for (let n = 0; n < 1800; n++) { w.advance(1 / 60 + (n % 3 ? 0 : .004)); seen.push(mapped(w.view().s)); } expect(max(...seen) - min(...seen), `stop ${i}`).toBeLessThan(.001); expect(seen.at(-1)).toBeCloseTo(i, 3); }
    expect(mapped(AT[0]! - 5)).toBeGreaterThan(4.5); expect(mapped(AT[0]! + c.LENGTH + 5)).toBeCloseTo(mapped(AT[0]! + 5), 6);
  });
  it('gives longer drives more scrolling', () => { for (const i of legs) expect(SCREENS[i]).toBeCloseTo(HOLD + SECONDS[i]! / 3.4, 1); });
});
