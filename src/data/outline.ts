import { LENGTH, PIT as BOX, beside, car, centre } from '../world/circuit';
import { AT } from '../world/drive';
import { STOPS } from './stops';

/** The same circuit the car drives, as an SVG path that starts and ends where the car starts, in a 860-wide box. */
export const WIDTH = 860;
const PAD = 14, N = 260, s0 = AT[0]!;
type XY = [number, number];
const around = Array.from({ length: N + 1 }, (_, i) => centre(s0 + (i / N) * LENGTH));
const xs = around.map((p) => p[0]), ys = around.map((p) => p[1]);
const x0 = Math.min(...xs), y0 = Math.min(...ys), k = (WIDTH - 2 * PAD) / (Math.max(...xs) - x0);
export const HEIGHT = Math.round((Math.max(...ys) - y0) * k + 2 * PAD);
const place = ([x, y]: XY): XY => [(x - x0) * k + PAD, (y - y0) * k + PAD];
const draw = (pts: XY[]) => pts.map(place).map((q, i) => `${i ? 'L' : 'M'}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join('');
export const LAP = draw(around);

/** How much of the drawn line comes before each stop: 0 for the start, 1 for the finish. */
export const SHARES = AT.map((s) => Number(Math.min(1, (s - s0) / LENGTH).toFixed(4)));

export const PIT = draw(Array.from({ length: 41 }, (_, j) => {
  const s = BOX.in[0] + ((BOX.out[1] - BOX.in[0]) * j) / 40, c = car(s, true);
  return [c.x, c.z];
}));

/** The places to choose on the map. Start and finish are one place. */
export const DOTS = STOPS.flatMap((id, i) => (id === 'finish' ? [] : [{ id: id as string, at: place(id === 'pit-lane' ? beside(AT[i]!, BOX.lane) : centre(AT[i]!)) }]));
