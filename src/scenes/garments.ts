// Outlines and cloth shading of the clothes in stop 3, from the approved mockup. x is the half width, y goes from hem (0) to top (1).
type P = [number, number][];
const { sin, cos, exp, max, min, sqrt, abs } = Math;
const mix = (a: number, b: number, t: number) => a + (b - a) * t, ss = (a: number, b: number, x: number) => { x = min(1, max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
export const SHAPES: Record<string, P> = {
  dress: [[0, .87], [.07, .92], [.12, 1], [.18, .985], [.165, .86], [.205, .75], [.145, .57], [.20, .42], [.31, .18], [.42, .0], [0, -.03]],
  tee: [[0, .88], [.07, .91], [.12, 1], [.25, .95], [.50, .68], [.40, .55], [.25, .68], [.26, .08], [0, .06]],
  pants: [[0, 1], [.17, 1], [.21, .74], [.25, 0], [.11, 0], [.035, .64], [0, .67]],
  coat: [[0, .74], [.09, 1], [.21, .95], [.36, .42], [.27, .38], [.185, .70], [.19, .50], [.27, 0], [.015, 0], [0, .70]],
  skirt: [[0, .85], [.17, .86], [.20, .72], [.45, .10], [0, .05]],
  gown: [[0, .90], [.06, .93], [.10, 1], [.145, .985], [.135, .88], [.165, .79], [.115, .63], [.15, .50], [.17, .30], [.27, .0], [0, -.03]],
  sleeve: [[0, .92], [.09, 1], [.17, .97], [.34, .66], [.27, .61], [.175, .80], [.135, .60], [.21, .42], [.37, .0], [0, -.03]],
  slip: [[0, .86], [.09, .90], [.12, 1], [.135, 1], [.15, .86], [.17, .72], [.15, .58], [.21, .30], [.28, .0], [0, -.03]],
};
for (const k of ['dress', 'gown', 'sleeve', 'slip']) for (let n = 0; n < 3; n++) { const p = SHAPES[k], q: P = [p[0]]; for (let i = 1; i < p.length - 1; i++) { const t = n ? .25 : .16; q.push([mix(p[i][0], p[i - 1][0], t), mix(p[i][1], p[i - 1][1], t)], [mix(p[i][0], p[i + 1][0], t), mix(p[i][1], p[i + 1][1], t)]); } q.push(p[p.length - 1]); SHAPES[k] = q; }
// Flat number lists: these run a few hundred thousand times while the scene is built.
const FLAT = new Map<P, Float64Array>(); const flat = (p: P) => { let a = FLAT.get(p); if (!a) FLAT.set(p, a = Float64Array.from(p.flat())); return a; };
const half = (p: P, y: number) => { const q = flat(p); let m = .03; for (let i = 2; i < q.length; i += 2) { const b = q[i - 1]!, e = q[i + 1]!; if (b > y !== e > y) { const a = q[i - 2]!, x = (q[i]! - a) * (y - b) / (e - b) + a; if (x > m) m = x; } } return m; };
export const inside = (k: string, x: number, y: number) => { const p = flat(SHAPES[k]!), n = p.length; if (x < 0) x = -x; let c = false; for (let i = 0, j = n - 2; i < n; j = i, i += 2) { const b = p[i + 1]!, e = p[j + 1]!; if (b > y !== e > y && x < (p[j]! - p[i]!) * (y - b) / (e - b) + p[i]!) c = !c; } return c || (x < .012 && y > p[n - 1]! && y < p[1]!); };
const edge = (p: P, x: number, y: number) => { const q = flat(p); if (x < 0) x = -x; let m = 81; for (let i = 2; i < q.length; i += 2) { const a = q[i - 2]!, b = q[i - 1]!, d = q[i]! - a, e = q[i + 1]! - b; let u = ((x - a) * d + (y - b) * e) / (d * d + e * e); u = u < 0 ? 0 : u > 1 ? 1 : u; const X = x - a - u * d, Y = y - b - u * e, D = X * X + Y * Y; if (D < m) m = D; } return sqrt(m); };
/** Light on a small piece in the catalogue. */
export const small = (k: string, x: number, y: number) => { const p = SHAPES[k], m = edge(p, x, y), u = x / half(p, y); return .10 + .20 * ss(.8, -.9, u) * (.6 + .4 * sin(x * 26 + y * 7)) + .95 * exp(-m * 42) * (.45 + .55 * ss(.9, -.8, x * 2.5)); };
const WAIST: Record<string, number> = { dress: .57, gown: .63, sleeve: .60, slip: .58 };
/** Light on a large piece: folds below the waist, light from the left. */
export const cloth = (k: string, x: number, y: number) => {
  const p = SHAPES[k], m = edge(p, x, y), w = half(p, y), u = x / w, wa = WAIST[k]; let f: number;
  if (y < wa) { const d = (wa - y) / wa, q = u + .10 * sin(d * 4 + u * 3); f = .5 + .5 * cos(q * 13 + 1.1 * sin(q * 5 + d * 2)); f = mix(.55, f ** 1.5, ss(0, .35, d)); f *= .72 + .28 * sin(q * 31 + d * 3) * d; } else { f = .62 + .38 * sin(u * 5 + y * 26 + 2 * sin(u * 3)) * .6; f *= 1 - .45 * exp(-(((u - .05) / .16) ** 2)); }
  const nx = max(-.99, min(.99, u)), lit = max(0, -nx * .80 + sqrt(1 - nx * nx) * .42); let l = (.06 + .94 * f) * (.11 + .89 * lit ** 1.15); if (abs(y - wa) < .010) l *= .2; return l * .95 + exp(-m * 110) * (.16 + .55 * ss(.9, -.8, u));
};
