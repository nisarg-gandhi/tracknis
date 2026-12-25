// Turns the approved car formula into a small mesh: public/lap/car.bin
// Only the half with z >= 0 is stored; the site mirrors it.
import fs from 'node:fs';
import { gpuPage } from './gpu.mjs';
import { MeshoptSimplifier as S } from 'meshoptimizer';
await S.ready;
const rd = n => fs.readFileSync(new URL('glsl/' + n, import.meta.url), 'utf8');
const { browser, page, renderer } = await gpuPage(); console.log(renderer);
const H = .0055, X0 = -2.56, Y0 = -.02, Z0 = -H * 1.5, nx = Math.ceil(5.75 / H), ny = Math.ceil(1.06 / H), nz = Math.ceil(1.03 / H);
console.log('grid', nx, ny, nz);
await page.evaluate(({ N, car }) => {
  const g = document.createElement('canvas').getContext('webgl2'); g.getExtension('EXT_color_buffer_float'); window.g = g;
  window.prog = fs => { const P = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}'], [g.FRAGMENT_SHADER, fs]]) { const h = g.createShader(t); g.shaderSource(h, s); g.compileShader(h); if (!g.getShaderParameter(h, g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(h)); g.attachShader(P, h); } g.linkProgram(P); if (!g.getProgramParameter(P, g.LINK_STATUS)) throw Error('link ' + g.getProgramInfoLog(P)); return P; };
  window.head = '#version 300 es\nprecision highp float;out vec4 o;\n' + N + car;
  window.b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
}, { N: rd('noise.glsl'), car: rd('car.glsl') });
let t = Date.now();
await page.evaluate(({ nx, ny }) => {
  window.P1 = prog(head + 'uniform vec3 o0;uniform float h;void main(){float d=map(o0+vec3((gl_FragCoord.xy-.5)*h,0)).x;o=vec4(clamp(d/.02,-1.,1.)*.5+.5);}'); g.useProgram(P1);
  const tx = g.createTexture(); g.bindTexture(g.TEXTURE_2D, tx); g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA8, nx, ny); const fb = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, fb); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, tx, 0); g.viewport(0, 0, nx, ny);
}, { nx, ny });
const F = new Uint8Array(nx * ny * nz);
for (let z = 0; z < nz; z++) {
  const s = await page.evaluate(({ nx, ny, o, h }) => { g.uniform3f(g.getUniformLocation(P1, 'o0'), ...o); g.uniform1f(g.getUniformLocation(P1, 'h'), h); g.drawArrays(g.TRIANGLES, 0, 3); const b = new Uint8Array(nx * ny * 4); g.readPixels(0, 0, nx, ny, g.RGBA, g.UNSIGNED_BYTE, b); const r = new Uint8Array(nx * ny); for (let i = 0; i < r.length; i++) r[i] = b[i * 4]; return b64(r); }, { nx, ny, o: [X0, Y0, Z0 + z * H], h: H });
  F.set(Buffer.from(s, 'base64'), z * nx * ny);
}
console.log('field', Date.now() - t, 'ms');
// surface nets
const V = [], I = [], idx = new Int32Array(nx * ny * nz).fill(-1), sx = 1, sy = nx, sz = nx * ny;
const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], O = [0, sx, sy, sx + sy, sz, sz + sx, sz + sy, sz + sx + sy];
for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
  const b = x + y * sy + z * sz; let m = 0; for (let k = 0; k < 8; k++) if (F[b + O[k]] < 127.5) m |= 1 << k; if (m === 0 || m === 255) continue;
  let px = 0, py = 0, pz = 0, n = 0; for (const [a, c] of E) { if (((m >> a) & 1) === ((m >> c) & 1)) continue; const fa = F[b + O[a]] - 127.5, fc = F[b + O[c]] - 127.5, u = fa / (fa - fc); px += (a & 1) + ((c & 1) - (a & 1)) * u; py += ((a >> 1) & 1) + (((c >> 1) & 1) - ((a >> 1) & 1)) * u; pz += (a >> 2) + ((c >> 2) - (a >> 2)) * u; n++; }
  idx[b] = V.length / 3; V.push(X0 + (x + px / n) * H, Y0 + (y + py / n) * H, Math.max(0, Z0 + (z + pz / n) * H));
}
for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
  const b = x + y * sy + z * sz, a = F[b] < 127.5;
  for (const [d, u, v] of [[sx, sy, sz], [sy, sz, sx], [sz, sx, sy]]) { if (a === (F[b + d] < 127.5)) continue; const q = [idx[b], idx[b - u], idx[b - u - v], idx[b - v]]; if (q.some(i => i < 0)) continue; a ? I.push(q[0], q[1], q[2], q[0], q[2], q[3]) : I.push(q[0], q[2], q[1], q[0], q[3], q[2]); }
}
console.log('raw', V.length / 3, 'verts', I.length / 3, 'tris');
const pos = new Float32Array(V); let ix = new Uint32Array(I);
const target = +(process.argv[2] ?? 42000) * 3;
let err; [ix, err] = S.simplify(ix, pos, 3, target, .02, []); console.log('simplified', ix.length / 3, 'error', err);
const [map, nv] = S.compactMesh(ix); const P = new Float32Array(nv * 3); for (let i = 0; i < map.length; i++) if (map[i] !== 0xffffffff) P.set(pos.subarray(i * 3, i * 3 + 3), map[i] * 3);
console.log('verts', nv);
// settle on the true surface, then read normal, shade and material from the formula
t = Date.now();
const res = await page.evaluate(({ p, nv }) => {
  const W = 256, HH = Math.ceil(nv / W), d = new Float32Array(W * HH * 4); for (let i = 0; i < nv; i++) d.set([p[i * 3], p[i * 3 + 1], p[i * 3 + 2]], i * 4);
  const T = g.createTexture(); g.bindTexture(g.TEXTURE_2D, T); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA32F, W, HH, 0, g.RGBA, g.FLOAT, d); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.NEAREST);
  const R = g.createTexture(); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, R); g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA32F, W, HH); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, T); const fb = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, fb); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, R, 0); g.viewport(0, 0, W, HH);
  const Q = prog(head + 'uniform sampler2D T;void main(){vec3 p=texelFetch(T,ivec2(gl_FragCoord.xy),0).xyz;vec3 n=nrm(p);o=vec4(n,floor(map(p).y+.5)+clamp(ao(p,n),0.,.99));}'); g.useProgram(Q); g.drawArrays(g.TRIANGLES, 0, 3); const o = new Float32Array(W * HH * 4); g.readPixels(0, 0, W, HH, g.RGBA, g.FLOAT, o); return Array.from(o.subarray(0, nv * 4));
}, { p: Array.from(P), nv });
console.log('attributes', Date.now() - t, 'ms'); await browser.close();
const lo = [0, 1, 2].map(k => { let m = 1e9; for (let i = 0; i < nv; i++) m = Math.min(m, P[i * 3 + k]); return m; }), hi = [0, 1, 2].map(k => { let m = -1e9; for (let i = 0; i < nv; i++) m = Math.max(m, P[i * 3 + k]); return m; });
if (nv > 65535) throw Error('too many vertices for 16-bit indices');
const buf = new ArrayBuffer(8 + 24 + nv * 10 + ix.length * 2), dv = new DataView(buf); dv.setUint32(0, nv, true); dv.setUint32(4, ix.length, true); lo.concat(hi).forEach((v, i) => dv.setFloat32(8 + i * 4, v, true));
const q = new Uint16Array(buf, 32, nv * 3), nb = new Int8Array(buf, 32 + nv * 6, nv * 2), am = new Uint8Array(buf, 32 + nv * 8, nv * 2);
for (let i = 0; i < nv; i++) { for (let k = 0; k < 3; k++) q[i * 3 + k] = Math.round((P[i * 3 + k] - lo[k]) / (hi[k] - lo[k]) * 65535); let [x, y, z, w] = res.slice(i * 4, i * 4 + 4); const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; x /= s; y /= s; z /= s; if (z < 0) { const a = (1 - Math.abs(y)) * (x < 0 ? -1 : 1), b = (1 - Math.abs(x)) * (y < 0 ? -1 : 1); x = a; y = b; } nb[i * 2] = Math.round(x * 127); nb[i * 2 + 1] = Math.round(y * 127); am[i * 2] = Math.round((w % 1) * 255); am[i * 2 + 1] = Math.floor(w); }
new Uint16Array(buf, 32 + nv * 10, ix.length).set(ix); fs.writeFileSync(new URL('../public/lap/car.bin', import.meta.url), new Uint8Array(buf)); console.log('bytes', buf.byteLength, lo, hi);
