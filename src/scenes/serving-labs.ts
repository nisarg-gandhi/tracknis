// Stop 2. Four gates, one for each measured version, with one thread of light per request a second.
// On wide screens they stand in one long wall; on tall screens they stack into a tower.
import * as T from 'three';
import { blackMaterial, dotMaterial, gauss, points, seeded, solid, type Uniforms } from '../stage/shared';
import type { Layout, SceneParts, StopScene, V2, V4 } from './types';

/** Requests a second, measured. The scene is drawn from these numbers. */
const RATE = [153, 222, 493, 613];
interface Block { x: number; y0: number; y1: number; z: number; half: number; deep: number; gate: { x: number; w: number; h: number; y: number }[]; grooves: number[] }

export function servingLabs(layout: Layout, shared: Uniforms): StopScene {
  const tall = layout === 'tall', road: V2[] = [];
  if (tall) for (let x = -15; x <= 24; x += .5) road.push([x, 6.7 + .25 * Math.sin(x * .2 + .6)]); else for (let x = 42; x >= -46; x -= .5) road.push([x, 23.5 + .8 * Math.sin(x * .08 + 2.2)]);
  const gates = tall ? [3, 2, 1, 0].map((lv, i) => ({ x: 0, y: lv * 4, z: -lv * 5, rate: RATE[i] })) : RATE.map((rate, i) => ({ x: -15 + 10 * i, y: 0, z: 0, rate }));
  const lamps: V4[] = gates.map(g => tall ? [g.x, g.y + 1.1, g.z + 1.8, .0011 * g.rate] : [g.x, 1.6, 3.2, .0016 * g.rate]);
  const light: [number, number, number] = tall ? [-.86, .48, .10] : [.55, .62, .12];
  return {
    id: 'serving-labs', scale: tall ? 5.55 : 3.26, road, car: tall ? (2.6 + 15) / .5 : (42 - 9.5) / .5, height: 'plain', seed: 2.4, light, lamps, edge: tall ? .5 : .42, streak: 1, tail: tall ? 7 : 17, headlight: 0,
    cam: tall ? { o: [0, 14, 34], t: [0, 14, 0], f: 2.31, sh: [0, .687] } : { o: [19, 5.4, 29], t: [.8, 2.9, 1], f: 1.62, sh: [0, .06] },
    studio: { moon: [.98, .20, -.12], fill: [-.80, .42, .62], strip: [.25, .42, .42, .62] },
    build: () => build(tall, gates, lamps, light, shared),
  };
}

function build(tall: boolean, gates: { x: number; y: number; z: number; rate: number }[], lamps: V4[], light: number[], shared: Uniforms): SceneParts {
  const group = new T.Group(), rnd = seeded(7), own: Uniforms = { uModel: { value: new T.Matrix4() }, uLamp: { value: [...lamps, [0, 0, 0, 0]].map(l => new T.Vector4(...l as V4)) }, uSun: { value: new T.Vector3(...light).normalize() }, uNear: { value: 1 }, uGate: { value: new T.Vector4(1, 1, 1, 1) }, uRho: { value: 1 }, uN: { value: 1 }, uScale: { value: 1 }, uCamL: { value: new T.Vector3() } };
  const blocks: Block[] = tall
    ? [0, 1, 2, 3].map(k => ({ x: 0, y0: k * 4 - .1, y1: (k + 1) * 4, z: -k * 5, half: 4.3 - k * .22, deep: 5, gate: [{ x: 0, w: 1.55, h: 2.95, y: k * 4 }], grooves: [] }))
    : [{ x: 0, y0: -.1, y1: 9.3, z: 0, half: 21, deep: 3.2, gate: gates.map(g => ({ x: g.x, w: 1.75, h: 5.5, y: 0 })), grooves: [-20, -10, 0, 10, 20] }];
  // surfaces: origin, two edges, normal
  const faces: { o: number[]; u: number[]; v: number[]; n: number[]; hole?: Block }[] = [], quads: number[] = [];
  const quad = (o: number[], u: number[], v: number[]) => { const p = (a: number, b: number) => o.map((c, i) => c + u[i] * a + v[i] * b); quads.push(...p(0, 0), ...p(1, 0), ...p(1, 1), ...p(0, 0), ...p(1, 1), ...p(0, 1)); };
  for (const b of blocks) {
    const w = b.half * 2, h = b.y1 - b.y0, l = b.x - b.half;
    faces.push({ o: [l, b.y0, b.z], u: [w, 0, 0], v: [0, h, 0], n: [0, 0, 1], hole: b }, { o: [l, b.y1, b.z - b.deep], u: [w, 0, 0], v: [0, 0, b.deep], n: [0, 1, 0] }, { o: [l + w, b.y0, b.z - b.deep], u: [0, 0, b.deep], v: [0, h, 0], n: [1, 0, 0] }, { o: [l, b.y0, b.z - b.deep], u: [0, 0, b.deep], v: [0, h, 0], n: [-1, 0, 0] });
    quad([l, b.y1, b.z - b.deep], [w, 0, 0], [0, 0, b.deep]); quad([l + w, b.y0, b.z - b.deep], [0, 0, b.deep], [0, h, 0]); quad([l, b.y0, b.z - b.deep], [0, 0, b.deep], [0, h, 0]); quad([l, b.y0, b.z - b.deep], [w, 0, 0], [0, h, 0]);
    let x = l; for (const g of b.gate) { quad([x, b.y0, b.z], [g.x - g.w - x, 0, 0], [0, h, 0]); quad([g.x - g.w, g.y + g.h, b.z], [g.w * 2, 0, 0], [0, b.y1 - g.y - g.h, 0]); x = g.x + g.w;
      for (const s of [-1, 1]) { faces.push({ o: [g.x + s * g.w, g.y, b.z - b.deep], u: [0, 0, b.deep], v: [0, g.h, 0], n: [-s, 0, 0] }); quad([g.x + s * g.w, g.y, b.z - b.deep], [0, 0, b.deep], [0, g.h, 0]); }
      faces.push({ o: [g.x - g.w, g.y + g.h, b.z - b.deep], u: [g.w * 2, 0, 0], v: [0, 0, b.deep], n: [0, -1, 0] }); quad([g.x - g.w, g.y + g.h, b.z - b.deep], [g.w * 2, 0, 0], [0, 0, b.deep]); }
    quad([x, b.y0, b.z], [l + w - x, 0, 0], [0, h, 0]);
  }
  const RHO = tall ? 520 : 170, P: number[] = [], N: number[] = [];
  for (const f of faces) { const A = Math.hypot(...f.u) * Math.hypot(...f.v), n = Math.round(A * RHO); let x = rnd(), y = rnd();
    for (let i = 0; i < n; i++) { x = (x + .7548776662466927) % 1; y = (y + .5698402909980532) % 1; const j = .4 / Math.sqrt(i + 1), X = (x + (rnd() - .5) * j + 2) % 1, Y = (y + (rnd() - .5) * j + 2) % 1, p = f.o.map((c, k) => c + f.u[k] * X + f.v[k] * Y); if (f.hole?.gate.some(g => Math.abs(p[0] - g.x) < g.w && p[1] < g.y + g.h)) continue; P.push(p[0], p[1], p[2], (i + rnd()) / n); N.push(f.n[0] * 127, f.n[1] * 127, f.n[2] * 127, 0); } }
  // edges and joints, a fine row of dots
  const row = (a: number[], b: number[], l: number) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.round(L * (tall ? 34 : 17)); for (let i = 0; i < n; i++) { const t = rnd(); P.push(...a.map((v, k) => v + (b[k] - v) * t + gauss(rnd) * .012), -l * (.5 + rnd() * .5)); N.push(0, 0, 127, 0); } };
  for (const b of blocks) { const l = b.x - b.half, r = b.x + b.half; row([l, b.y1, b.z], [r, b.y1, b.z], .55); row([r, 0, b.z], [r, b.y1, b.z], .5); row([l, 0, b.z], [l, b.y1, b.z], tall ? .5 : .25); for (const g of b.grooves) row([g, 0, b.z], [g, b.y1, b.z], .42); if (tall) for (const g of b.gate) row([g.x + g.w, g.y, b.z], [g.x + g.w, g.y + g.h, b.z], .9); }
  own.uRho.value = RHO;
  const wg = new T.BufferGeometry(); wg.setAttribute('aP', new T.Float32BufferAttribute(P, 4)); wg.setAttribute('aN', new T.BufferAttribute(new Int8Array(N), 4, true));
  group.add(points(wg, dotMaterial(shared, own, `in vec4 aP;in vec4 aN;uniform mat4 uModel;uniform vec4 uLamp[5];uniform vec3 uSun,uCamL;uniform float uNear,uRho,uScale;uniform vec4 uGate;
void main(){vec3 p=aP.xyz;vec4 c=uProj*uView*uModel*vec4(p,1.);if(c.w<.1){hide();return;}c.z-=.0006*c.w;
 if(aP.w<0.){emit(c,-aP.w*uNear,.5);return;}
 vec3 n=aN.xyz,v=(p-uCamL)*uScale;float t=length(v),face=-dot(n,v);if(face<=0.){hide();return;}
 float cand=uRho/(uScale*uScale)*c.w*c.w*c.w/(uF*uF*face);if(aP.w*cand>.72*uDens){hide();return;}
 float x=.55+.75*(fbm(p.xy*1.1+p.zz*.7)-.2);float l=pow(max(dot(n,uSun),0.),1.1)*.62*x+pow(1.-face/t,4.)*.16*max(dot(n,uSun)+.5,0.)+.004+(n.z>.5?${tall ? '.075' : '.028'}*x:0.);l*=uNear;
 for(int i=0;i<4;i++){vec3 q=uLamp[i].xyz-p;float d=length(q);l+=uGate[i]*uLamp[i].w*.5*max(dot(n,q/d),0.)/(1.+d*d*.10);}
 emit(c,shown(l,aP.w,cand)*ink(l),dotR(l));}`)));
  // threads of light: they fall out of each gate and run across the ground
  const S: number[] = [], M: number[] = [], ss = (a: number, b: number, x: number) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  gates.forEach((g, i) => { for (let k = 0; k < g.rate; k++) {
    const a = (rnd() * 2 - 1) * (tall ? 1.45 : 1.62), ph = rnd() * 9, g0 = rnd(), step = tall ? .075 : .135;
    const y0 = tall ? .1 + rnd() ** 1.2 * 2.6 : .15 + rnd() ** 1.3 * 4.9, sp = gauss(rnd) * .10 + a * (tall ? .10 : .05), len = tall ? (i < 3 ? 2.6 + 2 * rnd() : 3 + 3.2 * rnd()) : 9 + 15 * rnd(), b = (tall ? .4 : .35) + (tall ? .6 : .65) * rnd();
    for (let z = tall ? -2.6 : -3; z < len; z += step) { const Z = Math.max(0, z), f = Z / len, y = tall ? Math.max(.03, y0 * (1 - ss(-.6, 1.6 + 1.6 * b, z)) + .03) : Math.max(.04, y0 * (1 - ss(-1, 9 + 4 * b, z)) + .05 * Math.sin(z * 1.3 + ph) * (1 - f) + .05), x = tall ? a + sp * Z * (1 + .08 * Z) + .06 * Math.sin(z * 1.2 + ph) * f * 3 : a + sp * Z * (1 + .04 * Z) + .12 * Math.sin(z * .6 + ph) * f * 3;
      const e = b * (1 - f) ** (tall ? 1.2 : 1.25) * (tall ? .8 : .85); if (e < .03) break; S.push(g.x + x, g.y + y, g.z + z); M.push(e * 255, (((z * (tall ? .6 : .35) - g0 * 5) % 1) + 1) % 1 * 255, i, 0); } } });
  const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.Float32BufferAttribute(S, 3)); sg.setAttribute('aM', new T.BufferAttribute(new Uint8Array(M), 4));
  group.add(points(sg, dotMaterial(shared, own, `in vec3 position;in vec4 aM;uniform mat4 uModel;uniform vec4 uGate;void main(){vec4 c=uProj*uView*uModel*vec4(position,1.);float d=.35+.65*fract(aM.y/255.-uTime*.16);emit(c,aM.x/255.*d*uGate[int(aM.z)]*${tall ? '.74' : '1.05'},${tall ? '.5' : '.52'});}`)));
  const bg = new T.BufferGeometry(); bg.setAttribute('position', new T.Float32BufferAttribute(quads, 3));
  group.add(solid(bg, blackMaterial(shared, own, 'in vec3 position;uniform mat4 uModel;void main(){gl_Position=uProj*uView*uModel*vec4(position,1.);}')));
  const inv = new T.Matrix4();
  return {
    group,
    update(near) {
      own.uModel.value.copy(group.matrixWorld); own.uScale.value = group.matrixWorld.getMaxScaleOnAxis(); inv.copy(group.matrixWorld).invert(); own.uCamL.value.copy(shared.uCam.value).applyMatrix4(inv);
      own.uNear.value = Math.min(1, Math.max(0, (near - .2) / .4)); // the wall rises out of the dark, then its gates light one by one
      for (let i = 0; i < 4; i++) own.uGate.value.setComponent(i, Math.min(1, Math.max(0, (near - .34 - i * .09) / .22)));
      group.visible = near > .2;
    },
    dispose() { group.traverse(o => { const m = o as T.Mesh; m.geometry?.dispose(); (m.material as T.Material)?.dispose?.(); }); },
  };
}
