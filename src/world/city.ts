// The skyline across the bay, as real buildings far away. Marina Bay Sands and the big wheel stand where the finish picture has them.
import { gauss, seeded } from '../dots/random';
import { SCALE } from './circuit';
export type Layout = 'wide' | 'tall';
/** One unit of the approved finish picture in metres. */
export const UNIT = 50 * SCALE;
/** The finish picture: camera, direction, lens, picture shift, shore. Moon and city in picture coordinates. */
export interface Finale { o: [number, number, number]; d: [number, number]; f: number; sh: number; moon: [number, number, number]; shore: number; city: [base: number, k: number, x0: number, x1: number, hotel: number, wheel: number] }
export const FINALE: Record<Layout, Finale> = {
  wide: { o: [.4, 11.5, 22.5], d: [0, -1], f: 1.68, sh: .50, moon: [.66, .55, .50], shore: 10.2, city: [.215, 1.2, -2.4, 2.4, .50, -.70] },
  tall: { o: [29.5, 22, 0], d: [-1, 0], f: .80, sh: .80, moon: [.10, .74, .235], shore: 14.5, city: [.525, .58, -.6, .6, .03, -.24] },
};
const { max, sin, cos, PI, abs, sqrt, exp } = Math;

/** Dots (place, strength, size; size below zero means a reflection on the water) and black shapes that hide the sky behind. */
export function city(layout: Layout) {
  const v = FINALE[layout], rnd = seeded(23), [base, k, x0, x1, xh, xw] = v.city, away = v.o[1] * v.f / (v.sh - base) * UNIT, D: number[] = [], T: number[] = [], px = 2 / 900;
  const right = [-v.d[1], v.d[0]], to = (x: number, y: number) => { const e = x / v.f * away; return [v.o[0] * UNIT + v.d[0] * away + right[0]! * e, (y - base) / v.f * away, v.o[2] * UNIT + v.d[1] * away + right[1]! * e] as const; };
  const dot = (x: number, y: number, a: number, r: number) => { D.push(...to(x, y), a, r); if (rnd() < .5) { const d = (y - base) * .62; D.push(...to(x + gauss(rnd) * .0025 + .004 * sin(d * 160) * d * 8, base - .004 - d - rnd() * .012), a * .42 * exp(-d * 7), -r * .95); } };
  const block = (x: number, w: number, h: number) => { const a = to(x, base), b = to(x + w, base), c = to(x + w, base + h), d = to(x, base + h); T.push(...a, ...b, ...c, ...a, ...c, ...d); };
  const B: { x: number; w: number; h: number; s: number; hotel?: boolean }[] = [];
  for (let x = x0; x < x1;) { const w = k * (.030 + .045 * rnd()), near = abs(x + w / 2 - xh) < .17 * k || abs(x + w / 2 - xw) < .10 * k, env = .45 + .55 * exp(-(((x - (xh - .62 * k)) / (.42 * k)) ** 2)); B.push({ x, w, h: k * (near ? .02 + .025 * rnd() : (.045 + .25 * rnd() ** 1.5) * env), s: rnd() }); x += w * (.86 + .3 * rnd()); }
  for (const o of [-.085, -.012, .061]) B.push({ x: xh + o * k, w: .034 * k, h: .205 * k, s: .5, hotel: true });
  for (const b of B) { block(b.x, b.w, b.h); const gx = (b.hotel ? 3 : 3.4 + 2 * b.s) * px, gy = (b.hotel ? 3.2 : 3.6 + 1.6 * (b.s * 7 % 1)) * px, lit = b.hotel ? .86 : .26 + .42 * b.s; for (let y = base + gy; y < base + b.h - gy * .4; y += gy) for (let x = b.x + gx * .6; x < b.x + b.w - gx * .3; x += gx) if (rnd() < lit) dot(x, y, (b.hotel ? .55 : .40) + .45 * rnd(), b.hotel ? .72 : .66); for (let i = 0; i < b.h / px * .9; i++) dot(b.x, base + rnd() * b.h, .34, .5); for (let i = 0; i < b.w / px * 1.1; i++) dot(b.x + rnd() * b.w, base + b.h, .5, .5); }
  const deck = (x: number, y: number) => { const u = (x - (xh - .115 * k)) / (.255 * k); if (u < 0 || u > 1) return false; const c = base + k * (.211 + .012 * u * u), t = k * .013 * sqrt(max(0, 1 - u ** 6)); return y > c - t * .5 && y < c + t * .7; };
  for (let i = 0; i < 5200 * k; i++) { const x = xh + k * (-.115 + .255 * rnd()), y = base + k * (.195 + .045 * rnd()); if (deck(x, y)) dot(x, y, .95, .62); }
  const R = .088 * k, cy = base + R * 1.12; for (let i = 0; i < 2600 * k; i++) { const t = rnd() * 2 * PI; dot(xw + cos(t) * R, cy + sin(t) * R, .8, .55); } for (let j = 0; j < 28; j++) dot(xw + cos(j / 28 * 2 * PI) * R * 1.03, cy + sin(j / 28 * 2 * PI) * R * 1.03, 1, 1);
  for (let j = 0; j < 14; j++) for (let r = 0; r < R; r += 3.2 * px) dot(xw + cos(j / 14 * 2 * PI) * r, cy + sin(j / 14 * 2 * PI) * r, .22, .45); for (const s of [-1, 1]) for (let r = 0; r < 1; r += .03) dot(xw + s * R * .5 * r, cy - (cy - base) * r, .6, .55);
  for (let i = 0; i < 1200 * k; i++) dot(x0 + (x1 - x0) * rnd(), base + rnd() * .004, .8, .6);
  // the rest of the horizon: lower blocks, so there is a city whichever way the road turns
  const side = Math.atan2(x1, v.f), mid = Math.atan2(v.d[0], -v.d[1]);
  for (let a = mid + side; a < mid - side + 2 * PI;) { const w = .014 + .03 * rnd(), h = 24 + 120 * rnd() ** 2.2, r = away * .92, p = (q: number, y: number) => [sin(q) * r, y, -cos(q) * r] as const, lit = .2 + .4 * rnd(), W = w * r;
    T.push(...p(a, 0), ...p(a + w, 0), ...p(a + w, h), ...p(a, 0), ...p(a + w, h), ...p(a, h)); for (let y = 6; y < h - 3; y += 7.5) for (let x = 4; x < W - 3; x += 7) if (rnd() < lit) D.push(...p(a + x / r, y), .28 + .4 * rnd(), .6); for (let i = 0; i < W / 4; i++) D.push(...p(a + rnd() * w, h), .4, .5); a += w * (.9 + .5 * rnd()); }
  return { dots: Float32Array.from(D), black: Float32Array.from(T) };
}
