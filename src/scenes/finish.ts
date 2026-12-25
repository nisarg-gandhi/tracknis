// Stop 6. The whole lap from above, with the bay and the city behind it (mockups f1 and f2).
// The city, moon and stars are far away; the lap and the water are real ground.
import * as T from 'three';
import { DOT_FRAG } from '../dots/glsl';
import { dotMaterial, gauss, points, seeded, type Uniforms } from '../stage/shared';
import track from './track.json';
import type { Layout, SceneParts, StopScene, V2 } from './types';

const PTS = track.short as V2[], xs = PTS.map(p => p[0]), ys = PTS.map(p => p[1]), CX = (Math.min(...xs) + Math.max(...xs)) / 2, CY = (Math.min(...ys) + Math.max(...ys)) / 2;
const { hypot, sin, cos, PI, max } = Math, mix = (a: number, b: number, t: number) => a + (b - a) * t, ss = (a: number, b: number, x: number) => { x = Math.min(1, max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const at = (u: number): V2 => { const n = PTS.length, i = ((u % 1 + 1) % 1) * n, a = PTS[Math.floor(i) % n], b = PTS[(Math.floor(i) + 1) % n], t = i % 1; return [(mix(a[0], b[0], t) - CX) / 50, -(mix(a[1], b[1], t) - CY) / 50]; };
const inward = (u: number, e = .003): V2 => { const a = at(u - e), b = at(u + e), L = hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / L, -(b[0] - a[0]) / L]; };

interface View { o: [number, number, number]; d: [number, number]; f: number; sh: number; moon: [number, number, number]; shore: number; city: [base: number, k: number, x0: number, x1: number, hotel: number, wheel: number] }
const VIEWS: Record<Layout, View> = {
  wide: { o: [.4, 11.5, 22.5], d: [0, -1], f: 1.68, sh: .50, moon: [.66, .55, .50], shore: 10.2, city: [.215, 1.2, -2.4, 2.4, .50, -.70] },
  tall: { o: [29.5, 22, 0], d: [-1, 0], f: .80, sh: .70, moon: [.10, .74, .235], shore: 14.5, city: [.525, .58, -.6, .6, .03, -.24] },
};
export function finish(layout: Layout, shared: Uniforms): StopScene {
  const v = VIEWS[layout], away = v.o[1] * v.f / (v.sh - v.city[0]);
  return {
    id: 'finish', scale: 10, road: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]], car: 2, height: 'flat', seed: 0, light: [0, 1, 0], edge: 0, streak: 1, tail: 0, headlight: 0, cut: true, car3d: false,
    // the ground light needs to know where the water starts and where the moon stands
    // (the length of the view direction is how far away the opposite shore is)
    lamps: [[v.d[0] * away, v.shore, v.d[1] * away, v.moon[0]], [v.o[0], v.moon[2], v.o[2], v.f]],
    cam: { o: v.o, t: [v.o[0] + v.d[0], v.o[1], v.o[2] + v.d[1]], f: v.f, sh: [0, v.sh] },
    studio: { moon: [.98, .20, -.12], fill: [-.80, .42, .62], strip: [.25, .42, .42, .62] },
    moon: { file: 'moon-finish.webp', at: [v.moon[0], v.moon[1]], r: v.moon[2], hide: city(v).inside },
    build: () => build(v, layout === 'tall', shared),
  };
}

/** Skyline in picture coordinates: Marina Bay Sands under the moon, the big wheel to the left. */
function city(v: View) {
  const rnd = seeded(23), [base, k, x0, x1, xh, xw] = v.city, B: { x: number; w: number; h: number; s: number; hotel?: boolean }[] = [];
  for (let x = x0; x < x1;) { const w = k * (.030 + .045 * rnd()), near = Math.abs(x + w / 2 - xh) < .17 * k || Math.abs(x + w / 2 - xw) < .10 * k, env = .45 + .55 * Math.exp(-(((x - (xh - .62 * k)) / (.42 * k)) ** 2)); B.push({ x, w, h: k * (near ? .02 + .025 * rnd() : (.045 + .25 * rnd() ** 1.5) * env), s: rnd() }); x += w * (.86 + .3 * rnd()); }
  for (const o of [-.085, -.012, .061]) B.push({ x: xh + o * k, w: .034 * k, h: .205 * k, s: .5, hotel: true });
  const deck = (x: number, y: number) => { const u = (x - (xh - .115 * k)) / (.255 * k); if (u < 0 || u > 1) return false; const c = base + k * (.211 + .012 * u * u), t = k * .013 * Math.sqrt(max(0, 1 - u ** 6)); return y > c - t * .5 && y < c + t * .7; };
  const inside = (x: number, y: number) => deck(x, y) || B.some(b => x >= b.x && x <= b.x + b.w && y >= base && y <= base + b.h);
  const draw = () => {
    const D: number[] = [], px = 2 / 900, dot = (x: number, y: number, a: number, r: number) => { D.push(x, y, a, r); if (rnd() < .62) { const d = (y - base) * .62; D.push(x + gauss(rnd) * .0025 + .004 * sin(d * 160) * d * 8, base - .004 - d - rnd() * .012, a * .42 * Math.exp(-d * 7), r * .95); } };
    for (const b of B) { const gx = (b.hotel ? 3 : 3.4 + 2 * b.s) * px, gy = (b.hotel ? 3.2 : 3.6 + 1.6 * (b.s * 7 % 1)) * px, lit = b.hotel ? .86 : .26 + .42 * b.s; for (let y = base + gy; y < base + b.h - gy * .4; y += gy) for (let x = b.x + gx * .6; x < b.x + b.w - gx * .3; x += gx) if (rnd() < lit) dot(x, y, (b.hotel ? .55 : .40) + .45 * rnd(), b.hotel ? .72 : .66); for (let i = 0; i < b.h / px * .9; i++) dot(b.x, base + rnd() * b.h, .34, .5); for (let i = 0; i < b.w / px * 1.1; i++) dot(b.x + rnd() * b.w, base + b.h, .5, .5); }
    for (let i = 0; i < 5200 * k; i++) { const x = xh + k * (-.115 + .255 * rnd()), y = base + k * (.195 + .045 * rnd()); if (deck(x, y)) dot(x, y, .95, .62); }
    const R = .088 * k, cy = base + R * 1.12; for (let i = 0; i < 2600 * k; i++) { const t = rnd() * 2 * PI; dot(xw + cos(t) * R, cy + sin(t) * R, .8, .55); } for (let j = 0; j < 28; j++) dot(xw + cos(j / 28 * 2 * PI) * R * 1.03, cy + sin(j / 28 * 2 * PI) * R * 1.03, 1, 1);
    for (let j = 0; j < 14; j++) for (let r = 0; r < R; r += 3.2 * px) dot(xw + cos(j / 14 * 2 * PI) * r, cy + sin(j / 14 * 2 * PI) * r, .22, .45); for (const s of [-1, 1]) for (let r = 0; r < 1; r += .03) dot(xw + s * R * .5 * r, cy - (cy - base) * r, .6, .55);
    for (let i = 0; i < 1200 * k; i++) dot(x0 + (x1 - x0) * rnd(), base + rnd() * .004, .8, .6); return D; };
  return { inside, draw };
}

function build(v: View, tall: boolean, shared: Uniforms): SceneParts {
  const group = new T.Group(), rnd = seeded(31), st = track.u.start, own: Uniforms = { uModel: { value: new T.Matrix4() }, uShow: { value: 0 }, uAlong: { value: 1 } }, P: number[] = [], A: number[] = [];
  const put = (x: number, y: number, z: number, a: number, r: number, lag = -1) => { P.push(x, y, z); A.push(a, r, lag); };
  const N = tall ? 24000 : 36000;
  for (let i = 0; i < N; i++) { const u = rnd(), lag = ((st - u) % 1 + 1) % 1, f = .05 + .95 * (1 - lag) ** 2.3, a = at(u), q = inward(u);
    for (const s of [-.13, .13]) { const w = s + gauss(rnd) * (.012 + .02 * lag); if (rnd() < .16 + f) put(a[0] + q[0] * w, .03, a[1] + q[1] * w, .38 + .6 * f, .58, lag); }
    if (rnd() < f * .8) put(a[0] + q[0] * gauss(rnd) * .05, .04, a[1] + q[1] * gauss(rnd) * .05, .35 + .6 * f, .6, lag);
    if (i % 2) { const w = gauss(rnd) * .55; put(a[0] + q[0] * w, .02, a[1] + q[1] * w, .42 * f * Math.exp(-w * w), .5, lag); } }
  for (let j = 0; j < 74; j++) { const u = j / 74, a = at(u), q = inward(u), x = a[0] - q[0] * .52, z = a[1] - q[1] * .52; put(x, .62, z, 1, 1); for (let y = 0; y < .6; y += .05) put(x, y, z, .22, .45); for (let i = 0; i < 46; i++) put(x + gauss(rnd) * .2, .01, z + gauss(rnd) * .2, .3, .5); }
  const p0 = .895, p1 = 1 + st + .035; for (let i = 0; i < N * .1; i++) { const t = rnd(), u = mix(p0, p1, t), a = at(u), q = inward(u, .014), w = .60 * ss(0, .30, t) * ss(1, .86, t) + gauss(rnd) * .02; put(a[0] + q[0] * w, .03, a[1] + q[1] * w, .8, .55); }
  for (let g = 0; g < 13; g++) { const u = .958 + g * .0047, a = at(u), q = inward(u), d = [q[1], -q[0]]; for (let i = 0; i < 150; i++) { const e = (rnd() - .5) * .27, h = rnd() * .26; put(a[0] + q[0] * .86 + d[0] * e, h, a[1] + q[1] * .86 + d[1] * e, .5 + .5 * rnd(), .52); } }
  const a = at(st), q = inward(st); for (let i = 0; i < 260; i++) { const w = (rnd() * 2 - 1) * .42; put(a[0] + q[0] * w, .05, a[1] + q[1] * w, 1, .7); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('aA', new T.Float32BufferAttribute(A, 3));
  group.add(points(g, dotMaterial(shared, own, `in vec3 position;in vec3 aA;uniform mat4 uModel;uniform float uShow;void main(){float run=aA.z<0.?0.:exp(-pow((fract(aA.z+uTime*.03)-.5)*34.,2.));emit(uProj*uView*uModel*vec4(position,1.),(aA.x+run*.3)*uShow,aA.y);}`)));
  const rg = new T.BufferGeometry(); rg.setAttribute('position', new T.Float32BufferAttribute([a[0], .1, a[1]], 3));
  const red = points(rg, dotMaterial(shared, own, 'in vec3 position;uniform mat4 uModel;uniform float uShow;out float vS;void main(){gl_Position=uProj*uView*uModel*vec4(position,1.);vS=42.*uPx;gl_PointSize=vS;vA=uShow;vR=4.*uPx;}', 'precision mediump float;in float vA,vR,vS;out vec4 o;void main(){float d=length(gl_PointCoord-.5)*vS;float a=min(1.,clamp(vR+.5-d,0.,1.)+.42*exp(-d*d/(vS*vS*.022))*(1.-smoothstep(vS*.3,vS*.5,d)))*vA;o=vec4(vec3(1.,.29,.21)*a,a);}')); red.renderOrder = 20; group.add(red);
  const D = city(v).draw(), cg = new T.BufferGeometry(); cg.setAttribute('aD', new T.Float32BufferAttribute(D, 4));
  // the skyline is placed by picture coordinates and pushed to the horizon
  group.add(points(cg, dotMaterial(shared, { ...own, uV: { value: new T.Vector4(v.d[0], v.d[1], v.f, v.sh) } }, `in vec4 aD;uniform mat4 uModel;uniform float uShow;uniform vec4 uV;void main(){vec3 z=vec3(uV.x,0.,uV.y),x=vec3(-uV.y,0.,uV.x);vec3 d=z*uV.z+x*aD.x+vec3(0,1,0)*(aD.y-uV.w);d=mat3(uModel)*d/length(uModel[0].xyz);vec4 c=uProj*vec4(mat3(uView)*d,1.);c.z=c.w*.9999;emit(c,aD.z*uShow*(.9+.1*sin(uTime*.7+aD.x*90.)),aD.w);}`, DOT_FRAG)));
  return { group, update(near) { own.uModel.value.copy(group.matrixWorld); own.uShow.value = ss(.5, .85, near); group.visible = near > .5; }, dispose() { group.traverse(o => { const m = o as T.Mesh; m.geometry?.dispose(); (m.material as T.Material)?.dispose?.(); }); } };
}
