// Turns the car mesh into dots, away from the page's own thread. Always the same dots for the same mesh.
import { EYE, LEDS, NEAR, onWheel, screen, weight } from './seat';

export interface CarDots { index: Uint16Array; mesh: Float32Array; pos: Float32Array; nor: Int8Array; mat: Uint8Array; count: number; area: number }

export function readCar(buf: ArrayBuffer) {
  const dv = new DataView(buf), nv = dv.getUint32(0, true), ni = dv.getUint32(4, true), b = Array.from({ length: 6 }, (_, i) => dv.getFloat32(8 + i * 4, true));
  const q = new Uint16Array(buf, 32, nv * 3), o = new Int8Array(buf, 32 + nv * 6, nv * 2), am = new Uint8Array(buf, 32 + nv * 8, nv * 2), index = new Uint16Array(buf.slice(32 + nv * 10, 32 + nv * 10 + ni * 2));
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) { for (let k = 0; k < 3; k++) pos[i * 3 + k] = b[k] + q[i * 3 + k] / 65535 * (b[k + 3] - b[k]); let x = o[i * 2] / 127, y = o[i * 2 + 1] / 127; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const a = (1 - Math.abs(y)) * Math.sign(x || 1), c = (1 - Math.abs(x)) * Math.sign(y || 1); x = a; y = c; } const l = Math.hypot(x, y, z) || 1; nor[i * 3] = x / l; nor[i * 3 + 1] = y / l; nor[i * 3 + 2] = z / l; }
  return { pos, nor, am, index };
}

/** Orders points so that any first part of the list is evenly spread: coarse spacing first, then finer. */
export function spread(p: Float32Array, n: number, area: number): Uint32Array {
  const out = new Uint32Array(n); let m = 0; let left: Uint32Array | number[] = Uint32Array.from({ length: n }, (_, i) => i);
  for (let want = Math.max(256, n / 512); m < n; want *= 1.6) {
    const r = .72 * Math.sqrt(area / want), last = want > n * 1.2; if (last) { for (const i of left) out[m++] = i; break; }
    const inv = 1 / r, grid = new Map<number, number[]>(), key = (x: number, y: number, z: number) => (x + 512) * 1048576 + (y + 512) * 1024 + z + 512, put = (i: number) => { const k = key(Math.floor(p[i * 3] * inv), Math.floor(p[i * 3 + 1] * inv), Math.floor(p[i * 3 + 2] * inv)); const c = grid.get(k); c ? c.push(i) : grid.set(k, [i]); };
    for (let i = 0; i < m; i++) put(out[i]);
    const rest: number[] = [];
    next: for (const i of left) { const X = p[i * 3], Y = p[i * 3 + 1], Z = p[i * 3 + 2], a = Math.floor(X * inv), b = Math.floor(Y * inv), c = Math.floor(Z * inv);
      for (let x = a - 1; x <= a + 1; x++) for (let y = b - 1; y <= b + 1; y++) for (let z = c - 1; z <= c + 1; z++) { const g = grid.get(key(x, y, z)); if (g) for (const j of g) { const dx = p[j * 3] - X, dy = p[j * 3 + 1] - Y, dz = p[j * 3 + 2] - Z; if (dx * dx + dy * dy + dz * dz < r * r) { rest.push(i); continue next; } } }
      out[m++] = i; put(i); }
    left = rest;
  }
  return out;
}

export function sampleCar(buf: ArrayBuffer, count: number): CarDots {
  const { pos: V, nor: N, am, index } = readCar(buf); let s = 7; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const nt = index.length / 3, cum = new Float64Array(nt); let area = 0;
  for (let t = 0; t < nt; t++) { const [a, b, c] = [index[t * 3] * 3, index[t * 3 + 1] * 3, index[t * 3 + 2] * 3]; const ux = V[b] - V[a], uy = V[b + 1] - V[a + 1], uz = V[b + 2] - V[a + 2], vx = V[c] - V[a], vy = V[c + 1] - V[a + 1], vz = V[c + 2] - V[a + 2]; area += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; cum[t] = area; }
  const P = new Float32Array(count * 3), D = new Float32Array(count * 3), M = new Uint8Array(count * 2); let t = 0;
  for (let i = 0; i < count; i++) {
    const want = (i + rnd()) / count * area; while (t < nt - 1 && cum[t] < want) t++;
    let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v, side = rnd() < .5 ? -1 : 1, id = [index[t * 3], index[t * 3 + 1], index[t * 3 + 2]], ws = [w, u, v];
    let ao = 0; for (let k = 0; k < 3; k++) { for (let e = 0; e < 3; e++) { P[i * 3 + e] += V[id[k] * 3 + e] * ws[k]; D[i * 3 + e] += N[id[k] * 3 + e] * ws[k]; } ao += am[id[k] * 2] * ws[k]; }
    P[i * 3 + 2] *= side; D[i * 3 + 2] *= side; M[i * 2] = ao; M[i * 2 + 1] = am[id[ws.indexOf(Math.max(...ws))] * 2 + 1];
  }
  const order = spread(P, count, area * 2), pos = new Float32Array(count * 3), nor = new Int8Array(count * 4), mat = new Uint8Array(count * 4);
  for (let i = 0; i < count; i++) { const j = order[i]; for (let k = 0; k < 3; k++) pos[i * 3 + k] = P[j * 3 + k]; const l = Math.hypot(D[j * 3], D[j * 3 + 1], D[j * 3 + 2]) || 1; for (let k = 0; k < 3; k++) nor[i * 4 + k] = Math.round(D[j * 3 + k] / l * 127); mat[i * 4] = M[j * 2]; mat[i * 4 + 1] = M[j * 2 + 1]; }
  return { index, mesh: V, pos, nor, mat, count, area: area * 2 };
}

/** The car as seen from the driver's seat. `car`: the whole model, `near`: the finer one around the seat. */
export function sampleSeat(car: ArrayBuffer, near: ArrayBuffer, count: number): CarDots {
  const A = readCar(car), B = readCar(near), far = A.pos.length / 3; let s = 11; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const V = new Float32Array(A.pos.length + B.pos.length), N = new Float32Array(V.length), am = new Uint8Array(A.am.length + B.am.length); V.set(A.pos); V.set(B.pos, A.pos.length); N.set(A.nor); N.set(B.nor, A.pos.length); am.set(A.am); am.set(B.am, A.am.length);
  // the whole car without its helmet, without what the driver has behind them, and without what the finer model brings
  const keep: number[] = []; for (let t = 0; t < A.index.length; t += 3) { const id = [A.index[t]!, A.index[t + 1]!, A.index[t + 2]!], [x, y, z] = [0, 1, 2].map(k => (V[id[0]! * 3 + k]! + V[id[1]! * 3 + k]! + V[id[2]! * 3 + k]!) / 3) as [number, number, number]; if (x < NEAR.from[0] || am[id[0]! * 2 + 1] === 3 || x < NEAR.to[0] && y > NEAR.from[1] && y < NEAR.to[1] && z < NEAR.to[2]) continue; keep.push(...id); }
  for (const i of B.index) keep.push(i + far);
  // both halves, cut into pieces small enough for one weight each
  type P = [number, number, number]; const at = (list: Float32Array, i: number, side: number): P => [list[i * 3]!, list[i * 3 + 1]!, list[i * 3 + 2]! * side], half = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const tri: { p: [P, P, P]; n: [P, P, P]; o: [number, number, number]; m: number }[] = [], cum: number[] = []; let sum = 0;
  const add = (p: [P, P, P], n: [P, P, P], o: [number, number, number], m: number, deep: number) => {
    const c: P = [(p[0][0] + p[1][0] + p[2][0]) / 3, (p[0][1] + p[1][1] + p[2][1]) / 3, (p[0][2] + p[1][2] + p[2][2]) / 3], e = [0, 1, 2].map(k => { const a = p[k]!, b = p[(k + 1) % 3]!; return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }), long = Math.max(...e);
    if (deep < 6 && long > .18 * Math.hypot(c[0] - EYE[0], c[1] - EYE[1], c[2] - EYE[2])) { const k = e.indexOf(long), i = k, j = (k + 1) % 3, l = (k + 2) % 3, mp = half(p[i]!, p[j]!), mn = half(n[i]!, n[j]!), mo = (o[i]! + o[j]!) / 2; add([p[i]!, mp, p[l]!], [n[i]!, mn, n[l]!], [o[i]!, mo, o[l]!], m, deep + 1); add([mp, p[j]!, p[l]!], [mn, n[j]!, n[l]!], [mo, o[j]!, o[l]!], m, deep + 1); return; }
    const u = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], v = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]], area = Math.hypot(u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!) / 2, q = [0, 1, 2].map(k => (n[0][k]! + n[1][k]! + n[2][k]!) / 3), l = Math.hypot(...q) || 1;
    sum += area * weight(...c, q[0]! / l, q[1]! / l, q[2]! / l, m); tri.push({ p, n, o, m }); cum.push(sum);
  };
  for (let t = 0; t < keep.length; t += 3) { const id = [keep[t]!, keep[t + 1]!, keep[t + 2]!], m = [0, 1, 2].map(k => am[id[k]! * 2 + 1]!).sort()[1]!; for (const side of [1, -1]) add(id.map(i => at(V, i, side)) as [P, P, P], id.map(i => at(N, i, side)) as [P, P, P], id.map(i => am[i * 2]!) as [number, number, number], m, 0); }
  // more dots than needed; those with something in front of them are left out
  const all = Math.floor(count * 1.9), P = new Float32Array(all * 3), D = new Float32Array(all * 3), S = new Float32Array(all * 3), M = new Uint8Array(all * 2), T = new Float32Array(all), cell = new Int32Array(all), W = 420, front = new Float32Array(W * W).fill(9); let t = 0;
  for (let i = 0; i < all; i++) {
    const want = (i + rnd()) / all * sum; while (t < tri.length - 1 && cum[t]! < want) t++; const { p, n, o, m } = tri[t]!; let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v;
    for (let k = 0; k < 3; k++) { P[i * 3 + k] = p[0][k]! * w + p[1][k]! * u + p[2][k]! * v; D[i * 3 + k] = n[0][k]! * w + n[1][k]! * u + n[2][k]! * v; } M[i * 2] = o[0] * w + o[1] * u + o[2] * v; M[i * 2 + 1] = m;
    const d = [P[i * 3]! - EYE[0], P[i * 3 + 1]! - EYE[1], P[i * 3 + 2]! - EYE[2]], r = Math.hypot(...d); T[i] = r; for (let k = 0; k < 3; k++) S[i * 3 + k] = d[k]! / r;
    const a = Math.atan2(S[i * 3 + 2]!, S[i * 3]!), b = Math.asin(S[i * 3 + 1]!), q = cell[i] = Math.min(W - 1, Math.max(0, Math.floor((a / 3.2 + .5) * W))) + W * Math.min(W - 1, Math.max(0, Math.floor((b / 3.2 + .5) * W))); if (r < front[q]!) front[q] = r;
  }
  let n = 0; for (let i = 0; i < all; i++) { if (T[i]! > front[cell[i]!]! * 1.09 + .012) continue; for (let k = 0; k < 3; k++) { P[n * 3 + k] = P[i * 3 + k]!; D[n * 3 + k] = D[i * 3 + k]!; S[n * 3 + k] = S[i * 3 + k]!; } M[n * 2] = M[i * 2]!; M[n * 2 + 1] = M[i * 2 + 1]!; n++; }
  const order = spread(S, n, sum * n / all), size = Math.min(n, count), pos = new Float32Array(size * 3), nor = new Int8Array(size * 4), mat = new Uint8Array(size * 4);
  for (let i = 0; i < size; i++) {
    const j = order[i]!, l = Math.hypot(D[j * 3]!, D[j * 3 + 1]!, D[j * 3 + 2]!) || 1, m = M[j * 2 + 1]!; for (let k = 0; k < 3; k++) { pos[i * 3 + k] = P[j * 3 + k]!; nor[i * 4 + k] = Math.round(D[j * 3 + k]! / l * 127); } mat[i * 4] = M[j * 2]!; mat[i * 4 + 1] = m;
    if (m === 7 || m === 8) { const [x, y] = onWheel(pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!); if (m === 7) { const [a, b] = screen(x, y - .012); mat[i * 4] = a * 255; mat[i * 4 + 2] = b * 255; } else { const u = (x / .124 + .5) * LEDS, c = Math.floor(u); mat[i * 4] = Math.abs(u - c - .5) < .36 ? 255 : 0; mat[i * 4 + 2] = Math.max(0, Math.min(255, (c + .5) / LEDS * 255)); } }
  }
  return { index: Uint16Array.from(keep), mesh: V, pos, nor, mat, count: size, area: sum * n / all };
}

/** Either the car from outside, or, with `near`, from the driver's seat. */
if (typeof self !== 'undefined' && 'postMessage' in self && typeof (self as any).document === 'undefined') self.onmessage = (e: MessageEvent<{ buf: ArrayBuffer; near?: ArrayBuffer; count: number }>) => { const { buf, near, count } = e.data, d = near ? sampleSeat(buf, near, count) : sampleCar(buf, count); (self as any).postMessage(d, [d.index.buffer, d.mesh.buffer, d.pos.buffer, d.nor.buffer, d.mat.buffer]); };
