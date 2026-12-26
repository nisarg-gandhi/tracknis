// A visitor at the wheel: free driving, the start lights, the timed lap, and slowing down after it. Knows nothing about the page or the picture.
import type { Driven } from '../stage/stage';
import { LENGTH, PIT, STAGE, lane, near0, onKerb } from '../world/circuit';
import { GARAGES, doorsAt, mark, type Garage } from '../world/garages';
import { pick } from './gears';
import { REST, STEP_S, grid, inPit, locate, park, step, type Car, type Pedals } from './car';
import { TimedLap } from './lap';
import { Stay, type Part } from './stay';

/** free: just driving. lights: waiting on the grid. timed: the clock runs. done: over the line, the car slows down by itself. pit: called into a garage, until it is back in the pit lane. */
export type Phase = 'free' | 'lights' | 'timed' | 'done' | 'pit';
/** What the page needs to know, every picture. */
export interface Report {
  phase: Phase; kmh: number;
  /** Lap time so far or final, in thousandths. */
  ms: number;
  /** Red lights that are on, 0 to 5. */
  lights: number;
  /** The project beside the car. In the pit lane: the next garage the car can still stop for. */
  near: string | null;
  /** The garage the car is in or on its way into, and whether it is far enough inside to look around. */
  garage: { id: Garage; part: Part; inside: boolean } | null;
  limiter: boolean;
  /** 1 to 4, or 0 going backwards. */
  gear: number;
  /** For the sound: throttle open (also while waiting for the lights), how hard a wall was hit, and from 0 to 1 the kerb under the wheels and the tyres sliding. */
  gas: boolean; hit: number; kerb: number; slide: number; /** The engine has been switched off. */ silent: boolean;
}
const LIGHT = .55, READY = .9;
/** Standing this many seconds in front of a garage takes the car in. */
const STAND = .3;

export class Wheel {
  car: Car; phase: Phase = 'free'; press: Pedals = REST; lap: TimedLap | null = null; /** The visit to a garage, while there is one. */ stay: Stay | null = null;
  private was: Car; private left = 0; private trip = 0; private hit = 0; private wait = 0; private out = 0; private gear = 1; private held = 0; private stood = 0; private rolled = false; private spun = 0;
  constructor(s: number, pit: boolean, private chance = Math.random) { this.car = park(s, pit); this.was = { ...this.car }; }
  private place(c: Car) { this.stay = null; if (this.phase === 'pit') this.phase = 'free'; this.rolled = false; this.stood = 0; this.gear = 1; this.car = c; this.was = { ...c }; this.left = 0; this.hit = 0; }
  /** To the grid, for a lap against the clock. */
  timed() { this.lap = null; this.phase = 'lights'; this.wait = 0; this.out = READY + 5 * LIGHT + .35 + this.chance() * .9; this.place(grid()); }
  free() { this.phase = 'free'; this.lap = null; }
  /** In the pit lane, or on the road that leads into it. */
  private get pits() { const { s, off } = this.car, q = near0(s); return inPit(this.car) || q > -134 && q <= PIT.from && off < lane(s, true) + 1.5; }
  /** The first garage the car can still stop for, or -1. */
  private get next() { const { s, v } = this.car; return this.pits ? GARAGES.findIndex((_, i) => { const d = near0(mark(i) - s); return Math.abs(v) < 2 ? d > -4 : d > v * v / 44 + .5; }) : -1; }
  /** Into a garage. The car does the rest by itself. */
  box(n = this.next) { const { x, z, a, v, s, off, turn } = this.car; if (n < 0 || this.phase !== 'free') return; this.stay = new Stay({ x, z, a, v, turn }, { s, off }, n); this.phase = 'pit'; this.press = REST; }
  /** Rolling down the pit lane towards a garage, close to it. */
  approach(n: number) { const c = park(mark(n) - 17, true), v = 15; this.phase = 'free'; this.place({ ...c, v, vx: v * Math.cos(c.a), vz: v * Math.sin(c.a) }); this.box(n); }
  /** Out of the garage again. */
  leave() { this.stay?.leave(); }
  /** Someone cannot wait to be inside. */
  hurry() { this.stay?.hurry(); }
  /** Back to the middle of the road, pointing the right way. */
  reset() { this.place(park(this.car.s, inPit(this.car))); }

  advance(dt: number) {
    this.hit *= Math.exp(-dt * 12);
    if (this.phase === 'lights') { this.wait += dt; if (this.wait < this.out) return; this.lap = new TimedLap(); this.car = this.lap.car; this.phase = 'timed'; this.left = 0; dt = Math.min(dt, this.wait - this.out); }
    if (this.stay) { this.visit(this.stay, dt); return; }
    // whoever has driven into the pit lane and stops in front of a garage is taken in
    if (this.phase === 'free' && inPit(this.car)) {
      const { v } = this.car, { gas, brake } = this.press; if (Math.abs(v) > 4) this.rolled = true;
      // braking to a stop counts at once: a foot that stays on the brake would send the car backwards
      this.stood = this.rolled && !gas && Math.abs(v) < .8 ? this.stood + (brake ? STAND : dt) : 0; if (this.stood >= STAND && doorsAt(this.car.s) >= 0) { this.box(doorsAt(this.car.s)); return; }
    } else { this.stood = 0; this.rolled = false; }
    this.left += dt;
    while (this.left >= STEP_S) {
      this.left -= STEP_S; Object.assign(this.was, this.car);
      if (this.phase === 'timed') { this.lap!.go(this.press); if (this.lap!.over) this.phase = this.lap!.ms === null ? 'free' : 'done'; }
      else step(this.car, this.phase === 'done' ? { steer: 0, gas: false, brake: this.car.v > .4 } : this.press);
      this.trip += this.car.v * STEP_S; const gear = pick(this.gear, this.car.v * 3.6, this.held); this.held = gear === this.gear ? this.held + STEP_S : 0; this.gear = gear; this.hit = Math.max(this.hit, this.car.hit);
    }
  }
  private visit(stay: Stay, dt: number) {
    stay.advance(dt); const { x, z, a, v, turn } = stay.pose; this.trip += v * dt; this.spun += stay.slip * dt; this.gear = 1; this.held = 0;
    this.car = { ...this.car, x, z, a, v, turn, hit: 0, limiter: false, ...locate(x, z, this.car.s) }; this.was = { ...this.car };
    if (stay.over) { this.place(stay.handOver(this.car)); }
  }
  private get moves() { return this.phase === 'free' || this.phase === 'timed'; }
  /** Between the last two steps, so it moves evenly at any picture rate. */
  view(): Driven {
    const a = this.was, b = this.car, k = this.left / STEP_S, m = (x: number, y: number) => x + (y - x) * k; let turn = b.a - a.a; turn -= 2 * Math.PI * Math.round(turn / (2 * Math.PI));
    return { x: m(a.x, b.x), z: m(a.z, b.z), a: a.a + turn * k, s: m(a.s, b.s), off: m(a.off, b.off), v: b.v, trip: this.trip - b.v * STEP_S * (1 - k), steer: m(a.turn, b.turn) * .42 / (1 + Math.abs(b.v) * .035), hit: this.hit, box: !!this.stay || inPit(b), gas: this.stay ? this.stay.part === 'out' : this.moves && this.press.gas, brake: this.stay ? this.stay.part === 'stop' : this.phase === 'done' ? b.v > .4 : this.moves && this.press.brake, gear: this.gear, limiter: b.limiter, free: this.phase === 'free', spun: this.spun, stay: this.stay && { garage: this.stay.garage, part: this.stay.part, t: this.stay.t, since: this.stay.since, pushed: this.stay.pushed, slip: this.stay.slip } };
  }
  report(): Report {
    const c = this.car, s = near0(c.s), stay = this.stay; let near: string | null = null;
    if (this.phase === 'free') { if (this.pits) near = GARAGES[this.next] ?? null; else for (const [id, at] of Object.entries(STAGE)) { const d = near0(s - at + LENGTH); if (d > -50 && d < 34) near = id; } }
    return { phase: this.phase, kmh: Math.round(Math.abs(c.v) * 3.6), ms: this.lap?.running ?? 0, lights: this.phase === 'lights' ? Math.min(5, Math.max(0, Math.floor((this.wait - READY) / LIGHT) + 1)) : 0, near, garage: stay && { id: GARAGES[stay.garage]!, part: stay.part, inside: !stay.away && (stay.part === 'still' || stay.part === 'in' && stay.pushed > .72) }, limiter: c.limiter, gear: this.gear,
      silent: !!stay && ['crew', 'in', 'still'].includes(stay.part), gas: stay ? stay.part === 'out' || stay.part === 'fire' && stay.t > .75 : this.phase !== 'done' && this.press.gas, hit: this.hit, kerb: onKerb(c.s, c.off) * Math.min(1, Math.abs(c.v) / 30), slide: Math.max(0, Math.min(1, (Math.abs(c.vz * Math.cos(c.a) - c.vx * Math.sin(c.a)) - 2.1) / 1.6)) };
  }
}
