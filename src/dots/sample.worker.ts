// Turns the car mesh into dots, away from the page's own thread. Always the same dots for the same mesh.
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

if (typeof self !== 'undefined' && 'postMessage' in self && typeof (self as any).document === 'undefined') self.onmessage = (e: MessageEvent<{ buf: ArrayBuffer; count: number }>) => { const d = sampleCar(e.data.buf, e.data.count); (self as any).postMessage(d, [d.index.buffer, d.mesh.buffer, d.pos.buffer, d.nor.buffer, d.mat.buffer]); };
