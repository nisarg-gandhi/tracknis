// node tools/shoot.mjs <wide|tall> <place,place,...> [dpr]  -> captures/<layout>-<place>.png   (needs: npx vite tools/lab --port 4350)
import fs from 'node:fs'; import { gpuPage } from './gpu.mjs';
const [, , layout = 'wide', list = '0,1', dpr] = process.argv; fs.mkdirSync('captures', { recursive: true });
const { browser, page, renderer } = await gpuPage({ viewport: layout === 'tall' ? { width: 390, height: 844 } : { width: 1440, height: 810 }, dpr: +(dpr ?? (layout === 'tall' ? 2 : 1.333)) }); console.log(renderer);
await page.goto(process.env.LAB ?? 'http://localhost:4350/'); await page.waitForFunction('window.ready', null, { timeout: 40000 });
for (const p of list.split(',')) { await page.evaluate(p => { st.draw(+p, 1); st.draw(+p, 1); }, p); const b = await page.evaluate(async p => { st.draw(+p, 1); return document.querySelector('canvas').toDataURL('image/png').split(',')[1]; }, p); fs.writeFileSync(`captures/${layout}-${p}.png`, Buffer.from(b, 'base64')); }
await browser.close();
