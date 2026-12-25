// Copies the approved car and moon formulas out of the mockups into tools/glsl/, so the site does not depend on that folder.
import fs from 'node:fs';
const M = new URL('../../mockups/', import.meta.url);
const html = fs.readFileSync(new URL('render2.html', M), 'utf8'), f2 = fs.readFileSync(new URL('frames2.js', M), 'utf8');
const grab = (s, name) => { const a = s.indexOf(`const ${name}=\``); const b = s.indexOf('`;', a); return s.slice(a + name.length + 8, b); };
const N = grab(html, 'N'), CAR = grab(html, 'CAR'), RIMF = grab(f2, 'RIMF').replace('${RIMK}', '2'), MAP3 = grab(f2, 'MAP3'), MOON = grab(f2, 'MOON');
const HUB = t => t.replaceAll('p.x>0.?1.72:-1.72,.36', 'p.x>0.?1.80:-1.80,.335').replaceAll('float R=length(w),', 'float R=length(w)*1.29,');
const car = HUB(CAR.slice(0, CAR.indexOf('vec2 map(vec3 p){')) + RIMF + MAP3 + CAR.slice(CAR.indexOf('vec3 nrm(vec3 p)'), CAR.indexOf('// a dark studio')));
fs.mkdirSync(new URL('glsl/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('glsl/noise.glsl', import.meta.url), N);
fs.writeFileSync(new URL('glsl/car.glsl', import.meta.url), car);
fs.writeFileSync(new URL('glsl/moon.glsl', import.meta.url), MOON);
