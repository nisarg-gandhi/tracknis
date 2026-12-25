// A visitor at the wheel: free driving, the start lights, the timed lap, and slowing down after it. Knows nothing about the page or the picture.
import type { Driven } from '../stage/stage';
import { LENGTH, STAGE, near0 } from '../world/circuit';
import { REST, STEP_S, grid, inPit, park, step, type Car, type Pedals } from './car';
import { TimedLap } from './lap';

/** free: just driving. lights: waiting on the grid. timed: the clock runs. done: over the line, the car slows down by itself. */
export type Phase = 'free' | 'lights' | 'timed' | 'done';
/** What the page needs to know, every picture. */
export interface Report {
  phase: Phase; kmh: number;
  /** Lap time so far or final, in thousandths. */
  ms: number;
  /** Red lights that are on, 0 to 5. */
  lights: number;
  /** The project beside the car, or the pit lane when the car is in it. */
  near: string | null;
  limiter: boolean;
}
const LIGHT = .55, READY = .9;

export class Wheel {
  car: Car; phase: Phase = 'free'; press: Pedals = REST; lap: TimedLap | null = null;
  private was: Car; private left = 0; private trip = 0; private hit = 0; private wait = 0; private out = 0;
  constructor(s: number, pit: boolean, private chance = Math.random) { this.car = park(s, pit); this.was = { ...this.car }; }
  private place(c: Car) { this.car = c; this.was = { ...c }; this.left = 0; this.hit = 0; }
  /** To the grid, for a lap against the clock. */
  timed() { this.lap = null; this.phase = 'lights'; this.wait = 0; this.out = READY + 5 * LIGHT + .35 + this.chance() * .9; this.place(grid()); }
  free() { this.phase = 'free'; this.lap = null; }
  /** Back to the middle of the road, pointing the right way. */
  reset() { this.place(park(this.car.s, inPit(this.car))); }

  advance(dt: number) {
    this.hit *= Math.exp(-dt * 12);
    if (this.phase === 'lights') { this.wait += dt; if (this.wait < this.out) return; this.lap = new TimedLap(); this.car = this.lap.car; this.phase = 'timed'; this.left = 0; dt = Math.min(dt, this.wait - this.out); }
    this.left += dt;
    while (this.left >= STEP_S) {
      this.left -= STEP_S; Object.assign(this.was, this.car);
      if (this.phase === 'timed') { this.lap!.go(this.press); if (this.lap!.over) this.phase = this.lap!.ms === null ? 'free' : 'done'; }
      else step(this.car, this.phase === 'done' ? { steer: 0, gas: false, brake: this.car.v > .4 } : this.press);
      this.trip += this.car.v * STEP_S; this.hit = Math.max(this.hit, this.car.hit);
    }
  }
  /** Between the last two steps, so it moves evenly at any picture rate. */
  view(): Driven {
    const a = this.was, b = this.car, k = this.left / STEP_S, m = (x: number, y: number) => x + (y - x) * k; let turn = b.a - a.a; turn -= 2 * Math.PI * Math.round(turn / (2 * Math.PI));
    return { x: m(a.x, b.x), z: m(a.z, b.z), a: a.a + turn * k, s: m(a.s, b.s), off: m(a.off, b.off), v: b.v, trip: this.trip - b.v * STEP_S * (1 - k), steer: m(a.turn, b.turn) * .42 / (1 + Math.abs(b.v) * .035), hit: this.hit, box: inPit(b) };
  }
  report(): Report {
    const c = this.car, s = near0(c.s); let near: string | null = null;
    if (this.phase === 'free') { if (inPit(c)) near = 'pit-lane'; else for (const [id, at] of Object.entries(STAGE)) { const d = near0(s - at + LENGTH); if (d > -50 && d < 34) near = id; } }
    return { phase: this.phase, kmh: Math.round(Math.abs(c.v) * 3.6), ms: this.lap?.running ?? 0, lights: this.phase === 'lights' ? Math.min(5, Math.max(0, Math.floor((this.wait - READY) / LIGHT) + 1)) : 0, near, limiter: c.limiter };
  }
}
