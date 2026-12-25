/// <reference types="node" />
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import sharp from 'sharp';
import { SCREENS } from '../../src/world/drive';

const PAGES = ['/', '/work/serving-labs/', '/work/stylelens/', '/work/cifar-diffusion/', '/pit-lane/', '/404.html'];
const OUT = 'node_modules/.site-test';
const files = () => readdirSync(OUT, { recursive: true, encoding: 'utf8' });
const lapMode = (page: Page) => page.addInitScript(() => localStorage.getItem('motion') ?? localStorage.setItem('motion', 'on'));
const top = (page: Page, id: string) => page.locator(`[data-stop="${id}"]`).evaluate((el) => Math.round(el.getBoundingClientRect().top) + 0);
const axe = async (page: Page) => (await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`);

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('everything is there', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('nav')).toBeVisible();
    await expect(page.getByRole('button')).toHaveCount(0);
    for (const s of ['serving-labs', 'stylelens', 'cifar-diffusion']) {
      await page.goto('/');
      await page.locator(`#${s}`).getByRole('link', { name: 'Read about it' }).click();
      await expect(page).toHaveURL(`/work/${s}/`);
      await expect(page.locator('h1')).toHaveText(s);
      await page.getByRole('link', { name: 'Back to the track' }).click();
      await expect(page).toHaveURL(`/#${s}`);
    }
    await page.setViewportSize({ width: 320, height: 640 });
    await expect(page.locator('nav')).toBeVisible();
  });
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' } as never);
  test('gives the still version, and a manual choice wins', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
    await expect(page.locator('#pit-lane h2')).toBeVisible();
    await page.getByRole('button', { name: 'Turn motion on' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'on');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'on');
  });
  test('Read about it is an ordinary link', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await page.evaluate(() => ((window as never as { mark: number }).mark = 1));
    await page.locator('#stylelens').getByRole('link').click();
    await expect(page.locator('.banner')).toBeVisible();
    expect(await page.evaluate(() => (window as never as { mark?: number }).mark)).toBeUndefined();
  });
});

test('without WebGL2 it is the still version and has no motion switch', async ({ page }) => {
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; localStorage.setItem('motion', 'on'); });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
  await expect(page.locator('#start [data-motion-switch]')).toBeHidden();
});

test.describe('the lap', () => {
  test.beforeEach(async ({ page }) => { await lapMode(page); await page.goto('/'); });

  test('longer drives get more scrolling, and text is pinned until the car leaves', async ({ page }) => {
    const h = page.viewportSize()!.height, y0 = Math.round(SCREENS[0]! * h);
    expect(await top(page, 'serving-labs')).toBe(y0);
    expect(await page.locator('#finish').evaluate((el) => el.clientHeight)).toBe(h);
    const title = page.locator('#serving-labs h2');
    await page.evaluate((y) => scrollTo(0, y), y0);
    const y = (await title.boundingBox())!.y;
    await page.evaluate((y) => scrollTo(0, y), y0 + .35 * h);
    expect((await title.boundingBox())!.y).toBeCloseTo(y, 0);
    await expect(page.locator('#serving-labs .pin')).toHaveCSS('opacity', '1');
    await page.evaluate((y) => scrollTo(0, y), y0 + .7 * h);
    await expect(page.locator('#serving-labs .pin')).toHaveCSS('opacity', '0');
  });

  test('a write-up opens over the scene, and back, forward and refresh work', async ({ page }) => {
    await page.evaluate(() => { (window as never as { mark: number }).mark = 1; (window as never as { seen: boolean[] }).seen = []; addEventListener('ui:overlay', (e) => (window as never as { seen: boolean[] }).seen.push((e as CustomEvent).detail.open)); });
    await page.locator('nav').getByRole('link', { name: 'Work' }).click();
    const read = page.locator('#serving-labs').getByRole('link');
    await read.click();
    const panel = page.getByRole('dialog', { name: 'serving-labs' });
    await expect(panel).toBeVisible();
    await expect(page).toHaveURL('/work/serving-labs/');
    await expect(page).toHaveTitle('serving-labs · Nisarg Gandhi');
    await page.goBack();
    await expect(panel).toBeHidden();
    await expect(page).toHaveURL('/#serving-labs');
    await expect(read).toBeFocused();
    await page.goForward();
    await expect(panel).toBeVisible();
    await panel.getByRole('link', { name: 'stylelens' }).click();
    await expect(page).toHaveURL('/work/stylelens/');
    await page.goBack();
    await expect(panel).toBeVisible();
    await page.goForward();
    await expect(page.getByRole('dialog', { name: 'stylelens' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL('/#stylelens');
    expect(await top(page, 'stylelens')).toBe(0);
    await expect(page.locator('#stylelens').getByRole('link')).toBeFocused();
    expect(await page.evaluate(() => (window as never as { mark: number }).mark)).toBe(1);
    expect(await page.evaluate(() => (window as never as { seen: boolean[] }).seen)).toEqual([true, false, true, false]);
    await page.goForward();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.reload();
    await expect(page.locator('.banner')).toBeVisible();
    await expect(page.locator('h1')).toHaveText('serving-labs');
    await page.goBack();
    await expect(page.locator('#lap')).toBeVisible();
  });

  test('a write-up shows its picture, and the picture is only a picture', async ({ page }) => {
    for (const [id, title] of [['serving-labs', 'serving-labs'], ['stylelens', 'stylelens'], ['cifar-diffusion', 'cifar-diffusion']] as const) {
      await page.goto(`/#${id}`);
      await page.locator(`#${id}`).getByRole('link').click();
      const panel = page.getByRole('dialog', { name: title }), pic = panel.locator('.banner img');
      await expect(pic).toBeInViewport({ ratio: .9 });
      await expect.poll(() => pic.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0 && i.currentSrc)).toContain(`stills/${id}-`);
      await expect(panel.locator('figcaption')).not.toBeEmpty();
      await expect(panel.getByRole('link', { name: 'Back to the track' })).toBeInViewport();
      await pic.click(); await expect(page.getByRole('dialog')).toHaveCount(1); await expect(page).toHaveURL(`/work/${id}/`); await expect(panel.locator('.banner :is(a, button)')).toHaveCount(0);
      if (id === 'serving-labs') expect(await axe(page)).toEqual([]);
      await page.keyboard.press('Escape'); await expect(panel).toBeHidden(); await expect(page).toHaveURL(`/#${id}`);
    }
  });

  test('About me opens from the top bar, and closing it leaves the visitor where they were', async ({ page }) => {
    await expect(page.locator('#start')).not.toContainText('internship');
    await page.locator('nav').getByRole('link', { name: 'Work' }).click();
    const open = page.locator('nav').getByRole('link', { name: 'About me' }), pit = page.getByRole('dialog', { name: 'Pit lane' }), about = pit.getByRole('heading', { name: 'About me' });
    await open.click();
    await expect(about).toBeFocused(); await expect(about).toBeInViewport(); await expect(pit.getByText('looking for an AI and machine learning internship')).toBeInViewport();
    await expect(page).toHaveURL('/pit-lane/#about');
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL('/#serving-labs'); expect(await top(page, 'serving-labs')).toBe(0); await expect(open).toBeFocused();
    await page.goForward(); await expect(about).toBeInViewport(); await page.keyboard.press('Escape'); await expect(pit).toBeHidden(); expect(await top(page, 'serving-labs')).toBe(0);
    await page.goto('/pit-lane/#about'); await expect(page.getByRole('heading', { name: 'About me' })).toBeInViewport();
  });

  test('keyboard on the lap', async ({ page }) => {
    await page.keyboard.press('ArrowLeft');
    expect(await top(page, 'start')).toBe(0);
    for (const s of ['serving-labs', 'stylelens', 'cifar-diffusion', 'pit-lane', 'finish', 'finish']) {
      await page.keyboard.press('ArrowRight');
      expect(await top(page, s)).toBe(0);
    }
    await page.keyboard.press('Escape');
    expect(await top(page, 'finish')).toBe(0);
    await page.keyboard.press('ArrowLeft');
    expect(await top(page, 'pit-lane')).toBe(0);
    await expect(page.locator('#pit-lane [data-still]')).toHaveCSS('opacity', '1');
  });

  test('keyboard in the map', async ({ page }) => {
    const mini = page.locator('.mini'), map = page.getByRole('dialog', { name: 'Track menu' });
    await mini.focus();
    await page.keyboard.press('Enter');
    await expect(map.getByRole('link', { name: 'Start and finish' })).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(map.getByRole('link', { name: 'Pit lane' })).toBeFocused();
    for (let i = 0; i < 9; i++) {
      await page.keyboard.press(i % 3 ? 'Tab' : 'Shift+Tab');
      expect(await map.evaluate((m) => m.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(map).toBeHidden();
    await expect(mini).toBeFocused();
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await expect(map).toBeHidden();
    await expect(page).toHaveURL('/#stylelens');
    expect(await top(page, 'stylelens')).toBe(0);
  });

  test('keyboard in a write-up', async ({ page }) => {
    await page.keyboard.press('ArrowRight');
    await page.locator('#serving-labs').getByRole('link').click();
    const panel = page.locator('.panel');
    await expect(panel.locator('h1')).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(page).toHaveURL('/work/serving-labs/');
    for (let i = 0; i < 7; i++) {
      await page.keyboard.press(i < 4 ? 'Tab' : 'Shift+Tab');
      expect(await panel.evaluate((m) => m.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(page.locator('#serving-labs').getByRole('link')).toBeFocused();
  });

  test('motion can be turned off in place and stays off', async ({ page }) => {
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.locator('.mini').click();
    await page.getByRole('button', { name: 'Turn motion off' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
    await expect(page.locator('#stylelens h2')).toBeInViewport();
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
  });

  test('turning a phone keeps the place', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.setViewportSize({ width: 844, height: 390 });
    await expect.poll(() => top(page, 'stylelens')).toBe(0);
  });

  test('on a phone, More projects opens a small list', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await page.getByRole('dialog').getByRole('link', { name: 'Contact' }).click();
    const link = page.getByRole('link', { name: 'micrograd-cpp' });
    await expect(link).toBeHidden();
    await page.getByRole('button', { name: 'More projects' }).click();
    await expect(link).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(link).toBeHidden();
    await expect(page.getByRole('button', { name: 'More projects' })).toBeFocused();
  });
});

test('on a phone, About me is in the menu', async ({ browser }) => {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), page = await c.newPage(); await lapMode(page); await page.goto('/#stylelens');
  await page.getByRole('button', { name: 'Menu', exact: true }).tap(); await page.locator('#map').getByRole('link', { name: 'About me' }).tap();
  await expect(page.locator('#map')).toBeHidden(); await expect(page.getByRole('heading', { name: 'About me' })).toBeInViewport();
  await page.getByRole('link', { name: 'Back to the track' }).tap(); await expect(page.getByRole('dialog')).toBeHidden(); expect(await top(page, 'stylelens')).toBe(0); await c.close();
});

test.describe('pit lane', () => {
  // This build has two test photos and a made-up playlist; see tests/site/photos.mjs.
  /** Stands in for YouTube: its script, and a player that does what it is told. `refuse` are songs it will not play. */
  const quiet = (page: Page, refuse = '') => page.route(/youtube(-nocookie)?\.com/, (r) => r.request().url().endsWith('/iframe_api') ? r.fulfill({ contentType: 'text/javascript', body: `
    window.YT = { Player: function (at, o) { const f = document.createElement('iframe'); f.src = o.host + '/embed/' + o.videoId; f.title = o.videoId; at.replaceWith(f); let id = o.videoId; const say = (data) => setTimeout(() => o.events.onStateChange({ data }), 5);
      const start = () => '${refuse}'.includes(id) ? setTimeout(() => o.events.onError({ data: 150 }), 5) : say(1);
      Object.assign(this, { playVideo: start, pauseVideo: () => say(2), loadVideoById: (x) => { id = f.title = x; start(); }, destroy: () => f.remove(), getIframe: () => f, end: () => say(0) }); window.film = this; setTimeout(() => o.events.onReady({}), 30); } }; setTimeout(() => onYouTubeIframeAPIReady(), 5);` }) : r.fulfill({ contentType: 'text/html', body: '<title>player</title><button>Pause</button>' }));
  test('opens over the lap, and songs play only when asked and keep going', async ({ page }) => {
    const asked: string[] = []; page.on('request', (r) => { if (!r.url().startsWith('http://127.0.0.1') || r.url().endsWith('.mp3')) asked.push(r.url()); });
    await quiet(page); await lapMode(page); await page.goto('/#pit-lane');
    await page.locator('#pit-lane').getByRole('link', { name: 'Music' }).click();
    const pit = page.getByRole('dialog', { name: 'Pit lane' }), dock = page.getByRole('complementary', { name: 'Music' }), html = page.locator('html');
    await expect(page).toHaveURL('/pit-lane/#music'); await expect(pit.getByRole('heading', { name: 'Music' })).toBeFocused();
    expect(asked).toEqual([]); await expect(dock).toHaveCount(0);
    await pit.getByRole('button', { name: 'Play Out lap' }).click();
    await expect(pit.getByRole('button', { name: 'Pause Out lap' })).toBeVisible(); await expect(dock).toContainText('Out lap'); await expect(html).toHaveAttribute('data-playing', ''); await expect.poll(() => asked.length).toBeGreaterThan(0); expect(asked.every((u) => u.endsWith('/music/out-lap.mp3'))).toBe(true);
    expect(await axe(page)).toEqual([]);
    await page.keyboard.press('Escape'); await expect(page).toHaveURL('/#pit-lane'); await page.keyboard.press('ArrowRight'); await expect(dock).toBeVisible();
    await dock.getByRole('button', { name: 'Pause music' }).click(); await expect(html).not.toHaveAttribute('data-playing', ''); await dock.getByRole('button', { name: 'Play music' }).click(); await expect(html).toHaveAttribute('data-playing', '');
    await dock.getByRole('button', { name: 'Next song' }).click(); await expect(dock).toContainText('Night stint'); await expect(html).toHaveAttribute('data-playing', '');
    // opening the garage again shows what is playing
    await page.goto('/pit-lane/').catch(() => {}); await expect(page.getByRole('button', { name: 'Play Night stint' })).toBeVisible(); await expect(dock).toHaveCount(0);
    await page.getByRole('button', { name: 'Play Cool down' }).click(); await expect(dock).toContainText('Cool down'); await dock.getByRole('button', { name: 'Next song' }).click(); await expect(dock).toContainText('Out lap');
    await dock.getByRole('button', { name: 'Stop music' }).click(); await expect(dock).toHaveCount(0); await expect(page.getByRole('button', { name: 'Play Out lap' })).toBeFocused();
  });
  test('YouTube loads only when asked, plays while driving, and goes on to the next song', async ({ page }) => {
    const asked: string[] = []; page.on('request', (r) => { if (!r.url().startsWith('http://127.0.0.1')) asked.push(r.url()); });
    await quiet(page); await lapMode(page); await page.goto('/pit-lane/#music'); const dock = page.getByRole('complementary', { name: 'Music' }), html = page.locator('html'), film = dock.locator('iframe'), play = (name: string) => page.getByRole('button', { name: `Play ${name}` });
    await expect(play('Sunshine')).toBeVisible(); await expect(page.getByRole('link', { name: 'The playlist on Spotify' })).toHaveAttribute('href', 'https://open.spotify.com/playlist/test123'); expect(asked).toEqual([]);
    await play('Sunshine').click(); await expect(film).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/5f3sMmdG2sg'); await expect(html).toHaveAttribute('data-playing', ''); await expect(dock).toContainText('Sunshine'); expect(await axe(page)).toEqual([]);
    // YouTube asks for a picture of at least 200 by 200 that nothing covers
    for (const [width, height] of [[1280, 720], [390, 844], [320, 568], [844, 390]] as const) { await page.setViewportSize({ width, height }); const b = (await film.boundingBox())!; expect(b.width).toBeGreaterThanOrEqual(200); expect(b.height).toBeGreaterThanOrEqual(200); expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x + b.width).toBeLessThanOrEqual(width); expect(b.y + b.height).toBeLessThanOrEqual(height); expect(await page.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.tagName, [b.x + b.width / 2, b.y + b.height / 2])).toBe('IFRAME'); }
    // what is pressed inside the player counts too
    await page.evaluate(() => (window as any).film.pauseVideo()); await expect(html).not.toHaveAttribute('data-playing', ''); await expect(play('Sunshine')).toBeVisible(); await dock.getByRole('button', { name: 'Play music' }).click(); await expect(html).toHaveAttribute('data-playing', '');
    await page.evaluate(() => (window as any).film.end()); await expect(film).toHaveAttribute('title', 'Y9oQFpblqzM'); await expect(dock).toContainText('Mother Never Told You'); await dock.getByRole('button', { name: 'Next song' }).click(); await expect(dock).toContainText('Marianne'); await expect(html).toHaveAttribute('data-playing', '');
    // one of the site's own pieces takes over, and the other way round
    await play('Out lap').click(); await expect(film).toHaveCount(0); await expect(dock).toContainText('Out lap'); await play('Housewife').click(); await expect(dock).toHaveCount(1); await expect(film).toHaveAttribute('title', 'DPEodkHzH-s');
    await dock.getByRole('button', { name: 'Stop music' }).click(); await expect(dock).toHaveCount(0); await expect(html).not.toHaveAttribute('data-playing', ''); await expect(play('Housewife')).toBeFocused();
    // closed again, or changed, before it had come
    await play('Sunshine').click(); await dock.getByRole('button', { name: 'Stop music' }).click(); await page.waitForTimeout(200); await expect(dock).toHaveCount(0); await expect(html).not.toHaveAttribute('data-playing', '');
    await play('Sunshine').click(); await play('Raindance').click(); await expect(film).toHaveAttribute('title', 'SOJpE1KMUbo'); await expect(dock).toContainText('Raindance'); await expect(html).toHaveAttribute('data-playing', '');
  });
  test('a song YouTube won’t show is passed over, and without YouTube the garage says so', async ({ page }) => {
    await quiet(page, 'Y9oQFpblqzM'); await page.goto('/pit-lane/'); const dock = page.getByRole('complementary', { name: 'Music' }), said = page.locator('#music .said');
    await page.getByRole('button', { name: 'Play Mother Never Told You' }).click(); await expect(dock).toContainText('Marianne'); await expect(said).toHaveText('Mother Never Told You can’t be played here, so this is the next one.');
    await page.unroute(/youtube(-nocookie)?\.com/); await page.route(/youtube(-nocookie)?\.com/, (r) => r.abort()); await page.reload();
    await page.getByRole('button', { name: 'Play Sunshine' }).click(); await expect(said).toHaveText('YouTube can’t be reached right now.'); await expect(dock).toHaveCount(0);
    await page.getByRole('button', { name: 'Play Out lap' }).click(); await expect(dock).toContainText('Out lap'); await expect(said).toBeEmpty();
  });
  test('a song that can’t load says so, and the next one still plays', async ({ page }) => {
    await quiet(page); await page.route('**/night-stint.mp3', (r) => r.abort()); await page.goto('/pit-lane/');
    const dock = page.getByRole('complementary', { name: 'Music' });
    await page.getByRole('button', { name: 'Play Night stint' }).click(); await expect(page.locator('#music .said')).toHaveText('That song can’t be played right now.'); await expect(dock).toHaveCount(0);
    await page.getByRole('button', { name: 'Play Out lap' }).click(); await expect(dock).toContainText('Out lap'); await expect(page.locator('#music .said')).toBeEmpty();
    await dock.getByRole('button', { name: 'Stop music' }).click(); await expect(dock).toHaveCount(0);
  });
  test('photos hang on the wall with their captions, and carry no camera details', async ({ page }) => {
    await quiet(page); await page.goto('/pit-lane/');
    for (const name of ['First test photo', 'Second test photo']) { const photo = page.getByRole('figure', { name }); await photo.scrollIntoViewIfNeeded(); await expect.poll(() => photo.locator('img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(400); await photo.locator('img').click(); }
    await expect(page.getByRole('dialog')).toHaveCount(0); await expect(page.locator('.photos :is(a, button)')).toHaveCount(0);
    const published = files().filter((f) => f.startsWith('photos') && f.endsWith('.webp')); expect(published.length).toBe(2);
    for (const f of published) { const m = await sharp(`${OUT}/${f}`).metadata(); expect(m.exif).toBeUndefined(); expect(Math.max(m.width!, m.height!)).toBeLessThanOrEqual(960); }
    expect(files().filter((f) => f.endsWith('.jpg'))).toEqual([]);
  });
});

test.describe('at the wheel', () => {
  type Fake = { calls: string[]; pressed: { steer: number; gas: boolean; brake: boolean }; tell(r: object | null): void };
  const fake = (page: Page) => page.addInitScript(() => {
    const w = window as never as Record<string, unknown>, calls: string[] = [];
    let report: object | null = null;
    w.calls = calls;
    w.testLap = async () => ({ mountLap: async (o: { onWheel(r: object | null): void; from?: number }) => {
      w.from = o.from;
      w.tell = (r: object | null) => o.onWheel(r === null ? null : (report = { phase: 'free', kmh: 0, ms: 0, lights: 0, near: null, limiter: false, gear: 1, ...report, ...r }));
      const say = (name: string, r?: object | null) => (a?: unknown) => { calls.push(a === undefined ? name : `${name} ${a}`); if (r !== undefined) (w.tell as (r: object | null) => void)(r); };
      return { goTo: say('goTo'), pause() {}, resume() {}, destroy() {}, wheel: { take: (timed?: boolean) => say(timed ? 'take timed' : 'take', { phase: timed ? 'lights' : 'free' })(), press: (p: unknown) => { w.pressed = p; }, timed: say('timed', { phase: 'lights' }), free: say('free', { phase: 'free' }), reset: say('reset'), leave: say('leave', null), tape: () => [40, 5] } };
    } });
  });
  const calls = (page: Page) => page.evaluate(() => (window as never as Fake).calls), pressed = (page: Page) => page.evaluate(() => (window as never as Fake).pressed), tell = (page: Page, r: object | null) => page.evaluate((r) => (window as never as Fake).tell(r), r);
  test.beforeEach(async ({ page }) => { await lapMode(page); await fake(page); });
  const live = (page: Page) => expect(page.locator('html')).toHaveAttribute('data-lap', 'live');

  test('W A S D and the arrows drive, Escape leaves, and the page stays put', async ({ page }) => {
    await page.goto('/'); await live(page);
    await page.keyboard.down('w');
    await expect(page.locator('.hud')).toBeVisible(); await expect(page.locator('#start .begin')).toBeHidden();
    expect(await pressed(page)).toEqual({ steer: 0, gas: true, brake: false });
    await page.keyboard.down('ArrowLeft'); expect(await pressed(page)).toEqual({ steer: -8, gas: true, brake: false });
    await page.keyboard.up('w'); await page.keyboard.up('ArrowLeft'); await page.keyboard.down('Space'); expect(await pressed(page)).toEqual({ steer: 0, gas: false, brake: true }); await page.keyboard.up('Space');
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('r'); await page.mouse.wheel(0, 900); expect(await page.evaluate(() => scrollY)).toBe(0);
    await tell(page, { kmh: 214, gear: 5 }); await expect(page.locator('.speed b')).toHaveText('214'); await expect(page.locator('.gear')).toHaveText('Gear 5'); await tell(page, { kmh: 6, gear: 0 }); await expect(page.locator('.gear')).toHaveText('Reverse');
    await page.keyboard.press('Escape'); await expect(page.locator('.hud')).toBeHidden(); await expect(page.locator('#start .begin')).toBeVisible();
    expect(await calls(page)).toEqual(['take', 'reset', 'leave']);
  });
  test('engine sound is off until asked for, and the choice is remembered', async ({ page }) => {
    const seen: string[] = []; page.on('request', (r) => { if (/engine/.test(r.url())) seen.push(r.url()); });
    await page.goto('/'); await live(page); await page.keyboard.press('w'); const ear = page.getByRole('button', { name: 'Engine sound' }); await expect(ear).toHaveAttribute('aria-pressed', 'false'); await tell(page, { kmh: 120, gas: true, hit: 0, kerb: 0, slide: 0 }); expect(seen).toEqual([]); await expect(page.locator('.engines')).toHaveCount(0);
    await page.keyboard.press('m'); await expect(ear).toHaveAttribute('aria-pressed', 'true'); await tell(page, { kmh: 121 }); await expect.poll(() => seen.length).toBe(1); await tell(page, { kmh: 122 });
    await page.reload(); await live(page); await page.keyboard.press('w'); await expect(ear).toHaveAttribute('aria-pressed', 'true'); await ear.click(); await expect(ear).toHaveAttribute('aria-pressed', 'false'); expect(await page.evaluate(() => localStorage.getItem('sound'))).toBe('off'); expect(await pressed(page)).toEqual({ steer: 0, gas: false, brake: false });
  });
  test('a project beside the car can be opened, and closing it goes back to the car', async ({ page }) => {
    await page.goto('/'); await live(page); await page.getByRole('button', { name: 'Take the wheel' }).click();
    await tell(page, { near: 'stylelens', kmh: 90 }); await expect(page.getByText('or stop beside it to see the picture')).toBeVisible(); await tell(page, { kmh: 0 }); await expect(page.getByText('or stop beside it')).toBeHidden(); await expect(page.getByRole('link', { name: 'Read about stylelens E' })).toBeVisible();
    await page.keyboard.press('e'); await expect(page.getByRole('dialog', { name: 'stylelens' })).toBeVisible(); await expect(page.locator('.panel .banner img')).toBeInViewport(); await page.keyboard.press('w');
    await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toBeHidden(); await expect(page.locator('.hud')).toBeVisible(); await expect(page).toHaveURL('/'); expect(await calls(page)).toEqual(['take']);
    await tell(page, { near: 'about' }); await page.keyboard.press('e'); await expect(page.getByRole('heading', { name: 'About me' })).toBeFocused(); await page.keyboard.press('Escape'); await expect(page.locator('.hud')).toBeVisible(); await expect(page).toHaveURL('/'); expect(await calls(page)).toEqual(['take']);
    await tell(page, { near: 'music' }); await page.keyboard.press('e'); await expect(page.getByRole('heading', { name: 'Music' })).toBeFocused(); await page.getByRole('button', { name: 'Play Out lap' }).click(); await page.keyboard.press('Escape'); await expect(page.locator('.hud')).toBeVisible();
    // the player stays, and space is still the brake after using it
    await page.getByRole('button', { name: 'Next song' }).click(); await page.keyboard.down('Space'); expect(await pressed(page)).toMatchObject({ brake: true }); await page.keyboard.up('Space'); await expect(page.getByRole('complementary', { name: 'Music' })).toContainText('Night stint');
    await tell(page, { near: 'pit-lane' }); await page.keyboard.press('e'); await expect(page.getByRole('dialog', { name: 'Pit lane' })).toBeVisible();
  });
  test('a timed lap ends with the time, the letters and the board', async ({ page }) => {
    const sent: Record<string, unknown>[] = []; let answer: [number, object] = [200, { ms: 41203, best: 41203, place: 2, laps: [{ code: 'ABC', ms: 40000 }, { code: 'NSG', ms: 41203 }] }];
    await page.route('**/api/laps/', (r) => { if (r.request().method() === 'GET') return r.fulfill({ json: { laps: [{ code: 'ABC', ms: 40000 }] } }); sent.push(r.request().postDataJSON()); return r.fulfill({ status: answer[0], json: answer[1] }); });
    await page.goto('/'); await live(page); await page.keyboard.press('w'); await page.keyboard.press('t');
    await tell(page, { lights: 3 }); await expect(page.locator('.lamps .on')).toHaveCount(3);
    await tell(page, { phase: 'timed', ms: 12345, lights: 0 }); await expect(page.locator('.clock')).toHaveText('0:12.3');
    await tell(page, { phase: 'done', ms: 41203 }); await expect(page.getByRole('heading', { name: '0:41.203' })).toBeVisible(); await expect(page.locator('.versus')).toHaveText('Your first timed lap.');
    const box = page.getByLabel('Three letters for the board'); await expect(box).toBeFocused(); expect(await axe(page)).toEqual([]);
    await page.keyboard.type('n'); await page.keyboard.press('Enter'); await expect(page.locator('.result .said')).toHaveText('Please type three letters.'); expect(sent).toHaveLength(0);
    await page.keyboard.type('s1g'); await expect(box).toHaveValue('NSG'); answer = [429, { why: 'busy' }]; await page.keyboard.press('Enter'); await expect(page.locator('.result .said')).toContainText('try again');
    answer = [200, { ms: 41203, best: 41203, place: 2, laps: [{ code: 'ABC', ms: 40000 }, { code: 'NSG', ms: 41203 }] }]; await page.getByRole('button', { name: 'Save my time' }).click();
    await expect(page.locator('.result .said')).toHaveText('You are 2nd on the board.'); await expect(page.locator('.result .you')).toContainText('NSG'); await expect(box).toBeHidden();
    expect(Object.keys(sent[1]!).sort()).toEqual(['code', 'driver', 'rules', 'tape']); expect(sent[1]).toMatchObject({ code: 'NSG', tape: [40, 5] }); expect(sent[1]!.driver).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    await page.keyboard.press('r'); expect((await calls(page)).at(-1)).toBe('timed'); await expect(page.locator('.result')).toBeHidden();
    await tell(page, { phase: 'timed' }); await tell(page, { phase: 'done', ms: 42000 }); await expect(page.locator('.versus')).toHaveText('0.797 seconds off your best.'); await expect(box).toBeHidden();
  });
  test('the board opens from the start, also when it can’t be reached', async ({ page }) => {
    await page.route('**/api/laps/', (r) => r.fulfill({ json: { laps: [{ code: 'ABC', ms: 40000 }, { code: 'XYZ', ms: 61500 }] } }));
    await page.goto('/'); await live(page); const open = page.locator('#start').getByRole('button', { name: 'Fastest laps' }); await open.click();
    const board = page.getByRole('dialog', { name: 'Fastest laps' }); await expect(board.getByRole('listitem')).toHaveCount(2); await expect(board).toContainText('1:01.500'); await expect(board).toContainText('+21.500'); await page.waitForTimeout(300); expect(await axe(page)).toEqual([]);
    await page.keyboard.press('w'); expect(await calls(page)).toEqual([]); await page.keyboard.press('Escape'); await expect(board).toBeHidden(); await expect(open).toBeFocused();
    await page.unroute('**/api/laps/'); await page.route('**/api/laps/', (r) => r.abort()); await open.click(); await expect(board).toContainText('can’t be reached'); await board.getByRole('button', { name: 'Drive a timed lap' }).click(); await expect(board).toBeHidden(); expect(await calls(page)).toEqual(['take timed']);
  });
  test('touch pedals work together, and everything fits', async ({ browser }) => {
    const c = await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true }), page = await c.newPage(); await lapMode(page); await fake(page); await page.goto('/'); await live(page); await page.getByRole('button', { name: 'Take the wheel' }).tap();
    const spot = async (k: string) => { const b = (await page.locator(`[data-pad="${k}"]`).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }, cdp = await c.newCDPSession(page), go = await spot('gas'), left = await spot('left');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...go, id: 1 }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...go, id: 1 }, { ...left, id: 2 }] }); expect(await pressed(page)).toEqual({ steer: -8, gas: true, brake: false });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); expect(await pressed(page)).toEqual({ steer: 0, gas: false, brake: false });
    await tell(page, { near: 'cifar-diffusion', limiter: true });
    const inside = () => page.evaluate(() => [...document.querySelectorAll('.hud :is(button, a, p, h2, input)')].filter((e) => e.checkVisibility()).map((e) => [e.textContent, e.getBoundingClientRect()] as const).filter(([, r]) => r.width && (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight)).map(([t]) => t));
    expect(await inside()).toEqual([]); await tell(page, { phase: 'done', near: null, ms: 65432 }); await expect(page.locator('.result')).toBeVisible(); expect(await inside()).toEqual([]); await c.close();
  });
  test('the lap waits on the grid, and a reload begins there again', async ({ page }) => {
    await page.addInitScript(() => { const w = window as never as { testLap: () => Promise<unknown>; go: () => void }, soon = w.testLap; const wait = new Promise<void>((ok) => { w.go = ok; }); w.testLap = async () => { await wait; return soon(); }; });
    const go = () => page.evaluate(() => (window as never as { go(): void }).go()), y = () => page.evaluate(() => Math.round(scrollY)), from = () => page.evaluate(() => (window as never as { from: unknown }).from);
    await page.goto('/'); await page.mouse.move(400, 400); await page.mouse.wheel(0, 2500); await page.waitForTimeout(300); expect(await y()).toBe(0); await expect(page.getByText('Getting the car ready')).toBeVisible();
    await go(); await live(page); expect(await from()).toBe(0); await page.mouse.wheel(0, 2500); await expect.poll(y).toBeGreaterThan(2000);
    await page.reload(); await page.waitForTimeout(300); expect(await y()).toBe(0); await go(); await live(page); expect(await from()).toBe(0);
    // an address that names a stop goes there straight away, and following a link does not wait
    await page.goto('/#stylelens'); await expect.poll(() => top(page, 'stylelens')).toBe(0); await page.reload(); await expect.poll(() => top(page, 'stylelens')).toBe(0); await go(); await live(page); expect(await from()).toBeUndefined();
    await page.goto('about:blank'); await page.goto('/'); await page.locator('nav').getByRole('link', { name: 'Contact' }).click(); expect(await top(page, 'finish')).toBe(0);
    await page.mouse.wheel(0, -12000); await expect.poll(y).toBe(0); await expect(page).toHaveURL('/', { timeout: 4000 });
  });
});

test('the 3D gets what it needs, and a failure gives the still version at the same place', async ({ page }) => {
  await lapMode(page);
  await page.addInitScript(() => {
    const w = window as never as Record<string, unknown>;
    w.calls = [];
    w.testLap = async () => ({ mountLap: async (o: Record<string, unknown>) => {
      w.given = o;
      return { goTo: (id: string) => { (w.calls as string[]).push(id); document.getElementById(id)!.scrollIntoView(); }, pause() {}, resume() {}, destroy: () => (w.calls as string[]).push('destroy') };
    } });
  });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-lap', 'live');
  await page.locator('nav').getByRole('link', { name: 'Work' }).click();
  await page.evaluate(() => {
    const o = (window as never as { given: { stops: unknown[]; onStop(s: string): void; onProgress(p: number): void } }).given;
    if (o.stops.length !== 6) throw new Error('six stops expected');
    if ((o as never as { names: Record<string, string>; more: string[]; photos: string[] }).names.name !== 'Nisarg Gandhi' || (o as never as { more: string[] }).more.length !== 3 || (o as never as { photos: string[] }).photos.length !== 2) throw new Error('names, projects and photos for the signs expected');
    o.onStop('serving-labs');
    o.onProgress(1);
  });
  await expect(page.locator('html')).toHaveAttribute('data-now', 'serving-labs');
  await page.evaluate(() => (window as never as { given: { onFail(r: string): void } }).given.onFail('context lost'));
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
  await expect(page.locator('#serving-labs h2')).toBeInViewport();
  await expect(page.getByRole('status')).toContainText('still version');
  expect(await page.evaluate(() => (window as never as { calls: string[] }).calls)).toEqual(['serving-labs', 'destroy']);
  expect(await page.evaluate(() => localStorage.getItem('motion'))).toBe('on');
});

for (const path of PAGES) test(`axe, still: ${path}`, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(path);
  expect(await axe(page)).toEqual([]);
});
for (const [name, width, height] of [['desktop', 1440, 810], ['phone', 390, 844]] as const) test(`axe, lap: ${name}`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  await lapMode(page);
  await page.goto('/');
  for (let i = 0; i < 6; i++) { expect(await axe(page)).toEqual([]); await page.keyboard.press('ArrowRight'); }
  await page.locator(name === 'phone' ? '.menu-open' : '.bar nav a').first().click();
  if (name === 'desktop') await page.locator('.mini').click();
  await page.waitForTimeout(400);
  expect(await axe(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await page.evaluate(() => document.getElementById('serving-labs')!.scrollIntoView());
  await page.locator('#serving-labs').getByRole('link').click();
  await page.locator('.panel h1').waitFor();
  await page.waitForTimeout(600);
  expect(await axe(page)).toEqual([]);
});

test('nothing scrolls sideways and nothing to press is too small', async ({ page }) => {
  await page.goto('/');
  for (const motion of ['off', 'on']) {
    await page.evaluate((m) => localStorage.setItem('motion', m), motion);
    for (const width of [320, 390, 768, 1024, 1440]) for (const path of PAGES) {
      if (motion === 'on' && path !== '/') continue;
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      const wrong = await page.evaluate(() => {
        const out: string[] = [];
        if (document.documentElement.scrollWidth > document.documentElement.clientWidth) out.push('scrolls sideways');
        for (const el of document.querySelectorAll('a[href], button')) {
          const r = el.getBoundingClientRect();
          if (r.width && !el.closest('.credit') && (r.height < 43.5 || r.width < 40)) out.push(`${el.textContent} ${r.width}x${r.height}`);
          if (r.width && (r.left < 0 || r.right > innerWidth + 1)) out.push(`${el.textContent} is cut off`);
        }
        return out;
      });
      expect(wrong, `${path} at ${width}, motion ${motion}`).toEqual([]);
    }
  }
});

test('links inside the site all lead somewhere', async ({ page, request }) => {
  for (const path of PAGES) {
    await page.goto(path);
    const links = await page.locator('a[href]').evaluateAll((a) => (a as HTMLAnchorElement[]).map((x) => x.href).filter((h) => h.startsWith(location.origin)));
    for (const link of new Set(links)) {
      const r = await request.get(link);
      expect(r.status(), link).toBe(200);
      const id = new URL(link).hash.slice(1);
      if (id) expect(await r.text(), link).toContain(`id="${id}"`);
    }
  }
});

test('what is published is right', async () => {
  const text = files().filter((f) => /\.(html|js|css|svg|xml|txt)$/.test(f)).map((f) => [f, readFileSync(`${OUT}/${f}`, 'utf8')] as const);
  const mine = text.filter(([f]) => !f.startsWith('lap/'));
  for (const [f, t] of mine) {
    for (const mail of t.match(/[\w.+-]+@[a-z\d-]+(\.[a-z\d-]+)*\.[a-z]{2,}/gi) ?? []) expect(mail, f).toBe('nisarggandhi.me@gmail.com');
    expect(t, f).not.toMatch(/night[ -]?lap/i);
    if (f.endsWith('.html')) expect(t, f).not.toMatch(/moon[ -]crossing/i);
  }
  const html = readFileSync(`${OUT}/index.html`);
  const size = [html, ...files().filter((f) => f.endsWith('.css')).map((f) => readFileSync(`${OUT}/${f}`))].reduce((a, b) => a + gzipSync(b).length, 0)
    + files().filter((f) => f.endsWith('.woff2')).reduce((a, f) => a + readFileSync(`${OUT}/${f}`).length, 0);
  expect(size).toBeLessThan(200_000);
  for (const f of files().filter((f) => f.startsWith('stills/'))) expect(readFileSync(`${OUT}/${f}`).length, f).toBeLessThanOrEqual(250_000);
});

test('late fonts do not move the page', async ({ page }) => {
  await page.route('**/*.woff2', async (r) => { await new Promise((ok) => setTimeout(ok, 700)); await r.continue(); });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => { const w = window as never as { cls: number }; w.cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) w.cls += (e as never as { value: number }).value; }).observe({ type: 'layout-shift', buffered: true }); });
  await page.goto('/');
  await expect(page.locator('h1')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(900);
  expect(await page.evaluate(() => (window as never as { cls: number }).cls)).toBeLessThan(0.05);
});
