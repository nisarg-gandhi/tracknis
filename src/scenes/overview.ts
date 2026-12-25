// The lap you just drove, seen from above: the same road, drawn as lines of light. Only visible from high up.
import * as T from 'three';
import { LENGTH, LINE, MASTS, ROAD, beside, read, walls } from '../world/circuit';
import { UNIT } from '../world/city';
import { dotMaterial, gauss, points, seeded, type Uniforms } from '../stage/shared';

export function overview(shared: Uniforms, tall: boolean, end: number) {
  const rnd = seeded(31), own = { uShow: { value: 0 } }, P: number[] = [], A: number[] = [], put = (s: number, off: number, y: number, a: number, r: number, lag = -1) => { const p = beside(s, off); P.push(p[0], y, p[1]); A.push(a, r, lag); };
  const n = tall ? 26000 : 40000;
  for (let i = 0; i < n; i++) { const s = rnd() * LENGTH, lag = ((end - s) / LENGTH % 1 + 1) % 1, f = .05 + .95 * (1 - lag) ** 2.3;
    for (const e of [-1, 1]) if (rnd() < .16 + f) put(s, e * (ROAD - 1.4) + gauss(rnd) * (.27 + .45 * lag), .3, .38 + .6 * f, .58, lag);
    if (rnd() < f * .8) put(s, gauss(rnd) * 1.1, .4, .35 + .6 * f, .6, lag); if (i % 2) { const w = gauss(rnd) * .55; put(s, w * UNIT, .2, .42 * f * Math.exp(-w * w), .5, lag); } }
  for (const m of MASTS) { const o = read(walls.right, m.s) + 3; put(m.s, o, 9, 1, 1); for (let i = 0; i < 46; i++) put(m.s + gauss(rnd) * 4.5, o - 2 + gauss(rnd) * 4.5, .2, .3, .5); }
  for (let i = 0; i < 240; i++) put(LINE, (rnd() * 2 - 1) * 9, 1, 1, .7);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('aA', new T.Float32BufferAttribute(A, 3));
  const mesh = points(g, dotMaterial(shared, own, `in vec3 position;in vec3 aA;uniform float uShow;void main(){float run=aA.z<0.?0.:exp(-pow((fract(aA.z+uTime*.03)-.5)*34.,2.));emit(uProj*uView*vec4(position,1.),(aA.x+run*.3)*uShow,aA.y);}`));
  return { mesh, show(v: number) { own.uShow.value = v; mesh.visible = v > .01; }, dispose() { g.dispose(); (mesh.material as T.Material).dispose(); } };
}
