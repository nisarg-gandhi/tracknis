// Frame cost on the real graphics chip: node tools/bench.mjs <wide|tall> <places> [dpr]. Finishes each frame before timing the next, so numbers include the chip's work.
import { gpuPage } from './gpu.mjs';
const [, , layout = 'wide', list = '0,.3,.5,.7,1', dpr = '1.333'] = process.argv;
const { browser, page, renderer } = await gpuPage({ viewport: layout === 'tall' ? { width: 390, height: 844 } : { width: 1440, height: 810 }, dpr: +dpr }); console.log(renderer, layout, 'dpr', dpr);
await page.goto(process.env.LAB ?? 'http://localhost:4350/'); await page.waitForFunction('window.ready', null, { timeout: 40000 });
for (const p of list.split(',')) console.log(p, await page.evaluate(async p => {
  const g = st.renderer.getContext(), px = new Uint8Array(4), T = []; for (let i = 0; i < 90; i++) { const t = performance.now(); st.draw(p + (p < 1 ? i * 1e-4 : 0), i / 60); const c = performance.now(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); T.push([performance.now() - t, c - t]); if (i % 10 === 9) await new Promise(requestAnimationFrame); }
  const s = T.slice(20).map(t => t[0]).sort((a, b) => a - b), m = s.reduce((a, b) => a + b) / s.length; return `mean ${m.toFixed(1)} ms  p95 ${s[Math.floor(s.length * .95)].toFixed(1)}  cpu ${(T.slice(20).reduce((a, b) => a + b[1], 0) / 70).toFixed(1)}`;
}, +p));
await browser.close();
