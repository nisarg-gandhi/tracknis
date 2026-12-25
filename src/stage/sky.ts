// Moon and stars. Both sit so far away that they only turn with the camera.
import * as T from 'three';
import { dotMaterial, points, seeded, type Uniforms } from './shared';

const FAR = `vec4 far_(vec3 d){vec4 c=uProj*vec4(mat3(uView)*d,1.);c.z=c.w*.99995;return c;}
`;
export function stars(shared: Uniforms, fade: Uniforms) {
  const r = seeded(21), d: number[] = []; for (let i = 0; i < 2600; i++) { const y = r() * 1.05 - .05, a = r() * 6.2832, h = Math.sqrt(Math.max(0, 1 - y * y)), b = r() ** 7; d.push(h * Math.cos(a), y, h * Math.sin(a), b); }
  const g = new T.BufferGeometry(); g.setAttribute('aD', new T.Float32BufferAttribute(d, 4));
  return points(g, dotMaterial(shared, fade, FAR + `in vec4 aD;uniform vec4 uMoonAt;uniform vec2 uTurn;uniform float uSky;void main(){vec3 d=vec3(aD.x*uTurn.x-aD.z*uTurn.y,aD.y,aD.x*uTurn.y+aD.z*uTurn.x);if(uMoonAt.w>0.&&dot(d,uMoonAt.xyz)>uMoonAt.w){hide();return;}emit(far_(d),(.18+.8*aD.w)*uSky,.45+1.1*aD.w);}`));
}
/** The baked moon picture turned into dots: where it is brighter, more dots are kept. */
export async function moon(shared: Uniforms, url: string, basis: { c: T.Vector3; x: T.Vector3; y: T.Vector3 }, fade: Uniforms, areaU: number, hide?: (u: number, v: number) => boolean) {
  const img = await createImageBitmap(await (await fetch(url)).blob()), S = img.width, cv = new OffscreenCanvas(S, S), k = cv.getContext('2d', { willReadFrequently: true })!; k.drawImage(img, 0, 0); const px = k.getImageData(0, 0, S, S).data;
  const N = Math.round(areaU * 1.7), out: number[] = []; let x = .5, y = .5; const r = seeded(9);
  for (let i = 0; i < N; i++) { x = (x + .7548776662466927) % 1; y = (y + .5698402909980532) % 1; const u = x * 2 - 1 + (r() - .5) * .004, v = y * 2 - 1 + (r() - .5) * .004; if (u * u + v * v > .998) continue; const l = (px[(Math.min(S - 1, ((1 - v) / 2 * S) | 0) * S + Math.min(S - 1, ((u + 1) / 2 * S) | 0)) * 4] / 255) ** 2, xi = i / N; if (Math.min(.66, l) > xi * .85 && !hide?.(u, v)) out.push(u, v, l, xi); }
  const g = new T.BufferGeometry(); g.setAttribute('aD', new T.Float32BufferAttribute(out, 4));
  const own = { uC: { value: basis.c }, uX: { value: basis.x }, uY: { value: basis.y }, uCand: { value: N / areaU } };
  return points(g, dotMaterial(shared, { ...fade, ...own }, FAR + `in vec4 aD;uniform vec3 uC,uX,uY;uniform float uSky,uCand;void main(){emit(far_(uC+uX*aD.x+uY*aD.y),shown(aD.z,aD.w,uCand)*ink(aD.z)*uSky,dotR(aD.z));}`));
}
