// Stop 3. A cloud of clothes. One dress asks, its five closest matches light up one after another.
import * as T from 'three';
import { blackMaterial, dotMaterial, gauss, points, seeded, solid, type Uniforms } from '../stage/shared';
import { cloth, inside, SHAPES, small } from './garments';
import type { Layout, SceneParts, StopScene, V2 } from './types';

type Piece = [x: number, y: number, z: number, height: number, kind: string];
const WIDE: Piece[] = [[-5.2, .75, 0, 12.4, 'dress'], [2.2, 8.3, -1, 5.6, 'sleeve'], [7.2, 9.6, -2, 5.4, 'dress'], [12.2, 6.7, -1, 5.6, 'gown'], [7.9, 3.0, 0, 5.4, 'slip'], [3.0, 1.9, 1, 5.0, 'dress']];
const TALL: Piece[] = [[0, .75, 0, 8.7, 'dress'], [-3.75, 9.7, 0, 3.3, 'sleeve'], [0, 10.0, 0, 3.3, 'dress'], [3.75, 9.7, 0, 3.3, 'gown'], [-1.95, 13.3, 0, 3.2, 'slip'], [1.95, 13.3, 0, 3.2, 'dress']];

export function stylelens(layout: Layout, shared: Uniforms): StopScene {
  const tall = layout === 'tall', road: V2[] = []; for (let x = -42; x <= 46; x += .5) road.push([x, tall ? 13 + .5 * Math.sin(x * .15 + 1.1) : 14.5 + Math.sin(x * .10 + 1.1)]);
  return {
    id: 'stylelens', scale: 3.26, road, car: ((tall ? 1.9 : 6.6) + 42) / .5, height: 'plain', seed: 4.1, light: [-.62, .5, .42], edge: .42, streak: 1, tail: tall ? 9 : 20, headlight: 0,
    lamps: tall ? [[0, 1.2, 1.5, .42]] : [[-5.2, 1.2, 1.5, .42], [6, 1.6, 2, .16], [11, 2, 1, .10]],
    cam: tall ? { o: [0, 3, 27], t: [0, 3, 0], f: 1.94, sh: [0, -.05] } : { o: [0, 3, 27], t: [0, 6.9, 0], f: 1.75, sh: [0, 0] },
    studio: { moon: [.98, .20, -.12], fill: [-.80, .42, .62], strip: [.25, .42, .42, .62] },
    build: () => build(tall, shared),
  };
}

/** Every piece turns on its own hanger to face the visitor, so it never looks like a flat card. */
const FACE = `in vec3 position;in vec2 aC;uniform vec3 uCamL;vec3 face(){vec2 d=normalize(uCamL.xz-aC);return vec3(aC.x+position.x*d.y+position.z*d.x,position.y,aC.y-position.x*d.x+position.z*d.y);}
`;
function build(tall: boolean, shared: Uniforms): SceneParts {
  const group = new T.Group(), r = seeded(17), big = tall ? TALL : WIDE, own: Uniforms = { uModel: { value: new T.Matrix4() }, uShow: { value: new Float32Array(7) }, uCamL: { value: new T.Vector3() } }, inv = new T.Matrix4();
  const P: number[] = [], C: number[] = [], M: number[] = []; // place; turning point; light, own number, candidates per square unit, group
  let x = .5, y = .5; const next = () => { x = (x + .7548776662466927) % 1; y = (y + .5698402909980532) % 1; };
  big.forEach(([px, py, pz, h, k], j) => { const rho = tall ? 2000 : 1500, n = Math.round(rho * h * h); for (let i = 0; i < n; i++) { next(); const jt = .4 / Math.sqrt(i + 1), gx = x - .5 + (r() - .5) * jt, gy = y * 1.04 - .03 + (r() - .5) * jt; if (!inside(k, gx, gy)) continue; const l = Math.min(1, cloth(k, gx, gy) * (j ? 1.25 : 1)), xi = i / n; if (xi > l * .9) continue; P.push(gx * h, py + gy * h, 0); C.push(px, pz); M.push(l, xi, rho, j); } });
  // the catalogue: a slow spiral, like next to like
  const kinds = ['tee', 'pants', 'coat', 'skirt', 'pants', 'tee'], put: number[][] = [], f = tall ? 2.2 : 1.75, want = tall ? 190 : 330; let tries = 0;
  while (put.length < want && tries++ < 40000) {
    let p: number[], k: string; const h = 2.4 + .5 * r();
    if (tall) { const z = -5 - r() * 26, dd = 27 - z, vx = (r() * 2 - 1) * .5, vy = -.10 + r() * 1.12; p = [vx * dd / 2.2, 3 + (vy + .2) * dd / 2.2, z]; k = kinds[(Math.floor((vx + .5) * 2.2 + gauss(r) * .18) + Math.floor((vy + .2) * 2.6 + gauss(r) * .18) * 2 + 8) % 4]; }
    else { const arm = put.length % 2, t = r() ** .7 * 5.4, R = 4 + t * 5.2, th = t * 1.02 + arm * Math.PI + gauss(r) * .24 + .5; p = [2 + Math.cos(th) * R * 1.15 + gauss(r), 9.4 + gauss(r) * 2.3 + Math.sin(th + .5) * 2.6, -13 + Math.sin(th) * R * .8]; k = kinds[Math.floor(t * 1.5 + arm * 3 + r() * 1.2) % 6]; }
    const d = 27 - p[2]; if (d < 30 || p[1] < 1) continue; const u = p[0] / d * f, v = (p[1] - 3) / d * f, s = h / d * f; if (Math.abs(u) > 2 || put.some(o => Math.hypot(o[0] - u, o[1] - v) < .5 * (o[2] + s))) continue; put.push([u, v, s]);
    const rho = 900 * (27 / d) ** 2, n = Math.round(rho * h * h), rot = gauss(r) * .10, c = Math.cos(rot), q = Math.sin(rot), b = Math.min(1, 32 / d) * (.30 + .32 * r() ** 2);
    for (let i = 0; i < n; i++) { next(); const gx = x - .5, gy = y; if (!inside(k, gx, gy)) continue; const l = small(k, gx, gy) * b, xi = i / n; if (xi > l) continue; P.push((gx * c - (gy - .5) * q) * h, p[1] + (gx * q + (gy - .5) * c) * h, 0); C.push(p[0], p[2]); M.push(l, xi, rho, 6); }
  }
  // threads from the question to its answers
  const Q = big[0], from = tall ? [Q[0], Q[1] + Q[3] * .84] : [Q[0] + Q[3] * .13, Q[1] + Q[3] * .72];
  for (let j = 1; j < 6; j++) { const B = big[j], to = tall ? [B[0], B[1]] : [B[0] - B[3] * .12, B[1] + B[3] * .6], L = Math.hypot(to[0] - from[0], to[1] - from[1]); for (let s = 0; s < L; s += .105) { const t = s / L, e = Math.sin(t * Math.PI); P.push(from[0] + (to[0] - from[0]) * t + (tall ? e * (to[0] - from[0]) * .16 : 0), from[1] + (to[1] - from[1]) * t + (tall ? 0 : e * L * .10), -.3 + B[2] * t); C.push(0, 0); M.push(-1, t, 0, j); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('aC', new T.Float32BufferAttribute(C, 2)); g.setAttribute('aM', new T.Float32BufferAttribute(M, 4));
  group.add(points(g, dotMaterial(shared, own, FACE + `in vec4 aM;uniform mat4 uModel;uniform float uShow[7];void main(){int k=int(aM.w);float on=uShow[k];vec3 p=aM.x<0.?position:face();if(k==6)p.xy+=vec2(sin(uTime*.35+p.x*.7+p.z),cos(uTime*.28+p.y*.5+p.z))*.07;
 vec4 c=uProj*uView*uModel*vec4(p,1.);c.z-=.0008*c.w;if(aM.x<0.){float d=smoothstep(aM.y-.02,aM.y+.02,on*1.05);float run=exp(-60.*pow(fract(uTime*.12-aM.y*.6+float(k)*.19)-.5,2.));emit(c,(.34+.5*run)*d,.55);return;}
 float s=length(uModel[0].xyz),z=c.w/s;float a=shown(aM.x*on,aM.y,aM.z*z*z/(uF*uF));emit(c,a*ink(aM.x),dotR(aM.x));}`)));
  // black shapes, so the large pieces cover what hangs behind them
  const tri: number[] = [], mid: number[] = []; for (const [px, py, pz, h, k] of big) { const s = SHAPES[k], pts = [...s.map(([a, b]) => new T.Vector2(a, b)), ...s.slice(1, -1).reverse().map(([a, b]) => new T.Vector2(-a, b))]; for (const t of T.ShapeUtils.triangulateShape(pts, [])) for (const i of t) { tri.push(pts[i].x * h, py + pts[i].y * h, -.03); mid.push(px, pz); } }
  const b = new T.BufferGeometry(); b.setAttribute('position', new T.Float32BufferAttribute(tri, 3)); b.setAttribute('aC', new T.Float32BufferAttribute(mid, 2)); group.add(solid(b, blackMaterial(shared, own, FACE + 'uniform mat4 uModel;void main(){gl_Position=uProj*uView*uModel*vec4(face(),1.);}')));
  return {
    group,
    update(near) { own.uModel.value.copy(group.matrixWorld); own.uCamL.value.copy(shared.uCam.value).applyMatrix4(inv.copy(group.matrixWorld).invert()); const e = (a: number, w: number) => Math.min(1, Math.max(0, (near - a) / w)), s = own.uShow.value; s[6] = e(.2, .4); s[0] = e(.35, .25); for (let j = 1; j < 6; j++) s[j] = .12 * s[6] + .88 * e(.55 + j * .06, .14); group.visible = near > .2; },
    dispose() { group.traverse(o => { const m = o as T.Mesh; m.geometry?.dispose(); (m.material as T.Material)?.dispose?.(); }); },
  };
}
