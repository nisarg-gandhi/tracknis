// Everything that stands beside the circuit: light masts, name gantries, bridges, boards, grandstands and the pit building.
// Works out dots only, so it can run away from the page's own thread.
import { Kit, type Baked, type Mask, type V3 } from './kit';
import { LENGTH, LINE, MASTS, PIT, STAGE, beside, heading, near0, read, ss, walls } from './circuit';

export interface Plan { tall: boolean; thin: number; signs: Record<string, Mask>; photos: Mask[] }
const { abs, sin, cos, exp, max, min, floor, hypot, atan2 } = Math;
const UP: V3 = [0, 1, 0], mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const at = (s: number, off: number, y: number): V3 => { const p = beside(s, off); return [p[0], y, p[1]]; };
const ahead = (s: number): V3 => { const h = heading(s); return [h[0], 0, h[1]]; }, right = (s: number): V3 => { const h = heading(s); return [-h[1], 0, h[0]]; };
const tone = (l: number) => min(.72, 1.45 * max(0, l) ** 1.15), hash = (i: number) => { const v = sin(i * 12.99 + 4.1) * 437.5; return v - floor(v); };

export function trackside(plan: Plan): Baked {
  const k = new Kit(plan.thin), R = () => k.random();
  /** Straight tube of a few dotted lines, for steelwork. */
  const truss = (a: V3, b: V3, w: number, l: number, near: number) => { for (const [x, y] of [[0, 0], [w, 0], [0, w]] as const) k.line([a[0] + x, a[1] + y, a[2]], [b[0] + x, b[1] + y, b[2]], l, near); const n = Math.round(hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / (w * 2.2)); for (let i = 0; i < n; i++) { const t = i / n, u = (i + 1) / n, p = (q: number, e: number): V3 => [a[0] + (b[0] - a[0]) * q + e * w, a[1] + (b[1] - a[1]) * q + e * w * .3, a[2] + (b[2] - a[2]) * q]; k.line(p(t, 0), p(u, 1), l * .7, near * 1.6); } };
  /** A lamp: a bright patch that also stays visible from far away. */
  const lamp = (c: V3, u: V3, v: V3, near = 7) => { const o: V3 = [c[0] - (u[0] + v[0]) / 2, c[1] - (u[1] + v[1]) / 2, c[2] - (u[2] + v[2]) / 2]; k.face(o, u, v, near, () => 1, false, 1); for (let i = 0; i < 5; i++) k.spark([c[0] + (R() - .5) * u[0], c[1] - .05, c[2] + (R() - .5) * u[2]], .9); };

  // light masts: one after another, with an arm over the road
  for (const m of MASTS) {
    const q = near0(m.s); if (!m.on || (q > -34 && q < 34)) { if (!(q > -34 && q < 34)) continue; }
    const off = read(walls.right, m.s) + 1.3, h = 9.2, base = at(m.s, off, 0), top = at(m.s, off, h), tip = at(m.s, off - 6.2, h + .9); truss(base, top, .28, .42, 9); truss(top, tip, .2, .5, 9);
    for (let i = 0; i < 3; i++) { const c = at(m.s, off - 3.2 - i * 1.4, h + .28 + i * .2); lamp(c, mul(ahead(m.s), .5), mul(right(m.s), .85), 6.5); } k.end();
  }
  // the start lights, on a thin beam over the line
  { const s = LINE + 5, low = 5.6, L = -min(read(walls.left, s), 9.5) + .25, W = min(read(walls.right, s), 9.5) - .25, r = right(s);
    truss(at(s, L, low + .1), at(s, W, low + .1), .26, .42, 9); for (const e of [L, W]) truss(at(s, e, 0), at(s, e, low + .36), .26, .42, 9);
    for (let i = 0; i < 5; i++) { const x = (i - 2) * 1.05, c = at(s - .15, x, low); k.black([c[0] - r[0] * .38, c[1] - 1.1, c[2] - r[2] * .38], mul(r, .76), mul(UP, 1.1)); k.face([c[0] - r[0] * .38, c[1] - 1.1, c[2] - r[2] * .38], mul(r, .76), mul(UP, 1.1), 7, (a, b) => { const d = hypot((a - .5) * .76, ((b * 2) % 1 - .5) * .55); return d < .19 ? .95 : d < .23 ? .1 : .03; }); } k.end(); }
  // name gantries: what is coming next, written over the road
  const gantry = (s: number, sign: string, low = 5.5) => {
    const mask = plan.signs[sign], wl = read(walls.left, s), wr = read(walls.right, s), L = -min(wl, 9.5) + .5, W = min(wr, 9.5) - .5 - L, r = right(s), h = ahead(s), high = 2.1, asp = mask.w / mask.h, th = high * .86, tw = th * asp, o = at(s, L, low);
    k.face(o, mul(r, W), mul(UP, high), 9, (a, b) => { const x = (a - .5) * W, y = (b - .5) * high; const ink = abs(x) < tw / 2 && abs(y) < th / 2 ? Kit.read(mask, x / tw + .5, y / th + .5) : 0; const e = min(a * W, (1 - a) * W, b * high, (1 - b) * high); return max(ink * .95, e < .06 ? .75 : .018); }, true, .7);
    const back = at(s + .9, L, low); k.black(back, mul(r, W), mul(UP, high)); k.face(at(s, L, low), mul(h, .9), mul(r, W), 7, (a, b) => .05 + .5 * exp(-(((b * 7) % 1 - .5) ** 2) * 60) * (abs(a - .5) < .2 ? 1 : 0)); k.black(at(s, L, low + high), mul(r, W), mul(h, .9));
    for (const e of [L - .25, L + W + .25]) { truss(at(s + .4, e, 0), at(s + .4, e, low + high), .34, .5, 8); }
    k.end();
  };
  gantry(STAGE['serving-labs'] - 86, 'serving-labs'); gantry(STAGE.stylelens - 62, 'stylelens'); gantry(STAGE['cifar-diffusion'] - 64, 'cifar-diffusion'); gantry(LENGTH - 262, 'pit lane'); 

  // footbridges: dark mass overhead, lit along its edges
  for (const s of [212, 612, 935, 1262, 1420]) {
    const w = 3.6, low = 5.8, high = 2.5, L = -read(walls.left, s) - 2, W = read(walls.right, s) + 2 - L, r = right(s), h = ahead(s);
    k.face(at(s, L, low), mul(r, W), mul(UP, high), 9, (a, b) => { const x = (a * W) % 1.6; const rail = b > .97 || (b > .42 && b < .47); return rail ? .7 : b > .47 ? (x < .07 ? .4 : .012) : .05 + .05 * sin(a * 40) ** 2; });
    k.face(at(s, L, low), mul(h, w), mul(r, W), 6.5, (a, b) => { const x = (b * W) % 2.2 - 1.1, y = (a - .5) * w; return abs(y) < .1 && abs(x) < .8 ? .95 : .05 * exp(-abs(y) * .7) + .02; });
    k.black(at(s + w, L, low), mul(r, W), mul(UP, high)); k.black(at(s, L, low + 1), mul(r, W), mul(h, w));
    for (const e of [L - .2, L + W + .2]) for (const d of [.3, w - .3]) k.line(at(s + d, e, 0), at(s + d, e, low), .5, 8, .1);
    k.end();
  }
  // braking boards before the hard corners
  for (const corner of [92, 300, 560, 700, 858, 1022, 1172, 1395, LENGTH - 176]) for (const [m, n] of [[60, '150'], [40, '100'], [20, '50']] as const) {
    const s = corner - m; if (Object.values(STAGE).some(p => abs(s - p) < 75)) continue; const out = read(walls.right, s) + .35, mask = plan.signs[n], r = right(s); if (near0(s) > PIT.from && near0(s) < PIT.to) continue;
    const o = at(s, out, 1.25); k.face(o, mul(r, 1.5), mul(UP, 1.15), 8, (a, b) => (Kit.read(mask, a, b) > .5 ? .02 : .78), true, .8); k.black(at(s + .08, out, 1.25), mul(r, 1.5), mul(UP, 1.15)); k.line(at(s, out + .7, 0), at(s, out + .7, 1.25), .4); k.end();
  }
  // bright arrow panels on the outside of the corners, pointing round the bend
  for (let s = 0; s < LENGTH; s += 9) { const b = readBend(s); if (abs(b) < 1 / 30 || near0(s) > PIT.from - 20 && near0(s) < PIT.to) continue; const side = -Math.sign(b), w = side < 0 ? read(walls.left, s) : read(walls.right, s), a = at(s, side * (w - .02), .22), q = at(s + 2.2, side * (read(side < 0 ? walls.left : walls.right, s + 2.2) - .02), .22), u: V3 = [q[0] - a[0], 0, q[2] - a[2]], dir = side < 0 ? 1 : -1;
    const [o, uu]: [V3, V3] = side < 0 ? [a, u] : [q, mul(u, -1)]; k.face(o, uu, mul(UP, .62), 7, (x, y) => { const c = ((dir > 0 ? x : 1 - x) * 3 + abs(y - .5) * 1.1) % 1; return c < .5 ? .62 : .02; }, false, .7); k.end(); }

  // grandstands: rows of people as points of light under a roof
  const stand = (from: number, to: number, side: number, first: number, rows: number) => {
    for (let s = from; s < to; s += 12) { const e = min(to, s + 12), u = at(s, side * first, 0), v = at(e, side * first, 0), along: V3 = [v[0] - u[0], 0, v[2] - u[2]], L = hypot(along[0], along[2]);
      for (let j = 0; j < rows; j++) { const y = 1.6 + j * .78, o = side * (first + j * 1.0); const a = at(s, o, y - .78), step = at(s, o, y); if (side > 0) k.face([a[0] + along[0], a[1], a[2] + along[2]], mul(along, -1), mul(UP, .78), 13, () => .022); else k.face(a, along, mul(UP, .78), 13, () => .022); k.black(step, along, mul(right(s), side));
        for (let i = 0; i < L / .62; i++) { if (R() < .22) continue; const t = (i + R() * .6) * .62 / L, l = .25 + .65 * R() ** 2, p: V3 = [step[0] + along[0] * t + right(s)[0] * side * .5, y + .55 + R() * .22, step[2] + along[2] * t + right(s)[2] * side * .5]; k.line([p[0] - .12, p[1], p[2]], [p[0] + .12, p[1] + .1, p[2]], l, 12, .13); k.line([p[0], p[1] - .5, p[2]], [p[0], p[1] - .15, p[2]], l * .5, 14, .2); } }
      const roof = 1.6 + rows * .78 + 3.4, f = at(s, side * (first - 1.5), roof), g: V3 = mul(right(s), side * (rows + 3)); k.black(f, along, g); k.line(f, [f[0] + along[0], roof, f[2] + along[2]], .85, 11, .03); k.line([f[0], roof - .5, f[2]], [f[0] + along[0], roof - .5, f[2] + along[2]], .4, 11, .03);
      for (let i = 0; i < 3; i++) { const t = (i + .5) / 3; k.spark([f[0] + along[0] * t, roof - .6, f[2] + along[2] * t], 1); k.line([f[0] + along[0] * t - .3, roof - .6, f[2] + along[2] * t], [f[0] + along[0] * t + .3, roof - .6, f[2] + along[2] * t], 1, 8, .1); }
      const post = at(s, side * (first + rows), 0); k.line(post, [post[0], roof, post[2]], .3, 11, .05); k.end(); } };
  stand(-108, -36, 1, 13, 10); stand(118, 154, 1, 15, 8); stand(864, 900, 1, 15, 8); stand(1500, 1548, 1, 14, 8);

  const record = pits(k, plan);
  return { ...k.done(), record };
}
const readBend = (s: number) => { const a = heading(s - 3), b = heading(s + 3); return (a[0] * b[1] - a[1] * b[0]) / 6; };

/** The pit building, after the real one in Singapore. Its light follows the approved picture. x: metres from the doors towards the track. */
function pits(k: Kit, plan: Plan) {
  const P = 6.6, g0 = PIT.box - 1.6, F = PIT.facade, W = (s: number, x: number, y: number) => at(s, x - F, y), lean = (y: number) => max(y - 5, 0) * .27;
  const glow = (i: number) => (i < 0 || i > 3 ? .45 + .6 * hash(i + 3) : 1), shut = (i: number) => (i >= 0 && i <= 3 ? 3.05 : 2.35 + .5 * hash(i)), first = Math.ceil((PIT.from - g0) / P), last = floor((PIT.to - g0) / P);
  /** What hangs where. On a phone the second garage is the one in the picture, so that one is about the driver. */
  const order: Record<number, string> = plan.tall ? ['music', 'about', 'photos', 'workshop'] : ['about', 'music', 'photos', 'workshop'], disc = plan.tall ? -1.62 : -2.75;
  /** A racing helmet from the front, one unit from the middle to the edge. Below zero: nothing there. */
  const helmet = (x: number, y: number) => {
    const u = x / (.74 - .10 * ss(-.2, -.9, y)), v = y / .9, r = u * u + v * v; if (r > 1 || v < -.9) return -1; const nz = Math.sqrt(1 - r), w = v + .16 * u * u, open = ss(-.20, -.16, w) * (1 - ss(.30, .34, w)) * (1 - ss(.86, .90, abs(u)));
    const shell = .13 + .50 * max(0, .32 * u + .5 * v + .68 * nz) ** 2.4 + .55 * (1 - ss(.10, .26, nz)), stripe = v > .3 ? (1 - ss(.10, .13, abs(u))) * .5 - (1 - ss(.03, .05, abs(abs(u) - .19))) * .5 : 0, vents = v < -.42 && v > -.62 ? (1 - ss(.03, .05, abs(v + .52 + .1 * u * u))) * ss(.08, .1, abs(u)) * (1 - ss(.42, .45, abs(u))) : 0;
    const visor = .02 + .55 * (1 - ss(.03, .11, abs(u + .46 - .25 * w))) + .22 * (1 - ss(.02, .05, abs(u + .28 - .25 * w))) + .10 * max(0, u), rim = open > .02 && open < .98 ? .9 : 0;
    return max(.02, min(.95, max(rim, shell * (1 - open) * (1 - vents * .9) + stripe * (1 - open) + visor * open))); };
  const ring = (d: number, w: number) => 1 - ss(0, w, abs(d));
  const speaker = (x: number, y: number) => { const a = hypot(x, y - .72), b = hypot(x, y - 1.55), c = hypot(x, y - 2.08); return .012 + .8 * ring(a - .33, .045) + .35 * ring(a - .19, .03) + .5 * (1 - ss(0, .12, a)) + .75 * ring(b - .21, .04) + .4 * (1 - ss(0, .08, b)) + .65 * ring(c - .09, .035) + .45 * ring(min(.42 - abs(x), 2.42 - y), .03); };
  const picture = (i: number, x: number, y: number) => { let l = .06 + .05 * y; if (i === 0) { const d = hypot(x - .25, y - .15); l += (1 - ss(.58, .62, d)) * (.55 + .35 * sin(x * 9 + sin(y * 8))); } else if (i === 1) { l = .55 * ss(-.4, 1, -y + .3); const h = -.1 + .35 * sin(x * 2.2 + 1) + .1 * sin(x * 7); if (y < h) l = .1 + .28 * ss(h - .5, h, y); } else if (i === 2) { const d = hypot(x + .2, y - .05); l = .05 + ring(d - .55, .05) * .9 + (d < .55 ? .35 * ss(.94, 1, cos(atan2(y - .05, x + .2) * 8)) : 0); } else if (i === 3) { const rd = abs(x - .1 * y), v = y + .2; l = v < 0 ? (rd < -v * 1.1 ? .1 + .7 * (1 - ss(.03, .09, rd)) : .35) : .08 + .5 * exp(-v * 4); } else if (i === 4) l = .1 + .65 * (.5 + .5 * sin(y * 13 + 2 * sin(x * 2.5 + y))) ** 3 * ss(-.55, .9, -y + .2); else for (let q = 0; q < 7; q++) { const a = -1 + q * .3, h = -.3 + .7 * hash(q * 7.3); if (x > a && x < a + .26 && y < h) l = .12 + .7 * (((x * 14) % 1 + 1) % 1 > .5 ? 1 : 0) * (((y * 11) % 1 + 1) % 1 > .5 ? 1 : 0); } return l; };
  for (let i = first; i <= last; i++) {
    const c = g0 + P * i, h = ahead(c), r = right(c), G = glow(i), b = shut(i), kind = order[i], near = i >= 0 && i <= 3 ? 5 : i >= -1 && i <= 4 ? 8 : i < 9 ? 15 : 20, deep = 7, a = c - 2.85, e = c + 2.85, inside = (x: number, y: number) => (.1 + .16 * ss(-3.2, -.2, -abs(y - 1.9))) * G * exp(x * .1);
    // the wall you see when driving in: music, photos, more projects, and shelves in the rest
    const side = (x: number, y: number) => { const l = inside(x, y);
      if (kind === 'about') { const dx = plan.tall ? -1.85 : -2.9, m = plan.signs.name!, th = .60, tw = th * m.w / m.h, u = (x - dx) / tw + .5, v = (y - 2.62) / th + .5; if (u > 0 && u < 1 && v > 0 && v < 1) { const t = Kit.read(m, u, v); if (t > .1) return t * .95; } const l0 = helmet((x - dx) / .98, (y - 1.22) / .98); return l0 >= 0 ? l0 : l * .5 + ring(y - .34, .04) * (abs(x - dx) < 1.15 ? .7 : 0); }
      if (kind === 'music') { const d = hypot(x - disc, y - 1.62); if (d < 1.2) return 0; /* the record, see stage/trackside.ts */ for (const sx of plan.tall ? [-3.32] : [-.98, -4.52]) if (abs(x - sx) < .42 && y < 2.42) return speaker(x - sx, y); return l * .55; }
      if (kind === 'photos') { const n = plan.tall ? 2 : 3, m = plan.tall ? 3 : 2; for (let p = 0; p < n; p++) for (let q = 0; q < m; q++) { const u = plan.tall ? (x + .62 + 1.06 * p) / .47 : (x + .83 + 1.16 * p) / .51, v = plan.tall ? (y - 2.34 + .86 * q) / .37 : (y - (q ? 1.13 : 2.13)) / .43; if (max(abs(u), abs(v)) >= 1) continue; if (max(abs(u) * 1.02, abs(v)) > .88) return .95; const id = p + n * q, ph = plan.photos[id]; return ph ? Kit.read(ph, u / 1.76 + .5, v / 1.76 + .5) : picture(id, u * 1.25, v * 1.1) * 1.25; } return l * .55; }
      if (kind === 'workshop') { const m = plan.signs.more, u = (x + 3.55) / 3.2 + .5, v = (y - 1.7) / (3.2 * m.h / m.w) + .5; if (u > 0 && u < 1 && v > 0 && v < 1) { const t = Kit.read(m, u, v); if (t > .1) return t * .95; } const f = min(abs(u), abs(1 - u)) < .008 || min(abs(v), abs(1 - v)) < .016; return f && u > -.01 && u < 1.01 && v > -.02 && v < 1.02 ? .8 : l * .4; }
      const ux = x * 1.5, uy = y * 2.2, cx = floor(ux), cy = floor(uy), fx = ux - cx, fy = uy - cy, q = hash(cx * 7 + cy * 3 + i), w = min(fx, 1 - fx, fy, 1 - fy); return y < 2.2 ? (w < .07 ? .04 : q > .8 ? .75 * (w > .12 ? 1 : 0) : l * (.4 + q)) : l; };
    k.face(W(e, -deep, 0), mul(r, deep), mul(UP, 3.2), near, (x, y) => tone(side((x - 1) * deep, y * 3.2)), true, .72); k.end();
    k.face(W(a, 0, 0), mul(r, -deep), mul(UP, 3.2), near * 1.4, (x, y) => tone(inside(-x * deep, y * 3.2) * .8)); k.face(W(a, -deep, 0), mul(h, 5.7), mul(UP, 3.2), near * 1.4, (x, y) => tone(inside(-deep, y * 3.2) * (abs((x * 4) % 1 - .5) > .47 ? .4 : 1)));
    k.face(W(a, -deep, 3.2), mul(h, 5.7), mul(r, deep), near, (x, y) => { const z = (x - .5) * 5.7, px = (y - 1) * deep; return tone((1 - ss(.06, .13, abs(abs(z) - 1.5))) * ss(-6.6, -6.2, px) * ss(.5, .9, -px) * .98 + .05 * G); }, true, .72); k.end();
    // a board over each open garage, facing the cars that come in
    if (kind) { const m = plan.signs[kind]!, high = .62, th = .5, tw = th * m.w / m.h, wide = tw + .5, s0 = a - .35, ink = (x: number, y: number) => { const u = (x - .5) * wide / tw + .5, v = (y - .5) * high / th + .5, e = min(x * wide, (1 - x) * wide, y * high, (1 - y) * high); return max(u > 0 && u < 1 && v > 0 && v < 1 ? Kit.read(m, u, v) * .95 : 0, e < .04 ? .7 : .02); };
      const r0 = right(s0), o = W(s0, .35, 3.72); k.face(o, mul(r0, wide), mul(UP, high), 5, ink, true, .7); k.black(W(s0 + .05, .35, 3.72), mul(r0, wide), mul(UP, high)); k.end(); }
    // shutter, door frame, band above the doors
    if (b < 3.2) k.face(W(a, -.35, b), mul(h, 5.7), mul(UP, 3.25 - b), near, (_, y) => { const v = y * (3.25 - b); return tone(.03 + .17 * (.5 + .5 * sin((v + b) * 46)) ** 3 + (1 - ss(0, .09, v)) * .45); }, true);
    for (const [s0, w] of [[c - P / 2, P / 2 - 2.85], [e, P / 2 - 2.85]] as const) k.face(W(s0, 0, 0), mul(h, w), mul(UP, 3.42), near, (x) => { const d = s0 < c ? 1 - x : x; return tone(.09 + (d * w < .09 ? .55 : 0)); }, true, .72);
    k.face(W(c - P / 2, .06, 3.2), mul(h, P), mul(UP, .22), near, () => tone(.40)); k.end();
    // upper floors: bands of concrete, dark glass with ceiling lights behind it
    const band = (y0: number, y1: number, f: (x: number, y: number) => number) => { const o = W(c - P / 2, lean(y0), y0), t = W(c - P / 2, lean(y1), y1); k.face(o, mul(h, P), [t[0] - o[0], y1 - y0, t[2] - o[2]], near * 1.25, (x, y) => tone(f((x - .5) * P, y0 + (y1 - y0) * y)), true); };
    const spill = (z: number) => exp(-((abs(z) - P / 2) ** 2) * .3), fin = (z: number) => 1 - ss(.07, .13, abs(abs(z) - 3.3));
    band(3.42, 4.95, (z, y) => (y < 4.12 ? .035 + .03 * spill(z) + ring(y - 4.09, .05) * .45 + fin(z) * .2 : .2 + .16 * spill(z) - .14 * fin(z) + ring(y - 4.92, .05) * .3)); band(7.2, 8, (z, y) => .13 + .34 * spill(z) * ss(-8.6, -7.2, -y)); band(10.1, 11.8, (_, y) => .075 + .05 * k.random() + ring(y - 11.5, .07) * .4); k.end();
    for (const [y0, y1] of [[4.95, 7.2], [8, 10.1]] as const) {
      for (const [d, l] of [[-P / 2, .62], [0, .2]] as const) { k.line(W(c + d, lean(y0), y0), W(c + d, lean(y1), y1), l, near, .06); if (l > .5) k.line(W(c + d, lean(y0), y0), W(c + d, lean(y1), y1), l, near, .06); }
      k.line(W(c - P / 2, lean(y1), y1), W(c + P / 2, lean(y1), y1), .45, near); k.black(W(c - P / 2, -8, y0), mul(h, P), mul(r, 8 + lean(y0))); k.black(W(c - P / 2, -8, y1), mul(h, P), mul(r, 8 + lean(y1))); k.black(W(c - P / 2, -8, y0), mul(h, P), mul(UP, y1 - y0));
      for (let x = 0; x < 4; x++) for (let z = 0; z < 4; z++) { const o = W(c - P / 2 + (z + .5) * P / 4, lean(y1) - .7 - x * 1.65, y1 - .14), q = .27; k.face([o[0] - (h[0] + r[0]) * q, o[1], o[2] - (h[2] + r[2]) * q], mul(h, q * 2), mul(r, q * 2), near * 1.6, (u, v) => (hypot(u - .5, v - .5) < .5 ? .72 * exp(-x * .12) : 0), false, .72); }
    }
    k.black(W(c - P / 2, 0, 11.8), mul(h, P), mul(r, lean(11.8))); k.line(W(c - P / 2, 2.6, 11.95), W(c + P / 2, 2.6, 11.95), .5, near, .03); k.face(W(c - P / 2, -1, 11.9), mul(h, P), mul(r, 3.7), near * 1.6, () => tone(.11)); k.end();
    // lighting truss along the front, one lamp to a garage
    for (const [x, y] of [[1.75, 7], [2.15, 7], [1.95, 7.35]] as const) k.line(W(c - P / 2, x, y), W(c + P / 2, x, y), .8, near, .01); for (let j = 0; j < 6; j++) { const s0 = c - P / 2 + j * P / 6, s1 = s0 + P / 6; k.line(W(s0, 1.75, 7), W(s1, 1.95, 7.35), .5, near * 1.6); k.line(W(s0, 1.95, 7.35), W(s1, 2.15, 7), .5, near * 1.6); }
    lamp2(k, W(c + P / 2, 2.05, 6.86), h, r, near); k.end();
  }
  for (const s of [PIT.from, PIT.to]) { const m = s === PIT.from ? 1 : -1; k.face(m > 0 ? W(s, -8, 0) : W(s, 1, 0), mul(right(s), 9 * m), mul(UP, 11.8), 22, () => .03); k.end(); }
  // pit wall with its fence, open where the car leaves
  for (let s: number = PIT.from; s < PIT.to; s += 6) { if (s > -54 && s < -18) continue; const h = ahead(s), r = right(s); k.face(W(s, 12.35, 0), mul(h, 6), mul(UP, 1.1), 9, (_, y) => (y > .95 ? .45 : .05 + .07 * y)); const o = W(s, 12.35, 0), q = W(s + 6, 12.35, 0); k.face(W(s + 6, 12.75, 0), mul(h, -6), mul(UP, 1.1), 9, (_, y) => (y > .95 ? .45 : .06)); k.face([o[0] + r[0] * .4, 1.1, o[2] + r[2] * .4], mul(h, 6), mul(r, -.4), 9, () => .4); void q;
    for (const d of [0, 3]) { k.line(W(s + d, 12.6, 1.1), W(s + d, 12.6, 4), .5, 9, .02); } for (let j = 0; j < 7; j++) k.line(W(s, 12.6, 1.4 + j * .38), W(s + 6, 12.6, 1.4 + j * .38), .12, 22); k.end(); }
  // overhead boom with air hoses above the box
  const s = PIT.box + 1.6; k.line(W(s, 0, 3.05), W(s, 5.9, 2.75), .85, 6); k.line(W(s, 0, 2.9), W(s, 5.9, 2.66), .5, 6); for (const d of [-1.5, 1.5]) { k.line(W(s, 5.6, 2.75), W(s + d, 5.6, 2.75), .8, 6); k.line(W(s, 2.7, 2.88), W(s + d, 2.7, 2.88), .8, 6); k.line(W(s + d, 5.6, 2.75), W(s + d, 5.65, 1.7), .55, 6, .03); } k.end();
  const wall = g0 + P * (plan.tall ? 0 : 1) + 2.85; return { at: W(wall, disc, 1.62), right: right(wall) };
}
function lamp2(k: Kit, c: V3, h: V3, r: V3, near: number) { const q = .42; k.face([c[0] - (h[0] + r[0]) * q, c[1], c[2] - (h[2] + r[2]) * q], [h[0] * q * 2, 0, h[2] * q * 2], [r[0] * q * 2, 0, r[2] * q * 2], near, (u, v) => (Math.hypot(u - .5, v - .5) < .5 ? 1 : 0), false, 1); for (let i = 0; i < 6; i++) k.spark([c[0] + (k.random() - .5) * .6, c[1], c[2] + (k.random() - .5) * .6], .9); }
