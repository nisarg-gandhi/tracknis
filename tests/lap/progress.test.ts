import { describe, expect, it } from 'vitest';
import { follow, placeFromScroll, placeOnPage, startFollow, type Follow } from '../../src/lap/progress';
import { FrameClock, Governor, judge, PHONE_STEPS, STEPS } from '../../src/lap/quality';

const run = (s: Follow, target: number, max = 20) => { let t = 0; const seen: Follow[] = []; while (t < max && !(s.pos === target && s.fade === 1)) { s = follow(s, target, 1 / 60); t += 1 / 60; seen.push(s); } return { s, t, seen }; };

describe('place on the lap', () => {
  const tops = [0, 2000, 4000];
  it('holds at a stop, then moves', () => { expect(placeFromScroll(tops, 500, 0)).toBe(0); expect(placeFromScroll(tops, 500, 500)).toBe(0); expect(placeFromScroll(tops, 500, 1250)).toBeCloseTo(.5); expect(placeFromScroll(tops, 500, 2000)).toBe(1); });
  it('stays inside the lap', () => { expect(placeFromScroll(tops, 500, -80)).toBe(0); expect(placeFromScroll(tops, 500, 9999)).toBe(2); });
});

describe('the landing page above the lap', () => {
  const tops = [900, 2900, 4900];
  it('is -1 until the scroll begins, and 0 at the first stop', () => { expect([-30, 0, 40, 470, 900, 1400].map(y => placeOnPage(tops, 500, 40, y))).toEqual([-1, -1, -1, -.5, 0, 0]); expect(placeOnPage(tops, 500, 40, 2150)).toBeCloseTo(.5); });
  it('a zoomed window that stops a part of a pixel early is still at the stop', () => { expect(placeOnPage(tops, 500, 40, 899.3)).toBe(0); });
  it('without a landing page nothing changes', () => { expect(placeOnPage([0, 2000], 500, 40, 0)).toBe(0); });
});

describe('follower', () => {
  it('one leg is a real drive, never a blur, and never keeps the visitor waiting long', () => { const { t, s } = run(startFollow(0), 1); expect(s.pos).toBe(1); expect(t).toBeGreaterThan(3.8); expect(t).toBeLessThan(7.5); });
  it('a far jump settles within 3 s and fades', () => { const { t, seen } = run(startFollow(0), 5); expect(t).toBeLessThan(3); expect(Math.min(...seen.map(s => s.fade))).toBe(0); expect(seen.every(s => s.pos < 0.3 || s.pos === 5)).toBe(true); });
  it('reverse scroll retraces', () => { let s = run(startFollow(0), .6).s; const back = run(s, .1); expect(back.s.pos).toBeCloseTo(.1); expect(back.seen.every(x => x.pos <= .6 + 1e-6)).toBe(true); });
  it('a resting target never drifts or overshoots', () => { let s = run(startFollow(0), 1).s; for (let i = 0; i < 600; i++) s = follow(s, 1, 1 / 60); expect(s.pos).toBe(1); expect(run(startFollow(0), 1).seen.every(x => x.pos <= 1)).toBe(true); });
  it('survives a long pause between frames', () => { expect(follow(startFollow(0), 1, 30).pos).toBeLessThan(.1); });
  it('changing direction mid-fade still lands', () => { let s = startFollow(0); for (let i = 0; i < 10; i++) s = follow(s, 5, 1 / 60); expect(run(s, 2).s.pos).toBe(2); });
});

describe('quality', () => {
  it('drops on slow frames and gives up only at the bottom', () => { expect(judge(16, 0, 3, 'laptop')).toBe('keep'); expect(judge(23, 0, 3, 'laptop')).toBe('down'); expect(judge(30, 3, 3, 'laptop')).toBe('keep'); expect(judge(41, 3, 3, 'laptop')).toBe('give-up'); expect(judge(33, 0, 3, 'phone')).toBe('keep'); });
  it('averages over two seconds', () => { const c = new FrameClock(); let m = null, n = 0; while (m === null) { m = c.add(16); n++; } expect(m).toBeCloseTo(16); expect(n).toBe(125); });
});

describe('quality governor', () => {
  /** Runs for a while; `gap` is the time between frames, `work` the time one picture takes. */
  const feed = (g: Governor, gap: (step: number) => number, work: (step: number) => number, seconds: number) => { const out: string[] = []; for (let t = 0; t < seconds * 1000;) { const m = gap(g.step); t += m; const r = g.frame(m, () => work(g.step)); if (r !== 'keep') out.push(r); } return out; };
  const slow = (s: number) => [30, 18, 14, 12, 10][s]!;
  it('stops stepping once a step is fast enough', () => { const g = new Governor(STEPS, 'laptop'); feed(g, slow, slow, 20); expect(g.step).toBe(1); });
  it('keeps the good picture when the browser limits the rate', () => { const g = new Governor(STEPS, 'laptop'); expect(feed(g, () => 33.3, () => 11, 30)).toEqual([]); });
  it('does not keep stopping to time itself', () => { const g = new Governor(STEPS, 'laptop'); let asked = 0; feed(g, () => 33.3, () => { asked++; return 11; }, 60); expect(asked).toBeLessThan(4); });
  it('keeps going when the window is covered and gets one frame a second', () => { const g = new Governor(STEPS, 'laptop'); expect(feed(g, () => 1016, () => 11, 60)).toEqual([]); });
  it('gives up when even the lightest picture is too slow, however slow that is', () => { for (const ms of [60, 400]) { const g = new Governor(STEPS, 'laptop'); expect(feed(g, () => ms, () => ms, 16)).toContain('give-up'); } });
  it('does not give up because the computer is busy for a few seconds', () => { const g = new Governor(STEPS, 'laptop'); let t = 0; const busy = () => (t > 4000 && t < 13000 ? 70 : 12); expect(feed(g, () => { const m = busy(); t += m; return m; }, busy, 40)).not.toContain('give-up'); });
  /** A screen that shows 60 pictures a second, of which some come one turn late. */
  const uneven = (late: (step: number) => number) => { let n = 0; return (s: number) => { n += late(s); if (n >= 1) { n--; return 33.4; } return 16.7; }; };
  // on battery a laptop drew 45 pictures a second for good: too few to look smooth, but just enough not to count as slow
  it('gives up some sharpness, and nothing else, when pictures keep coming late', () => { const g = new Governor(STEPS, 'laptop'); feed(g, uneven(s => [.4, .2, 0, 0, 0][s]!), () => 10, 30); expect(g.now).toEqual({ dpr: 1, glow: true, dots: 1 }); });
  it('is content with a little less sharpness if that is enough', () => { const g = new Governor(STEPS, 'laptop'); feed(g, uneven(s => (s ? .02 : .4)), () => 10, 30); expect(g.now.dpr).toBe(1.25); });
  it('tries every softer picture before it goes back', () => { const g = new Governor(STEPS, 'laptop'); expect(feed(g, uneven(s => [.45, .5, .02, 0, 0][s]!), () => 10, 60)).toEqual(['changed', 'changed']); expect(g.now.dpr).toBe(1); });
  it('goes back to the sharp picture when a softer one is no smoother, and does not keep trying', () => { const g = new Governor(STEPS, 'laptop'); expect(feed(g, uneven(() => .4), () => 10, 120).length).toBeLessThanOrEqual(6); expect(g.step).toBe(0); });
  it('does the same on a phone, but leaves one alone that saves power by showing 30 a second', () => { const g = new Governor(PHONE_STEPS, 'phone'); feed(g, uneven(s => (s < 2 ? .4 : .02)), () => 10, 30); expect(g.now).toEqual({ dpr: 1.5, glow: true, dots: .8 }); const h = new Governor(PHONE_STEPS, 'phone'); expect(feed(h, () => 33.4, () => 10, 60)).toEqual([]); });
  it('lets a moment of trouble pass', () => { const g = new Governor(STEPS, 'laptop'); let t = 0; const trouble = uneven(() => (t < 1900 ? .5 : .03)); expect(feed(g, s => { const m = trouble(s); t += m; return m; }, () => 10, 30)).toEqual([]); });
  it('picks a step before the start, or says no', () => { const g = new Governor(STEPS, 'laptop'); expect(g.begin(() => slow(g.step))).toBe(true); expect(g.step).toBe(1); const h = new Governor(STEPS, 'laptop'); expect(h.begin(() => 300)).toBe(false); });
});
