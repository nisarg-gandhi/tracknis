// The pit building and its garages, after the real one in Singapore. The four named garages are large enough for the car, and each has its own wall.
// x: metres from the doors towards the track, so below zero is inside.
import { PIT, ss } from './circuit';
import { BAYS, DEEP, HALF, HIGH, mark, middle, type Garage } from './garages';
import { Kit, type Mask, type V3 } from './kit';
import { UP, ahead, at, hash, mul, right, tone } from './spots';
import type { Plan } from './trackside';

const { abs, sin, cos, exp, max, min, floor, hypot, atan2 } = Math;
const F = PIT.facade, W = (s: number, x: number, y: number) => at(s, x - F, y), lean = (y: number) => max(y - 5, 0) * .27;
const ring = (d: number, w: number) => 1 - ss(0, w, abs(d));
/** Where on its wall a garage has its picture: close to the doors, so it is seen from the pit lane and by the driver inside, who looks out. */
const MID: Record<Garage, number> = { about: -1.8, music: -1.55, photos: -2.15, workshop: -2.05 };
/** The ring of light on the ceiling: its middle, and half its length and width. The same as in garageFloor, dots/glsl.ts. */
const RING = { at: -5.1, long: 4.3, wide: 3 };

/** A racing helmet from the front, one unit from the middle to the edge. Below zero: nothing there. */
const helmet = (x: number, y: number) => {
  const u = x / (.74 - .10 * ss(-.2, -.9, y)), v = y / .9, r = u * u + v * v; if (r > 1 || v < -.9) return -1; const nz = Math.sqrt(1 - r), w = v + .16 * u * u, open = ss(-.20, -.16, w) * (1 - ss(.30, .34, w)) * (1 - ss(.86, .90, abs(u)));
  const shell = .13 + .50 * max(0, .32 * u + .5 * v + .68 * nz) ** 2.4 + .55 * (1 - ss(.10, .26, nz)), stripe = v > .3 ? (1 - ss(.10, .13, abs(u))) * .5 - (1 - ss(.03, .05, abs(abs(u) - .19))) * .5 : 0, vents = v < -.42 && v > -.62 ? (1 - ss(.03, .05, abs(v + .52 + .1 * u * u))) * ss(.08, .1, abs(u)) * (1 - ss(.42, .45, abs(u))) : 0;
  const visor = .02 + .55 * (1 - ss(.03, .11, abs(u + .46 - .25 * w))) + .22 * (1 - ss(.02, .05, abs(u + .28 - .25 * w))) + .10 * max(0, u), rim = open > .02 && open < .98 ? .9 : 0;
  return max(.02, min(.95, max(rim, shell * (1 - open) * (1 - vents * .9) + stripe * (1 - open) + visor * open)));
};
const speaker = (x: number, y: number) => { const a = hypot(x, y - .72), b = hypot(x, y - 1.55), c = hypot(x, y - 2.08); return .012 + .8 * ring(a - .33, .045) + .35 * ring(a - .19, .03) + .5 * (1 - ss(0, .12, a)) + .75 * ring(b - .21, .04) + .4 * (1 - ss(0, .08, b)) + .65 * ring(c - .09, .035) + .45 * ring(min(.42 - abs(x), 2.42 - y), .03); };
/** What hangs in the frames until there are photos. */
const picture = (i: number, x: number, y: number) => {
  let l = .06 + .05 * y;
  if (i === 0) { const d = hypot(x - .25, y - .15); l += (1 - ss(.58, .62, d)) * (.55 + .35 * sin(x * 9 + sin(y * 8))); }
  else if (i === 1) { l = .55 * ss(-.4, 1, -y + .3); const h = -.1 + .35 * sin(x * 2.2 + 1) + .1 * sin(x * 7); if (y < h) l = .1 + .28 * ss(h - .5, h, y); }
  else if (i === 2) { const d = hypot(x + .2, y - .05); l = .05 + ring(d - .55, .05) * .9 + (d < .55 ? .35 * ss(.94, 1, cos(atan2(y - .05, x + .2) * 8)) : 0); }
  else if (i === 3) { const rd = abs(x - .1 * y), v = y + .2; l = v < 0 ? (rd < -v * 1.1 ? .1 + .7 * (1 - ss(.03, .09, rd)) : .35) : .08 + .5 * exp(-v * 4); }
  else if (i === 4) l = .1 + .65 * (.5 + .5 * sin(y * 13 + 2 * sin(x * 2.5 + y))) ** 3 * ss(-.55, .9, -y + .2);
  else for (let q = 0; q < 7; q++) { const a = -1 + q * .3, h = -.3 + .7 * hash(q * 7.3); if (x > a && x < a + .26 && y < h) l = .12 + .7 * (((x * 14) % 1 + 1) % 1 > .5 ? 1 : 0) * (((y * 11) % 1 + 1) % 1 > .5 ? 1 : 0); }
  return l;
};
/** Lettering or a list from a mask, `wide` metres wide with its middle at 0, 0. Zero where there is none. */
const word = (m: Mask, x: number, y: number, wide: number) => { const u = x / wide + .5, v = y / (wide * m.h / m.w) + .5; return u > 0 && u < 1 && v > 0 && v < 1 ? Kit.read(m, u, v) : 0; };
/** A tyre lying flat against you, .33 metres to its edge. Below zero: beside it. */
const tyre = (x: number, y: number) => { const r = hypot(x, y) / .33; return r > 1 ? -1 : r > .62 ? .07 + .62 * ring(r - .8, .05) * (sin(atan2(y, x) * 2) > -.55 ? 1 : .1) + .25 * ring(r - .98, .04) : .05 + .35 * ring(r - .56, .06) + .25 * ring(r - .16, .08); };

/** The wall a garage is known by. x: 0 at the doors, `-DEEP` at the back. `l`: the light that falls on it. */
function art(kind: Garage, plan: Plan, x: number, y: number, l: number): number {
  const d = x - MID[kind];
  if (kind === 'about') {
    const t = word(plan.signs.name!, d, y - 2.72, .62 * plan.signs.name!.w / plan.signs.name!.h); if (t > .1) return t * .95;
    const h = helmet(d / 1.06, (y - 1.27) / 1.06); return h >= 0 ? h : l * .5 + ring(y - .33, .04) * (abs(d) < 1.3 ? .7 : 0);
  }
  if (kind === 'music') { if (hypot(d, y - 1.62) < 1.2) return 0; /* the record, see stage/trackside.ts */ for (const q of [-1.85, -2.85]) if (abs(d - q) < .42 && y < 2.42) return speaker(d - q, y); return l * .55; }
  if (kind === 'photos') {
    for (let p = 0; p < 3; p++) for (let q = 0; q < 2; q++) {
      const u = (d + 1.32 - 1.32 * p) / .58, v = (y - (q ? 1.10 : 2.22)) / .485; if (max(abs(u), abs(v)) >= 1) continue; if (max(abs(u) * 1.02, abs(v)) > .9) return .95;
      const id = p + 3 * q, photo = plan.photos[id]; return photo ? Kit.read(photo, u / 1.8 + .5, v / 1.8 + .5) : picture(id, u * 1.25, v * 1.1) * 1.25;
    }
    return l * .55;
  }
  const wide = 3.6, high = wide * plan.signs.more!.h / plan.signs.more!.w, t = word(plan.signs.more!, d, y - 1.75, wide); if (t > .1) return t * .95;
  const e = max(abs(d) - wide / 2, abs(y - 1.75) - high / 2); return abs(e) < .025 ? .8 : l * .4;
}

/** The wall across from the picture: a rack of tyres next to the doors, cabinets behind it. */
function rack(x: number, y: number, l: number) {
  const d = -x - .45; if (d > 0 && d < 2.4 && y < 2.4) { const a = floor(d / .8), b = floor(y / .8), v = tyre(d - (a + .5) * .8, y - (b + .5) * .8 + .03); return v >= 0 ? v : ring(y % .8 - .02, .035) * .6 + ring(min(d, 2.4 - d), .03) * .5 + .02; }
  return d > 2.9 && y < 1.02 ? (y > .96 ? .6 : .05 + (abs((d % .87) - .435) > .42 ? .25 : 0)) : l;
}

/** Shelves full of boxes, for the garages nobody enters. */
const shelves = (i: number, x: number, y: number, l: number) => { const ux = x * 1.5, uy = y * 2.2, cx = floor(ux), cy = floor(uy), fx = ux - cx, fy = uy - cy, q = hash(cx * 7 + cy * 3 + i), w = min(fx, 1 - fx, fy, 1 - fy); return y < 2.2 ? (w < .07 ? .04 : q > .8 ? .75 * (w > .12 ? 1 : 0) : l * (.4 + q)) : l; };
/** The wall behind the car: the garage's name, cabinets along the floor, and tyres in both corners. z: metres from the middle. */
function behind(m: Mask, z: number, y: number, l: number) {
  const th = .95, t = word(m, z, y - 2.2, th * m.w / m.h); if (t > .1) return t * .95;
  const c = abs(z); if (c > 2.75 && c < 4.2 && y < 2.2) { const a = floor((c - 2.75) / .72), b = floor(y / .72), v = tyre(c - 2.75 - (a + .5) * .72, y - (b + .5) * .72 + .02); return v >= 0 ? v : ring((y % .72) - .02, .03) * .5 + .02; }
  if (c < 2.6 && y < 1.02) { const w = 5.2 / 6, f = ((z + 2.6) / w) % 1, g = (y / .34) % 1; return y > .96 ? .6 : min(f, 1 - f) < .015 || g < .05 ? .30 : .045 + .03 * f + (abs(f - .5) < .16 && g > .74 && g < .82 ? .45 : 0); }
  return l;
}

export function pits(k: Kit, plan: Plan) {
  for (const { i, c, w, kind } of BAYS) {
    const h = ahead(c), r = right(c), G = kind ? 1 : .45 + .6 * hash(i + 3), door = kind ? 3.05 : 2.35 + .5 * hash(i), near = kind ? 5 : i >= -1 && i <= 4 ? 8 : i < 10 ? 15 : 20, deep = kind ? DEEP : 7, wide = kind ? HALF : w / 2 - .45, a = c - wide, e = c + wide;
    const inside = (x: number, y: number) => (.1 + .16 * ss(-3.2, -.2, -abs(y - 1.9))) * G * exp(x * (kind ? .05 : .1));
    // the wall you see when driving in, the one across from it, the one at the back, and the ceiling
    k.face(W(e, -deep, 0), mul(r, deep), mul(UP, HIGH), near, (x, y) => { const X = (x - 1) * deep, Y = y * HIGH, l = inside(X, Y); return tone(kind ? art(kind, plan, X, Y, l) : shelves(i, X, Y, l)); }, true, .72); k.end();
    k.face(W(a, 0, 0), mul(r, -deep), mul(UP, HIGH), near * 1.4, (x, y) => { const X = -x * deep, Y = y * HIGH, l = inside(X, Y) * .8; return tone(kind ? rack(X, Y, l) : l); }, kind ? true : undefined, kind ? .72 : undefined); k.end();
    k.face(W(a, -deep, 0), mul(h, 2 * wide), mul(UP, HIGH), near * 1.4, (x, y) => { const l = inside(-deep, y * HIGH); return tone(kind ? behind(plan.signs[kind]!, (x - .5) * 2 * wide, y * HIGH, l) : l * (abs((x * 4) % 1 - .5) > .47 ? .4 : 1)); }, true, .72);
    // the named ones have a ring of light above the car, the others two strips
    k.face(W(a, -deep, HIGH), mul(h, 2 * wide), mul(r, deep), near, (x, y) => { const z = (x - .5) * 2 * wide, px = (y - 1) * deep; if (kind) { const q = max(abs(z) - RING.wide, abs(px - RING.at) - RING.long); return tone((1 - ss(.07, .14, abs(q))) * .98 + .16 * exp(-abs(q) * 2.2) + .03); } return tone((1 - ss(.06, .13, abs(abs(z) - 1.5))) * ss(-6.6, -6.2, px) * ss(.5, .9, -px) * .98 + .05 * G); }, true, .72); k.end();
    // a board over each open garage, facing the cars that come in
    if (kind) { const m = plan.signs[kind]!, high = .62, th = .5, tw = th * m.w / m.h, long = tw + .5, s0 = a - .35, ink = (x: number, y: number) => { const edge = min(x * long, (1 - x) * long, y * high, (1 - y) * high); return max(word(m, (x - .5) * long, (y - .5) * high, tw) * .95, edge < .04 ? .7 : .02); };
      const r0 = right(s0), o = W(s0, .35, 3.72); k.face(o, mul(r0, long), mul(UP, high), 5, ink, true, .7); k.black(W(s0 + .05, .35, 3.72), mul(r0, long), mul(UP, high)); k.end(); }
    // shutter, door frame, band above the doors
    if (door < HIGH) k.face(W(a, -.35, door), mul(h, 2 * wide), mul(UP, 3.25 - door), near, (_, y) => { const v = y * (3.25 - door); return tone(.03 + .17 * (.5 + .5 * sin((v + door) * 46)) ** 3 + (1 - ss(0, .09, v)) * .45); }, true);
    for (const [s0, d] of [[c - w / 2, w / 2 - wide], [e, w / 2 - wide]] as const) k.face(W(s0, 0, 0), mul(h, d), mul(UP, 3.42), near, (x) => { const q = s0 < c ? 1 - x : x; return tone(.09 + (q * d < .09 ? .55 : 0)); }, true, .72);
    k.face(W(c - w / 2, .06, HIGH), mul(h, w), mul(UP, .22), near, () => tone(.40)); k.end();
    // upper floors: bands of concrete, dark glass with ceiling lights behind it
    const band = (y0: number, y1: number, f: (x: number, y: number) => number) => { const o = W(c - w / 2, lean(y0), y0), t = W(c - w / 2, lean(y1), y1); k.face(o, mul(h, w), [t[0] - o[0], y1 - y0, t[2] - o[2]], near * 1.25, (x, y) => tone(f((x - .5) * w, y0 + (y1 - y0) * y)), true); };
    const spill = (z: number) => exp(-((abs(z) - w / 2) ** 2) * .3), fin = (z: number) => 1 - ss(.07, .13, abs(abs(z) - w / 2));
    band(3.42, 4.95, (z, y) => (y < 4.12 ? .035 + .03 * spill(z) + ring(y - 4.09, .05) * .45 + fin(z) * .2 : .2 + .16 * spill(z) - .14 * fin(z) + ring(y - 4.92, .05) * .3)); band(7.2, 8, (z, y) => .13 + .34 * spill(z) * ss(-8.6, -7.2, -y)); band(10.1, 11.8, (_, y) => .075 + .05 * k.random() + ring(y - 11.5, .07) * .4); k.end();
    const lamps = kind ? 6 : 4;
    for (const [y0, y1] of [[4.95, 7.2], [8, 10.1]] as const) {
      for (const [d, l] of [[-w / 2, .62], [0, .2]] as const) { k.line(W(c + d, lean(y0), y0), W(c + d, lean(y1), y1), l, near, .06); if (l > .5) k.line(W(c + d, lean(y0), y0), W(c + d, lean(y1), y1), l, near, .06); }
      k.line(W(c - w / 2, lean(y1), y1), W(c + w / 2, lean(y1), y1), .45, near); k.black(W(c - w / 2, -8, y0), mul(h, w), mul(r, 8 + lean(y0))); k.black(W(c - w / 2, -8, y1), mul(h, w), mul(r, 8 + lean(y1))); k.black(W(c - w / 2, -8, y0), mul(h, w), mul(UP, y1 - y0));
      for (let x = 0; x < 4; x++) for (let z = 0; z < lamps; z++) { const o = W(c - w / 2 + (z + .5) * w / lamps, lean(y1) - .7 - x * 1.65, y1 - .14), q = .27; k.face([o[0] - (h[0] + r[0]) * q, o[1], o[2] - (h[2] + r[2]) * q], mul(h, q * 2), mul(r, q * 2), near * 1.6, (u, v) => (hypot(u - .5, v - .5) < .5 ? .72 * exp(-x * .12) : 0), false, .72); }
    }
    k.black(W(c - w / 2, 0, 11.8), mul(h, w), mul(r, lean(11.8))); k.line(W(c - w / 2, 2.6, 11.95), W(c + w / 2, 2.6, 11.95), .5, near, .03); k.face(W(c - w / 2, -1, 11.9), mul(h, w), mul(r, 3.7), near * 1.6, () => tone(.11)); k.end();
    // lighting truss along the front, one lamp to a garage
    for (const [x, y] of [[1.75, 7], [2.15, 7], [1.95, 7.35]] as const) k.line(W(c - w / 2, x, y), W(c + w / 2, x, y), .8, near, .01);
    const parts = kind ? 9 : 6; for (let j = 0; j < parts; j++) { const s0 = c - w / 2 + j * w / parts, s1 = s0 + w / parts; k.line(W(s0, 1.75, 7), W(s1, 1.95, 7.35), .5, near * 1.6); k.line(W(s0, 1.95, 7.35), W(s1, 2.15, 7), .5, near * 1.6); }
    lamp(k, W(c + w / 2, 2.05, 6.86), h, r, near); k.end();
    // air hoses on a boom over the box
    if (kind) { const s = mark(i) + 1.6; k.line(W(s, 0, 3.05), W(s, 5.9, 2.75), .85, 6); k.line(W(s, 0, 2.9), W(s, 5.9, 2.66), .5, 6); for (const d of [-1.5, 1.5]) { k.line(W(s, 5.6, 2.75), W(s + d, 5.6, 2.75), .8, 6); k.line(W(s, 2.7, 2.88), W(s + d, 2.7, 2.88), .8, 6); k.line(W(s + d, 5.6, 2.75), W(s + d, 5.65, 1.7), .55, 6, .03); } k.end(); }
  }
  for (const s of [PIT.from, PIT.to]) { const m = s === PIT.from ? 1 : -1; k.face(m > 0 ? W(s, -8, 0) : W(s, 1, 0), mul(right(s), 9 * m), mul(UP, 11.8), 22, () => .03); k.end(); }
  // pit wall with its fence, all the way along
  for (let s: number = PIT.from; s < PIT.to; s += 6) {
    const h = ahead(s), r = right(s), o = W(s, 12.35, 0); k.face(o, mul(h, 6), mul(UP, 1.1), 9, (_, y) => (y > .95 ? .45 : .05 + .07 * y)); k.face(W(s + 6, 12.75, 0), mul(h, -6), mul(UP, 1.1), 9, (_, y) => (y > .95 ? .45 : .06)); k.face([o[0] + r[0] * .4, 1.1, o[2] + r[2] * .4], mul(h, 6), mul(r, -.4), 9, () => .4);
    for (const d of [0, 3]) k.line(W(s + d, 12.6, 1.1), W(s + d, 12.6, 4), .5, 9, .02); for (let j = 0; j < 7; j++) k.line(W(s, 12.6, 1.4 + j * .38), W(s + 6, 12.6, 1.4 + j * .38), .12, 22); k.end();
  }
  // the record hangs on the wall of the music garage
  const wall = middle(1) + HALF; return { at: W(wall, MID.music, 1.62), right: right(wall) };
}
function lamp(k: Kit, c: V3, h: V3, r: V3, near: number) { const q = .42; k.face([c[0] - (h[0] + r[0]) * q, c[1], c[2] - (h[2] + r[2]) * q], [h[0] * q * 2, 0, h[2] * q * 2], [r[0] * q * 2, 0, r[2] * q * 2], near, (u, v) => (hypot(u - .5, v - .5) < .5 ? 1 : 0), false, 1); for (let i = 0; i < 6; i++) k.spark([c[0] + (k.random() - .5) * .6, c[1], c[2] + (k.random() - .5) * .6], .9); }
