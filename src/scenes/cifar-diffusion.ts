// Stop 4. Five standing screens of 32 x 32 pixels, from pure noise to a picture.
// Each pixel follows the real rule of a diffusion model: picture x sqrt(a) + noise x sqrt(1 - a), with the standard linear schedule.
import * as T from 'three';
import { blackMaterial, dotMaterial, gauss, points, seeded, solid, type Uniforms } from '../stage/shared';
import type { Making, Set, V4 } from './types';

const STEPS = [1000, 400, 200, 80, 0];
const kept = (t: number) => { let a = 1; for (let i = 0; i < t; i++) a *= 1 - (1e-4 + (.02 - 1e-4) * i / 999); return a; };
/** A stand-in picture (a boat at night) until there are real samples from the trained model. */
function picture(u: number, v: number) {
  const { hypot, exp, sin, abs } = Math; let l = .10 + .16 * v; const m = hypot(u - .23, v - .21); l = m < .105 ? .98 : l + .22 * exp(-(m - .105) * 9); const sea = .70;
  if (v > sea) { l = .16 + .10 * sin(v * 90 + u * 9); l += exp(-(((u - .23) / (.05 + .25 * (v - sea))) ** 2)) * .75 * (.5 + .5 * sin(v * 120 + sin(u * 40))); }
  const hx = (u - .56) / .33, hy = (v - .665) / .10; if (hy > 0 && hy < 1 && abs(hx + .02) < 1 - .35 * hy) l = hy < .25 ? .95 : .04 + .02 * hy; if (abs(u - .555) < .010 && v > .14 && v < .67) l = .9;
  if (v > .16 && v < .625) { const k = (v - .16) / .465; if (u < .54 && u > .54 - .23 * k) l = .95 - .35 * (.54 - u) / .23; if (u > .575 && u < .575 + .27 * k ** 1.15) l = .62 - .35 * (u - .575) / .27; } return l * 2 - 1;
}
export function cifarDiffusion(tall: boolean, shared: Uniforms): Set {
  let screens: V4[], S: number;
  if (tall) { // four small ones in a row high up, the finished picture large below them; seen from [1.2, 1.15, 19.2]
    S = 6; const f = 1.5, sz = [.15, .17, .19, .215, .56], vx = [-.345, -.15, .066, .305, 0]; screens = sz.map((s, i) => { const d = S * f / s, v = i < 4 ? .665 + s / 2 : .06 + s / 2; return [1.2 - 1.2 * d / 19.2 + vx[i]! * d / f, 1.15 + v * d / f, 19.2 - d, S] as V4; }); }
  else { S = 8.8; const Z = [-27, -13, -2, 7, 13.5], w = Z.map(z => S * 1.9 / (31 - z)), gap = .13, tot = w.reduce((a, b) => a + b) + gap * 4; let u = -tot / 2; screens = Z.map((z, i) => { const v = u + w[i] / 2; u += w[i] + gap; return [v * (31 - z) / 1.9, S / 2 + .35, z, S] as V4; }); }
  return { lamps: screens.map((p, i) => tall ? [p[0], 1.2, p[2] + 1.9, .13 + .02 * i] : [p[0], 2.2, p[2] + 3.4, .17 + .03 * i]), build: () => build(tall, screens, S, shared) };
}
function* build(tall: boolean, screens: V4[], S: number, shared: Uniforms): Making {
  const group = new T.Group(), r = seeded(29), own: Uniforms = { uModel: { value: new T.Matrix4() }, uShow: { value: new Float32Array(5) } };
  const X: number[] = []; for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { let s = 0; for (let a = 0; a < 16; a++) s += picture((x + (a % 4 + .5) / 4) / 32, (y + (Math.floor(a / 4) + .5) / 4) / 32); X.push(s / 16); }
  const e1 = X.map(() => gauss(r)), e2 = X.map(() => gauss(r)), camZ = tall ? 14 : 31, f = tall ? 2.38 : 1.9;
  // lists of a known length: growing ones hold the picture up for a moment while the page opens
  const rhos = screens.map(p => (f * 450 / (camZ - p[2])) ** 2 * (tall ? 1.6 : 1.15)), most = rhos.reduce((n, rho) => n + Math.round(rho * S * S), 0), P = new Float32Array(most * 4), V = new Float32Array(most * 3), K = new Float32Array(most * 2); let made = 0;
  for (const [i, p] of screens.entries()) { const rho = rhos[i]!, n = Math.round(rho * S * S); let x = r(), y = r(); for (let j = 0; j < n; j++) { if (j % 20000 === 19999) yield; x = (x + .7548776662466927) % 1; y = (y + .5698402909980532) % 1; const jt = .3 / Math.sqrt(j + 1), a = (x + (r() - .5) * jt + 1) % 1, b = (y + (r() - .5) * jt + 1) % 1, cx = Math.floor(a * 32), cy = Math.floor(b * 32), fx = a * 32 - cx, fy = b * 32 - cy; if (fx < .05 || fx > .95 || fy < .05 || fy > .95) continue; const k = cy * 32 + cx; const q = made++; P[q * 4] = p[0] + (a - .5) * S; P[q * 4 + 1] = p[1] + (.5 - b) * S; P[q * 4 + 2] = p[2] + .02; P[q * 4 + 3] = j / n; V[q * 3] = X[k]!; V[q * 3 + 1] = e1[k]!; V[q * 3 + 2] = e2[k]!; K[q * 2] = i; K[q * 2 + 1] = rho; } }
  const g = new T.BufferGeometry(); g.setAttribute('aP', new T.BufferAttribute(P.subarray(0, made * 4), 4)); g.setAttribute('aV', new T.BufferAttribute(V.subarray(0, made * 3), 3)); g.setAttribute('aK', new T.BufferAttribute(K.subarray(0, made * 2), 2));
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
