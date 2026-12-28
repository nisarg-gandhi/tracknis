// One timed lap from a standing start, and the tape of what the driver pressed. Playing the tape again gives the same
// time, which is how the leaderboard knows a time is real.
import { GOAL, REST, STEP_S, grid, step, type Car, type Pedals } from './car';

/** Nobody needs more than five minutes. */
const LONGEST = 300 / STEP_S;
/** Where each sector ends, along the lap. The first two are where Singapore's own timing lines are, taken from the sector times and car positions of the 2025 and 2026 qualifying and measured between the same corners here, whose straights are shorter. */
export const SECTORS = [497, 1153, GOAL] as const;
const code = (p: Pedals) => p.steer + 8 + (p.gas ? 32 : 0) + (p.brake ? 64 : 0);
const pedals = (n: number): Pedals | null => { const steer = (n & 31) - 8; return Number.isInteger(n) && n >= 0 && n < 128 && steer <= 8 ? { steer, gas: !!(n & 32), brake: !!(n & 64) } : null; };

export class TimedLap {
  readonly car: Car = grid();
  /** Pairs: what was pressed, for how many steps. */
  readonly tape: number[] = [];
  steps = 0;
  /** The time so far at the end of each sector, in thousandths of a second. */
  readonly ends: number[] = [];
  /** The time in thousandths of a second, once the lap is done. */
  ms: number | null = null;
  get over() { return this.ms !== null || this.steps >= LONGEST; }
  /** Time so far. */
  get running() { return this.ms ?? Math.floor(this.steps * STEP_S * 1000); }
  /** From the lights going out to the first press of Go, in thousandths, or null while there has been none. It is part of the lap time. */
  get reaction() { let n = 0; for (let i = 0; i < this.tape.length; i += 2) { if (this.tape[i]! & 32) return Math.round(n * STEP_S * 1000); n += this.tape[i + 1]!; } return null; }
  go(p: Pedals = REST) {
    if (this.over) return;
    const n = code(p), last = this.tape.length - 2; if (last >= 0 && this.tape[last] === n) this.tape[last + 1]!++; else this.tape.push(n, 1);
    const before = this.car.s, line = SECTORS[this.ends.length]!; step(this.car, p); this.steps++;
    if (this.car.s >= line) this.ends.push(Math.round((this.steps - 1 + (line - before) / (this.car.s - before)) * STEP_S * 1000));
    if (this.ends.length === SECTORS.length) this.ms = this.ends.at(-1)!;
  }
}
/** The time of each sector by itself. Together they are exactly the lap. */
export const sectors = (ends: number[]) => ends.map((ms, i) => ms - (ends[i - 1] ?? 0));

/** Drives a tape again. Gives the lap, or null when it is not a finished one. */
export function again(tape: unknown): TimedLap | null {
  if (!Array.isArray(tape) || tape.length % 2 || tape.length > 40000) return null;
  const lap = new TimedLap();
  for (let i = 0; i < tape.length; i += 2) {
    const p = pedals(tape[i]), n = tape[i + 1]; if (!p || !Number.isInteger(n) || n < 1 || n > LONGEST) return null;
    for (let k = 0; k < n; k++) { if (lap.over) return null; lap.go(p); }
  }
  return lap.ms === null ? null : lap;
}
/** Only its time. */
export const replay = (tape: unknown) => again(tape)?.ms ?? null;
