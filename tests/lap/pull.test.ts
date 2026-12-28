import { describe, expect, it } from 'vitest';
import { follow, placeOnPage, startFollow } from '../../src/lap/progress';
import { Pull, spot, type Hand, type Sheet } from '../../src/lap/pull';
import { A_SCREEN, HOLD, LANDING, SCREENS, SECONDS } from '../../src/world/drive';

const H = 800, tops = [LANDING.screens * H]; for (const s of SCREENS) tops.push(tops.at(-1)! + s * H);
const page: Sheet = { tops, hold: HOLD * H, wait: LANDING.hold * H, second: H / A_SCREEN };
type Event = [number, number, Hand | 'down' | 'up'];
/** Somebody scrolls: time, pixels and with what. Gives where the car ends up, how long it goes on after the last scroll, when it sets off, its best pace (1 is an ordinary drive) and the stops it came to. */
function visit(from: number, events: Event[]) {
  const pull = new Pull(), last = events.at(-1)![0], stops: number[] = []; let f = startFollow(from), y = from < 0 ? 0 : tops[from]!, t = 0, k = 0, off = -1, pace = 0, still = true; pull.see(from + .5, -9); pull.see(from, -9);
  for (; t < 90; t += 1 / 60) {
    for (; k < events.length && events[k]![0] <= t; k++) { const [, d, hand] = events[k]!; hand === 'down' || hand === 'up' ? pull.touch(hand === 'down', t) : pull.by(d, hand, y, f.pos, page, t); }
    pull.rest(f, page, t); if (pull.on) y = pull.y;
    const goal = placeOnPage(tops, page.hold, page.wait, y), at = goal < f.pos ? f.pos - 1e-6 : f.pos, seconds = at < 0 ? LANDING.down : SECONDS[Math.min(4, Math.floor(at))]!, was = f.pos; f = follow(f, goal, 1 / 60, seconds, pull.on); pull.see(f.pos, t);
    pace = Math.max(pace, Math.abs(f.pos - was) * 60 * seconds); if (off < 0 && f.pos !== was) off = t; still = f.pos === was; if (Number.isInteger(f.pos) && !still) stops.push(f.pos); if (k >= events.length && still) break;
  }
  return { pos: f.pos, on: t - last, off, pace, stops, y };
}
const wheel = (n: number, gap: number, d = 100): Event[] => Array.from({ length: n }, (_, i) => [i * gap, d, 'push']);
/** A touchpad: even for a while, and then ever more gently by itself. */
const pad = (seconds: number, d: number, after: number): Event[] => Array.from({ length: Math.round((seconds + after) * 60) }, (_, i) => [i / 60, d * (i / 60 > seconds ? .95 ** (i - seconds * 60) : 1), 'push']);
const swipes = (n: number, pixels: number, long: number, every: number): Event[] => Array.from({ length: n }, (_, i) => { const a = i * every, m = Math.round(long * 60); return [[a, 0, 'down'], ...Array.from({ length: m }, (_, j) => [a + (j + 1) / 60, pixels / m * 1.5, 'drag']), [a + long + .001, 0, 'up']] as Event[]; }).flat();

describe('scrolling pulls the car', () => {
  it('the first notch of the wheel already moves it', () => { const v = visit(1, wheel(1, 1)); expect(v.off).toBeLessThan(.05); expect(v.pos).toBeGreaterThan(1.01); });
  it('it stops as soon as the scrolling does, however hard that was', () => { for (const e of [wheel(1, 1), wheel(10, .06), wheel(30, .05), wheel(60, .02, 300)]) expect(visit(1, e).on).toBeLessThan(.85); for (const e of [swipes(1, 300, .18, 1), swipes(1, 700, .1, 1), swipes(1, 300, .9, 1)]) expect(visit(1, e).on).toBeLessThan(1.35); });
  it('a slow and a wild scroller drive at much the same pace, never faster than before', () => { const calm = visit(1, wheel(14, .25)), wild = visit(1, wheel(70, .05, 400)); expect(calm.pos).toBeGreaterThan(1.5); expect(calm.pos).toBeLessThan(2); expect(wild.pos).toBeGreaterThan(1.5); expect(wild.pos).toBeLessThan(2); expect(Math.max(calm.pace, wild.pace)).toBeLessThan(1.51); });
  it('nobody is carried past a project: neither by a hard scroll nor by what a touchpad does afterwards', () => { for (const e of [wheel(110, .05, 400), pad(5.6, 30, 1.6), swipes(12, 500, .12, .5)]) { const v = visit(1, e); expect(v.pos).toBe(2); expect(v.stops).toEqual([2]); } });
  it('whoever goes on scrolling gets on, one stop at a time', () => { for (const e of [wheel(260, 1 / 12), pad(21, 14, 0), swipes(22, 300, .18, 1)]) expect(visit(1, e).stops.slice(0, 3)).toEqual([2, 3, 4].slice(0, visit(1, e).stops.length)); expect(visit(1, wheel(260, 1 / 12)).stops.length).toBeGreaterThan(2); expect(visit(1, swipes(22, 300, .18, 1)).stops.length).toBeGreaterThan(1); });
  it('back works the same way, up to the landing page', () => { expect(visit(2, wheel(60, .08, -100)).stops.slice(0, 1)).toEqual([]); const v = visit(1, wheel(300, 1 / 12, -100)); expect(v.stops).toEqual([0, -1]); expect(v.y).toBe(0); });
  it('from the landing page it comes to the start first', () => { expect(visit(-1, wheel(34, .1)).stops).toEqual([0]); });
  it('turning round answers at once', () => { const v = visit(1, [...wheel(30, .1), [3.02, -100, 'push']]); expect(v.on).toBeLessThan(.7); });
  it('a finger that lies still stops the car', () => { const go = swipes(1, 500, .12, 1), held = visit(1, [...go, [.4, 0, 'down'], [1.5, 0, 'up']]); expect(held.pos).toBeLessThan(visit(1, go).pos - .03); });
  it('Page down goes a screen further and halts at a stop as well', () => { expect(visit(1, [[0, 720, 'stretch']]).pos).toBeCloseTo(1.35, 1); expect(visit(1, [[0, 720, 'stretch'], [.1, 720, 'stretch'], [.2, 720, 'stretch'], [.3, 720, 'stretch']]).pos).toBe(2); });
  it('knows the page from the place, and the place from the page', () => { for (const p of [-.99, -.4, .001, .5, 2.7, 4.999]) { const [a, b] = spot(page, p); expect(a).toBe(b); expect(placeOnPage(tops, page.hold, page.wait, a)).toBeCloseTo(p, 6); } expect(spot(page, -1)).toEqual([0, page.wait]); expect(spot(page, 5)).toEqual([tops[5], tops[5]]); expect(spot(page, 2)).toEqual([tops[2], tops[2]! + page.hold]); });
});
