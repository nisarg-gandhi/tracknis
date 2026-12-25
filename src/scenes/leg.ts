// A leg is the stretch of road between two stops. It places both scenes, joins their roads and knows where the car is.
import type { StopScene, V2 } from './types';

/** Moves a scene's own coordinates into the leg's metres: turn, scale, shift. */
export interface Frame { x: number; z: number; c: number; s: number; k: number }
export const place = (f: Frame, p: V2): V2 => [f.x + f.k * (f.c * p[0] - f.s * p[1]), f.z + f.k * (f.s * p[0] + f.c * p[1])];
export const turn = (f: Frame, d: V2): V2 => [f.c * d[0] - f.s * d[1], f.s * d[0] + f.c * d[1]];

export interface Leg { from: StopScene; to: StopScene; a: Frame; b: Frame; path: Float32Array; n: number; step: number; carA: number; carB: number; length: number; mid: V2; size: number }

const dir = (a: V2, b: V2): V2 => { const x = b[0] - a[0], z = b[1] - a[1], l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
/** Gap between the two scenes' own roads, in metres, and how much the road turns across it. */
const GAP = 70, BEND = -0.12;

export function makeLeg(from: StopScene, to: StopScene): Leg {
  const a: Frame = { x: 0, z: 0, c: 1, s: 0, k: from.scale };
  const pa = from.road.map(p => place(a, p)), end = pa[pa.length - 1], h = dir(pa[pa.length - 2], end);
  const r0 = to.road, hb = dir(r0[0], r0[1]);
  const ang = Math.atan2(h[1], h[0]) + BEND - Math.atan2(hb[1], hb[0]);
  const b: Frame = { x: 0, z: 0, c: Math.cos(ang), s: Math.sin(ang), k: to.scale };
  const mid = Math.atan2(h[1], h[0]) + BEND / 2, entry: V2 = [end[0] + GAP * Math.cos(mid), end[1] + GAP * Math.sin(mid)];
  const e0 = place(b, r0[0]); b.x = entry[0] - e0[0]; b.z = entry[1] - e0[1];
  const pb = r0.map(p => place(b, p)), h2 = dir(pb[0], pb[1]);
  const join: V2[] = []; for (let i = 1; i < 24; i++) { const t = i / 24, u = 1 - t, m = GAP * .36; const p1 = [end[0] + h[0] * m, end[1] + h[1] * m], p2 = [entry[0] - h2[0] * m, entry[1] - h2[1] * m]; join.push([0, 1].map(k => u * u * u * end[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * entry[k]) as V2); }
  const raw = [...pa, ...join, ...pb]; const L = [0]; for (let i = 1; i < raw.length; i++) L.push(L[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
  const length = L[L.length - 1], n = 512, step = length / (n - 1), path = new Float32Array(n * 4);
  let j = 0; for (let i = 0; i < n; i++) { const s = Math.min(length, i * step); while (j < L.length - 2 && L[j + 1] < s) j++; const t = (s - L[j]) / (L[j + 1] - L[j] || 1); path[i * 4] = raw[j][0] + (raw[j + 1][0] - raw[j][0]) * t; path[i * 4 + 1] = raw[j][1] + (raw[j + 1][1] - raw[j][1]) * t; }
  const along = (pts: V2[], off: number, k: number) => { const i = Math.floor(k), t = k - i; return L[off + i] + (t ? (L[off + i + 1] - L[off + i]) * t : 0); };
  const carA = along(pa, 0, from.car), carB = along(pb, pa.length + join.length, to.car);
  const A = place(a, [0, 0]), B = place(b, [0, 0]); const m: V2 = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
  return { from, to, a, b, path, n, step, carA, carB, length, mid: m, size: Math.hypot(A[0] - B[0], A[1] - B[1]) + 2100 };
}

/** Position and heading at a distance along the road. */
export function onRoad(l: Leg, s: number): { x: number; z: number; c: number; s: number } {
  const at = (d: number): V2 => { const u = Math.max(0, Math.min(l.n - 1.001, d / l.step)), i = Math.floor(u), t = u - i, p = l.path; return [p[i * 4] + (p[i * 4 + 4] - p[i * 4]) * t, p[i * 4 + 1] + (p[i * 4 + 5] - p[i * 4 + 1]) * t]; };
  const p = at(s), d = dir(at(s - 1.8), at(s + 1.8)); return { x: p[0], z: p[1], c: d[0], s: d[1] };
}
