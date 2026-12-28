// A visitor at the wheel: free driving, the start lights, the timed lap, and slowing down after it. Knows nothing about the page or the picture.
import type { Driven } from '../stage/stage';
import { LENGTH, STAGE, near0, onKerb } from '../world/circuit';
import { GARAGES, boxAt, mark, type Garage } from '../world/garages';
import { aim } from './aim';
import { pick } from './gears';
import { REST, STEP_S, grid, inPit, locate, park, step, type Car, type Pedals } from './car';
import { TimedLap, sectors } from './lap';
import { Stay, type Part } from './stay';

/** free: just driving. lights: waiting on the grid. timed: the clock runs. done: over the line, the car slows down by itself. pit: in a garage, until it is back in the pit lane. */
export type Phase = 'free' | 'lights' | 'timed' | 'done' | 'pit';
/** What the page needs to know, every picture. */
export interface Report {
  phase: Phase; kmh: number;
  /** Lap time so far or final, in thousandths. */
  ms: number;
  /** The times of the sectors that are done, in thousandths. */
  sectors: number[];
  /** Red lights that are on, 0 to 5. */
  lights: number;
  /** Go was pressed before the lights went out: they begin again. */
  early: boolean;
  /** Time from the lights to the first press of Go in this lap, in thousandths. */
  reaction: number | null;
  /** The project beside the car. In the pit lane: the garage in whose box the car is. */
  near: string | null;
  /** In the pit lane, with a garage still to come. */
  ahead: boolean;
  /** The garage the car is in, and whether it stays there for now. */
  garage: { id: Garage; part: Part; inside: boolean } | null;
  limiter: boolean;
  /** 1 to 4, or 0 going backwards. */
  gear: number;
  /** For the sound: throttle open (also while waiting for the lights), how hard a wall was hit, and from 0 to 1 the kerb under the wheels and the tyres sliding. */
  gas: boolean; hit: number; kerb: number; slide: number; /** The engine has been switched off. */ silent: boolean;
}
const LIGHT = .55, READY = .9;
/** After a false start it takes this much longer until the lights come on again. */
const AGAIN = .9;
/** The help at the wheel looks again after this many steps, thirty times a second: the tape of a lap stays short. */
const LOOK = 4;

export class Wheel {
  car: Car; phase: Phase = 'free'; press: Pedals = REST; lap: TimedLap | null = null; /** The visit to a garage, while there is one. */ stay: Stay | null = null;
  private early = false; private was: Car; private left = 0; private trip = 0; private hit = 0; private wait = 0; private out = 0; private gear = 1; private held = 0; private spun = 0; private asked = 0; private steer = 0; private look = 0;
  constructor(s: number, pit: boolean, private chance = Math.random) { this.car = park(s, pit); this.was = { ...this.car }; }
  private place(c: Car) { this.stay = null; if (this.phase === 'pit') this.phase = 'free'; this.gear = 1; this.car = c; this.was = { ...c }; this.left = 0; this.hit = 0; this.look = 0; }
  /** To the grid, for a lap against the clock. */
  timed() { this.lap = null; this.phase = 'lights'; this.early = false; this.line(0); this.place(grid()); }
  /** The lights begin. How long all five stay on is different every time, so nobody can count it out. */
  private line(wait: number) { this.wait = wait; this.out = READY + 5 * LIGHT + .4 + this.chance() * 2; }
  free() { this.phase = 'free'; this.lap = null; }
  /** The garage in whose pit box the car is, or -1. */
  private get box() { return this.phase === 'free' ? boxAt(this.car.s, this.car.off) : -1; }
  /** Into a garage: from one moment to the next the car stands inside. */
  enter(n: number) { this.phase = 'free'; this.lap = null; this.place(park(mark(n), true)); this.stay = new Stay(n); this.phase = 'pit'; this.press = REST; this.visit(this.stay, 0); }
  /** Out of the garage again. */
  leave() { this.stay?.leave(); }
  /** Back to the middle of the road, pointing the right way. */
  reset() { this.place(park(this.car.s, inPit(this.car))); }

  /** What goes to the car: the pedals as pressed, the steering with help. */
  private get given(): Pedals {
    const { steer } = this.press; if (steer !== this.asked || this.look <= 0) { this.asked = steer; this.steer = aim(this.car, steer); this.look = LOOK; }
    this.look--; return { ...this.press, steer: this.steer };
  }
  advance(dt: number) {
    this.hit *= Math.exp(-dt * 12);
    if (this.phase === 'lights') {
      // as long as Go is held after a false start, nothing begins
      if (this.press.gas && (this.early || this.wait >= READY)) { this.early = true; this.line(-AGAIN); }
      this.wait += dt; if (this.early && this.wait >= READY) this.early = false; if (this.wait < this.out) return;
      // at least one step before anybody can press: a lap that begins with Go down never came from here
      this.lap = new TimedLap(); this.car = this.lap.car; this.phase = 'timed'; this.left = 0; dt = Math.max(STEP_S, Math.min(dt, this.wait - this.out));
    }
    if (this.stay) { this.visit(this.stay, dt); return; }
    this.left += dt;
    while (this.left >= STEP_S) {
      this.left -= STEP_S; Object.assign(this.was, this.car);
      if (this.phase === 'timed') { this.lap!.go(this.given); if (this.lap!.over) this.phase = this.lap!.ms === null ? 'free' : 'done'; }
      else step(this.car, this.phase === 'done' ? { steer: 0, gas: false, brake: this.car.v > .4 } : this.given);
      this.trip += this.car.v * STEP_S; const gear = pick(this.gear, this.car.v * 3.6, this.held); this.held = gear === this.gear ? this.held + STEP_S : 0; this.gear = gear; this.hit = Math.max(this.hit, this.car.hit);
    }
  }
  private visit(stay: Stay, dt: number) {
    stay.advance(dt, this.press.gas); const { x, z, a, v, turn } = stay.pose; this.trip += v * dt; this.spun += stay.slip * dt; this.gear = 1; this.held = 0;
    this.car = { ...this.car, x, z, a, v, turn, hit: 0, limiter: false, ...locate(x, z, this.car.s) }; this.was = { ...this.car };
    if (stay.over) { this.place(stay.handOver(this.car)); }
  }
  private get moves() { return this.phase === 'free' || this.phase === 'timed'; }
  /** Between the last two steps, so it moves evenly at any picture rate. */
  view(): Driven {
    const a = this.was, b = this.car, k = this.left / STEP_S, m = (x: number, y: number) => x + (y - x) * k; let turn = b.a - a.a; turn -= 2 * Math.PI * Math.round(turn / (2 * Math.PI));
    return { x: m(a.x, b.x), z: m(a.z, b.z), a: a.a + turn * k, s: m(a.s, b.s), off: m(a.off, b.off), v: b.v, trip: this.trip - b.v * STEP_S * (1 - k), steer: m(a.turn, b.turn) * .42 / (1 + Math.abs(b.v) * .035), hit: this.hit, box: !!this.stay || inPit(b), gas: this.stay ? this.stay.part === 'out' : this.moves && this.press.gas, brake: this.stay ? false : this.phase === 'done' ? b.v > .4 : this.moves && this.press.brake, gear: this.gear, limiter: b.limiter, free: this.phase === 'free', spun: this.spun, stay: this.stay && { garage: this.stay.garage, part: this.stay.part, t: this.stay.t, slip: this.stay.slip } };
  }
  report(): Report {
    const c = this.car, s = near0(c.s), stay = this.stay; let near: string | null = null;
    if (this.phase === 'free') { if (inPit(c)) near = GARAGES[this.box] ?? null; else for (const [id, at] of Object.entries(STAGE)) { const d = near0(s - at + LENGTH); if (d > -50 && d < 34) near = id; } }
    return { phase: this.phase, kmh: Math.round(Math.abs(c.v) * 3.6), ms: this.lap?.running ?? 0, sectors: sectors(this.lap?.ends ?? []), lights: this.phase === 'lights' ? Math.min(5, Math.max(0, Math.floor((this.wait - READY) / LIGHT) + 1)) : 0, early: this.phase === 'lights' && this.early, reaction: this.lap?.reaction ?? null, near, ahead: this.phase === 'free' && inPit(c) && s < mark(GARAGES.length - 1), garage: stay && { id: GARAGES[stay.garage]!, part: stay.part, inside: stay.part === 'still' }, limiter: c.limiter, gear: this.gear,
      silent: stay?.part === 'still', gas: stay ? stay.part === 'out' || stay.part === 'fire' && stay.t > .3 : this.phase !== 'done' && this.press.gas, hit: this.hit, kerb: onKerb(c.s, c.off) * Math.min(1, Math.abs(c.v) / 30), slide: Math.max(0, Math.min(1, (Math.abs(c.vz * Math.cos(c.a) - c.vx * Math.sin(c.a)) - 2.1) / 1.6)) };
  }
}
