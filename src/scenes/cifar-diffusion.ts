// Stop 4. Five standing screens of 32 x 32 pixels, from pure noise to a picture.
// Each pixel follows the real rule of a diffusion model: picture x sqrt(a) + noise x sqrt(1 - a), with the standard linear schedule.
import * as T from 'three';
import { blackMaterial, dotMaterial, gauss, points, seeded, solid, type Uniforms } from '../stage/shared';
import type { Layout, SceneParts, StopScene, V2, V4 } from './types';

const STEPS = [1000, 400, 200, 80, 0];
const kept = (t: number) => { let a = 1; for (let i = 0; i < t; i++) a *= 1 - (1e-4 + (.02 - 1e-4) * i / 999); return a; };
/** A stand-in picture (a boat at night) until there are real samples from the trained model. */
function picture(u: number, v: number) {
  const { hypot, exp, sin, abs } = Math; let l = .10 + .16 * v; const m = hypot(u - .23, v - .21); l = m < .105 ? .98 : l + .22 * exp(-(m - .105) * 9); const sea = .70;
  if (v > sea) { l = .16 + .10 * sin(v * 90 + u * 9); l += exp(-(((u - .23) / (.05 + .25 * (v - sea))) ** 2)) * .75 * (.5 + .5 * sin(v * 120 + sin(u * 40))); }
  const hx = (u - .56) / .33, hy = (v - .665) / .10; if (hy > 0 && hy < 1 && abs(hx + .02) < 1 - .35 * hy) l = hy < .25 ? .95 : .04 + .02 * hy; if (abs(u - .555) < .010 && v > .14 && v < .67) l = .9;
  if (v > .16 && v < .625) { const k = (v - .16) / .465; if (u < .54 && u > .54 - .23 * k) l = .95 - .35 * (.54 - u) / .23; if (u > .575 && u < .575 + .27 * k ** 1.15) l = .62 - .35 * (u - .575) / .27; } return l * 2 - 1;
}
export function cifarDiffusion(layout: Layout, shared: Uniforms): StopScene {
  const tall = layout === 'tall'; let screens: V4[], S: number; const road: V2[] = [];
  if (tall) { S = 4; const f = 2.38, sz = [.115, .16, .215, .285, .67], vx = [-.14, .33, .10, -.24, 0]; screens = sz.map((s, i) => { const d = S * f / s; return [vx[i] * d / f, S / 2 + .12, 14 - d, S] as V4; }); for (let x = -19; x <= 22; x += .4) road.push([x, 14 - 7.6 * f / 1.52 + .2 * Math.sin(x * .3 + .2)]); }
  else { S = 8.8; const Z = [-27, -13, -2, 7, 13.5], w = Z.map(z => S * 1.9 / (31 - z)), gap = .13, tot = w.reduce((a, b) => a + b) + gap * 4; let u = -tot / 2; screens = Z.map((z, i) => { const v = u + w[i] / 2; u += w[i] + gap; return [v * (31 - z) / 1.9, S / 2 + .35, z, S] as V4; }); for (let x = -42; x <= 46; x += .5) road.push([x, 21.5 + .5 * Math.sin(x * .10 + .2)]); }
  return {
    id: 'cifar-diffusion', scale: tall ? 7.4 : 3.26, road, car: tall ? (1.2 + 19) / .4 : (4 + 42) / .5, height: 'plain', seed: 5.2, light: [-.4, .75, .2], edge: tall ? .5 : .42, streak: 1, tail: tall ? 4.5 : 16, headlight: 0,
    lamps: screens.map((p, i) => tall ? [p[0], 1.2, p[2] + 1.9, .13 + .02 * i] : [p[0], 2.2, p[2] + 3.4, .17 + .03 * i]),
    cam: tall ? { o: [0, 7.6, 14], t: [0, 7.6, 0], f: 2.05, sh: [0, .70] } : { o: [0, 4.3, 31], t: [0, 4.9, 0], f: 1.9, sh: [0, .02] },
    studio: { moon: [.98, .20, -.12], fill: [-.80, .42, .62], strip: [.25, .42, .42, .62] },
    build: () => build(tall, screens, S, shared),
  };
}
function build(tall: boolean, screens: V4[], S: number, shared: Uniforms): SceneParts {
  const group = new T.Group(), r = seeded(29), own: Uniforms = { uModel: { value: new T.Matrix4() }, uShow: { value: new Float32Array(5) } };
  const X: number[] = []; for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { let s = 0; for (let a = 0; a < 16; a++) s += picture((x + (a % 4 + .5) / 4) / 32, (y + (Math.floor(a / 4) + .5) / 4) / 32); X.push(s / 16); }
  const e1 = X.map(() => gauss(r)), e2 = X.map(() => gauss(r)), P: number[] = [], V: number[] = [], K: number[] = [], camZ = tall ? 14 : 31, f = tall ? 2.38 : 1.9;
  screens.forEach((p, i) => { const px = f * 450 / (camZ - p[2]), rho = px * px * (tall ? 1.6 : 1.15), n = Math.round(rho * S * S); let x = r(), y = r(); for (let j = 0; j < n; j++) { x = (x + .7548776662466927) % 1; y = (y + .5698402909980532) % 1; const jt = .3 / Math.sqrt(j + 1), a = (x + (r() - .5) * jt + 1) % 1, b = (y + (r() - .5) * jt + 1) % 1, cx = Math.floor(a * 32), cy = Math.floor(b * 32), fx = a * 32 - cx, fy = b * 32 - cy; if (fx < .05 || fx > .95 || fy < .05 || fy > .95) continue; const k = cy * 32 + cx; P.push(p[0] + (a - .5) * S, p[1] + (.5 - b) * S, p[2] + .02, j / n); V.push(X[k], e1[k], e2[k]); K.push(i, rho); } });
  const g = new T.BufferGeometry(); g.setAttribute('aP', new T.Float32BufferAttribute(P, 4)); g.setAttribute('aV', new T.Float32BufferAttribute(V, 3)); g.setAttribute('aK', new T.Float32BufferAttribute(K, 2));
  group.add(points(g, dotMaterial(shared, own, `in vec4 aP;in vec3 aV;in vec2 aK;uniform mat4 uModel;uniform float uShow[5];const float A[5]=float[5](${STEPS.map(t => kept(t).toFixed(6)).join(',')});
void main(){int i=int(aK.x);float w=uTime*.22,eps=aV.y*cos(w)+aV.z*sin(w);float b=pow(clamp((sqrt(A[i])*aV.x+sqrt(1.-A[i])*eps+1.)*.5,0.,1.),1.5)*uShow[i];
 vec4 c=uProj*uView*uModel*vec4(aP.xyz,1.);float z=c.w/length(uModel[0].xyz);float cand=aK.y*z*z/(uF*uF);emit(c,clamp((b*uDens/cand-aP.w)/(aP.w*.12+.01),0.,1.)*(.55+.45*b),.6);}`)));
  // frames and black slabs
  const q: number[] = [], E: number[] = [], d = tall ? .26 : .53, h = S / 2 + (tall ? .07 : .15);
  screens.forEach(([x, y, z], i) => { const box = new T.BoxGeometry(h * 2, h * 2, d).toNonIndexed(); box.translate(x, y, z - d / 2 - .005); q.push(...box.getAttribute('position').array); const row = (a: number[], b: number[], l: number) => { const n = Math.round(Math.hypot(...a.map((v, k) => v - b[k])) * (tall ? 40 : 20)); for (let j = 0; j < n; j++) { const t = r(); E.push(...a.map((v, k) => v + (b[k] - v) * t + gauss(r) * .008), l * (.5 + .5 * r()) + i * 2); } };
    row([x - h, y + h, z], [x + h, y + h, z], .8); for (let k = 0; k < 3; k++) row([x - h, y + h, z - d * k / 3], [x + h, y + h, z - d * k / 3], .5); const s = x > 0 ? -1 : 1; for (let k = 0; k < 4; k++) row([x + s * h, y - h, z - d * k / 3], [x + s * h, y + h, z - d * k / 3], .4); row([x - s * h, y - h, z], [x - s * h, y + h, z], .3); });
  const eg = new T.BufferGeometry(); eg.setAttribute('aE', new T.Float32BufferAttribute(E, 4)); group.add(points(eg, dotMaterial(shared, own, `in vec4 aE;uniform mat4 uModel;uniform float uShow[5];void main(){int i=int(floor(aE.w*.5));vec4 c=uProj*uView*uModel*vec4(aE.xyz,1.);c.z-=.0008*c.w;emit(c,(aE.w-float(i)*2.)*uShow[i],.52);}`)));
  const b = new T.BufferGeometry(); b.setAttribute('position', new T.Float32BufferAttribute(q, 3)); group.add(solid(b, blackMaterial(shared, own, 'in vec3 position;uniform mat4 uModel;void main(){gl_Position=uProj*uView*uModel*vec4(position,1.);}')));
  return { group, update(near) { own.uModel.value.copy(group.matrixWorld); for (let i = 0; i < 5; i++) own.uShow.value[i] = Math.min(1, Math.max(0, (near - .22 - i * .11) / .2)); group.visible = near > .2; }, dispose() { group.traverse(o => { const m = o as T.Mesh; m.geometry?.dispose(); (m.material as T.Material)?.dispose?.(); }); } };
}
