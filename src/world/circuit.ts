// The whole circuit as one real place, in metres. x is east, z is south, distance `s` runs in race direction.
// No drawing in here: the road, walls, camera, map and tests all read the same numbers.
import track from './track.json' with { type: 'json' };
import { atan2, cos, exp, hypot, sin } from './exact';
export type V2 = [number, number];

/** Metres here per metre of the real Marina Bay outline. */
export const SCALE = .45;
export const N = 2048;
/** Half the width of the road, and where the walls stand when nothing pushes them out. */
export const ROAD = 5.6, WALL = 8.2;
/** The pit lane runs beside the main straight, on the inside, with a wall all along it: in before the building, out after it. Distances are along the lap; the line is at 6. `first`: the middle of the first garage. `box`: where the car stops for it. `lane`: past the garages, `fast`: along the wall, from there to the way out. */
export const LINE = 6, PIT = { from: -112, to: 38, facade: 21, first: -88, box: -89.8, in: [-162, -100] as V2, over: [-50, -4] as V2, out: [35, 80] as V2, lane: -16.8, fast: -11 };

const { max, min, abs, PI } = Math;
export const ss = (a: number, b: number, x: number) => { x = min(1, max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mod = (a: number, n: number) => ((a % n) + n) % n;

const SRC = track.short as V2[], xs = SRC.map(p => p[0]), ys = SRC.map(p => p[1]);
/** Centre of the outline: the origin of the world. */
const C: V2 = [(min(...xs) + max(...xs)) / 2, (min(...ys) + max(...ys)) / 2];

/** Evenly spaced points round a closed line. */
function even(p: V2[], n: number): { pts: V2[]; length: number } {
  const L = [0]; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; L.push(L[i] + hypot(b[0] - a[0], b[1] - a[1])); }
  const length = L[p.length], pts: V2[] = []; let j = 0;
  for (let i = 0; i < n; i++) { const s = i / n * length; while (L[j + 1] < s) j++; const t = (s - L[j]) / (L[j + 1] - L[j] || 1), a = p[j], b = p[(j + 1) % p.length]; pts.push([mix(a[0], b[0], t), mix(a[1], b[1], t)]); }
  return { pts, length };
}
const bend = (p: V2[], step: number, k = 4) => p.map((b, i) => { const a = p[mod(i - k, p.length)], c = p[(i + k) % p.length]; const u = atan2(b[1] - a[1], b[0] - a[0]), v = atan2(c[1] - b[1], c[0] - b[0]); return (mod(v - u + PI, 2 * PI) - PI) / (k * step); });
/** Average over a window of `r` metres, round the loop. */
function soft(v: Float32Array | number[], r: number, step: number) {
  const n = v.length, w = max(1, Math.round(r / step)), g = Array.from({ length: 4 * w + 1 }, (_, k) => exp(-(k - 2 * w) * (k - 2 * w) / (w * w))), all = g.reduce((a, b) => a + b), o = new Float32Array(n);
  for (let i = 0; i < n; i++) { let a = 0, j = mod(i - 2 * w, n); for (let k = 0; k < g.length; k++) { a += v[j] * g[k]; if (++j === n) j = 0; } o[i] = a / all; }
  return o;
}

function lay() {
  let { pts, length } = even(SRC.map(p => [(p[0] - C[0]) * SCALE, -(p[1] - C[1]) * SCALE]), N), step = length / N;
  // ease the corners until a car with this wide a road fits round every one of them
  for (let r = 0; r < 400; r++) {
    const k = bend(pts, step), tight = soft(k.map(v => ss(1 / 17, 1 / 13.5, abs(v))), 5, step); if (max(...k.map(abs)) < 1 / 14) break;
    pts = pts.map((p, i) => { const w = .5 * min(1, .06 + tight[i] * 2), a = pts[mod(i - 3, N)], b = pts[(i + 3) % N]; return [mix(p[0], (a[0] + b[0]) / 2, w), mix(p[1], (a[1] + b[1]) / 2, w)]; });
    ({ pts, length } = even(pts, N)); step = length / N;
  }
  return { pts, length, step, k: soft(bend(pts, step), 3, step) };
}
const road = lay();
export const LENGTH = road.length, STEP = road.step, POINTS = road.pts, BEND = road.k;
/** Distance as -half..half of the lap, so places near the line read naturally. */
export const near0 = (s: number) => { s = mod(s, LENGTH); return s > LENGTH / 2 ? s - LENGTH : s; };
/** Any list with one value per point, read between points. */
export const read = (v: ArrayLike<number>, s: number) => { const u = mod(s, LENGTH) / STEP, i = Math.floor(u) % N; return mix(v[i], v[(i + 1) % N], u - Math.floor(u)); };

/** Centre of the road. */
export function centre(s: number): V2 { const u = mod(s, LENGTH) / STEP, i = Math.floor(u) % N, t = u - Math.floor(u), a = POINTS[i], b = POINTS[(i + 1) % N]; return [mix(a[0], b[0], t), mix(a[1], b[1], t)]; }
/** Race direction. */
export function heading(s: number): V2 { const a = centre(s - 1.2), b = centre(s + 1.2), l = hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }
/** A point `off` metres right of the centre. */
export function beside(s: number, off: number): V2 { const p = centre(s), h = heading(s); return [p[0] - h[1] * off, p[1] + h[0] * off]; }

/** Where a project stands beside the road, and which stretch of walls and lights makes way for it. */
export const STAGE = { 'serving-labs': 446, 'stylelens': 800, 'cifar-diffusion': 1112 } as const;
const open = (s: number) => max(...Object.values(STAGE).map(p => 1 - ss(44, 60, abs(mod(s - p + LENGTH / 2, LENGTH) - LENGTH / 2))));

/** Pole position: how far right of the middle its box is painted, and where its front line is. The boxes behind it take turns on both sides, 8 metres apart. */
export const POLE = { off: -2.35, front: -6 };
/** The line the car takes: from its box on the grid to the middle, then wide before a corner and close to the inside in it. */
const inner = soft(Float32Array.from(BEND, k => max(-1, min(1, k * 34))), 9, STEP), wide = soft(inner, 34, STEP);
const racing = Float32Array.from(inner, (v, i) => 2.9 * v - 2.6 * wide[i]);
export function lane(s: number, pit = false) {
  const q = near0(s), calm = 1 - open(s); let l = read(racing, s) * calm * ss(18, 60, abs(q + 6)) + POLE.off * ss(-40, -14, q) * (1 - ss(-4, 44, q));
  if (pit) l = mix(l, mix(PIT.lane, PIT.fast, ss(...PIT.over, q)), ss(...PIT.in, q) * (1 - ss(...PIT.out, q)));
  return l;
}
/** The car: place and direction, including its own line across the road. */
export function car(s: number, pit = false) {
  const at = (d: number) => beside(d, lane(d, pit)), p = at(s), a = at(s - 1.7), b = at(s + 1.7), l = hypot(b[0] - a[0], b[1] - a[1]);
  return { x: p[0], z: p[1], c: (b[0] - a[0]) / l, s: (b[1] - a[1]) / l };
}

/** Walls: how far left and right they stand, and how high the fence on top is. */
export const walls = (() => {
  const L = new Float32Array(N), R = new Float32Array(N), fl = new Float32Array(N), fr = new Float32Array(N), kl = new Float32Array(N), kr = new Float32Array(N);
  const out = soft(Float32Array.from(BEND, k => ss(1 / 60, 1 / 26, abs(k)) * Math.sign(k)), 8, STEP), hard = Float32Array.from(BEND, k => ss(1 / 70, 1 / 48, abs(k)) * Math.sign(k));
  const kerbIn = soft(hard, 4, STEP), late = Math.round(24 / STEP);
  for (let i = 0; i < N; i++) {
    const s = i * STEP, q = near0(s), pit = ss(-166, -114, q) * (1 - ss(40, 72, q)), o = open(s), hall = q > PIT.from - 1 && q < PIT.to + 1;
    // bend > 0 turns right here, so the outside is on the left
    L[i] = mix(WALL + 3.2 * max(0, out[i]), PIT.facade, pit); R[i] = WALL + 3.2 * max(0, -out[i]);
    fl[i] = hall ? -1 : 2.6 * (1 - o) * (1 - pit); // below zero: no wall, the pit building stands here
    fr[i] = 2.6 * (1 - o);
    const e = kerbIn[mod(i - late, N)]; kl[i] = max(-kerbIn[i], .9 * max(0, e)) * (1 - ss(-140, -110, q) * (1 - ss(20, 50, q))); kr[i] = max(kerbIn[i], .9 * max(0, -e));
  }
  // two parts of the lap pass close to each other: the walls there meet in the middle instead of crossing
  const close = 2 * WALL + 8;
  for (let i = 0; i < N; i++) for (let j = 0, d = 0; j < N; j += max(3, Math.floor((d - close) / STEP))) { // no point can come closer faster than the road is long, so far ones are skipped
    const dx = POINTS[j][0] - POINTS[i][0], dz = POINTS[j][1] - POINTS[i][1]; d = Math.sqrt(dx * dx + dz * dz); if (d > close || abs(mod(j - i + N / 2, N) - N / 2) * STEP < 40) continue;
    const h = heading(i * STEP), v = dx * -h[1] + dz * h[0], w = v > 0 ? R : L; w[i] = min(w[i], max(ROAD + 1.2, d / 2 - .4));
  }
  return { left: soft(L, 1.5, STEP), right: soft(R, 1.5, STEP), fenceLeft: fl, fenceRight: fr, kerbLeft: kl, kerbRight: kr };
})();
/** Whether a car here has a wheel on a kerb: 1 or 0. */
export const onKerb = (s: number, off: number) => Number(off < -4.7 && read(walls.kerbLeft, s) > .4 || off > 4.7 && read(walls.kerbRight, s) > .4);

/** Light masts: an even rhythm round the lap, on the outside, leaving the project stops free. */
export const MASTS = Array.from({ length: Math.round(LENGTH / 27) }, (_, i) => i * LENGTH / Math.round(LENGTH / 27)).map(s => ({ s, on: open(s) < .3 }));
export const MAST_GAP = LENGTH / MASTS.length;

/** Everything the shaders need about the road, one column per point. */
export function pathTexture() {
  const d = new Float32Array(N * 4 * 3);
  for (let i = 0; i < N; i++) { const h = heading(i * STEP); d.set([POINTS[i][0], POINTS[i][1], h[0], h[1]], i * 4); d.set([BEND[i], walls.left[i], walls.right[i], racing[i]], (N + i) * 4); d.set([walls.fenceLeft[i], walls.fenceRight[i], walls.kerbLeft[i], walls.kerbRight[i]], (2 * N + i) * 4); }
  return d;
}
export const bearing = (deg: number): V2 => [sin(deg * PI / 180), -cos(deg * PI / 180)];
