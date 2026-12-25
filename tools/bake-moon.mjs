// Bakes the approved moon shading to small pictures: public/lap/moon-<name>.webp
import fs from 'node:fs'; import sharp from 'sharp'; import { gpuPage } from './gpu.mjs';
const rd = n => fs.readFileSync(new URL('glsl/' + n, import.meta.url), 'utf8');
const { browser, page } = await gpuPage(); const S = 768;
for (const [name, L] of [['start', [-.72, .36, .5]], ['crossing', [-.42, .40, .72]], ['finish', [-.70, .40, .50]]]) {
  const px = await page.evaluate(({ src, S }) => { const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('webgl2', { preserveDrawingBuffer: true }); const P = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}'], [g.FRAGMENT_SHADER, src]]) { const h = g.createShader(t); g.shaderSource(h, s); g.compileShader(h); if (!g.getShaderParameter(h, g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(h)); g.attachShader(P, h); } g.linkProgram(P); g.useProgram(P); g.viewport(0, 0, S, S); g.drawArrays(g.TRIANGLES, 0, 3); const b = new Uint8Array(S * S * 4); g.readPixels(0, 0, S, S, g.RGBA, g.UNSIGNED_BYTE, b); const r = []; for (let y = S - 1; y >= 0; y--) for (let x = 0; x < S; x++) r.push(b[(y * S + x) * 4]); return r; },
    { S, src: `#version 300 es\nprecision highp float;out vec4 o;\n${rd('noise.glsl')}${rd('moon.glsl')}void main(){vec2 v=gl_FragCoord.xy/${S}.*2.-1.;o=vec4(vec3(sqrt(clamp(moon(v,vec2(0),1.,vec3(${L.map(v => v.toFixed(3))})),0.,1.))),1);}` });
  const f = new URL(`../public/lap/moon-${name}.webp`, import.meta.url).pathname; await sharp(Buffer.from(px), { raw: { width: S, height: S, channels: 1 } }).webp({ quality: 72 }).toFile(f); console.log(name, fs.statSync(f).size);
}
await browser.close();
