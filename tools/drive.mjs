// Drives the built site in a visible browser and times every frame: node tools/drive.mjs <wide|tall> [address]
import fs from 'node:fs'; import { gpuPage } from './gpu.mjs';
const [, , layout = 'wide', url = 'http://127.0.0.1:4322/'] = process.argv, tall = layout === 'tall'; fs.mkdirSync('captures', { recursive: true });
const { browser, page, renderer } = await gpuPage({ viewport: tall ? { width: 390, height: 844 } : { width: 1440, height: 810 }, dpr: tall ? 2 : 1.333, phone: tall, headless: !process.env.SHOW, args: ['--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', ...(process.env.FREE ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : [])] });
page.on('pageerror', e => console.log('PAGE ERROR', e.message)); page.on('console', m => m.type() === 'error' && console.log('ERROR', m.text()));
console.log(renderer); console.log('empty page, median gap', await page.evaluate(async () => { const g = []; let l = await new Promise(requestAnimationFrame); for (let i = 0; i < 90; i++) { const n = await new Promise(requestAnimationFrame); g.push(n - l); l = n; } return g.sort((a, b) => a - b)[45].toFixed(1); }));
const t0 = Date.now(); await page.goto(url); await page.waitForFunction('document.documentElement.dataset.lap==="live"', null, { timeout: 30000 }); console.log('live after', Date.now() - t0, 'ms');
await page.evaluate(() => { window.gaps = []; let l = 0; window.hitch = []; const f = n => { if (l) gaps.push(n - l); if (l && n - l > 90) hitch.push(`${Math.round(l)}+${Math.round(n - l)} w${document.querySelector('#lap').width} y${scrollY}`); l = n; requestAnimationFrame(f); }; requestAnimationFrame(f); window.long = []; new PerformanceObserver(l => l.getEntries().forEach(e => long.push(document.documentElement.dataset.now + ' ' + Math.round(e.startTime) + '+' + Math.round(e.duration)))).observe({ entryTypes: ['longtask'] }); });
const take = () => page.evaluate(() => { const g = gaps.splice(0).sort((a, b) => a - b), q = x => +g[Math.floor((g.length - 1) * x)].toFixed(1); const c = document.querySelector('#lap'); return `median ${q(.5)}  p95 ${q(.95)}  worst ${q(1)}  over 33ms: ${g.filter(x => x > 34).length}/${g.length}  canvas ${c.width}x${c.height}`; });
const shot = async n => process.env.NOSHOT || page.screenshot({ path: `captures/page-${layout}-${n}.png` });
const names = await page.$$eval('[data-stop]', s => s.map(x => x.dataset.stop)), tops = await page.$$eval('[data-stop]', s => s.map(x => x.offsetTop));
await page.waitForTimeout(2500); console.log('rest', names[0], await take()); await shot(0);
for (let i = 1; i < tops.length; i++) {
  const from = tops[i - 1], n = 60; for (let k = 1; k <= n; k++) { await page.evaluate(y => scrollTo(0, y), from + (tops[i] - from) * k / n); await page.waitForTimeout(50); }
  await page.waitForTimeout(1500); console.log('drive to', names[i], await take()); await page.waitForTimeout(1200); await shot(i); await take(); await page.waitForTimeout(900); console.log('  rest', await take());
}
console.log('hitches', (await page.evaluate(() => hitch)).join(', ')); console.log('long tasks', (await page.evaluate(() => long)).join(', '));
console.log('state', await page.evaluate(() => [document.documentElement.dataset.lap, document.documentElement.dataset.now].join(' '))); await browser.close();
