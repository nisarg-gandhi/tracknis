// A visit to a garage: the car stands inside, nose to the doors, with the engine off, until the driver wants to go. Then it fires up and drives straight out, as a car leaves its box in Formula 1. Unless the driver keeps the throttle open it slows down in the bend and comes to rest in front of the next garage.
import { PIT, mix, ss } from '../world/circuit';
import { AXLE, INSIDE, room } from '../world/garages';
import { locate, type Car } from './car';

/** still: inside. fire: the engine starts. out: driving out. */
export type Part = 'still' | 'fire' | 'out';
export interface Pose { x: number; z: number; /** Direction of the nose. */ a: number; /** Speed along the nose, metres a second. */ v: number; /** Front wheels, -1..1. */ turn: number }

const { sin, cos, min, max, floor, PI, atan2 } = Math;
/** Seconds from the start of the engine until the car moves. */
export const FIRE = 1.15;
/** Metres a second squared out of the garage, and the speed it reaches there. */
const LAUNCH = 10.5, BRISK = 12.5;
/** With no foot on the throttle: how hard it slows down in the bend, and the speed that is left at the end of it. */
const EASE = 6, ROLL = 2;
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
  part: Part = 'still'; /** Seconds in this part. */ t = 0; pose!: Pose;
  /** Rear wheels turning faster than the car moves, metres a second. */
  slip = 0;
  private room; private along: number; private gone = 0;
  constructor(readonly garage: number) { this.room = room(garage); this.along = atan2(this.room.s, this.room.c); this.place(0, -INSIDE - AXLE, PI / 2, 0, 0); }
  /** Puts the car with the middle of its rear wheels at x, z of the garage. */
  private place(x: number, z: number, angle: number, v: number, turn: number) {
    const f = this.room; x += AXLE * cos(angle); z += AXLE * sin(angle); this.pose = { x: f.x + f.c * x - f.s * z, z: f.z + f.s * x + f.c * z, a: this.along + angle, v, turn };
  }
  leave() { if (this.part === 'still') { this.part = 'fire'; this.t = 0; } }
  /** Out of the garage and in the lane: whoever drives can have the car. */
  get over() { return this.part === 'out' && this.gone >= STRAIGHT + BENDS.whole; }

  /** `gas`: the driver has the throttle open. */
  advance(dt: number, gas = false) {
    this.t += dt; if (this.part === 'fire' && this.t >= FIRE) { this.part = 'out'; this.t = 0; }
    if (this.part !== 'out') return;
    // straight ahead with the rear wheels spinning, then left into the lane
    const most = gas ? BRISK : max(this.pose.v - 1.5 * EASE * dt, Math.sqrt(ROLL * ROLL + 2 * EASE * max(0, STRAIGHT + BENDS.whole - this.gone))), v = min(BRISK, most, this.pose.v + LAUNCH * dt); this.gone += v * dt; this.slip = 15 * (1 - ss(.6, 1.6, this.t));
    const d = this.gone - STRAIGHT, q = max(0, min(1, d / BENDS.whole)) * (BENDS.out.length - 1), i = min(BENDS.out.length - 2, floor(q)), a = BENDS.out[i]!, b = BENDS.out[i + 1]!, [f, l, bent] = [0, 1, 2].map(n => mix(a[n]!, b[n]!, q - i)) as [number, number, number], over = max(0, d - BENDS.whole);
    this.place(l + over, min(this.gone, STRAIGHT) - INSIDE - AXLE + f, PI / 2 - bent, v, d > 0 && d < BENDS.whole ? -min(1, d / 2, (BENDS.whole - d) / 2) : 0);
  }
  /** The car as the driving goes on with it. */
  handOver(c: Car): Car { const { x, z, a, v } = this.pose; return { ...c, x, z, a, v, vx: v * cos(a), vz: v * sin(a), turn: 0, hit: 0, swing: 0, spin: 0, scrub: 0, ...locate(x, z, c.s) }; }
}
