// The visit to a garage: who may go in, sitting inside, and driving out again.
import { describe, expect, it } from 'vitest';
import { LIMIT, park, step } from '../../src/race/car';
import { Wheel } from '../../src/race/wheel';
import { LENGTH, PIT, beside, heading, lane, near0 } from '../../src/world/circuit';
import { BAYS, DEEP, GARAGES, HALF, INSIDE, boxAt, mark, middle, room } from '../../src/world/garages';

const { abs, cos, sin, atan2, PI, max, hypot } = Math, GO = { steer: 0, gas: true, brake: false };
const round = (a: number) => a - 2 * PI * Math.round(a / (2 * PI));
/** The corners of the car as seen from the middle of the doors: x along the lane, z out of the garage. */
function corners(p: { x: number; z: number; a: number }, n: number) { const f = room(n); return [[2.75, .9], [2.75, -.9], [-2.4, 1], [-2.4, -1]].map(([l, w]) => { const x = p.x + cos(p.a) * l! - sin(p.a) * w! - f.x, z = p.z + sin(p.a) * l! + cos(p.a) * w! - f.z; return [x * f.c + z * f.s, -x * f.s + z * f.c] as const; }); }
/** Out of a garage, looking at every sixtieth of a second. Gives the seconds it took. */
function out(w: Wheel, look: (w: Wheel) => void = () => {}, gas = true) { w.leave(); w.press = { ...GO, gas }; let t = 0; while (w.stay && t < 10) { w.advance(1 / 60); t += 1 / 60; look(w); } return t; }
const inside = (n: number) => { const w = new Wheel(mark(n), true); w.enter(n); return w; };

describe('the pits', () => {
  it('have no gaps and no overlaps between the bays, and room before the first garage', () => {
    let at: number = PIT.from; for (const b of BAYS) { expect(b.c - b.w / 2).toBeCloseTo(at, 6); at = b.c + b.w / 2; } expect(at).toBeCloseTo(PIT.to, 6);
    expect(mark(0)).toBeCloseTo(PIT.box, 6); expect(middle(0) - 5).toBeGreaterThan(PIT.from); expect(mark(GARAGES.length - 1) + 2.75).toBeLessThan(PIT.over[0]);
  });
  it('have one way in and one way out: nobody gets through the wall in between', () => {
    for (let s = PIT.from + 6; s < PIT.to - 18; s += 3) { const c = park(s, true), h = heading(s), [x, z] = beside(s, -12); Object.assign(c, { x, z, off: -12, a: atan2(h[1], h[0]) + .7, v: 14 }); c.vx = 14 * cos(c.a); c.vz = 14 * sin(c.a); let hit = 0;
      for (let i = 0; i < 70 && near0(c.s) < PIT.to - 3; i++) { step(c, GO); hit = max(hit, c.hit); expect(c.off, `from ${s}, at ${near0(c.s).toFixed(1)}`).toBeLessThan(-8.5); } expect(hit, `from ${s}`).toBeGreaterThan(0); }
    expect(lane(PIT.to, true)).toBeLessThan(-9); expect(abs(lane(PIT.out[1] + 1, true))).toBeLessThan(4);
  });
});

describe('a visit to a garage', () => {
  it('is offered only to a car inside that pit box', () => {
    const near = (s: number, off = PIT.lane, v = 0) => { const w = new Wheel(s, true), [x, z] = beside(s, off); Object.assign(w.car, { x, z, off, v }); return w.report().near; };
    GARAGES.forEach((id, n) => { expect([near(mark(n)), near(mark(n) - 3.5), near(mark(n) + 3.5, PIT.lane, 20)]).toEqual([id, id, id]); expect([near(mark(n) - 5), near(mark(n) + 5), near(mark(n), -12)]).toEqual([null, null, null]); });
    expect([near(-130), near(-105), near(-30), near(20)]).toEqual([null, null, null, null]); expect(new Wheel(mark(1), false).report().near).toBeNull(); // on the track beside it
    expect(boxAt(LENGTH + mark(2), PIT.lane)).toBe(2);
    expect([-108, mark(GARAGES.length - 1) - 5, mark(GARAGES.length - 1) + 5, 20].map((s) => new Wheel(s, true).report().ahead)).toEqual([true, true, false, false]);
  });
  it('never begins by itself, however long the car stands in a box', () => {
    for (let n = 0; n < GARAGES.length; n++) { const w = new Wheel(mark(n), true); for (let i = 0; i < 600; i++) w.advance(1 / 60); expect(w.phase).toBe('free'); expect(w.stay).toBeNull(); }
  });
  it('starts right inside, in the middle, nose to the doors, and stays until the driver wants to go', () => {
    for (let n = 0; n < GARAGES.length; n++) { const w = inside(n), f = room(n), look = () => { const p = w.stay!.pose; expect(w.stay!.part).toBe('still'); expect(hypot(p.x - (f.x + f.s * INSIDE), p.z - (f.z - f.c * INSIDE))).toBeLessThan(.02); expect(abs(round(p.a - atan2(f.c, -f.s)))).toBeLessThan(.001); };
      look(); expect(w.report().garage).toEqual({ id: GARAGES[n], part: 'still', inside: true }); w.press = GO; for (let i = 0; i < 300; i++) w.advance(1 / 60); look(); }
  });
  it('never touches the door frame, the walls or the pit wall on the way out', () => {
    for (let n = 0; n < GARAGES.length; n++) { const w = inside(n), t = out(w, () => { for (const [x, z] of corners(w.car, n)) { if (z < .3) expect(abs(x), `${w.stay?.part} at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBeLessThan(HALF - .05); expect(z).toBeGreaterThan(-DEEP + .3); expect(z).toBeLessThan(PIT.facade - 8.75 - .3); } }); expect(w.phase).toBe('free'); expect(t).toBeLessThan(5); }
  });
  it('moves and turns smoothly on the way out, without a jump between any two pictures', () => {
    const w = inside(1); let { x, z, a } = w.car, far = 0, turned = 0; const look = () => { const c = w.car; far = max(far, hypot(c.x - x, c.z - z)); turned = max(turned, abs(round(c.a - a))); ({ x, z, a } = c); };
    out(w, look); while (near0(w.car.s) < PIT.to - 3) { w.press = GO; w.advance(1 / 60); look(); } expect(far).toBeLessThan((LIMIT + 1) / 60); expect(turned).toBeLessThan(.06);
  });
  it('hands the car back in the lane, along it and rolling, and the limiter holds it at 80 to the end of the pits', () => {
    for (let n = 0; n < GARAGES.length; n++) { const w = inside(n); out(w); const c = w.car, h = heading(c.s); expect(c.off).toBeCloseTo(PIT.lane, 0); expect(abs(round(c.a - atan2(h[1], h[0])))).toBeLessThan(.05); expect(c.v).toBeGreaterThan(9); expect(near0(c.s)).toBeLessThan(-44);
      let top = 0; for (let i = 0; i < 90; i++) { step(c, GO); top = max(top, c.v); expect(c.hit).toBe(0); } expect(top).toBeLessThan(LIMIT * 1.01); }
  });
  it('rolls to a stop in front of the next garage when nobody touches the throttle, so that one can be visited too', () => {
    for (let n = 0; n < GARAGES.length; n++) { const w = inside(n); let was = 0, hard = 0; const t = out(w, () => { hard = max(hard, was - w.car.v); was = w.car.v; }, false); expect(t).toBeLessThan(6); expect(hard).toBeLessThan(.2);
      for (let i = 0; i < 300; i++) w.advance(1 / 60); expect(w.car.v).toBe(0); expect(w.report().near).toBe(GARAGES[n + 1] ?? null); expect(w.report().ahead).toBe(n < GARAGES.length - 2); }
    // letting go of the throttle half way does not make it jump either
    const w = inside(0); let was = 0, hard = 0; w.leave(); for (let i = 0; i < 400; i++) { w.press = { ...GO, gas: i < 150 }; w.advance(1 / 60); hard = max(hard, was - w.car.v); was = w.car.v; } expect(hard).toBeLessThan(.2);
  });
  it('has the engine off inside, and starts it to leave', () => {
    const w = inside(2), heard: Record<string, boolean[]> = {}, look = () => { const r = w.report(); if (r.garage) (heard[r.garage.part] ??= []).push(r.silent); }; look(); out(w, look);
    expect(Object.fromEntries(Object.entries(heard).map(([k, v]) => [k, new Set(v).size === 1 && v[0]]))).toEqual({ still: true, fire: false, out: false });
  });
});
