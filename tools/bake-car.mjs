// Turns the approved car formula into a small mesh: public/lap/car.bin
// `node tools/bake-car.mjs seat` makes public/lap/seat.bin: the same car around the driver's seat, finer, without the helmet and with a steering wheel, and only what the driver can see.
// Only the half with z >= 0 is stored; the site mirrors it.
import fs from 'node:fs';
import { gpuPage } from './gpu.mjs';
import { MeshoptSimplifier as S } from 'meshoptimizer';
import { EYE, NEAR, WHEEL } from '../src/dots/seat.ts';
await S.ready;
const rd = n => fs.readFileSync(new URL('glsl/' + n, import.meta.url), 'utf8');
const { browser, page, renderer } = await gpuPage(); console.log(renderer);
const seat = process.argv[2] === 'seat', H = seat ? .003 : .0055, X0 = seat ? NEAR.from[0] : -2.56, Y0 = seat ? NEAR.from[1] : -.02, Z0 = -H * 1.5, size = seat ? [NEAR.to[0] - X0, NEAR.to[1] - Y0, NEAR.to[2]] : [5.75, 1.06, 1.03], [nx, ny, nz] = size.map(m => Math.ceil(m / H));
/** The cockpit is hollow further forward, and has a steering wheel in it: a dark plate with grips, a screen (7), a row of lights (8), knobs and buttons (9), the grips (10). */
const inside = car => {
  const swap = (a, b) => { if (!car.includes(a)) throw Error('not found: ' + a); car = car.replace(a, b); }, n = v => v.toFixed(4);
  swap(`r=mn(r,vec2((length((q-vec3(.38,.785,0))/vec3(1.15,1.,1.))-.125)*.85,3.));`, '');
  swap(` vec2 r=vec2(b*.62,1.);`, ` b=max(b,-rc(q,vec3(.30,.50,0),vec3(1.02,.500,0),.205,.140));\n vec2 r=vec2(b*.62,1.);`);
  swap('vec2 map(vec3 p){', `vec2 grip(vec2 r,vec3 q){float c=cos(${n(WHEEL.lean)}),s=sin(${n(WHEEL.lean)});vec2 d=q.xy-vec2(${n(WHEEL.x)},${n(WHEEL.y)});vec3 w=vec3(q.z,d.x*s+d.y*c,-d.x*c+d.y*s); // across, up, towards the driver
 float b=bx(w-vec3(0,-.004,0),vec3(.080,.070,.013),.012);b=smin(b,bx(w-vec3(0,.056,0),vec3(.116,.020,.011),.010),.012);b=smin(b,bx(w-vec3(.088,-.050,0),vec3(.026,.012,.009),.008),.014);
 float g=min(rc(w,vec3(.116,.054,.002),vec3(.127,.010,.007),.0150,.0175),rc(w,vec3(.127,.010,.007),vec3(.106,-.062,.002),.0175,.0145));
 b=max(b,-bx(w-vec3(0,.012,.013),vec3(.050,.032,.0025),.001));r=mn(r,vec2(b*.8,2.));r=mn(r,vec2(g*.8,10.));
 r=mn(r,vec2(bx(w-vec3(0,.012,.0095),vec3(.0495,.0315,.0015),.0005)*.8,7.));r=mn(r,vec2(bx(w-vec3(0,.0585,.0150),vec3(.062,.0050,.0020),.001)*.8,8.));
 float k=1e3;for(int i=0;i<2;i++){float j=float(i);k=min(k,cyl(w-vec3(j*.042,-.048,.018),.0125-.001*j,.0065,.002));}for(int i=0;i<4;i++){float j=float(i);k=min(k,cyl(w-vec3(.068+.004*step(j,.5),.038-.0205*j,.0145),.0068,.0040,.0015));}
 r=mn(r,vec2(k*.8,9.));r=mn(r,vec2(bx(w-vec3(.100,.004,-.032),vec3(.040,.022,.0025),.002)*.8,2.));r=mn(r,vec2(rc(w,vec3(0,0,-.050),vec3(0,-.01,-.20),.030,.026)*.8,2.));return r;}
vec2 map(vec3 p){`);
  const end = 'r=mn(r,vec2(s,1.));return r;}'; swap(end, 'r=mn(r,vec2(s,1.));return grip(r,q);}'); return car;
};
console.log('grid', nx, ny, nz);
await page.evaluate(({ N, car }) => {
  const g = document.createElement('canvas').getContext('webgl2'); g.getExtension('EXT_color_buffer_float'); window.g = g;
  window.prog = fs => { const P = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}'], [g.FRAGMENT_SHADER, fs]]) { const h = g.createShader(t); g.shaderSource(h, s); g.compileShader(h); if (!g.getShaderParameter(h, g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(h)); g.attachShader(P, h); } g.linkProgram(P); if (!g.getProgramParameter(P, g.LINK_STATUS)) throw Error('link ' + g.getProgramInfoLog(P)); return P; };
  window.head = '#version 300 es\nprecision highp float;out vec4 o;\n' + N + car;
  window.b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
}, { N: rd('noise.glsl'), car: seat ? inside(rd('car.glsl')) : rd('car.glsl') });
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
const target = (seat ? 60000 : +(process.argv[2] ?? 42000)) * 3;
let err; [ix, err] = S.simplify(ix, pos, 3, target, seat ? .0012 : .02, []); console.log('simplified', ix.length / 3, 'error', err);
/** Only the points that are used, and the triangles by their new numbers. */
const pack = () => { const I = ix.slice(), [map, nv] = S.compactMesh(I), P = new Float32Array(nv * 3); for (let i = 0; i < map.length; i++) if (map[i] !== 0xffffffff) P.set(pos.subarray(i * 3, i * 3 + 3), map[i] * 3); return [P, nv, I]; };
if (seat) { // keeps what can be seen from the driver's eyes, and from a bit above them
  const [Q, n, I] = pack(), seen = await page.evaluate(({ p, n, eyes }) => {
    const W = 256, HH = Math.ceil(n / W), d = new Float32Array(W * HH * 4); for (let i = 0; i < n; i++) d.set([p[i * 3], p[i * 3 + 1], p[i * 3 + 2]], i * 4);
    const T = g.createTexture(); g.bindTexture(g.TEXTURE_2D, T); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA32F, W, HH, 0, g.RGBA, g.FLOAT, d); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.NEAREST);
    const R = g.createTexture(); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, R); g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA8, W, HH); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, T); const fb = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, fb); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, R, 0); g.viewport(0, 0, W, HH);
    g.useProgram(prog(head + `uniform sampler2D T;uniform vec3 eye[3];void main(){vec3 p=texelFetch(T,ivec2(gl_FragCoord.xy),0).xyz,n=nrm(p);o=vec4(0);for(int k=0;k<3;k++){vec3 a=p+n*.006,v=eye[k]-a;float L=length(v),t=0.;v/=L;if(dot(n,v)<-.05)continue;bool hit=false;for(int i=0;i<90;i++){float d=map(a+v*t).x;if(d<.0012){hit=true;break;}t+=max(d*.9,.002);if(t>L-.02)break;}if(!hit)o=vec4(1);}}`));
    const P = g.getParameter(g.CURRENT_PROGRAM); g.uniform3fv(g.getUniformLocation(P, 'eye'), eyes); g.drawArrays(g.TRIANGLES, 0, 3); const o = new Uint8Array(W * HH * 4); g.readPixels(0, 0, W, HH, g.RGBA, g.UNSIGNED_BYTE, o); return Array.from({ length: n }, (_, i) => o[i * 4]);
  }, { p: Array.from(Q), n, eyes: [...EYE, EYE[0], EYE[1] + .12, .02, EYE[0] - .1, EYE[1] + .3, 0] });
  const keep = []; for (let i = 0; i < ix.length; i += 3) if (seen[I[i]] || seen[I[i + 1]] || seen[I[i + 2]]) keep.push(ix[i], ix[i + 1], ix[i + 2]); console.log('seen from the seat', keep.length / 3, 'of', ix.length / 3); ix = new Uint32Array(keep);
}
const [P, nv, I2] = pack(); ix = I2; console.log('verts', nv);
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
new Uint16Array(buf, 32 + nv * 10, ix.length).set(ix); fs.writeFileSync(new URL(`../public/lap/${seat ? 'seat' : 'car'}.bin`, import.meta.url), new Uint8Array(buf)); console.log('bytes', buf.byteLength, lo, hi);
