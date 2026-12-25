// Frame cost on the real graphics chip: node tools/bench.mjs <wide|tall> <places> [dpr]. 
import { gpuPage } from './gpu.mjs';
const [, , layout = 'wide', list = '0,.3,.5,.7,1', dpr = '1.333'] = process.argv;
const { browser, page, renderer } = await gpuPage({ viewport: layout === 'tall' ? { width: 390, height: 844 } : { width: 1440, height: 810 }, dpr: +dpr }); console.log(renderer, layout, 'dpr', dpr);
await page.goto(process.env.LAB ?? 'http://localhost:4350/'); await page.waitForFunction('window.ready', null, { timeout: 40000 });
// Normal animation frames; the graphics chip's own timer says how long each picture took it.
for (const p of list.split(',')) console.log(p, await page.evaluate(p => new Promise(done => {
  const g = st.renderer.getContext(), ext = g.getExtension('EXT_disjoint_timer_query_webgl2'), qs = [], gpu = [], cpu = [], gap = []; let i = 0, last = 0;
  const q = (a, r) => { const s = a.slice(20).sort((x, y) => x - y); return r === 'm' ? (s.reduce((x, y) => x + y, 0) / s.length).toFixed(1) : s[Math.floor(s.length * r)]?.toFixed(1); };
  const step = now => { if (last) gap.push(now - last); last = now; const t = performance.now(); let k; if (ext) { k = g.createQuery(); g.beginQuery(ext.TIME_ELAPSED_EXT, k); } st.draw(p + (p < 1 ? (i % 60) * 2e-4 : 0), i / 60); if (ext) { g.endQuery(ext.TIME_ELAPSED_EXT); qs.push(k); } cpu.push(performance.now() - t);
    while (qs.length && g.getQueryParameter(qs[0], g.QUERY_RESULT_AVAILABLE)) gpu.push(g.getQueryParameter(qs.shift(), g.QUERY_RESULT) / 1e6);
    if (++i < 200) requestAnimationFrame(step); else done(`frame gap mean ${q(gap, 'm')} p95 ${q(gap, .95)} | chip mean ${ext ? q(gpu, 'm') : 'no timer'} p95 ${q(gpu, .95)} | page code ${q(cpu, 'm')} ms`); }; requestAnimationFrame(step);
}), +p));
await browser.close();
