// The visit to a garage: stopping on the marks, being pushed in backwards, and driving out again.
import { describe, expect, it } from 'vitest';
import { LIMIT, REST, step } from '../../src/race/car';
import { Wheel } from '../../src/race/wheel';
import { PIT, heading, lane, near0 } from '../../src/world/circuit';
import { BAYS, DEEP, GARAGES, HALF, INSIDE, mark, middle, room } from '../../src/world/garages';

const { abs, cos, sin, atan2, PI, max, hypot } = Math, GO = { steer: 0, gas: true, brake: false }, STOP = { steer: 0, gas: false, brake: true };
const round = (a: number) => a - 2 * PI * Math.round(a / (2 * PI));
/** The corners of the car as seen from the middle of the doors: x along the lane, z out of the garage. */
function corners(p: { x: number; z: number; a: number }, n: number) { const f = room(n); return [[2.75, .9], [2.75, -.9], [-2.4, 1], [-2.4, -1]].map(([l, w]) => { const x = p.x + cos(p.a) * l! - sin(p.a) * w! - f.x, z = p.z + sin(p.a) * l! + cos(p.a) * w! - f.z; return [x * f.c + z * f.s, -x * f.s + z * f.c] as const; }); }
/** From wherever the car is called in to standing inside, then out again. Looks at every sixtieth of a second. */
function visit(w: Wheel, n: number, look: (w: Wheel) => void = () => {}) { w.box(n); let t = 0; while (w.stay && w.stay.part !== 'still' && t < 20) { w.advance(1 / 60); t += 1 / 60; look(w); } return t; }

describe('the pit building', () => {
  it('has no gaps and no overlaps, and its garages stand before the way out', () => {
    let at: number = PIT.from; for (const b of BAYS) { expect(b.c - b.w / 2).toBeCloseTo(at, 6); at = b.c + b.w / 2; } expect(at).toBeCloseTo(PIT.to, 6);
    expect(mark(0)).toBeCloseTo(PIT.box, 6); expect(mark(GARAGES.length - 1) + 2.75).toBeLessThan(-52); expect(middle(0) - 5).toBeGreaterThan(PIT.from);
  });
});

describe('a visit to a garage', () => {
  it('ends in the middle of the garage, nose to the doors, whatever way the car came', () => {
    for (let n = 0; n < GARAGES.length; n++) for (const [back, off, bent, speed] of [[0, 0, 0, 0], [12, 0, 0, 20], [30, 2.5, .1, 22], [-3, -1.5, .5, 0], [1.5, 3, -.6, 0]] as const) {
      const w = new Wheel(mark(n) - back, true); w.car.x += -heading(w.car.s)[1] * off; w.car.z += heading(w.car.s)[0] * off; w.car.off += off; w.car.a += bent; w.car.v = speed; const t = visit(w, n), f = room(n), p = w.stay!.pose;
      expect(t, `garage ${n} from ${back} m`).toBeLessThan(7.5); expect(hypot(p.x - (f.x + f.s * INSIDE), p.z - (f.z - f.c * INSIDE))).toBeLessThan(.02); expect(abs(round(p.a - atan2(f.c, -f.s)))).toBeLessThan(.001);
    }
  });
  it('never touches the door frame, the walls or the pit wall, going in or out', () => {
    for (let n = 0; n < GARAGES.length; n++) { const w = new Wheel(mark(n) - 20, true); w.car.v = 20; const look = () => { for (const [x, z] of corners(w.car, n)) { if (z < .3) expect(abs(x), `${w.stay?.part} at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBeLessThan(HALF - .05); expect(z).toBeGreaterThan(-DEEP + .3); expect(z).toBeLessThan(PIT.facade - 8.75 - .3); } };
      visit(w, n, look); w.stay!.leave(); let t = 0; while (w.stay && t < 10) { w.advance(1 / 60); t += 1 / 60; look(); } expect(w.phase).toBe('free'); expect(t).toBeLessThan(5); }
  });
  it('moves and turns smoothly, without a jump between any two pictures', () => {
    const w = new Wheel(mark(1) - 25, true); w.car.v = 22; let { x, z, a } = w.car, far = 0, turned = 0; const look = () => { const c = w.car; far = max(far, hypot(c.x - x, c.z - z)); turned = max(turned, abs(round(c.a - a))); ({ x, z, a } = c); };
    visit(w, 1, look); w.stay!.leave(); for (let i = 0; i < 400; i++) { w.press = GO; w.advance(1 / 60); look(); } expect(far).toBeLessThan((LIMIT + 1) / 60); expect(turned).toBeLessThan(.06);
  });
  it('can be called in from the road into the pits, also too fast, and brakes for it without a jump', () => {
    for (const [s, v, off] of [[-133, 22, 0], [-120, 22, .8], [-133, 38, -.6], [-126, 34, 1]] as const) { const w = new Wheel(s, true), h = heading(s); w.car.x -= h[1] * off; w.car.z += h[0] * off; w.car.off += off; w.car.v = v; const n = GARAGES.findIndex((id) => id === w.report().near); expect(n).toBeGreaterThanOrEqual(0);
      let { x, z, a, v: was } = w.car, turned = 0; const t = visit(w, n, () => { const c = w.car, d = hypot(c.x - x, c.z - z); expect(d).toBeLessThan((max(was, LIMIT) + 1) / 60); if (w.stay?.part === 'stop') { expect(was - c.v).toBeLessThan(1); expect(c.off).toBeGreaterThan(-20); expect(abs(c.off - lane(c.s, true))).toBeLessThan(1.3); } turned = max(turned, abs(round(c.a - a))); ({ x, z, a, v: was } = c); }); expect(turned, `from ${s} at ${v}`).toBeLessThan(.06); expect(t).toBeLessThan(8.5); }
  });
  it('hands the car back in the lane, along it and rolling, and the limiter holds it at 80 to the end of the pits', () => {
    for (let n = 0; n < GARAGES.length; n++) { const w = new Wheel(mark(n), true); visit(w, n); w.stay!.leave(); while (w.stay) w.advance(1 / 60); const c = w.car, h = heading(c.s); expect(c.off).toBeCloseTo(PIT.lane, 0); expect(abs(round(c.a - atan2(h[1], h[0])))).toBeLessThan(.05); expect(c.v).toBeGreaterThan(9); expect(near0(c.s)).toBeLessThan(-44);
      let top = 0; for (let i = 0; i < 90; i++) { step(c, GO); top = max(top, c.v); expect(c.hit).toBe(0); } expect(top).toBeLessThan(LIMIT * 1.01); }
  });
  it('begins by itself when a driver stops in front of a garage, but not for one who only drives through or has just set off', () => {
    const w = new Wheel(-104, true), run = (s: number, press = GO) => { w.press = press; for (let t = 0; t < s; t += 1 / 60) w.advance(1 / 60); };
    run(.2, REST); expect(w.phase).toBe('free'); run(1.1); expect(w.phase).toBe('free'); while (near0(w.car.s) < mark(1) - 4) run(1 / 60); run(1, STOP); expect(w.phase).toBe('pit'); expect(w.report().garage?.id).toBe('music');
    const past = new Wheel(-104, true); past.press = GO; for (let i = 0; i < 300; i++) { past.advance(1 / 60); expect(past.phase).toBe('free'); }
  });
  it('offers the next garage the car can still stop for, and none after the last', () => {
    const near = (s: number, v: number) => { const w = new Wheel(s, true); w.car.v = v; return w.report().near; }; expect([near(-130, 22), near(-100, 20), near(mark(0) - 3, 20), near(mark(0) - 3, 0), near(mark(3) - 15, 22), near(mark(3) - 2, 22), near(-40, 20)]).toEqual(['about', 'about', 'music', 'about', 'workshop', null, null]);
    expect(new Wheel(200, false).report().near).toBeNull(); expect(new Wheel(-125, false).report().near).toBeNull(); // on the track beside it
  });
  it('cuts the engine while the crew push, and starts it again to leave', () => {
    const w = new Wheel(mark(2) - 10, true), heard: Record<string, boolean[]> = {}; w.car.v = 15; const look = () => { const r = w.report(); if (r.garage) (heard[r.garage.part] ??= []).push(r.silent); }; visit(w, 2, look); look(); w.stay!.leave(); while (w.stay) { w.advance(1 / 60); look(); }
    expect(Object.fromEntries(Object.entries(heard).map(([k, v]) => [k, new Set(v).size === 1 && v[0]]))).toEqual({ stop: false, crew: true, in: true, still: true, fire: false, out: false });
  });
});
