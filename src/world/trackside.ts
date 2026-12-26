// Everything that stands beside the circuit: light masts, name gantries, bridges, boards, grandstands and the pit building.
// Works out dots only, so it can run away from the page's own thread.
import { Kit, type Baked, type Mask, type V3 } from './kit';
import { LENGTH, LINE, MASTS, PIT, STAGE, heading, near0, read, walls } from './circuit';
import { pits } from './pits';
import { UP, ahead, at, mul, right } from './spots';

export interface Plan { tall: boolean; thin: number; signs: Record<string, Mask>; photos: Mask[] }
const { abs, sin, exp, max, min, hypot } = Math;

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
