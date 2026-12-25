// Decides how much to draw from how long frames take. Steps down quickly, steps up only at a stop.
export interface Step { dpr: number; glow: boolean; dots: number }
/** Order of what goes first: sharpness, then glow, then number of dots. */
export const STEPS: Step[] = [
  { dpr: 1.5, glow: true, dots: 1 },
  { dpr: 1, glow: true, dots: 1 },
  { dpr: 1, glow: false, dots: 0.8 },
  { dpr: 1, glow: false, dots: 0.5 },
];
export const PHONE_STEPS: Step[] = [
  { dpr: 2, glow: true, dots: 0.8 },
  { dpr: 1.5, glow: true, dots: 0.8 },
  { dpr: 1.5, glow: false, dots: 0.6 },
  { dpr: 1.25, glow: false, dots: 0.4 },
];
export const LIMITS = { laptop: { slow: 22, giveUp: 40 }, phone: { slow: 36, giveUp: 50 } };
export type Device = keyof typeof LIMITS;

export type Verdict = 'keep' | 'down' | 'give-up';
export function judge(meanMs: number, step: number, last: number, device: Device): Verdict {
  if (step < last) return meanMs > LIMITS[device].slow ? 'down' : 'keep';
  return meanMs > LIMITS[device].giveUp ? 'give-up' : 'keep';
}

/** Average frame time over two-second windows. */
export class FrameClock {
  private sum = 0; private n = 0;
  add(ms: number): number | null {
    if (ms > 250) return null; // the tab was away, or something else held the machine up
    this.sum += ms; this.n++;
    if (this.sum < 2000) return null;
    const mean = this.sum / this.n; this.reset(); return mean;
  }
  reset() { this.sum = 0; this.n = 0; }
}

/** Watches frame times and picks the quality step. */
export class Governor {
  step = 0; private clock = new FrameClock(); private before: number | null = null; private settled = false;
  constructor(readonly steps: Step[], readonly device: Device) {}
  get now() { return this.steps[this.step]!; }
  /** Call once per frame. 'changed' means: apply `now`. */
  frame(ms: number): 'keep' | 'changed' | 'give-up' {
    const mean = this.clock.add(ms); if (mean === null) return 'keep';
    // A step that did not help means the browser itself limits the rate (battery saver does this). Take the better picture back.
    if (this.before !== null) { const helped = mean < this.before * .93; const even = mean < 36; this.before = null; if (!helped && even) { this.step--; this.settled = true; return 'changed'; } }
    const v = judge(mean, this.step, this.steps.length - 1, this.device); if (v === 'give-up') return v;
    if (v === 'keep' || (this.settled && mean < 36)) return 'keep';
    this.before = mean; this.settled = false; this.step++; return 'changed';
  }
  rest() { this.clock.reset(); }
}
