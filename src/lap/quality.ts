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
  add(ms: number): number | null { this.sum += ms; this.n++; if (this.sum < 2000) return null; const mean = this.sum / this.n; this.reset(); return mean; }
  reset() { this.sum = 0; this.n = 0; }
}

/** Watches frame times and picks the quality step.
 *  Slow frames alone prove nothing: battery savers and covered windows slow every page down. So before acting it times one real picture with `work`.
 *  Even that can be slow for a moment, when the computer is busy with something else, so giving up takes three slow answers in a row, two seconds apart. */
export class Governor {
  step = 0; private clock = new FrameClock(); private fine = 0; private wait = 0; private bad = 0;
  constructor(readonly steps: Step[], readonly device: Device) {}
  get now() { return this.steps[this.step]!; }
  private get last() { return this.steps.length - 1; }
  /** Before anything is shown: finds the first step that is fast enough. False when none is. `work` draws at `now`. */
  begin(work: () => number): boolean { for (;;) { const v = judge(work(), this.step, this.last, this.device); if (v === 'keep') return true; if (v === 'give-up') return false; this.step++; } }
  /** Call once per frame. 'changed' means: apply `now`. */
  frame(ms: number, work: () => number): 'keep' | 'changed' | 'give-up' {
    const mean = this.clock.add(ms); if (mean === null) return 'keep';
    if (judge(mean, this.step, this.last, this.device) === 'keep') { this.bad = 0; return 'keep'; }
    // timing a picture costs a frame or two, so after a good answer it asks again only if things get worse, or after half a minute
    if (mean < this.fine * 1.25 && this.wait-- > 0) return 'keep';
    const v = judge(work(), this.step, this.last, this.device); this.clock.reset(); this.fine = v === 'keep' ? mean : 0; this.wait = 15;
    this.bad = v === 'give-up' ? this.bad + 1 : 0; if (v === 'give-up' && this.bad < 3) return 'keep'; if (v !== 'down') return v;
    this.step++; return 'changed';
  }
  rest() { this.clock.reset(); }
}
