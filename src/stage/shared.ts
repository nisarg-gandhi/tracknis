// What every dot shader shares: camera, sizes, time, noise pictures.
import * as T from 'three';
import { COMMON, DOT_FRAG, EMIT } from '../dots/glsl';

const noiseTexture = (size: number, at: (x: number, y: number) => number) => {
  const d = new Uint8Array(size * size); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) d[y * size + x] = Math.round(255 * Math.max(0, Math.min(1, at(x, y))));
  const t = new T.DataTexture(d, size, size, T.RedFormat, T.UnsignedByteType); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = t.magFilter = T.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
};
/** A small seeded random source, so every visit draws the same picture. */
export function seeded(seed = 7) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
export const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.2832 * r());

function makeNoise() {
  const r = seeded(11), g = Float32Array.from({ length: 65536 }, () => r());
  const value = (x: number, y: number, period: number, off: number) => { const X = Math.floor(x), Y = Math.floor(y); let f = x - X, h = y - Y; f = f * f * (3 - 2 * f); h = h * h * (3 - 2 * h); const at = (a: number, b: number) => g[(((b % period) * 257 + (a % period) + off * 7919) & 65535)]; return (at(X, Y) * (1 - f) + at(X + 1, Y) * f) * (1 - h) + (at(X, Y + 1) * (1 - f) + at(X + 1, Y + 1) * f) * h; };
  return { tNoise: noiseTexture(256, (x, y) => g[y * 256 + x]), tFbm: noiseTexture(512, (x, y) => { let s = 0, a = .5, p = 16; for (let o = 0; o < 5; o++) { s += a * value(x / 512 * p, y / 512 * p, p, o); a *= .5; p *= 2; } return s; }) };
}

export type Uniforms = Record<string, { value: any }>;
export function sharedUniforms(): Uniforms {
  const n = makeNoise(); const v4 = () => new T.Vector4();
  return {
    uView: { value: new T.Matrix4() }, uProj: { value: new T.Matrix4() }, uCam: { value: new T.Vector3() }, uRes: { value: new T.Vector2(1, 1) }, uF: { value: 1 }, uPx: { value: 1 }, uDens: { value: 1 }, uTime: { value: 0 }, uSize: { value: 1 },
    uPtr: { value: v4() }, tNoise: { value: n.tNoise }, tFbm: { value: n.tFbm },
    tWorld: { value: null }, uWin: { value: v4() }, uMix: { value: 0 },
    uKind: { value: [0, 1] }, uFrame: { value: [v4(), v4()] }, uK: { value: [1, 1] }, uL: { value: [new T.Vector3(), new T.Vector3()] }, uLampA: { value: [0, 0, 0, 0, 0].map(v4) }, uLampB: { value: [0, 0, 0, 0, 0].map(v4) }, uEdge: { value: [0, 0] }, uBayA: { value: [v4(), v4()] }, uBayB: { value: [v4(), v4()] },
    uCar: { value: v4() }, uCarY: { value: 0 }, uHead: { value: 1 }, uBody: { value: 1 }, uTar: { value: 1 },
  };
}

/** Material for dots. `vert` must define main() and finish with emit() or hide(). */
export function dotMaterial(shared: Uniforms, own: Uniforms, vert: string, frag = DOT_FRAG) {
  return new T.RawShaderMaterial({ glslVersion: T.GLSL3, uniforms: { ...shared, ...own }, vertexShader: COMMON + EMIT + vert, fragmentShader: frag, transparent: true, depthWrite: false, depthTest: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor });
}
/** Material for the plain black shapes that hide dots behind them. */
export function blackMaterial(shared: Uniforms, own: Uniforms, vert: string) {
  return new T.RawShaderMaterial({ glslVersion: T.GLSL3, uniforms: { ...shared, ...own }, vertexShader: COMMON + vert, fragmentShader: 'precision lowp float;out vec4 o;void main(){o=vec4(0.);}', colorWrite: false, side: T.DoubleSide });
}
export const points = (g: T.BufferGeometry, m: T.Material) => { if (g.drawRange.count === Infinity) g.setDrawRange(0, Object.values(g.attributes)[0].count); const p = new T.Points(g, m); p.frustumCulled = false; p.renderOrder = 10; return p; };
export const solid = (g: T.BufferGeometry, m: T.Material) => { const p = new T.Mesh(g, m); p.frustumCulled = false; p.renderOrder = 0; return p; };
