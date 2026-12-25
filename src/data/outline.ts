import { POINTS, PLACE } from './track';
import { STOPS } from './stops';

/** The lap as an SVG path that starts and ends at the start line, in a 860-wide box. */
export const WIDTH = 860;
const PAD = 14, N = POINTS.length;
const xs = POINTS.map((p) => p[0]), ys = POINTS.map((p) => p[1]);
const x0 = Math.min(...xs), y1 = Math.max(...ys);
const k = (WIDTH - 2 * PAD) / (Math.max(...xs) - x0);
export const HEIGHT = Math.round((y1 - Math.min(...ys)) * k + 2 * PAD);

type XY = [number, number];
const place = ([x, y]: XY): XY => [(x - x0) * k + PAD, (y1 - y) * k + PAD];
const at = (u: number): XY => {
  const f = (((u % 1) + 1) % 1) * N, i = Math.floor(f), t = f - i;
  const a = POINTS[i % N]!, b = POINTS[(i + 1) % N]!;
  return place([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
};
const draw = (pts: XY[]) => pts.map((q, i) => `${i ? 'L' : 'M'}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join('');

const u0 = PLACE.start;
const loop = Array.from({ length: N + 1 }, (_, i) => at(u0 + i / N));
export const LAP = draw(loop);

const lengths = loop.map((_, i) => (i ? Math.hypot(loop[i]![0] - loop[i - 1]![0], loop[i]![1] - loop[i - 1]![1]) : 0));
const total = lengths.reduce((a, b) => a + b, 0);
/** How much of the drawn line comes before each stop: 0 for the start, 1 for the finish. */
export const SHARES = STOPS.map((id) => {
  const steps = (PLACE[id] - u0) * N, whole = Math.floor(steps + 1e-6);
  const sum = lengths.slice(0, whole + 1).reduce((a, b) => a + b, 0) + (steps - whole) * (lengths[whole + 1] ?? 0);
  return Number((sum / total).toFixed(4));
});

const beside = (u: number, metres: number): XY => {
  const a = at(u), b = at(u + 0.004), c = at(u - 0.004), len = Math.hypot(b[0] - c[0], b[1] - c[1]);
  const e = metres * k;
  return [a[0] + ((b[1] - c[1]) / len) * e, a[1] - ((b[0] - c[0]) / len) * e];
};
export const PIT = draw(Array.from({ length: 41 }, (_, j) => {
  const t = j / 40;
  return beside(0.895 + 0.16 * t, Math.min(1, t / 0.12, (1 - t) / 0.12) * 24);
}));

/** The places to choose on the map. Start and finish are one place. */
export const DOTS = [
  ...STOPS.filter((id) => id !== 'finish').map((id) => ({ id: id as string, at: at(PLACE[id]) })),
];
export const PIT_DOT = { id: 'pit-lane', at: beside(0.965, 24) };
