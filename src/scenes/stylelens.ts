// Stop 3. A cloud of clothes. One dress asks, its five closest matches light up one after another.
import * as T from 'three';
import { blackMaterial, dotMaterial, points, solid, type Uniforms } from '../stage/shared';
import { clothes, TALL, WIDE, type Clothes } from './clothes';
import { SHAPES } from './garments';
import type { Layout, SceneParts, StopScene, V2 } from './types';

export function stylelens(layout: Layout, shared: Uniforms): StopScene {
  const tall = layout === 'tall', road: V2[] = []; for (let x = -42; x <= 46; x += .5) road.push([x, tall ? 13 + .5 * Math.sin(x * .15 + 1.1) : 14.5 + Math.sin(x * .10 + 1.1)]);
  return {
    id: 'stylelens', scale: 3.26, road, car: ((tall ? 1.9 : 6.6) + 42) / .5, height: 'plain', seed: 4.1, light: [-.62, .5, .42], edge: .42, streak: 1, tail: tall ? 9 : 20, headlight: 0,
    lamps: tall ? [[0, 1.2, 1.5, .42]] : [[-5.2, 1.2, 1.5, .42], [6, 1.6, 2, .16], [11, 2, 1, .10]],
    cam: tall ? { o: [0, 3, 27], t: [0, 3, 0], f: 1.94, sh: [0, -.10] } : { o: [0, 3, 27], t: [0, 6.9, 0], f: 1.75, sh: [0, 0] },
    studio: { moon: [.98, .20, -.12], fill: [-.80, .42, .62], strip: [.25, .42, .42, .62] },
    build: () => build(tall, shared),
  };
}

/** Every piece turns on its own hanger to face the visitor, so it never looks like a flat card. */
const FACE = `in vec3 position;in vec2 aC;uniform vec3 uCamL;vec3 face(){vec2 d=normalize(uCamL.xz-aC);return vec3(aC.x+position.x*d.y+position.z*d.x,position.y,aC.y-position.x*d.x+position.z*d.y);}
`;
function build(tall: boolean, shared: Uniforms): SceneParts {
  const group = new T.Group(), big = tall ? TALL : WIDE, own: Uniforms = { uModel: { value: new T.Matrix4() }, uShow: { value: new Float32Array(7) }, uCamL: { value: new T.Vector3() } }, inv = new T.Matrix4();
  const g = new T.BufferGeometry(), size = { position: 3, aC: 2, aM: 4 }; for (const [k, n] of Object.entries(size)) g.setAttribute(k, new T.BufferAttribute(new Float32Array(n), n)); g.setDrawRange(0, 0);
  // the dots take a while to work out, so they arrive a moment later
  let filled = false; const fill = (c: Clothes) => { filled = true; g.setAttribute('position', new T.BufferAttribute(c.P, 3)); g.setAttribute('aC', new T.BufferAttribute(c.C, 2)); g.setAttribute('aM', new T.BufferAttribute(c.M, 4)); g.setDrawRange(0, c.P.length / 3); };
  const worker = new Worker(new URL('./clothes.worker.ts', import.meta.url), { type: 'module' }); worker.onmessage = e => { fill(e.data); worker.terminate(); }; worker.onerror = () => { worker.terminate(); fill(clothes(tall)); }; worker.postMessage(tall);
  group.add(points(g, dotMaterial(shared, own, FACE + `in vec4 aM;uniform mat4 uModel;uniform float uShow[7];void main(){int k=int(aM.w);float on=uShow[k];vec3 p=aM.x<0.?position:face();if(k==6)p.xy+=vec2(sin(uTime*.35+p.x*.7+p.z),cos(uTime*.28+p.y*.5+p.z))*.07;
 vec4 c=uProj*uView*uModel*vec4(p,1.);c.z-=.0008*c.w;if(aM.x<0.){float d=smoothstep(aM.y-.02,aM.y+.02,on*1.05);float run=exp(-60.*pow(fract(uTime*.12-aM.y*.6+float(k)*.19)-.5,2.));emit(c,(.34+.5*run)*d,.55);return;}
 float s=length(uModel[0].xyz),z=c.w/s;float a=shown(aM.x*on,aM.y,aM.z*z*z/(uF*uF));emit(c,a*ink(aM.x),dotR(aM.x));}`)));
  // black shapes, so the large pieces cover what hangs behind them
  const tri: number[] = [], mid: number[] = []; for (const [px, py, pz, h, k] of big) { const s = SHAPES[k], pts = [...s.map(([a, b]) => new T.Vector2(a, b)), ...s.slice(1, -1).reverse().map(([a, b]) => new T.Vector2(-a, b))]; for (const t of T.ShapeUtils.triangulateShape(pts, [])) for (const i of t) { tri.push(pts[i].x * h, py + pts[i].y * h, -.03); mid.push(px, pz); } }
  const b = new T.BufferGeometry(); b.setAttribute('position', new T.Float32BufferAttribute(tri, 3)); b.setAttribute('aC', new T.Float32BufferAttribute(mid, 2)); group.add(solid(b, blackMaterial(shared, own, FACE + 'uniform mat4 uModel;void main(){gl_Position=uProj*uView*uModel*vec4(face(),1.);}')));
  return {
    group, ready: () => filled,
    update(near) { own.uModel.value.copy(group.matrixWorld); own.uCamL.value.copy(shared.uCam.value).applyMatrix4(inv.copy(group.matrixWorld).invert()); const e = (a: number, w: number) => Math.min(1, Math.max(0, (near - a) / w)), s = own.uShow.value; s[6] = e(.2, .4); s[0] = e(.35, .25); for (let j = 1; j < 6; j++) s[j] = .12 * s[6] + .88 * e(.55 + j * .06, .14); group.visible = filled && near > .2; },
    dispose() { worker.terminate(); group.traverse(o => { const m = o as T.Mesh; m.geometry?.dispose(); (m.material as T.Material)?.dispose?.(); }); },
  };
}
