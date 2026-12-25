// Moon, stars and the city on the horizon.
import * as T from 'three';
import { city, type Layout } from '../world/city';
import { blackMaterial, dotMaterial, points, seeded, solid, type Uniforms } from './shared';

const FAR = `vec4 far_(vec3 d){vec4 c=uProj*vec4(mat3(uView)*d,1.);c.z=c.w*.99995;return c;}
`;
export interface Moon { c: T.Vector3; x: T.Vector3; y: T.Vector3; at: T.Vector4; show: number }
export function stars(shared: Uniforms, moonAt: { value: T.Vector4 }) {
  const r = seeded(21), d: number[] = []; for (let i = 0; i < 2600; i++) { const y = r() * 1.05 - .02, a = r() * 6.2832, h = Math.sqrt(Math.max(0, 1 - y * y)), b = r() ** 7; d.push(h * Math.cos(a), y, h * Math.sin(a), b); }
  const g = new T.BufferGeometry(); g.setAttribute('aD', new T.Float32BufferAttribute(d, 4));
  return points(g, dotMaterial(shared, { uMoonAt: moonAt }, FAR + `in vec4 aD;uniform vec4 uMoonAt;void main(){if(uMoonAt.w>0.&&dot(aD.xyz,uMoonAt.xyz)>uMoonAt.w){hide();return;}emit(far_(aD.xyz),.18+.8*aD.w,.45+1.1*aD.w);}`));
}
/** The baked moon picture turned into dots: where it is brighter, more dots are kept. It sets behind the horizon. */
export async function moon(shared: Uniforms, url: string) {
  const img = await createImageBitmap(await (await fetch(url)).blob()), S = img.width, cv = new OffscreenCanvas(S, S), k = cv.getContext('2d', { willReadFrequently: true })!; k.drawImage(img, 0, 0); const px = k.getImageData(0, 0, S, S).data;
  const N = 380000, out: number[] = []; let x = .5, y = .5; const r = seeded(9);
  for (let i = 0; i < N; i++) { x = (x + .7548776662466927) % 1; y = (y + .5698402909980532) % 1; const u = x * 2 - 1 + (r() - .5) * .004, v = y * 2 - 1 + (r() - .5) * .004; if (u * u + v * v > .998) continue; const l = (px[(Math.min(S - 1, ((1 - v) / 2 * S) | 0) * S + Math.min(S - 1, ((u + 1) / 2 * S) | 0)) * 4] / 255) ** 2, xi = i / N; if (Math.min(.66, l) > xi * .85) out.push(u, v, l, xi); }
  const g = new T.BufferGeometry(); g.setAttribute('aD', new T.Float32BufferAttribute(out, 4)); const own = { uC: { value: new T.Vector3() }, uX: { value: new T.Vector3() }, uY: { value: new T.Vector3() }, uAll: { value: 1 }, uLow: { value: 0 } };
  const mesh = points(g, dotMaterial(shared, own, FAR + `in vec4 aD;uniform vec3 uC,uX,uY;uniform float uAll,uLow;void main(){vec3 d=uC+uX*aD.x+uY*aD.y;float h=normalize(d).y-uLow;if(h<0.){hide();return;}float r=length(uX)*uF,cand=${(1.27 * N / 4).toFixed(1)}/(r*r);emit(far_(d),shown(aD.z*uAll*(.55+.45*s_(0.,.09,h)),aD.w,cand)*ink(aD.z),dotR(aD.z));}`));
  return { mesh, set(m: Moon, low: number) { own.uC.value.copy(m.c); own.uX.value.copy(m.x); own.uY.value.copy(m.y); own.uAll.value = m.show; own.uLow.value = low; mesh.visible = m.show > .01; }, dispose() { g.dispose(); (mesh.material as T.Material).dispose(); } };
}
export class Skyline {
  group = new T.Group(); own = { uAll: { value: 1 }, uHigh: { value: 0 } };
  constructor(shared: Uniforms, layout: Layout) {
    const c = city(layout), g = new T.BufferGeometry(), b = new T.InterleavedBuffer(c.dots, 5); g.setAttribute('position', new T.InterleavedBufferAttribute(b, 3, 0)); g.setAttribute('aM', new T.InterleavedBufferAttribute(b, 2, 3)); g.setDrawRange(0, c.dots.length / 5);
    this.group.add(points(g, dotMaterial(shared, this.own, `in vec3 position;in vec2 aM;uniform float uAll,uHigh;void main(){float a=aM.x*uAll*(.9+.1*sin(uTime*.7+position.x*.13));if(aM.y<0.)a*=uHigh;vec4 c=uProj*uView*vec4(position,1.);c.z-=.0012*c.w;emit(c,a,abs(aM.y));}`)));
    const k = new T.BufferGeometry(); k.setAttribute('position', new T.BufferAttribute(c.black, 3)); this.group.add(solid(k, blackMaterial(shared, {}, 'in vec3 position;void main(){gl_Position=uProj*uView*vec4(position,1.);}')));
  }
  dispose() { this.group.traverse(o => { const m = o as T.Mesh; m.geometry?.dispose(); (m.material as T.Material)?.dispose?.(); }); }
}
