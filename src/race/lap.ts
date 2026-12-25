// One timed lap from a standing start, and the tape of what the driver pressed. Playing the tape again gives the same
// time, which is how the leaderboard knows a time is real.
import { GOAL, REST, STEP_S, grid, step, type Car, type Pedals } from './car';

/** Nobody needs more than five minutes. */
const LONGEST = 300 / STEP_S;
const code = (p: Pedals) => p.steer + 8 + (p.gas ? 32 : 0) + (p.brake ? 64 : 0);
const pedals = (n: number): Pedals | null => { const steer = (n & 31) - 8; return Number.isInteger(n) && n >= 0 && n < 128 && steer <= 8 ? { steer, gas: !!(n & 32), brake: !!(n & 64) } : null; };

export class TimedLap {
  readonly car: Car = grid();
  /** Pairs: what was pressed, for how many steps. */
  readonly tape: number[] = [];
  steps = 0;
  /** The time in thousandths of a second, once the lap is done. */
  ms: number | null = null;
  get over() { return this.ms !== null || this.steps >= LONGEST; }
  /** Time so far. */
  get running() { return this.ms ?? Math.floor(this.steps * STEP_S * 1000); }
  go(p: Pedals = REST) {
    if (this.over) return;
    const n = code(p), last = this.tape.length - 2; if (last >= 0 && this.tape[last] === n) this.tape[last + 1]!++; else this.tape.push(n, 1);
    const before = this.car.s; step(this.car, p); this.steps++;
    if (this.car.s >= GOAL) this.ms = Math.round((this.steps - 1 + (GOAL - before) / (this.car.s - before)) * STEP_S * 1000);
  }
}

/** Drives a tape again. Gives the time, or null when it is not a finished lap. */
export function replay(tape: unknown): number | null {
  if (!Array.isArray(tape) || tape.length % 2 || tape.length > 40000) return null;
  const lap = new TimedLap();
  for (let i = 0; i < tape.length; i += 2) {
    const p = pedals(tape[i]), n = tape[i + 1]; if (!p || !Number.isInteger(n) || n < 1 || n > LONGEST) return null;
    for (let k = 0; k < n; k++) { if (lap.over) return null; lap.go(p); }
  }
  return lap.ms;
}
