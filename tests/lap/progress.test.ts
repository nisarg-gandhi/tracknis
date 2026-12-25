import { describe, expect, it } from 'vitest';
import { follow, placeFromScroll, startFollow, type Follow } from '../../src/lap/progress';
import { FrameClock, Governor, judge, STEPS } from '../../src/lap/quality';

const run = (s: Follow, target: number, max = 20) => { let t = 0; const seen: Follow[] = []; while (t < max && !(s.pos === target && s.fade === 1)) { s = follow(s, target, 1 / 60); t += 1 / 60; seen.push(s); } return { s, t, seen }; };

describe('place on the lap', () => {
  const tops = [0, 2000, 4000];
  it('holds at a stop, then moves', () => { expect(placeFromScroll(tops, 500, 0)).toBe(0); expect(placeFromScroll(tops, 500, 500)).toBe(0); expect(placeFromScroll(tops, 500, 1250)).toBeCloseTo(.5); expect(placeFromScroll(tops, 500, 2000)).toBe(1); });
  it('stays inside the lap', () => { expect(placeFromScroll(tops, 500, -80)).toBe(0); expect(placeFromScroll(tops, 500, 9999)).toBe(2); });
});

describe('follower', () => {
  it('one leg never takes under 2.5 s', () => { const { t, s } = run(startFollow(0), 1); expect(s.pos).toBe(1); expect(t).toBeGreaterThan(2.5); expect(t).toBeLessThan(6); });
  it('a far jump settles within 3 s and fades', () => { const { t, seen } = run(startFollow(0), 5); expect(t).toBeLessThan(3); expect(Math.min(...seen.map(s => s.fade))).toBe(0); expect(seen.every(s => s.pos < 0.3 || s.pos === 5)).toBe(true); });
  it('reverse scroll retraces', () => { let s = run(startFollow(0), .6).s; const back = run(s, .1); expect(back.s.pos).toBeCloseTo(.1); expect(back.seen.every(x => x.pos <= .6 + 1e-6)).toBe(true); });
  it('a resting target never drifts or overshoots', () => { let s = run(startFollow(0), 1).s; for (let i = 0; i < 600; i++) s = follow(s, 1, 1 / 60); expect(s.pos).toBe(1); expect(run(startFollow(0), 1).seen.every(x => x.pos <= 1)).toBe(true); });
  it('survives a long pause between frames', () => { expect(follow(startFollow(0), 1, 30).pos).toBeLessThan(.1); });
  it('changing direction mid-fade still lands', () => { let s = startFollow(0); for (let i = 0; i < 10; i++) s = follow(s, 5, 1 / 60); expect(run(s, 2).s.pos).toBe(2); });
});

describe('quality', () => {
  it('drops on slow frames and gives up only at the bottom', () => { expect(judge(16, 0, 3, 'laptop')).toBe('keep'); expect(judge(23, 0, 3, 'laptop')).toBe('down'); expect(judge(30, 3, 3, 'laptop')).toBe('keep'); expect(judge(41, 3, 3, 'laptop')).toBe('give-up'); expect(judge(33, 0, 3, 'phone')).toBe('keep'); });
  it('ignores time spent in a hidden tab', () => { const c = new FrameClock(); expect(c.add(5000)).toBeNull(); let m = null; for (let i = 0; i < 130 && m === null; i++) m = c.add(16); expect(m).toBeCloseTo(16); });
});

describe('quality governor', () => {
  const feed = (g: Governor, ms: (step: number) => number, seconds: number) => { const out: string[] = []; for (let t = 0; t < seconds * 1000;) { const m = ms(g.step); t += m; const r = g.frame(m); if (r !== 'keep') out.push(r); } return out; };
  it('stops stepping once a step is fast enough', () => { const g = new Governor(STEPS, 'laptop'); feed(g, s => [30, 18, 14, 10][s]!, 20); expect(g.step).toBe(1); });
  it('keeps the good picture when the browser is limited to 30 a second', () => { const g = new Governor(STEPS, 'laptop'); feed(g, () => 33.3, 30); expect(g.step).toBe(0); });
  it('gives up when even the lightest picture is too slow', () => { const g = new Governor(STEPS, 'laptop'); expect(feed(g, s => 90 - s * 10, 12)).toContain('give-up'); });
});
