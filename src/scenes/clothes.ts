// Works out every dot of the clothes in stop 3. No page or graphics code in here, so it runs in a worker.
import { gauss, seeded } from '../dots/random';
import { cloth, inside, small } from './garments';

export type Piece = [x: number, y: number, z: number, height: number, kind: string];
export const WIDE: Piece[] = [[-5.2, .75, 0, 12.4, 'dress'], [2.2, 8.3, -1, 5.6, 'sleeve'], [7.2, 9.6, -2, 5.4, 'dress'], [12.2, 6.7, -1, 5.6, 'gown'], [7.9, 3.0, 0, 5.4, 'slip'], [3.0, 1.9, 1, 5.0, 'dress']];
export const TALL: Piece[] = [[0, .75, 0, 8.7, 'dress'], [-3.75, 9.7, 0, 3.3, 'sleeve'], [0, 10.0, 0, 3.3, 'dress'], [3.75, 9.7, 0, 3.3, 'gown'], [-1.95, 13.3, 0, 3.2, 'slip'], [1.95, 13.3, 0, 3.2, 'dress']];


export interface Clothes { P: Float32Array; C: Float32Array; M: Float32Array }
export function clothes(tall: boolean): Clothes {
  const r = seeded(17), big = tall ? TALL : WIDE;
  const P: number[] = [], C: number[] = [], M: number[] = []; // place; turning point; light, own number, candidates per square unit, group
  let x = .5, y = .5; const next = () => { x = (x + .7548776662466927) % 1; y = (y + .5698402909980532) % 1; };
  big.forEach(([px, py, pz, h, k], j) => { const rho = tall ? 2000 : 1500, n = Math.round(rho * h * h); for (let i = 0; i < n; i++) { next(); const jt = .4 / Math.sqrt(i + 1), gx = x - .5 + (r() - .5) * jt, gy = y * 1.04 - .03 + (r() - .5) * jt; if (!inside(k, gx, gy)) continue; const l = Math.min(1, cloth(k, gx, gy) * (j ? 1.25 : 1)), xi = i / n; if (xi > l * .9) continue; P.push(gx * h, py + gy * h, 0); C.push(px, pz); M.push(l, xi, rho, j); } });
  // small pieces of one kind share one list of dots, so a few hundred of them are quick to make
  const lists = new Map<string, Float32Array>(), MOST = 7000; const listOf = (k: string) => { let a = lists.get(k); if (!a) { a = new Float32Array(MOST * 3); for (let i = 0; i < MOST; i++) { next(); const gx = x - .5; a.set([gx, y, inside(k, gx, y) ? small(k, gx, y) : -1], i * 3); } lists.set(k, a); } return a; };
  // the catalogue: a slow spiral, like next to like
  const kinds = ['tee', 'pants', 'coat', 'skirt', 'pants', 'tee'], put: number[][] = [], f = tall ? 2.2 : 1.75, want = tall ? 190 : 330; let tries = 0;
  const crowded = (u: number, v: number, s: number) => { for (const o of put) { const x = o[0]! - u, y = o[1]! - v, d = .5 * (o[2]! + s); if (x * x + y * y < d * d) return true; } return false; };
  while (put.length < want && tries++ < 40000) {
    let p: number[], k: string; const h = 2.4 + .5 * r();
    if (tall) { const z = -5 - r() * 26, dd = 27 - z, vx = (r() * 2 - 1) * .5, vy = -.10 + r() * 1.12; p = [vx * dd / 2.2, 3 + (vy + .2) * dd / 2.2, z]; k = kinds[(Math.floor((vx + .5) * 2.2 + gauss(r) * .18) + Math.floor((vy + .2) * 2.6 + gauss(r) * .18) * 2 + 8) % 4]; }
    else { const arm = put.length % 2, t = r() ** .7 * 5.4, R = 4 + t * 5.2, th = t * 1.02 + arm * Math.PI + gauss(r) * .24 + .5; p = [2 + Math.cos(th) * R * 1.15 + gauss(r), 11.2 + gauss(r) * 3.6 + Math.sin(th + .5) * 2.6, -13 + Math.sin(th) * R * .8]; k = kinds[Math.floor(t * 1.5 + arm * 3 + r() * 1.2) % 6]; }
    const d = 27 - p[2]; if (d < (tall ? 30 : 25) || p[1] < 1) continue; const u = p[0] / d * f, v = (p[1] - 3) / d * f, s = h / d * f; if (Math.abs(u) > 2 || crowded(u, v, s)) continue; put.push([u, v, s]);
    const rho = 900 * (27 / d) ** 2, n = Math.min(MOST, Math.round(rho * h * h)), list = listOf(k), flip = r() < .5 ? -1 : 1, rot = gauss(r) * .10, c = Math.cos(rot), q = Math.sin(rot), b = Math.min(1, 32 / d) * (.30 + .32 * r() ** 2);
    for (let i = 0; i < n; i++) { const lit = list[i * 3 + 2]!; if (lit < 0) continue; const gx = list[i * 3]! * flip, gy = list[i * 3 + 1]!, l = lit * b, xi = i / n; if (xi > l) continue; P.push((gx * c - (gy - .5) * q) * h, p[1] + (gx * q + (gy - .5) * c) * h, 0); C.push(p[0], p[2]); M.push(l, xi, rho, 6); }
  }
  // threads from the question to its answers
  const Q = big[0], from = tall ? [Q[0], Q[1] + Q[3] * .84] : [Q[0] + Q[3] * .13, Q[1] + Q[3] * .72];
  for (let j = 1; j < 6; j++) { const B = big[j], to = tall ? [B[0], B[1]] : [B[0] - B[3] * .12, B[1] + B[3] * .6], L = Math.hypot(to[0] - from[0], to[1] - from[1]); for (let s = 0; s < L; s += .105) { const t = s / L, e = Math.sin(t * Math.PI); P.push(from[0] + (to[0] - from[0]) * t + (tall ? e * (to[0] - from[0]) * .16 : 0), from[1] + (to[1] - from[1]) * t + (tall ? 0 : e * L * .10), -.3 + B[2] * t); C.push(0, 0); M.push(-1, t, 0, j); } }
  return { P: Float32Array.from(P), C: Float32Array.from(C), M: Float32Array.from(M) };
}
