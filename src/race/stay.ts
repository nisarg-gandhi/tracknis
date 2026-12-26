// A visit to a garage, from the moment the car is called in until it is back in the pit lane. The car is moved along here, nobody steers it.
// It goes as it does in Formula 1: it stops on its marks, the engine is cut, the crew swing the back round and push it in, and later it drives straight out.
import { PIT, beside, heading, lane, mix, near0, ss } from '../world/circuit';
import { AXLE, INSIDE, mark, room } from '../world/garages';
import { LIMIT, locate, type Car } from './car';

/** stop: braking for the marks. crew: standing on them, engine off. in: being pushed. still: inside. fire: the engine starts. out: driving out. */
export type Part = 'stop' | 'crew' | 'in' | 'still' | 'fire' | 'out';
export interface Pose { x: number; z: number; /** Direction of the nose. */ a: number; /** Speed along the nose, metres a second; below zero while it is pushed back. */ v: number; /** Front wheels, -1..1. */ turn: number }

const { abs, sin, cos, min, max, sqrt, PI, atan2 } = Math;
const round = (a: number) => a - 2 * PI * Math.round(a / (2 * PI));
/** Seconds. */
export const CREW = .9, PUSH = 3.4, FIRE = 1.5;
/** Metres a second squared: braking for the marks, pulling away for them from standstill, and out of the garage. The last is the speed it reaches there. */
const BRAKE = 24, ROLL = 12, LAUNCH = 10, BRISK = 12.5;
/** Where the lane runs, metres from the doors. */
const LANE = PIT.facade + PIT.lane;

/** The way out for the rear wheels, once they have rolled straight ahead for a bit: a bend to the left that starts and ends gently. In steps of 5 cm: forward, along the lane, direction. */
const BENDS = (() => {
  const step = .05, ease = 3, tight = 1 / 6.4, whole = PI / 2 / tight + ease, out: [number, number, number][] = [[0, 0, 0]]; let f = 0, l = 0, a = 0;
  for (let d = 0; d < whole; d += step) { a += tight * min(1, d / ease, max(0, whole - d) / ease) * step; f += cos(a) * step; l += sin(a) * step; out.push([f, l, a]); }
  return { step, whole, out, forward: f };
})();
const STRAIGHT = LANE + INSIDE + AXLE - BENDS.forward;

export class Stay {
  part: Part = 'stop'; /** Seconds in this part, and since the car stopped on its marks. */ t = 0; since = 0;
  /** From 0 to 1 while the car is pushed in. */
  get pushed() { return this.part === 'in' ? min(1, this.t / PUSH) : this.part === 'stop' || this.part === 'crew' ? 0 : 1; }
  /** Rear wheels turning faster than the car moves, metres a second. */
  slip = 0;
  /** Someone cannot wait: everything up to standing inside goes this much faster. */
  private haste = 1;
  private room; private along: number; private from: { s: number; off: number; bent: number }; private s: number; private off: number; private front: [number, number] = [0, 0]; private angle = 0; private gone = 0;
  constructor(public pose: Pose, at: { s: number; off: number }, readonly garage: number) {
    this.room = room(garage); this.along = atan2(this.room.s, this.room.c); this.s = at.s; this.off = at.off;
    const h = heading(at.s); this.from = { ...at, bent: 0 }; this.from.bent = round(pose.a - atan2(h[1], h[0]) - (this.left > 2 ? this.slant(at.s) : 0)); if (this.left < .4) this.stopped();
  }
  /** Metres to the marks. */
  private get left() { return near0(mark(this.garage) - this.s); }
  private set(part: Part) { this.part = part; this.t = 0; }
  private stopped() {
    // from here on everything is measured from the middle of the doors
    const { pose: p, room: f } = this, x = p.x - f.x, z = p.z - f.z; this.pose = { ...p, v: 0 }; this.angle = round(p.a - this.along);
    this.front = [x * f.c + z * f.s + AXLE * cos(this.angle), -x * f.s + z * f.c + AXLE * sin(this.angle)]; this.since = 0; this.set('crew');
  }
  /** Puts the car where a point of it stands at x, z of the garage, `ahead` metres in front of its middle. */
  private place(x: number, z: number, ahead: number, angle: number, v: number, turn: number) {
    const f = this.room; x -= ahead * cos(angle); z -= ahead * sin(angle); this.pose = { x: f.x + f.c * x - f.s * z, z: f.z + f.s * x + f.c * z, a: this.along + angle, v, turn };
  }
  hurry() { if (this.part !== 'fire' && this.part !== 'out') this.haste = 2.6; }
  /** Someone who wants to leave before the car is inside goes out as soon as it is. */
  away = false;
  leave() { this.away = true; this.hurry(); }
  /** Out of the garage and in the lane: whoever drives can have the car. */
  get over() { return this.part === 'out' && this.gone >= STRAIGHT + BENDS.whole; }

  advance(dt: number) {
    if (this.part === 'stop' || this.part === 'crew' || this.part === 'in') dt *= this.haste;
    this.t += dt; if (this.part !== 'stop') this.since += dt;
    if (this.part === 'stop') this.brake(dt);
    else if (this.part === 'crew') { if (this.t >= CREW) this.set('in'); }
    else if (this.part === 'in') this.push(dt);
    else if (this.part === 'still' && this.away) this.set('fire');
    else if (this.part === 'still') this.pose = { ...this.pose, v: 0, turn: this.pose.turn * Math.exp(-dt * 3) };
    else if (this.part === 'fire') { if (this.t >= FIRE) { this.gone = 0; this.set('out'); } }
    else this.drive(dt);
  }
  /** Metres beside the middle of the road, on the way to the marks: over to the line that leads into the pit lane, but no further than a car can go in the metres it has. */
  private across(s: number) {
    const { from } = this, whole = max(.01, near0(mark(this.garage) - from.s)), rest = from.off - lane(from.s, true), gone = max(0, min(1, near0(s - from.s) / whole));
    return lane(s, true) + rest * (1 - min(1, .3 * whole / max(.01, abs(rest))) * ss(0, 1, gone));
  }
  /** How much that line points away from the road at a place. */
  private slant(s: number) { const e = .5, a = max(this.from.s, s - e), b = s + e; return atan2(this.across(b) - this.across(a), b - a); }
  /** To the marks: down to the pit lane's speed, and at the end hard on the brakes. */
  private brake(dt: number) {
    const left = this.left, now = max(this.pose.v, 0), v = min(now > LIMIT ? max(LIMIT, now - BRAKE * dt) : min(LIMIT, now + ROLL * dt), sqrt(2 * BRAKE * max(0, left)) + .05), whole = max(.01, near0(mark(this.garage) - this.from.s));
    this.s += min(v * dt * cos(this.slant(this.s)), left); this.off = this.across(this.s);
    const u = 1 - this.left / whole, h = heading(this.s), p = beside(this.s, this.off), a = atan2(h[1], h[0]) + this.slant(this.s) * (whole > 2 ? 1 : 0) + this.from.bent * (1 - ss(0, .7, u));
    this.pose = { x: p[0], z: p[1], a, v, turn: max(-1, min(1, round(a - this.pose.a) / max(dt * v, .01) * 3)) };
    if (this.left < .02) this.stopped();
  }
  /** Backwards into the garage. The back swings round first, on a trolley, while the front wheels stay almost where they are; then it goes straight in. */
  private push(dt: number) {
    const u = min(1, this.t / PUSH), roll = ss(.10, 1, u), swing = ss(0, .62, u), [x0, z0] = this.front, angle = mix(this.angle, PI / 2, swing), x = mix(x0, 0, ss(.1, .75, u)), z = mix(z0, AXLE - INSIDE, roll), was = this.pose;
    this.place(x, z, AXLE, angle, 0, -.8 * ss(0, .1, u) * (1 - ss(.35, .62, u)));
    this.pose.v = ((this.pose.x - was.x) * cos(this.pose.a) + (this.pose.z - was.z) * sin(this.pose.a)) / max(dt, 1e-4); if (u >= 1) { this.pose.v = 0; this.set('still'); }
  }
  /** Out of the garage: straight ahead with the rear wheels spinning, then left into the lane. */
  private drive(dt: number) {
    const v = min(BRISK, this.pose.v + LAUNCH * dt); this.gone += v * dt; this.slip = 15 * (1 - ss(.25, 1.15, this.t));
    const d = this.gone - STRAIGHT, q = max(0, min(1, d / BENDS.whole)) * (BENDS.out.length - 1), i = min(BENDS.out.length - 2, Math.floor(q)), a = BENDS.out[i]!, b = BENDS.out[i + 1]!, [f, l, bent] = [0, 1, 2].map(n => mix(a[n]!, b[n]!, q - i)) as [number, number, number], over = max(0, d - BENDS.whole);
    this.place(l + over, min(this.gone, STRAIGHT) - INSIDE - AXLE + f, -AXLE, PI / 2 - bent, v, d > 0 && d < BENDS.whole ? -min(1, d / 2, (BENDS.whole - d) / 2) : 0);
  }
  /** The car as the driving goes on with it. */
  handOver(c: Car): Car { const { x, z, a, v } = this.pose; return { ...c, x, z, a, v, vx: v * cos(a), vz: v * sin(a), turn: 0, hit: 0, swing: 0, spin: 0, scrub: 0, ...locate(x, z, c.s) }; }
}
