// Pictures of the live 3D from a throwaway build of the real page.
//   node tools/capture.mjs view <wide|tall> <places>        -> captures/<layout>-<place>.png, 3D only
//   node tools/capture.mjs page <wide|tall> <stops>         -> captures/page-<layout>-<stop>.png, with the text
//   node tools/capture.mjs stills <wide|tall> <stops>       -> captures/still-<layout>-<stop>.png, large, 3D only. 'landing' is one of them
//   node tools/capture.mjs save <wide|tall> <stops>         -> the same, and puts them in public/stills in every size
//   node tools/capture.mjs car <wide|tall>                  -> says where the car leaves the picture, if anywhere
//   node tools/capture.mjs calm <wide|tall>                 -> how fast the camera turns at most, leg by leg
//   node tools/capture.mjs time <wide|tall> <places>        -> graphics chip time of one picture
// Add --keep to use the last build again.
import { spawn, execFileSync } from 'node:child_process'; import { existsSync, mkdirSync, writeFileSync } from 'node:fs'; import sharp from 'sharp'; import { gpuPage } from './gpu.mjs';
const args = process.argv.slice(2).filter(a => a !== '--keep'), keep = process.argv.includes('--keep'), [what = 'view', layout = 'wide', list] = args, tall = layout === 'tall', out = 'node_modules/.site-lab', port = tall ? 4336 : 4335;
if (!keep || !existsSync(out)) execFileSync('npx', ['astro', 'build', '--outDir', out], { env: { ...process.env, PUBLIC_LAB: '1' }, stdio: ['ignore', 'ignore', 'inherit'] });
mkdirSync('captures', { recursive: true }); const server = spawn('node', ['tests/site/serve.mjs', out, String(port)], { stdio: 'inherit' }); await new Promise(r => setTimeout(r, 400));
const STOPS = ['start', 'serving-labs', 'stylelens', 'cifar-diffusion', 'pit-lane', 'finish'], big = what === 'stills' || what === 'save';
const { browser, page, renderer } = await gpuPage({ viewport: tall ? { width: 390, height: 844 } : big ? { width: 1600, height: 900 } : { width: 1440, height: 810 }, dpr: tall ? (big ? 2.3 : 2) : big ? 1.5 : 1.333, phone: tall });
/** One picture in one size. A crowded picture gets a lower quality, six steps at a time, until it is not heavy. */
async function pack(from, to, w, kind, q0, most) {
  const small = await sharp(from).resize(w).png({ compressionLevel: 1 }).toBuffer(), made = {}, at = async n => (made[n] ??= await (w > 1600 && kind === 'webp' ? sharp(small).blur(.7) : sharp(small))[kind]({ quality: q0 - 6 * n }).toBuffer());
  let low = 0, last = Math.ceil((q0 - 8) / 6); if ((await at(0)).length > most) for (low = 1; low < last;) { const n = (low + last) >> 1; if ((await at(n)).length > most) low = n + 1; else last = n; } // the least that is enough
  writeFileSync(to, await at(low));
}
try {
  const t0 = Date.now(); await page.goto(`http://127.0.0.1:${port}/`); await page.waitForFunction('document.documentElement.dataset.lap === "live"', null, { timeout: 30000 }); console.log(renderer, '| live after', Date.now() - t0, 'ms');
  await page.waitForFunction('[0, 1, 2, 3, 4, 5].every(i => lab.stage.ready(i))', null, { timeout: 15000 });
  if (what === 'page') for (const id of (list ?? STOPS.join()).split(',')) { await page.evaluate(i => lab.jump(i), STOPS.indexOf(id)); await page.waitForTimeout(900); await page.screenshot({ path: `captures/page-${layout}-${id}.png` }); }
  else if (what === 'pit') { await page.evaluate(() => lab.jump(4)); await page.waitForTimeout(500); await page.locator('[data-read="pit-lane"]').click(); await page.waitForTimeout(1200); await page.screenshot({ path: `captures/pit-${layout}.png` }); }
  else if (what === 'car') console.log(layout, await page.evaluate(() => { lab.stop(); const out = []; let far = 0, n = 0; for (let p = 0; p <= 5.0001; p += .02, n++) { lab.stage.draw(p, 1); const [x, y, d] = lab.stage.carInView; if (p < 4.4) far = Math.max(far, d); if (d < 1 || Math.abs(x) > .8 || Math.abs(y) > .85) out.push(`${p.toFixed(2)}: ${x.toFixed(2)} ${y.toFixed(2)} at ${d.toFixed(0)} m`); } return `${n} places, farthest ${far.toFixed(0)} m, out of the picture: ${out.join(' | ') || 'never'}`; }));
  else if (what === 'calm') console.log(layout, await page.evaluate(() => { lab.stop(); const out = [], view = p => { lab.stage.draw(p, 1); return [...lab.stage.shared.uView.value.elements]; }; for (let i = 0; i < 5; i++) { let worst = 0, where = 0, a = view(i); const h = .1 / lab.seconds[i]; for (let t = h; t <= 1; t += h) { const b = view(i + t), dot = (a[2] * b[2] + a[6] * b[6] + a[10] * b[10]), r = Math.acos(Math.min(1, dot)) * 57.3 / .1; if (r > worst) { worst = r; where = t; } a = b; } out.push(`leg ${i}: ${worst.toFixed(0)} deg/s at ${where.toFixed(2)}`); } return 'fastest camera turn at full speed | ' + out.join(' | '); }));
  else {
    await page.evaluate(() => lab.stop()); if (big) await page.evaluate(d => lab.stage.quality({ dpr: d, glow: true, dots: 1 }, d), tall ? 2.3 : 1.5);
    const places = big ? (list?.split(',') ?? ['landing', ...STOPS]).map(s => [STOPS.indexOf(s), `still-${layout}-${s}`]) : (list ?? '0,1,2,3,4,5').split(',').map(p => [+p, `${layout}-${p}`]);
    const jobs = [];
    for (const [p, name] of places) {
      if (what === 'time') { console.log(p, (await page.evaluate(p => { const a = []; for (let i = 0; i < 12; i++) a.push(lab.stage.cost(() => lab.stage.draw(p, i / 60, 1))); return a.sort((x, y) => x - y)[5]; }, p)).toFixed(1), 'ms'); continue; }
      const b = await page.evaluate(p => { for (let i = 0; i < 3; i++) p < 0 ? lab.stage.land(0, 0) : lab.stage.draw(p, 1); return document.querySelector('#lap').toDataURL('image/png').split(',')[1]; }, p); writeFileSync(`captures/${name}.png`, Buffer.from(b, 'base64'));
      if (what === 'save') for (const w of tall ? [585, 880] : [800, 1600, 2400]) for (const [kind, q0, most] of [['avif', w > 1600 ? 42 : 50, 180e3], ['webp', w > 1600 ? 55 : 74, 240e3]]) jobs.push(() => pack(`captures/${name}.png`, `public/stills/${name.slice('still-wide-'.length)}-${layout}-${w}.${kind}`, w, kind, q0, most));
    }
    await Promise.all(Array.from({ length: 5 }, async () => { for (let job; (job = jobs.shift());) await job(); }));
  }
} finally { await browser.close(); server.kill(); }
