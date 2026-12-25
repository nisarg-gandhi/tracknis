import { expect, test, type Page } from '@playwright/test';
import { keep } from '../../src/race/keep';
import { TimedLap } from '../../src/race/lap';
import { handle } from '../../src/race/server';
import { pilot } from '../race/pilot';
import { quiet } from '../site/youtube';
const live = (p: Page) => expect(p.locator('html')).toHaveAttribute('data-lap', 'live', { timeout: 25_000 });
const at = (p: Page, id: string, timeout = 9000) => expect(p.locator('html')).toHaveAttribute('data-now', id, { timeout });
const top = (p: Page, id: string) => p.evaluate(id => (document.querySelector(`[data-stop="${id}"]`) as HTMLElement).offsetTop, id);
/** Share of the canvas that is lit, read from a screenshot of it. */
const lit = (p: Page) => p.evaluate(async () => { const c = document.querySelector<HTMLCanvasElement>('#lap')!; return new Promise<number>(ok => requestAnimationFrame(() => { const k = new OffscreenCanvas(160, 90).getContext('2d')!; k.drawImage(c, 0, 0, 160, 90); const d = k.getImageData(0, 0, 160, 90).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i]! > 12) n++; ok(n / 14400); })); });
const lapFiles = (p: Page) => { const seen: string[] = []; p.on('request', r => { if (/car\.bin|\/lap\.|moon\.webp$/.test(r.url()) && !r.url().includes('stills')) seen.push(r.url()); }); return seen; };
let errors: string[]; test.beforeEach(({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); });

test('drives to serving-labs and shows a picture at every stop', async ({ page }) => {
  await page.goto('/'); await live(page); await at(page, 'start');
  for (const id of ['serving-labs', 'stylelens', 'cifar-diffusion', 'pit-lane', 'finish']) { await page.evaluate(y => scrollTo(0, y), await top(page, id)); await at(page, id); await page.waitForTimeout(700); expect(await lit(page), id).toBeGreaterThan(.03); }
  expect(errors).toEqual([]);
});
test('the car is in the picture all the way round', async ({ page }) => {
  await page.goto('/'); await live(page); await page.addStyleTag({ content: '.bar, .mini, .pin { visibility: hidden !important; }' });
  /** Red dots of the tail light: the only colour in the scene. */
  const red = async () => { const s = (await page.screenshot({ clip: { x: 0, y: 0, width: 1280, height: 720 } })).toString('base64'); return page.evaluate(async s => { const i = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob()), k = new OffscreenCanvas(i.width, i.height).getContext('2d')!; k.drawImage(i, 0, 0); const d = k.getImageData(0, 0, i.width, i.height).data; let n = 0; for (let j = 0; j < d.length; j += 4) if (d[j]! > 150 && d[j + 1]! < 110) n++; return n; }, s); };
  for (const [from, to] of [['start', 'serving-labs'], ['cifar-diffusion', 'pit-lane']] as const) { const a = await top(page, from), b = await top(page, to); await page.evaluate(y => scrollTo(0, y), a); await at(page, from); for (const f of [.25, .45, .65, .85]) { await page.evaluate(y => scrollTo(0, y), a + (b - a) * f); await page.waitForTimeout(1600); expect(await red(), `${from} ${f}`).toBeGreaterThan(8); } }
});
test('the pit lane says which garages are open', async ({ page }) => { await page.goto('/#pit-lane'); await live(page); await at(page, 'pit-lane'); await page.getByRole('link', { name: /Look inside/ }).click(); const pit = page.getByRole('dialog', { name: 'Pit lane' }); await expect(pit.getByRole('link', { name: 'micrograd-cpp' })).toBeVisible(); await expect(pit.getByText('This garage isn’t open yet.')).toHaveCount(1); await expect(pit.getByRole('button', { name: /^Play / })).toHaveCount(14); await expect(page).toHaveURL(/\/pit-lane\/$/); });
test('a far jump fades there quickly', async ({ page }) => { await page.goto('/'); await live(page); await page.getByRole('link', { name: 'Contact' }).click(); await at(page, 'finish', 2500); await page.waitForTimeout(1200); expect(await lit(page)).toBeGreaterThan(.03); });
test('a hard flick up and down ends where the page is', async ({ page }) => { await page.goto('/'); await live(page); const h = await page.evaluate(() => document.body.scrollHeight); for (const f of [.9, .1, .7, .2, 1, .5, 0]) { await page.evaluate(y => scrollTo(0, y), h * f); await page.waitForTimeout(120); } await at(page, 'start'); await live(page); expect(errors).toEqual([]); });
test('reduced motion loads no 3D at all', async ({ page }) => { const seen = lapFiles(page); await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto('/'); await page.waitForTimeout(1500); expect(seen).toEqual([]); await expect(page.locator('html')).not.toHaveAttribute('data-motion', 'on'); await expect(page.getByRole('heading', { name: 'serving-labs' })).toBeVisible(); });
test('no WebGL2 gives the still site', async ({ page }) => { const seen = lapFiles(page); await page.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, k: string, ...a: unknown[]) { return k === 'webgl2' ? null : (g as any).call(this, k, ...a); } as never; }); await page.goto('/'); await page.waitForTimeout(1200); expect(seen).toEqual([]); await expect(page.getByRole('heading', { name: 'stylelens' })).toBeVisible(); expect(errors).toEqual([]); });
test('no JavaScript gives the still site', async ({ browser }) => { const c = await browser.newContext({ javaScriptEnabled: false }), p = await c.newPage(); await p.goto('/'); await expect(p.getByRole('heading', { name: 'cifar-diffusion' })).toBeVisible(); await p.getByRole('link', { name: /Read about it ?: serving-labs/ }).click(); await expect(p).toHaveURL(/work\/serving-labs/); await c.close(); });
test('losing the graphics chip falls back, and motion can come back', async ({ page }) => {
  await page.goto('/'); await live(page); await page.evaluate(() => { document.querySelector<HTMLCanvasElement>('#lap')!.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext(); });
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'off'); await expect(page.getByRole('status')).toContainText('still version'); await expect(page.getByRole('heading', { name: 'serving-labs' })).toBeVisible();
  await page.getByRole('button', { name: 'Turn motion on' }).first().click(); await live(page); await page.waitForTimeout(500); expect(await lit(page)).toBeGreaterThan(.03); });
test('a missing car file falls back', async ({ page }) => { await page.route('**/car.bin', r => r.abort()); await page.goto('/'); await expect(page.getByRole('status')).toContainText('still version', { timeout: 15000 }); await expect(page.getByRole('heading', { name: 'serving-labs' })).toBeVisible(); });
test('turning a phone keeps the place and stays live', async ({ browser }) => {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), p = await c.newPage(); const bad: string[] = []; p.on('pageerror', e => bad.push(e.message));
  await p.goto('/'); await live(p); await p.evaluate(y => scrollTo(0, y), await top(p, 'stylelens')); await at(p, 'stylelens'); await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(3000); await at(p, 'stylelens'); expect(await lit(p)).toBeGreaterThan(.03);
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(3000); await at(p, 'stylelens'); await live(p); expect(await lit(p)).toBeGreaterThan(.03); expect(bad).toEqual([]); await c.close(); });
test('project address, then Back, and a refresh keep the stop', async ({ page }) => {
  await page.goto('/work/stylelens/'); await page.getByRole('link', { name: /Back to the track/ }).first().click(); await live(page); await at(page, 'stylelens'); await page.reload(); await live(page); await at(page, 'stylelens'); });
test('the write-up pauses the drive and gives focus back', async ({ page }) => {
  await page.goto('/#serving-labs'); await live(page); await at(page, 'serving-labs'); const open = page.locator('main [data-read="serving-labs"]'); await open.click(); await expect(page.getByRole('dialog')).toBeVisible();
  const frames = () => page.evaluate(async () => { const c = document.querySelector<HTMLCanvasElement>('#lap')!.getContext('webgl2')!; let n = 0; const d = c.drawArrays; c.drawArrays = function (...a) { n++; return d.apply(c, a); }; await new Promise(r => setTimeout(r, 500)); c.drawArrays = d; return n; });
  expect(await frames()).toBe(0); await page.keyboard.press('Escape'); await expect(open).toBeFocused(); expect(await frames()).toBeGreaterThan(5); });
test('turning motion off and on again works', async ({ page }) => { await page.goto('/'); await live(page); for (let i = 0; i < 2; i++) { await page.getByRole('button', { name: 'Open the track menu' }).click(); await page.getByRole('button', { name: 'Turn motion off' }).click(); await page.getByRole('button', { name: 'Turn motion on' }).first().click(); await live(page); } expect(errors).toEqual([]); });
test('stays inside the size budget', async ({ page }) => {
  const by: Record<string, number> = {}; const c = await page.context().newCDPSession(page); await c.send('Network.enable'); const urls = new Map<string, string>(); c.on('Network.responseReceived', e => urls.set(e.requestId, e.response.url)); c.on('Network.loadingFinished', e => { by[urls.get(e.requestId) ?? '?'] = e.encodedDataLength; });
  await page.goto('/'); await live(page); await page.waitForTimeout(1500); const sum = (f: (u: string) => boolean) => Object.entries(by).filter(([u]) => f(u)).reduce((s, [, n]) => s + n, 0) / 1024;
  const js = sum(u => u.endsWith('.js')), all = sum(() => true); console.log('KB: scripts', js.toFixed(0), 'everything', all.toFixed(0), 'as served (uncompressed if the test server does not compress)'); expect(all).toBeLessThan(3072); });
test('opening the site at stylelens shows the clothes, even when they are slow to arrive', async ({ page }) => { await page.route('**/clothes.worker*', async r => { await new Promise(ok => setTimeout(ok, 2500)); await r.continue(); }); await page.goto('/#stylelens'); await live(page); await at(page, 'stylelens'); await page.waitForTimeout(600); expect(await lit(page)).toBeGreaterThan(.08); expect(errors).toEqual([]); });

const kmh = (p: Page) => p.locator('.speed b').textContent().then(Number), driven = (p: Page) => p.evaluate(() => Number(getComputedStyle(document.documentElement).getPropertyValue('--driven')));
test('W pulls away from the line, S stops, and leaving goes back to scrolling', async ({ page }) => {
  await page.goto('/'); await page.mouse.move(600, 400); for (let i = 0; i < 6; i++) await page.mouse.wheel(0, 500); await live(page); expect(await page.evaluate(() => scrollY)).toBe(0); expect(await driven(page)).toBe(0);
  await page.keyboard.down('w'); await page.waitForTimeout(1800); expect(await kmh(page)).toBeGreaterThan(90); expect(await driven(page)).toBeGreaterThan(.01); expect(await lit(page)).toBeGreaterThan(.02); await page.keyboard.up('w');
  await page.keyboard.down('s'); await expect.poll(() => kmh(page), { intervals: [50] }).toBeLessThan(12); await page.keyboard.up('s'); await page.keyboard.press('Escape'); await expect(page.locator('.hud')).toBeHidden(); await at(page, 'start'); await page.waitForTimeout(700); expect(await lit(page)).toBeGreaterThan(.03); expect(errors).toEqual([]); });
test('the wheel can be taken at a project, in the pit lane and at the end', async ({ page }) => {
  for (const [id, near] of [['serving-labs', 'Read about serving-labs'], ['pit-lane', 'Open the About me garage'], ['finish', '']] as const) { await page.goto('about:blank'); await page.goto(`/#${id}`); await live(page); await at(page, id); await page.keyboard.press('w'); await page.waitForTimeout(1500); await expect(page.locator('.hud')).toBeVisible(); if (near) await expect(page.locator('.nearby').getByRole('link', { name: near })).toBeVisible(); expect(await lit(page), id).toBeGreaterThan(.02); }
  expect(errors).toEqual([]); });
test('the back tyres are seen to roll forwards', async ({ page }) => {
  await page.goto('/'); await live(page);
  // brightness down the left back tyre in 14 pictures in a row, seen from behind the car
  const rows = await page.evaluate(() => { const lab = (window as any).lab; lab.stop(); const w = new lab.Wheel(-9, false), c = document.querySelector<HTMLCanvasElement>('#lap')!, x = new OffscreenCanvas(40, 200).getContext('2d', { willReadFrequently: true })!; lab.stage.takeOver(); w.press = { steer: 0, gas: true, brake: false }; const out: number[][] = [];
    for (let i = 0; i < 38; i++) { w.advance(1 / 30); lab.stage.drive(w.view(), (i + 1) / 30, 1 / 30, 1); if (i < 24) continue; x.drawImage(c, c.width * .431, c.height * .715, c.width * .024, c.height * .115, 0, 0, 40, 200); const d = x.getImageData(0, 0, 40, 200).data; out.push(Array.from({ length: 200 }, (_, y) => { let s = 0; for (let k = 0; k < 40; k++) s += d[(y * 40 + k) * 4]!; return s / 40; })); } return out; });
  // the steady light on the tyre is the same in all of them; what is left are the bands, and they have to climb by less than half the space between them
  const mean = rows[0]!.map((_, y) => rows.reduce((s, r) => s + r[y]!, 0) / rows.length), bands = rows.map(r => r.map((_, y) => { let s = 0; for (let j = y - 4; j <= y + 4; j++) s += (r[j] ?? 0) - (mean[j] ?? 0); return s; }));
  const climbs = bands.slice(1).map((b, i) => { const a = bands[i]!; let best = 0, top = -Infinity; for (let up = -36; up <= 36; up++) { let s = 0, aa = 0, bb = 0; for (let y = 36; y < 164; y++) { s += a[y + up]! * b[y]!; aa += a[y + up]! ** 2; bb += b[y]! ** 2; } const g = s / Math.sqrt(aa * bb); if (g > top) { top = g; best = up; } } return best; });
  console.log('climb of the tyre bands', climbs.join(' ')); expect(climbs.filter(c => c > 5).length).toBeGreaterThanOrEqual(12); });
test('hitting a wall never throws the car about in the picture', async ({ page }) => {
  await page.goto('/'); await live(page);
  const most = await page.evaluate(() => { const { Wheel, stage, stop } = (window as any).lab; stop(); return [[150, 35], [250, -25], [120, 80]].map(([kmh, angle]) => {
    const w = new Wheel(30, false), c = w.car, v = kmh! / 3.6; c.a += angle! * Math.PI / 180; c.vx = v * Math.cos(c.a); c.vz = v * Math.sin(c.a); c.v = v; w.was = { ...c }; w.press = { steer: 0, gas: true, brake: false }; stage.takeOver(); let far = 0, was: number | null = null;
    for (let i = 0; i < 90; i++) { w.advance(1 / 60); stage.drive(w.view(), i / 60, 1 / 60, 1); const x = stage.carInView[0] as number; if (was !== null) far = Math.max(far, Math.abs(x - was)); was = x; } return far; }); });
  // across, from one picture to the next, as a share of half the window
  for (const far of most) expect(far).toBeLessThan(.03); });
test('stopping beside a project turns the view to its picture, and W turns it back', async ({ page }) => {
  await page.goto('/#stylelens'); await live(page); await at(page, 'stylelens'); await page.keyboard.press('w'); await expect(page.locator('.hud')).toBeVisible();
  const view = () => page.evaluate(() => (window as any).lab.stage.chaser.look as number); await expect.poll(view, { timeout: 6000 }).toBe(1); await page.waitForTimeout(200); expect(await lit(page)).toBeGreaterThan(.05);
  await page.keyboard.down('w'); await expect.poll(view, { timeout: 4000 }).toBe(0); await page.keyboard.up('w'); expect(errors).toEqual([]); });
test('a whole timed lap is driven, checked and put on the board', async ({ page }) => {
  // the stand-in driver laps here, and the page is given the same keys, quicker than real time
  const lap = new TimedLap(), press = pilot({ late: 14, brave: .85 }), store = keep(); while (!lap.over) lap.go(press(lap.car));
  await page.route('**/api/laps/', async r => { const q = r.request(), a = await handle(new Request('http://x/', { method: q.method(), body: q.postData() ?? undefined }), store, 'x'); await r.fulfill({ status: a.status, json: await a.json() }); });
  await page.goto('/'); await live(page); await page.keyboard.press('w'); await page.keyboard.press('t'); await expect(page.locator('html')).toHaveAttribute('data-drive', 'lights'); await expect(page.locator('.lamps .on')).toHaveCount(5, { timeout: 8000 });
  await page.evaluate(tape => { const w = (window as never as { lab: { wheel(): { phase: string; press: object; lap: TimedLap | null; advance(dt: number): void } } }).lab.wheel(), all: object[] = []; for (let i = 0; i < tape.length; i += 2) for (let k = 0; k < tape[i + 1]!; k++) all.push({ steer: (tape[i]! & 31) - 8, gas: !!(tape[i]! & 32), brake: !!(tape[i]! & 64) });
    while (w.phase === 'lights') w.advance(1 / 240); const go = w.lap!.go.bind(w.lap); w.lap!.go = () => go(all[w.lap!.steps] as never); while (w.phase === 'timed') w.advance(1 / 60); }, lap.tape);
  const s = lap.ms! / 1000, time = `0:${s.toFixed(3).padStart(6, '0')}`; await expect(page.getByRole('heading', { name: time })).toBeVisible(); await expect(page.getByLabel('Three letters for the board')).toBeFocused(); await page.keyboard.type('nsg'); await page.keyboard.press('Enter');
  await expect(page.locator('.result .said')).toHaveText('You are 1st on the board.'); await expect(page.locator('.result .rows')).toContainText(time); expect(await store.top(5)).toEqual([{ code: 'NSG', ms: lap.ms }]); await page.waitForTimeout(1500); expect(await kmh(page)).toBeLessThan(200); expect(errors).toEqual([]); });
test('the engine is heard while driving, and is silent before, behind a window and after', async ({ page }) => {
  // a second ear on everything that goes to the speakers
  await page.addInitScript(() => { const w = window as any, join = AudioNode.prototype.connect; AudioNode.prototype.connect = function (this: AudioNode, to: any, ...rest: any[]) { if (to instanceof AudioDestinationNode) { w.sound = this.context; w.ear = this.context.createAnalyser(); w.ear.fftSize = 8192; join.call(this, w.ear); } return (join as any).call(this, to, ...rest); } as never; });
  const loud = () => page.evaluate(() => { const e = (window as any).ear as AnalyserNode | undefined; if (!e) return -1; const d = new Float32Array(e.fftSize); e.getFloatTimeDomainData(d); return Math.sqrt(d.reduce((s, x) => s + x * x, 0) / d.length); });
  await page.goto('/'); await live(page); await page.keyboard.down('w'); await page.waitForTimeout(900); expect(await loud()).toBe(-1);
  await page.keyboard.press('m'); await expect.poll(loud, { timeout: 5000 }).toBeGreaterThan(.03); await page.waitForTimeout(500); const driving = await loud(); expect(driving).toBeLessThan(.4); await page.keyboard.up('w');
  await page.keyboard.press('l'); await expect.poll(loud, { timeout: 3000 }).toBeLessThan(.002); await page.keyboard.press('Escape'); await expect.poll(loud, { timeout: 3000 }).toBeGreaterThan(.004);
  await page.keyboard.press('Escape'); await expect(page.locator('.hud')).toBeHidden(); await expect.poll(() => page.evaluate(() => (window as any).sound.state as string), { timeout: 4000 }).toBe('suspended'); console.log('loudness while driving', driving.toFixed(3)); expect(errors).toEqual([]); });
test('beside the music garage the view moves to it, and the record turns only while music plays', async ({ page }) => {
  await quiet(page); await page.goto('/#pit-lane'); await live(page); await at(page, 'pit-lane'); await page.keyboard.press('w'); await expect(page.locator('.hud')).toBeVisible();
  await page.evaluate(() => { const l = (window as any).lab, w = l.wheel(); Object.assign(w.car, new l.Wheel(-62, true).car); w.was = { ...w.car }; });
  const stage = (what: string) => page.evaluate(k => k === 'next' ? (window as any).lab.stage.chaser.next : (window as any).lab.stage[k] as number, what); await expect.poll(() => stage('next'), { timeout: 5000 }).toBeGreaterThan(6.4);
  const still = await stage('turned'); await page.waitForTimeout(300); expect(await stage('turned')).toBe(still);
  await page.keyboard.press('e'); await page.locator('#music').getByRole('button', { name: 'Play 7,' }).click(); await page.keyboard.press('Escape'); await expect.poll(() => stage('turned')).not.toBe(still); expect(await lit(page)).toBeGreaterThan(.05);
  await page.locator('.deck').getByRole('button', { name: 'Pause music' }).click(); await expect(page.locator('html')).not.toHaveAttribute('data-playing', ''); await page.waitForTimeout(100); const end = await stage('turned'); await page.waitForTimeout(300); expect(await stage('turned')).toBe(end); expect(errors).toEqual([]); });
