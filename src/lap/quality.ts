// Decides how much to draw from how long frames take. Steps down quickly, steps up only at a stop.
export interface Step { dpr: number; glow: boolean; dots: number }
/** Order of what goes first: sharpness, then glow, then number of dots. */
export const STEPS: Step[] = [
  { dpr: 1.5, glow: true, dots: 1 },
  { dpr: 1.25, glow: true, dots: 1 },
  { dpr: 1, glow: true, dots: 1 },
  { dpr: 1, glow: false, dots: 0.8 },
  { dpr: 1, glow: false, dots: 0.5 },
];
export const PHONE_STEPS: Step[] = [
  { dpr: 2, glow: true, dots: 0.8 },
  { dpr: 1.75, glow: true, dots: 0.8 },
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

/** Share of the pictures that came a turn late. A browser that holds every picture back equally, to save power, has none. */
export function lateShare(gaps: number[]): number { const usual = [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length / 10)] ?? 0; return gaps.filter(g => g > 20 && g > usual * 1.5).length / Math.max(1, gaps.length); }
/** With more late ones than this, driving no longer looks smooth. */
const UNEVEN = .12;

/** Watches frame times and picks the quality step.
 *  Slow frames alone prove nothing: battery savers and covered windows slow every page down. So before acting it times one real picture with `work`.
 *  Even that can be slow for a moment, when the computer is busy with something else, so giving up takes three slow answers in a row, two seconds apart.
 *  A computer can also be just too slow for a smooth drive: every third picture comes late, although none of them takes long. Then it tries the softer pictures in turn, and goes back if none is smoother. */
export class Governor {
  step = 0; private clock = new FrameClock(); private fine = 0; private wait = 0; private bad = 0;
  private gaps: number[] = []; private rough = 0; private tries = 2; /** While softer pictures are being tried: the share of late ones before that, and the step to go back to. */ private trial: { late: number; step: number } | null = null;
  constructor(readonly steps: Step[], readonly device: Device) {}
  get now() { return this.steps[this.step]!; }
  private get last() { return this.steps.length - 1; }
  /** Before anything is shown: finds the first step that is fast enough. False when none is. `work` draws at `now`. */
  begin(work: () => number): boolean { for (;;) { const v = judge(work(), this.step, this.last, this.device); if (v === 'keep') return true; if (v === 'give-up') return false; this.step++; } }
  /** Call once per frame. 'changed' means: apply `now`. */
  frame(ms: number, work: () => number): 'keep' | 'changed' | 'give-up' {
    this.gaps.push(ms); const mean = this.clock.add(ms); if (mean === null) return 'keep';
    const late = lateShare(this.gaps), v = this.heavy(mean, work); this.gaps = []; if (v !== 'keep') { this.trial = null; this.rough = 0; return v; }
    const next = this.steps[this.step + 1], softer = !!next && next.glow === this.now.glow && next.dots === this.now.dots, t = this.trial;
    if (t && late > t.late * .7) { if (softer) this.step++; else { this.step = t.step; this.trial = null; this.tries--; } return 'changed'; }
    this.trial = null; this.rough = late > UNEVEN ? this.rough + 1 : 0; if (!softer || !this.tries || this.rough < 2) return 'keep';
    this.rough = 0; this.trial = { late, step: this.step }; this.step++; return 'changed';
  }
  /** Whether the pictures themselves take too long. */
  private heavy(mean: number, work: () => number): 'keep' | 'changed' | 'give-up' {
    if (judge(mean, this.step, this.last, this.device) === 'keep') { this.bad = 0; return 'keep'; }
    // timing a picture costs a frame or two, so after a good answer it asks again only if things get worse, or after half a minute
    if (mean < this.fine * 1.25 && this.wait-- > 0) return 'keep';
    const v = judge(work(), this.step, this.last, this.device); this.clock.reset(); this.fine = v === 'keep' ? mean : 0; this.wait = 15;
    this.bad = v === 'give-up' ? this.bad + 1 : 0; if (v === 'give-up' && this.bad < 3) return 'keep'; if (v !== 'down') return v;
    this.step++; return 'changed';
  }
  rest() { this.clock.reset(); this.gaps = []; }
}
