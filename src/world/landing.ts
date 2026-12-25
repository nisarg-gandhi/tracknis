// The landing page: the whole lap hanging in the dark, with every place to go standing on it.
// No drawing in here. The live picture, the labels in the page and the still picture all read the same numbers.
import { gauss, seeded } from '../dots/random';
import { LENGTH, LINE, MASTS, N, POINTS, ROAD, STEP, beside, mix, read, ss, walls, type V2 } from './circuit';

type V3 = [number, number, number];
export interface Eye { o: V3; t: V3; f: number; sh: [number, number] }

const xs = POINTS.map(p => p[0]), zs = POINTS.map(p => p[1]), box = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] as const;
const CX = (box[0] + box[1]) / 2, CZ = (box[2] + box[3]) / 2, R = box[1] - box[0];

/** Where the camera hangs, on a wide or a tall screen. `turn`: how far round the lap it has drifted, in radians. */
export function eye(tall: boolean, turn = 0): Eye {
  const a = 1.35 + turn;
  return tall ? { o: [CX + Math.cos(a - 1.5) * R * 1.3, R * .82, CZ + Math.sin(a - 1.5) * R * 1.3], t: [CX, -6, CZ], f: 1.5, sh: [0, .3] }
    : { o: [CX + Math.cos(a) * R * .8, R * .36, CZ + Math.sin(a) * R * .8], t: [CX, -10, CZ], f: 1.78, sh: [.08, .24] };
}

/** The places, in the order the car meets them. */
export const PLACES = [
  { id: 'start', at: beside(LINE, 0) }, { id: 'serving-labs', at: beside(446, 0) }, { id: 'stylelens', at: beside(800, 0) }, { id: 'cifar-diffusion', at: beside(1112, 0) }, { id: 'pit-lane', at: beside(-96, -17) },
] as const satisfies readonly { id: string; at: V2 }[];

/** Shape of the still picture of the landing, and where the places are in it, as shares of its width and height. */
export const SHAPE = { wide: 16 / 9, tall: 390 / 844 };
export function spots(tall: boolean) {
  const { o, t, f, sh } = eye(tall), l = Math.hypot(t[0] - o[0], t[1] - o[1], t[2] - o[2]), z = [(t[0] - o[0]) / l, (t[1] - o[1]) / l, (t[2] - o[2]) / l] as const, h = Math.hypot(z[0], z[2]), x = [-z[2] / h, 0, z[0] / h] as const, y = [x[1] * z[2] - x[2] * z[1], x[2] * z[0] - x[0] * z[2], x[0] * z[1] - x[1] * z[0]] as const;
  return PLACES.map(({ at }) => { const d = [at[0] - o[0], -o[1], at[1] - o[2]] as const, dot = (v: readonly number[]) => d[0] * v[0]! + d[1] * v[1]! + d[2] * v[2]!, far = dot(z); return [.5 + (f * dot(x) / far + sh[0]) / SHAPE[tall ? 'tall' : 'wide'] / 2, .5 - (f * dot(y) / far + sh[1]) / 2] as V2; });
}

/** Numbers for one dot: place, light, size, and what it belongs to: metres along the road, -1 for nothing, or -2 and below for a line round the lap. */
export const EACH = 6;
/** The dots, in a mixed order, so any first part of them is a thinner version of the whole picture. */
export function dust(thin = 1) {
  const rnd = seeded(8), D: number[] = [], put = (x: number, y: number, z: number, a: number, r: number, s: number) => { if (thin >= 1 || rnd() < thin) D.push(x, y, z, a, r, s); };
  // the road: two edges, and light that lies on it
  for (let i = 0; i < 40000; i++) { const s = rnd() * LENGTH, p = beside(s, (i % 2 ? 1 : -1) * (ROAD - .3) + gauss(rnd) * .34); put(p[0], 0, p[1], .62, .56, s); }
  for (let i = 0; i < 46000; i++) { const s = rnd() * LENGTH, p = beside(s, gauss(rnd) * 1.9); put(p[0], .3, p[1], .07 + .10 * rnd(), .5, s); }
  for (let i = 0; i < 26000; i++) { const s = rnd() * LENGTH, w = ROAD + 2 + Math.abs(gauss(rnd)) * 9, p = beside(s, (rnd() < .5 ? -1 : 1) * w); put(p[0], 0, p[1], .10 + .22 * rnd(), .5, -1); }
  for (const m of MASTS) { const o = read(walls.right, m.s) + 3, foot = beside(m.s, o), lamp = beside(m.s, o - 2); for (let y = 0; y < 9; y += .5) put(foot[0], y, foot[1], .16, .5, -1); put(lamp[0], 9, lamp[1], 1, 1.05, -1); }
  for (let i = 0; i < 700; i++) { const p = beside(LINE + gauss(rnd) * .5, (rnd() * 2 - 1) * 9); put(p[0], .5, p[1], 1, .7, -1); }
  // lines at even distances round it, like the lines on a map
  const line = Float32Array.from({ length: Math.ceil(N / 10) * 2 }, (_, i) => POINTS[(i >> 1) * 10]![i % 2]!), near = (x: number, z: number) => { let b = 1e9; for (let i = 0; i < line.length; i += 2) { const u = line[i]! - x, v = line[i + 1]! - z, d = u * u + v * v; if (d < b) b = d; } return Math.sqrt(b); };
  const land = (x: number, z: number, d: number) => -3 - d * .05 + 7 * Math.sin(x * .012 + 1) * Math.sin(z * .015) * ss(10, 120, d);
  [26, 46, 70, 98, 130, 168, 212, 262, 320].forEach((d, k) => { for (let i = 0; i < N; i += .5) for (const e of [-1, 1]) { const s = i * STEP, p = beside(s, e * d); if (near(p[0], p[1]) < d - 1.2) continue; for (let q = 0; q < 1 + d / 90; q++) { const g = beside(s + rnd() * STEP * .5, e * (d + gauss(rnd) * .35)); put(g[0], land(g[0], g[1], d), g[1], .34 - .022 * k, .52, -2 - k); } } });
  for (let i = 0; i < 60000; i++) { const x = mix(box[0] - 420, box[1] + 420, rnd()), z = mix(box[2] - 420, box[3] + 420, rnd()), d = near(x, z); if (d < 12 || rnd() > Math.exp(-d / 130) * .8) continue; put(x, land(x, z, d), z, .10 + .25 * rnd(), .48, -1); }
  const n = D.length / EACH, out = new Float32Array(D.length), order = Uint32Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)), a = order[i]!; order[i] = order[j]!; order[j] = a; }
  for (let i = 0; i < n; i++) for (let k = 0; k < EACH; k++) out[i * EACH + k] = D[order[i]! * EACH + k]!;
  return out;
}
