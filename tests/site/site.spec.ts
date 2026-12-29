/// <reference types="node" />
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page, type Browser } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import sharp from 'sharp';
import { dayOf } from '../../src/race/board';
import { RULES } from '../../src/race/car';
import { HOLD, LANDING, SCREENS } from '../../src/world/drive';
import { quiet } from './youtube';

const PAGES = ['/', '/work/', '/work/serving-labs/', '/work/stylelens/', '/work/cifar-diffusion/', '/pit-lane/', '/404.html'];
const OUT = 'node_modules/.site-test';
const files = () => readdirSync(OUT, { recursive: true, encoding: 'utf8' });
const lapMode = (page: Page) => page.addInitScript(() => localStorage.getItem('motion') ?? localStorage.setItem('motion', 'on'));
const top = (page: Page, id: string) => page.locator(`[data-stop="${id}"]`).evaluate((el) => Math.round(el.getBoundingClientRect().top) + 0);
/** Looks once nothing is fading any more: half-faded text has too little contrast for a moment. */
const axe = async (page: Page) => (await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().endTime !== Infinity).map((a) => a.finished.catch(() => {})))), await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`);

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
    await page.goto('/pit-lane/'); for (const list of ['F1 movie', 'My favourites', 'Race day']) await expect(page.getByRole('heading', { name: list })).toBeVisible();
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
  await expect(page.locator('#landing [data-motion-switch]')).toBeHidden();
});

test.describe('the lap', () => {
  test.beforeEach(async ({ page }) => { await lapMode(page); await page.goto('/#start'); });

  test('longer drives get more scrolling, and text is pinned until the car leaves', async ({ page }) => {
    const h = page.viewportSize()!.height, y0 = Math.round(LANDING.screens * h + SCREENS[0]! * h);
    expect(await top(page, 'start')).toBe(0); expect(await page.evaluate(() => scrollY)).toBe(Math.round(LANDING.screens * h));
    expect((await top(page, 'serving-labs')) + (await page.evaluate(() => scrollY))).toBe(y0);
    expect(await page.locator('#finish').evaluate((el) => el.clientHeight)).toBe(h);
    const title = page.locator('#serving-labs h2');
    await page.evaluate((y) => scrollTo(0, y), y0);
    const y = (await title.boundingBox())!.y;
    await page.evaluate((y) => scrollTo(0, y), y0 + HOLD * h);
    expect((await title.boundingBox())!.y).toBeCloseTo(y, 0);
    await expect(page.locator('#serving-labs .pin')).toHaveCSS('opacity', '1');
    await page.evaluate((y) => scrollTo(0, y), y0 + .4 * h);
    await expect(page.locator('#serving-labs .pin')).toHaveCSS('opacity', '0');
  });

  test('a write-up opens over the scene, and back, forward and refresh work', async ({ page }) => {
    await page.evaluate(() => { (window as never as { mark: number }).mark = 1; (window as never as { seen: boolean[] }).seen = []; addEventListener('ui:overlay', (e) => (window as never as { seen: boolean[] }).seen.push((e as CustomEvent).detail.open)); });
    await page.evaluate(() => { location.hash = '#serving-labs'; });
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
      await expect(panel.getByRole('link', { name: 'Back to the track' })).toBeInViewport();
      await pic.click(); await expect(page.getByRole('dialog')).toHaveCount(1); await expect(page).toHaveURL(`/work/${id}/`); await expect(panel.locator('.banner :is(a, button)')).toHaveCount(0);
      if (id === 'serving-labs') expect(await axe(page)).toEqual([]);
      await page.keyboard.press('Escape'); await expect(panel).toBeHidden(); await expect(page).toHaveURL(`/#${id}`);
    }
  });

  test('About me opens from the top bar, and closing it leaves the visitor where they were', async ({ page }) => {
    await page.evaluate(() => { location.hash = '#serving-labs'; });
    const open = page.locator('nav').getByRole('link', { name: 'About me' }), pit = page.getByRole('dialog', { name: 'Pit lane' }), about = pit.getByRole('heading', { name: 'About me' });
    await open.click();
    await expect(about).toBeFocused(); await expect(about).toBeInViewport(); await expect(pit.getByText('a B.Tech CSE student at Nirma University')).toBeInViewport();
    await expect(page).toHaveURL('/pit-lane/#about');
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL('/#serving-labs'); expect(await top(page, 'serving-labs')).toBe(0); await expect(open).toBeFocused();
    await page.goForward(); await expect(about).toBeInViewport(); await page.keyboard.press('Escape'); await expect(pit).toBeHidden(); expect(await top(page, 'serving-labs')).toBe(0);
    await page.goto('/pit-lane/#about'); await expect(page.getByRole('heading', { name: 'About me' })).toBeInViewport();
  });

  test('keyboard on the lap', async ({ page }) => {
    await page.keyboard.press('ArrowLeft');
    expect(await page.evaluate(() => scrollY)).toBe(0); await expect(page).toHaveURL('/');
    await page.goto('/#start');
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

  test('on a phone, Side projects opens a small list', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await page.getByRole('dialog').getByRole('link', { name: 'Contact' }).click();
    const link = page.getByRole('link', { name: 'micrograd-cpp' });
    await expect(link).toBeHidden();
    await page.getByRole('button', { name: 'Side projects' }).click();
    await expect(link).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(link).toBeHidden();
    await expect(page.getByRole('button', { name: 'Side projects' })).toBeFocused();
  });
});

test('on a phone, About me is in the menu', async ({ browser }) => {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), page = await c.newPage(); await lapMode(page); await page.goto('/#stylelens');
  await page.getByRole('button', { name: 'Menu', exact: true }).tap(); await page.locator('#map').getByRole('link', { name: 'About me' }).tap();
  await expect(page.locator('#map')).toBeHidden(); await expect(page.getByRole('heading', { name: 'About me' })).toBeInViewport();
  await page.getByRole('link', { name: 'Back to the track' }).tap(); await expect(page.getByRole('dialog')).toBeHidden(); expect(await top(page, 'stylelens')).toBe(0); await c.close();
});

test.describe('pit lane', () => {
  const parts = (page: Page) => ({ html: page.locator('html'), film: page.locator('.offstage iframe'), disc: page.getByRole('button', { name: /^Music/ }), tunes: page.getByRole('region', { name: 'Music' }), pick: (name: string) => page.locator('#music').getByRole('button', { name, exact: true }), play: (name: string) => page.locator('#music').getByRole('button', { name: `Play ${name},` }), pause: (name: string) => page.locator('#music').getByRole('button', { name: `Pause ${name},` }), said: page.locator('#music .said') });
  const volume = (page: Page) => page.evaluate(() => (window as any).film.at as number);
  test('opens over the lap, and songs play only when asked, out of sight, and keep going', async ({ page }) => {
    const asked: string[] = []; page.on('request', (r) => { if (!r.url().startsWith('http://127.0.0.1')) asked.push(r.url()); });
    await quiet(page); await lapMode(page); await page.goto('/#pit-lane'); const { html, film, disc, tunes, pick, play, pause } = parts(page);
    await page.locator('#pit-lane').getByRole('link', { name: 'Music' }).click();
    await expect(page).toHaveURL('/pit-lane/#music'); await expect(page.getByRole('dialog', { name: 'Pit lane' }).getByRole('heading', { name: 'Music' })).toBeFocused();
    await expect(page.locator('#music').getByRole('link')).toHaveCount(0); expect(asked).toEqual([]); await expect(film).toHaveCount(0);
    await expect(play('Lose My Mind')).toBeVisible(); await expect(play('7')).toBeHidden(); await pick('My favourites').click(); await expect(play('Lose My Mind')).toBeHidden();
    await play('7').click(); await expect(pause('7')).toBeVisible(); await expect(html).toHaveAttribute('data-playing', ''); await expect(film).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/hmoKkjG7gmw'); await expect.poll(() => volume(page)).toBe(100);
    // nothing pops up: the player is off the screen, and neither the keyboard nor a screen reader comes across it
    await expect(tunes).toBeHidden(); const b = (await film.boundingBox())!; expect(b.x + b.width).toBeLessThan(0); expect(await film.evaluate((f) => !!f.closest('[aria-hidden="true"][inert]'))).toBe(true); expect(await axe(page)).toEqual([]);
    await page.keyboard.press('Escape'); await expect(page).toHaveURL('/#pit-lane'); await page.keyboard.press('ArrowRight'); await expect(html).toHaveAttribute('data-playing', ''); await expect(disc).toHaveAccessibleName('Music. Now playing 7, Arctic Monkeys');
  });
  test('the record in the header opens the songs, and a song fades before it changes or rests', async ({ page }) => {
    await quiet(page); await lapMode(page); await page.goto('/'); const { html, film, disc, tunes } = parts(page), song = (name: string) => tunes.getByRole('button', { name });
    await expect(tunes).toBeHidden(); await disc.click(); await expect(tunes).toContainText('17 songs'); await expect(song('Play music')).toBeFocused(); await expect(tunes.getByRole('listitem')).toHaveCount(17); await expect(tunes.getByRole('listitem').first()).toHaveText('Lose My Mind Don Toliver and Doja Cat'); expect(await axe(page)).toEqual([]);
    await song('My favourites').click(); await expect(song('My favourites')).toHaveAttribute('aria-pressed', 'true'); await expect(tunes).toContainText('20 songs'); await expect(tunes.getByRole('listitem')).toHaveCount(20); await expect(tunes.getByRole('listitem').nth(1)).toHaveText('Back In Black AC/DC'); await expect(tunes.getByRole('listitem').last()).toHaveText('Sweater Weather The Neighbourhood'); expect(await axe(page)).toEqual([]);
    await song('Play music').click(); await expect(film).toHaveAttribute('title', 'hmoKkjG7gmw'); await expect(html).toHaveAttribute('data-playing', ''); await expect(tunes.getByRole('heading')).toHaveText('7'); await expect.poll(() => volume(page)).toBe(100);
    await song('Next song').click(); await expect(tunes.getByRole('heading')).toHaveText('Back In Black'); await expect(film).toHaveAttribute('title', 'hmoKkjG7gmw'); await expect(film).toHaveAttribute('title', 'pAgnJDJN4VA'); await expect.poll(() => volume(page)).toBe(100);
    // before the first song comes the last of the same playlist
    await song('Song before').click(); await song('Song before').click(); await expect(film).toHaveAttribute('title', 'Ao81ziiXHhs'); await expect(tunes.getByRole('heading')).toHaveText('Sweater Weather');
    await song('Pause music').click(); await expect(html).not.toHaveAttribute('data-playing', ''); await expect.poll(() => volume(page)).toBe(0); await song('Play Sweater Weather').click(); await expect(html).toHaveAttribute('data-playing', ''); await expect.poll(() => volume(page)).toBe(100);
    // paused with the keyboard's own music key, a change of mind on the way down, and the end of a song
    await page.evaluate(() => (window as any).film.pauseVideo()); await expect(song('Play music')).toBeVisible(); await song('Play music').click(); await expect(html).toHaveAttribute('data-playing', ''); await song('Pause music').click(); await song('Play music').click(); await page.waitForTimeout(700); await expect(html).toHaveAttribute('data-playing', ''); expect(await volume(page)).toBe(100);
    await page.evaluate(() => (window as any).film.end()); await expect(tunes.getByRole('heading')).toHaveText('7'); await expect(film).toHaveAttribute('title', 'hmoKkjG7gmw'); await expect(html).toHaveAttribute('data-playing', '');
    // looking at the other playlist changes nothing about the song, and next time the list opens where the song is
    await song('F1 movie').click(); await expect(tunes.getByRole('listitem')).toHaveCount(17); await expect(tunes.getByRole('heading')).toHaveText('7'); await expect(html).toHaveAttribute('data-playing', ''); await song('Next song').click(); await expect(tunes.getByRole('heading')).toHaveText('Back In Black');
    await page.keyboard.press('Escape'); await expect(tunes).toBeHidden(); await expect(disc).toBeFocused(); await disc.click(); await expect(song('Pause Back In Black')).toBeVisible(); await page.mouse.click(900, 500); await expect(tunes).toBeHidden();
    for (const [width, height] of [[1280, 720], [390, 844], [320, 568], [844, 390]] as const) { await page.setViewportSize({ width, height }); await disc.click(); const b = (await tunes.boundingBox())!; expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x + b.width).toBeLessThanOrEqual(width); expect(b.y + b.height).toBeLessThanOrEqual(height); const last = (await song('Race day').boundingBox())!; expect(last.x + last.width).toBeLessThanOrEqual(b.x + b.width - 8); expect(last.height).toBeLessThan(60); await disc.click(); await expect(tunes).toBeHidden(); }
  });
  test('a song stopped or changed before it had come does as it was last told', async ({ page }) => {
    await quiet(page); await page.goto('/pit-lane/'); const { html, film, play, pause } = parts(page);
    await play('Drive').click(); await pause('Drive').click(); await page.waitForTimeout(300); await expect(html).not.toHaveAttribute('data-playing', ''); await expect(play('Drive')).toBeVisible();
    await play('Drive').click(); await play('Gasoline').click(); await expect(film).toHaveAttribute('title', 'oB7LrOr3ZTA'); await expect(html).toHaveAttribute('data-playing', ''); await expect(pause('Gasoline')).toBeVisible(); await expect(play('Drive')).toBeVisible();
  });
  test('on an iPhone the player waits before the first tap, and the song is asked for inside that tap', async ({ page }) => {
    const asked: string[] = []; page.on('request', (r) => { if (!r.url().startsWith('http://127.0.0.1')) asked.push(r.url()); });
    await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'platform', { get: () => 'iPhone' }); const w = window as any; addEventListener('click', () => { w.tap = true; }, true); addEventListener('click', () => { w.tap = false; }); });
    await quiet(page); await lapMode(page); await page.goto('/'); const { html, film, disc, tunes } = parts(page); await page.waitForTimeout(400); expect(asked).toEqual([]);
    await disc.click(); await expect(film).toHaveAttribute('title', 'whbczRUgYQw'); await page.waitForFunction(() => (window as any).film); await page.waitForTimeout(150); await expect(html).not.toHaveAttribute('data-playing', '');
    await page.evaluate(() => { const w = window as any; w.did = []; for (const k of ['playVideo', 'loadVideoById']) { const real = w.film[k]; w.film[k] = (...a: unknown[]) => { w.did.push([k, ...a, w.tap]); real(...a); }; } });
    await tunes.getByRole('button', { name: 'Play Drive' }).click(); expect(await page.evaluate(() => (window as any).did)).toEqual([['playVideo', true], ['loadVideoById', 'qNTB02-sNJA', true]]); await expect(html).toHaveAttribute('data-playing', ''); await expect(film).toHaveAttribute('title', 'qNTB02-sNJA');
    // held back by the browser the moment it began: the button says play again, without a word
    await tunes.getByRole('button', { name: 'Next song' }).click(); await expect(film).toHaveAttribute('title', '8ORKG0i07Dc'); await page.evaluate(() => (window as any).film.pauseVideo()); await expect(tunes.getByRole('button', { name: 'Play music' })).toBeVisible(); await expect(html).not.toHaveAttribute('data-playing', ''); await expect(tunes.locator('.said')).toBeEmpty();
  });
  test('a song YouTube won’t play is passed over, and without YouTube the garage says so', async ({ page }) => {
    await quiet(page, 'PU-vcwjd-5Y'); await page.goto('/pit-lane/'); const { film, play, pause, said } = parts(page);
    await play('Messy').click(); await expect(pause('Don’t Let Me Drown')).toBeVisible(); await expect(said).toHaveText('Messy can’t be played here, so this is the next one.'); await expect(film).toHaveAttribute('title', 'ktBOof7QMvg');
    await page.unroute(/youtube(-nocookie)?\.com/); await page.route(/youtube(-nocookie)?\.com/, (r) => r.abort()); await page.reload();
    await play('Drive').click(); await expect(said).toHaveText('The music can’t be reached right now.'); await expect(play('Drive')).toBeVisible(); await expect(page.locator('.offstage')).toHaveCount(0);
  });
});

test.describe('at the wheel', () => {
  type Fake = { calls: string[]; pressed: { steer: number; gas: boolean; brake: boolean }; tell(r: object | null): void };
  const fake = (page: Page) => page.addInitScript(() => {
    const w = window as never as Record<string, unknown>, calls: string[] = [];
    let report: object | null = null;
    w.calls = calls;
    w.testLap = async () => ({ mountLap: async (o: { onWheel(r: object | null): void; onStop(id: string): void; from?: number }) => {
      w.from = o.from; w.stop = o.onStop;
      w.tell = (r: object | null) => o.onWheel(r === null ? null : (report = { phase: 'free', kmh: 0, ms: 0, lights: 0, near: null, limiter: false, gear: 1, sectors: [], early: false, reaction: null, ...report, ...r }));
      const say = (name: string, r?: object | null) => (a?: unknown) => { calls.push(a === undefined ? name : `${name} ${a}`); if (r !== undefined) (w.tell as (r: object | null) => void)(r); };
      return { goTo: say('goTo'), pause() {}, resume() {}, destroy() {}, wheel: { take: (timed?: boolean) => say(timed ? 'take timed' : 'take', { phase: timed ? 'lights' : 'free' })(), press: (p: unknown) => { w.pressed = p; }, timed: say('timed', { phase: 'lights' }), free: say('free', { phase: 'free' }), reset: say('reset'), leave: say('leave', null), out: say('out', { phase: 'free', garage: null }), box: (id: string) => { calls.push(`box ${id}`); }, tape: () => [40, 5] } };
    } });
  });
  const calls = (page: Page) => page.evaluate(() => (window as never as Fake).calls), pressed = (page: Page) => page.evaluate(() => (window as never as Fake).pressed), tell = (page: Page, r: object | null) => page.evaluate((r) => (window as never as Fake).tell(r), r);
  test.beforeEach(async ({ page }) => { await lapMode(page); await fake(page); });
  const live = (page: Page) => expect(page.locator('html')).toHaveAttribute('data-lap', 'live');

  test.describe('all projects on one page', () => {
    const IDS = ['serving-labs', 'stylelens', 'cifar-diffusion'], list = (page: Page) => page.getByRole('dialog', { name: 'Projects' }), open = async (page: Page) => { await page.goto('/'); await live(page); };
    test('it opens from the landing page, leads to a project, and closing leaves the visitor where they were', async ({ page }) => {
      await open(page); const see = page.locator('#landing').getByRole('link', { name: 'See my projects' }); await see.click();
      await expect(list(page).getByRole('heading', { name: 'Projects' })).toBeFocused(); await expect(page).toHaveURL('/work/'); await expect(page).toHaveTitle('Projects · Nisarg Gandhi');
      for (const id of IDS) { await expect(list(page).getByRole('link', { name: id })).toBeInViewport({ ratio: .9 }); await expect.poll(() => list(page).locator(`.${id} img`).evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true); }
      expect(await axe(page)).toEqual([]); await page.keyboard.press('Escape'); await expect(list(page)).toBeHidden(); await expect(page).toHaveURL('/'); expect(await page.evaluate(() => scrollY)).toBe(0); await expect(see).toBeFocused();
      await see.click(); await list(page).getByRole('link', { name: 'stylelens' }).click(); await expect(page.getByRole('dialog', { name: 'stylelens' })).toBeVisible(); await expect(page).toHaveURL('/work/stylelens/'); await page.goBack(); await expect(list(page)).toBeVisible(); await page.goForward(); await expect(page.getByRole('dialog', { name: 'stylelens' })).toBeVisible();
      await page.keyboard.press('Escape'); await expect(page).toHaveURL('/#stylelens'); await expect.poll(async () => (await calls(page)).at(-1)).toBe('goTo stylelens');
    });
    test('Projects at the top and in the phone menu open it from anywhere, and About me from there comes back', async ({ page }) => {
      await open(page); await page.evaluate(() => { location.hash = '#stylelens'; }); await page.locator('nav').getByRole('link', { name: 'Projects' }).click(); await expect(list(page)).toBeVisible();
      await page.locator('nav').getByRole('link', { name: 'Projects' }).click(); await list(page).getByRole('link', { name: 'Back to the track' }).click(); await expect(list(page)).toBeHidden(); await expect(page).toHaveURL('/#stylelens'); expect(await top(page, 'stylelens')).toBe(0);
      await page.setViewportSize({ width: 390, height: 844 }); await page.getByRole('button', { name: 'Menu', exact: true }).click(); await page.locator('.map').getByRole('link', { name: 'Projects', exact: true }).click(); await expect(list(page)).toBeVisible(); await expect(page.locator('.map')).toBeHidden();
    const [title, back] = await Promise.all([list(page).locator('h1').evaluate((h) => { const r = document.createRange(); r.selectNodeContents(h); return r.getBoundingClientRect().right; }), list(page).getByRole('link', { name: 'Back to the track' }).boundingBox()]); expect(back!.x).toBeGreaterThan(title + 8); await expect(list(page).getByRole('link', { name: 'cifar-diffusion' })).toBeInViewport({ ratio: .9 });
    });
    test('it is an ordinary page as well, and fits every window', async ({ page }) => {
      for (const [width, height] of [[1440, 810], [1000, 700], [844, 390], [390, 844], [320, 568]] as const) { await page.setViewportSize({ width, height }); await page.goto('/work/'); await expect(page.locator('h1')).toHaveText('Projects'); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${width}`).toBeLessThanOrEqual(0); }
      await page.getByRole('link', { name: 'cifar-diffusion' }).click(); await expect(page).toHaveURL('/work/cifar-diffusion/'); await page.goBack(); await page.getByRole('link', { name: 'Back to the track' }).click(); await expect(page).toHaveURL('/');
    });
    test('after a timed lap the projects are there, and closing one gives the result back', async ({ page }) => {
      await page.route('**/api/laps/**', (r) => r.fulfill({ json: { laps: [] } })); await open(page); await page.keyboard.press('w'); const seen = page.locator('.seen'); await tell(page, { phase: 'timed', ms: 1000 }); await expect(seen).toBeHidden(); await tell(page, { phase: 'done', ms: 48209, sectors: [15000, 17000, 16209] });
      for (const [width, height] of [[1440, 810], [1280, 720], [1366, 650], [412, 915], [390, 844], [390, 750]] as const) { await page.setViewportSize({ width, height }); for (const id of IDS) await expect(seen.getByRole('link', { name: id }), `${width}`).toBeInViewport({ ratio: .95 }); await expect(page.locator('.result').getByRole('button', { name: 'Go again' })).toBeInViewport({ ratio: 1 }); }
      expect(await axe(page)).toEqual([]); const link = seen.getByRole('link', { name: 'serving-labs' }); await link.click(); await expect(page.getByRole('dialog', { name: 'serving-labs' })).toBeVisible(); await page.keyboard.press('Escape'); await expect(page.locator('.result')).toBeVisible(); await expect(link).toBeFocused();
    });
  });

  test('W A S D and the arrows drive, Escape leaves, and the page stays put', async ({ page }) => {
    await page.goto('/'); await live(page);
    await page.keyboard.down('w');
    await expect(page.locator('.hud')).toBeVisible(); await expect(page.locator('#start .begin')).toBeHidden();
    expect(await pressed(page)).toEqual({ steer: 0, gas: true, brake: false });
    await page.keyboard.down('ArrowLeft'); expect(await pressed(page)).toEqual({ steer: -8, gas: true, brake: false });
    await page.keyboard.up('w'); await page.keyboard.up('ArrowLeft'); await page.keyboard.down('Space'); expect(await pressed(page)).toEqual({ steer: 0, gas: false, brake: true }); await page.keyboard.up('Space');
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('r'); await page.mouse.wheel(0, 900); expect(await page.evaluate(() => scrollY)).toBe(0);
    await tell(page, { kmh: 184, gear: 4 }); await expect(page.locator('.speed b')).toHaveText('184'); await expect(page.locator('.gear')).toHaveText('Gear 4'); await tell(page, { kmh: 6, gear: 0 }); await expect(page.locator('.gear')).toHaveText('Reverse');
    await page.keyboard.press('Escape'); await expect(page.locator('.hud')).toBeHidden(); await expect(page.locator('#start .begin')).toBeVisible();
    expect(await calls(page)).toEqual(['take', 'reset', 'leave']);
  });

  test('Space brakes after a button was clicked with the mouse, and presses only a button reached with Tab', async ({ page }) => {
    await page.goto('/'); await live(page); await page.keyboard.press('w'); await expect(page.locator('.hud')).toBeVisible();
    const board = page.getByRole('dialog', { name: 'Fastest laps' }), open = page.locator('.hud').getByRole('button', { name: 'Fastest laps' }), disc = page.getByRole('button', { name: 'Music', exact: true }), tunes = page.getByRole('region', { name: 'Music' });
    const brakes = async () => { await page.keyboard.down('Space'); expect(await pressed(page)).toEqual({ steer: 0, gas: false, brake: true }); await page.keyboard.up('Space'); expect(await pressed(page)).toEqual({ steer: 0, gas: false, brake: false }); await expect(board).toBeHidden(); await expect(tunes).toBeHidden(); };
    await open.click(); await expect(board).toBeVisible(); await board.getByRole('button', { name: 'Close' }).click(); await expect(board).toBeHidden(); await brakes();
    await open.click(); await expect(board).toBeVisible(); await page.keyboard.press('Escape'); await expect(board).toBeHidden(); await brakes();
    await disc.click(); await expect(tunes).toBeVisible(); await disc.click(); await expect(tunes).toBeHidden(); await brakes();
    // with the keyboard alone: Tab goes to the button and Space presses it, until the car is driven again
    await open.focus(); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab'); await expect(open).toBeFocused(); await page.keyboard.press('Space'); await expect(board).toBeVisible(); await page.keyboard.press('Escape'); await expect(open).toBeFocused(); await page.keyboard.press('w'); await brakes();
  });
  test('the song that plays is named beside the record at the top, with pause and next, also while driving', async ({ page }) => {
    await quiet(page); await page.goto('/'); await live(page); const html = page.locator('html'), film = page.locator('.offstage iframe'), disc = page.getByRole('button', { name: /^Music/ }), tunes = page.getByRole('region', { name: 'Music' }), bar = page.locator('.deck'), press = (name: string) => bar.getByRole('button', { name, exact: true });
    await expect(disc).toHaveText(''); await expect(press('Next song')).toBeHidden(); await disc.click(); await tunes.getByRole('button', { name: 'My favourites' }).click(); await tunes.getByRole('button', { name: 'Play About You' }).click(); await page.keyboard.press('Escape');
    await expect(disc).toHaveText('About You The 1975'); await expect(html).toHaveAttribute('data-playing', ''); expect(await axe(page)).toEqual([]);
    await press('Pause music').click(); await expect(html).not.toHaveAttribute('data-playing', ''); await expect(disc).toContainText('About You'); await press('Play music').click(); await expect(html).toHaveAttribute('data-playing', '');
    await press('Next song').click(); await expect(disc).toContainText('It’s Not Living (If It’s Not With You)'); await expect(film).toHaveAttribute('title', '_G0WKkjgNU4'); await expect(tunes).toBeHidden();
    // a click anywhere else is not a click on a song
    await page.mouse.click(700, 400); await expect(disc).toContainText('It’s Not Living'); await expect(html).toHaveAttribute('data-playing', '');
    await page.locator('#start').getByRole('button', { name: 'Drive yourself' }).click(); await expect(html).toHaveAttribute('data-drive', /./);
    for (const [width, height] of [[1440, 810], [1280, 720], [1000, 700], [844, 390], [390, 844], [320, 568]] as const) {
      await page.setViewportSize({ width, height }); const box = async (l: Locator) => (await l.boundingBox())!, d = await box(bar); expect(d.x).toBeGreaterThanOrEqual(0); expect(d.x + d.width).toBeLessThanOrEqual(width); expect(d.y + d.height).toBeLessThan(130); expect((await box(disc.locator('b'))).width).toBeGreaterThan(90);
      for (const b of await page.locator('.acts button').all()) { const o = await box(b); expect(o.x >= d.x + d.width || o.y + o.height <= d.y, `${await b.innerText()} at ${width}`).toBe(true); }
    }
    await press('Next song').click(); await expect(disc).toContainText('Somebody Else'); await expect(press('Next song')).not.toBeFocused();
  });
  test('engine sound is off until asked for, and the choice is remembered', async ({ page }) => {
    const seen: string[] = []; page.on('request', (r) => { if (/engine/.test(r.url())) seen.push(r.url()); });
    await page.goto('/'); await live(page); await page.keyboard.press('w'); const ear = page.getByRole('button', { name: 'Engine sound' }); await expect(ear).toHaveAttribute('aria-pressed', 'false'); await tell(page, { kmh: 120, gas: true, hit: 0, kerb: 0, slide: 0 }); expect(seen).toEqual([]);
    await page.keyboard.press('m'); await expect(ear).toHaveAttribute('aria-pressed', 'true'); await tell(page, { kmh: 121 }); await expect.poll(() => seen.length).toBe(1); await tell(page, { kmh: 122 });
    await page.reload(); await live(page); await page.keyboard.press('w'); await expect(ear).toHaveAttribute('aria-pressed', 'true'); await ear.click(); await expect(ear).toHaveAttribute('aria-pressed', 'false'); expect(await page.evaluate(() => localStorage.getItem('sound'))).toBe('off'); expect(await pressed(page)).toEqual({ steer: 0, gas: false, brake: false });
  });
  test('a project beside the car can be opened, and closing it goes back to the car', async ({ page }) => {
    await page.goto('/#start'); await live(page); await page.locator('#start').getByRole('button', { name: 'Drive yourself' }).click();
    await tell(page, { near: 'stylelens', kmh: 90 }); await expect(page.getByText('or stop beside it to see the picture')).toBeVisible(); await tell(page, { kmh: 0 }); await expect(page.getByText('or stop beside it')).toBeHidden(); await expect(page.getByRole('link', { name: 'Read about stylelens E' })).toBeVisible();
    await page.keyboard.press('e'); await expect(page.getByRole('dialog', { name: 'stylelens' })).toBeVisible(); await expect(page.locator('.panel .banner img')).toBeInViewport(); await page.keyboard.press('w');
    await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toBeHidden(); await expect(page.locator('.hud')).toBeVisible(); await expect(page).toHaveURL('/'); expect(await calls(page)).toEqual(['take']);
    // the songs can be changed at the wheel; space is still the brake after that, and driving on puts the list away
    const tunes = page.getByRole('region', { name: 'Music' }); await page.route(/youtube/, (r) => r.abort()); await page.getByRole('button', { name: 'Music', exact: true }).click(); await tunes.getByRole('button', { name: 'Next song' }).click(); await expect(tunes.getByRole('heading')).toHaveText('Lose My Mind'); await page.keyboard.down('Space'); expect(await pressed(page)).toMatchObject({ brake: true }); await page.keyboard.up('Space'); await expect(tunes).toBeHidden();
  });
  const inside = (page: Page, id: string) => tell(page, { phase: 'pit', near: null, garage: { id, part: 'still', inside: true } }), screen = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });
  test('E in a pit box leads into that garage, its screen comes down, and W leads out again', async ({ page }) => {
    await page.goto('/'); await live(page); await page.keyboard.press('w'); await tell(page, { near: null, ahead: true, kmh: 80 }); await expect(page.getByText('Stop at a garage to go in')).toBeVisible(); await page.keyboard.press('e'); expect(await calls(page)).toEqual(['take']);
    await tell(page, { near: 'about', kmh: 60 }); await expect(page.getByText('Stop at a garage to go in')).toBeHidden(); await expect(page.locator('.nearby').getByRole('link', { name: 'Go into the About me garage E' })).toBeVisible();
    await page.keyboard.press('e'); await expect(page.getByRole('dialog')).toBeHidden(); expect(await calls(page)).toEqual(['take', 'box about']);
    await inside(page, 'about'); await expect(page).toHaveURL('/pit-lane/#about'); await expect(page.locator('.speed')).toBeHidden(); const about = screen(page, 'About me'); await expect(about.getByRole('heading', { name: 'About me' })).toBeFocused(); await expect(about.getByText('a B.Tech CSE student at Nirma University')).toBeInViewport(); await expect(about.getByRole('link', { name: 'autograd engine' })).toHaveAttribute('href', 'https://github.com/nisarg-gandhi/micrograd-cpp'); await page.waitForTimeout(1100); expect(await axe(page)).toEqual([]);
    for (let n = 0; n < 12; n++) { await page.keyboard.press('Tab'); expect(await page.evaluate(() => !!document.activeElement?.closest('.screen:not([hidden])'))).toBe(true); }
    // W held on the way out is the throttle as soon as the car is theirs
    await page.keyboard.down('w'); await expect(about).toBeHidden(); await expect(page).toHaveURL('/'); await expect(page.locator('.speed')).toBeVisible(); expect(await pressed(page)).toMatchObject({ gas: true }); await page.keyboard.up('w'); expect(await pressed(page)).toMatchObject({ gas: false }); expect(await calls(page)).toEqual(['take', 'box about', 'out']);
  });
  test('songs are chosen on the screen of the music garage and play on, and the next garage or the way out is one press away', async ({ page }) => {
    await quiet(page); await page.goto('/#stylelens'); await live(page); const html = page.locator('html');
    await page.locator('#pit-lane').getByRole('link', { name: 'Music' }).evaluate((a: HTMLElement) => a.click()); await inside(page, 'music'); const music = screen(page, 'Music'); await expect(music.getByRole('listitem')).toHaveCount(17); await music.getByRole('button', { name: 'My favourites' }).click(); await expect(music.getByRole('listitem')).toHaveCount(20);
    await music.getByRole('button', { name: 'Play 7,' }).click(); await expect(html).toHaveAttribute('data-playing', ''); await music.getByRole('button', { name: 'Side projects' }).click(); expect(await calls(page)).toEqual(['box music', 'box projects']); await expect(music).toBeHidden(); await inside(page, 'projects'); await expect(screen(page, 'Side projects').getByRole('link', { name: 'micrograd-cpp' })).toBeVisible(); await expect(page).toHaveURL('/pit-lane/#projects');
    await page.goBack(); await expect(screen(page, 'Side projects')).toBeHidden(); expect(await calls(page)).toEqual(['box music', 'box projects', 'out']); await tell(page, null); await expect(page).toHaveURL('/#stylelens'); await expect(html).toHaveAttribute('data-playing', ''); await expect(page.locator('.hud')).toBeHidden();
    await page.goForward(); await expect.poll(() => calls(page)).toEqual(['box music', 'box projects', 'out', 'box projects']);
  });
  test('a garage entered with a click has the keyboard, and a refresh there or in a write-up begins at the top of its own page', async ({ page }) => {
    const y = () => page.evaluate(() => Math.round(scrollY)), down = async () => { await expect(page.locator('.banner')).toBeVisible(); await page.waitForTimeout(400); return y(); };
    await page.goto('/#stylelens'); await live(page); await page.evaluate(() => (window as never as { stop(id: string): void }).stop('stylelens')); await page.locator('#stylelens').getByRole('link').click(); await expect(page.getByRole('dialog', { name: 'stylelens' })).toBeVisible(); await page.reload(); expect(await down()).toBe(0);
    await expect.poll(() => page.evaluate(() => history.scrollRestoration)).toBe('auto'); await page.evaluate(() => scrollTo(0, 300)); await page.reload(); await expect.poll(y).toBe(300);
    await page.goBack(); await live(page); await expect.poll(() => top(page, 'stylelens')).toBe(0);
    await page.locator('nav').getByRole('link', { name: 'About me' }).click(); await inside(page, 'about'); await expect(screen(page, 'About me').getByRole('heading', { name: 'About me' })).toBeFocused();
    await inside(page, 'projects'); await expect(page).toHaveURL('/pit-lane/#projects'); await page.reload(); const title = page.locator('#projects h2'); await expect(title).toBeInViewport(); await page.waitForTimeout(400); await expect(title).toBeInViewport();
    await page.goBack(); await live(page); await expect(page).toHaveURL('/#stylelens'); await expect.poll(() => top(page, 'stylelens')).toBe(0);
  });
  test('a write-up opened just after the lap has loaded still begins at the top after a refresh', async ({ page }) => {
    // the lap's own wait after loading, made longer so that it always ends with the write-up open
    await page.addInitScript(() => { const real = setTimeout; window.setTimeout = ((f: () => void, ms?: number, ...rest: unknown[]) => real(() => { f(); if (ms === 600) document.documentElement.dataset.waited = ''; }, ms === 600 ? 2500 : ms, ...rest)) as never; });
    await page.goto('/#stylelens'); await live(page); await page.locator('#stylelens').getByRole('link').click(); await expect(page.getByRole('dialog', { name: 'stylelens' })).toBeVisible(); await expect(page.locator('html')).not.toHaveAttribute('data-waited');
    await expect(page.locator('html')).toHaveAttribute('data-waited'); expect(await page.evaluate(() => history.scrollRestoration)).toBe('manual');
    await page.reload(); await expect(page.locator('.banner')).toBeVisible(); await page.waitForTimeout(400); expect(await page.evaluate(() => scrollY)).toBe(0);
  });
  test('no two things to press lie on or against each other', async ({ page }) => {
    // `own`: a page of its own, where the text goes under the black bar at the top
    const close = (own = false) => page.evaluate((own) => {
      const bar = own ? document.querySelector('.bar')!.getBoundingClientRect().bottom : 0;
      // of the small map only the drawing counts, and that is allowed to come closer
      const box = (e: HTMLElement) => { if (!e.matches('.mini')) return e.getBoundingClientRect(); const r = e.firstElementChild!.getBoundingClientRect(); return new DOMRect(r.x + 3, r.y + 3, r.width - 6, r.height - 6); };
      const all = [...document.querySelectorAll<HTMLElement>('a[href], button')].filter((e) => !e.closest('.me p, .credit') && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && (e.closest('.bar') || e.getBoundingClientRect().top >= bar)).map((e) => [e.textContent!.trim() || e.getAttribute('aria-label'), box(e)] as const).filter(([, r]) => r.width > 1 && r.bottom > 0 && r.top < innerHeight), out: string[] = [];
      all.forEach(([a, r], i) => all.slice(i + 1).forEach(([b, q]) => { if (r.left < q.right + 3 && q.left < r.right + 3 && r.top < q.bottom + 3 && q.top < r.bottom + 3) out.push(`${a} / ${b}`); })); return out;
    }, own);
    for (const [width, height] of [[1440, 810], [1280, 720], [820, 1180], [844, 390], [390, 844], [320, 568]] as const) {
      await page.setViewportSize({ width, height }); await page.goto('/'); await live(page);
      for (const id of ['start', 'serving-labs', 'pit-lane', 'finish']) { await page.evaluate((id) => { document.getElementById(id)!.scrollIntoView(); (window as never as { stop(id: string): void }).stop(id); }, id); await page.waitForTimeout(650); expect(await close(), `${id} at ${width} x ${height}`).toEqual([]); }
      await page.goto('/work/stylelens/'); await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); expect(await close(true), `the end of a project at ${width} x ${height}`).toEqual([]);
      const [word, link] = await Promise.all([page.locator('.next .soft').boundingBox(), page.locator('.next a').boundingBox()]); expect(link!.x > word!.x + word!.width + 7 || link!.y > word!.y + word!.height, `next project at ${width}`).toBe(true);
    }
  });
  for (const [id, name] of [['about', 'About me'], ['music', 'Music'], ['projects', 'Side projects']] as const) test(`the ${name} screen fits every window, with the way out always in sight`, async ({ page }) => {
    await page.goto('/'); await live(page); await page.keyboard.press('w');
    for (const [width, height] of [[1440, 810], [1280, 720], [1000, 700], [768, 1024], [844, 390], [390, 844], [320, 568]] as const) {
      await page.setViewportSize({ width, height }); await tell(page, { phase: 'pit' }); await inside(page, id); const s = screen(page, name), out = s.getByRole('button', { name: 'Back to the track' }), box = async (l: Locator) => (await l.boundingBox())!, tag = `${id} at ${width} x ${height}`;
      await expect.poll(async () => { const b = await box(s); return b.x >= 0 && b.y >= 0 && b.x + b.width <= width + .5 && b.y + b.height <= height + .5; }, { message: tag }).toBe(true); const b = await box(out); expect(b.x + b.width, tag).toBeLessThanOrEqual(width); expect(b.height, tag).toBeGreaterThanOrEqual(43.5); expect((await box(s.locator('.screen-in'))).height, tag).toBeGreaterThan(110);
      expect(await s.locator('.screen-in').evaluate((e) => e.scrollWidth - e.clientWidth), tag).toBeLessThanOrEqual(0); await tell(page, { phase: 'free', garage: null }); await expect(s).toBeHidden();
    }
  });
  test('a timed lap ends with the time, the letters and the board', async ({ page }) => {
    const sent: Record<string, unknown>[] = []; let answer: [number, object] = [200, { ms: 41203, best: 41203, place: 2, laps: [{ code: 'ABC', ms: 40000 }, { code: 'NSG', ms: 41203 }] }];
    await page.route('**/api/laps/', (r) => { if (r.request().method() === 'GET') return r.fulfill({ json: { laps: [{ code: 'ABC', ms: 40000 }] } }); sent.push(r.request().postDataJSON()); return r.fulfill({ status: answer[0], json: answer[1] }); });
    await page.goto('/'); await live(page); await page.keyboard.press('w'); await page.keyboard.press('t');
    await tell(page, { lights: 3 }); await expect(page.locator('.lamps .on')).toHaveCount(3);
    await tell(page, { phase: 'timed', ms: 12345, lights: 0 }); await expect(page.locator('.clock')).toHaveText('0:12.3');
    await tell(page, { phase: 'done', ms: 41203 }); await expect(page.getByRole('heading', { name: '0:41.203' })).toBeVisible(); await expect(page.locator('.versus')).toHaveText('Your first timed lap today.');
    const box = page.getByLabel('Three letters for the board'); await expect(box).toBeFocused(); expect(await axe(page)).toEqual([]);
    await page.keyboard.type('n'); await page.keyboard.press('Enter'); await expect(page.locator('.result .said')).toHaveText('Please type three letters.'); expect(sent).toHaveLength(0);
    await page.keyboard.type('s1g'); await expect(box).toHaveValue('NSG'); answer = [429, { why: 'busy' }]; await page.keyboard.press('Enter'); await expect(page.locator('.result .said')).toContainText('try again');
    answer = [200, { ms: 41203, best: 41203, day: dayOf(Date.now()), place: 2, country: 'IN', laps: [{ code: 'ABC', ms: 40000 }, { code: 'NSG', ms: 41203, country: 'IN' }] }]; await page.getByRole('button', { name: 'Save my time' }).click();
    await expect(page.locator('.result .said')).toHaveText('You are 2nd today.'); await expect(page.locator('.result .you')).toContainText('NSG'); await expect(box).toBeHidden();
    expect(Object.keys(sent[1]!).sort()).toEqual(['code', 'driver', 'rules', 'tape']); expect(sent[1]).toMatchObject({ code: 'NSG', tape: [40, 5] }); expect(sent[1]!.driver).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    await expect(page.locator('.result .rows img')).toHaveCount(1); expect(await page.locator('.result .you img').evaluate((i: HTMLImageElement) => [i.alt, i.complete && i.naturalWidth > 0])).toEqual(['India', true]); expect(await axe(page)).toEqual([]);
    await page.keyboard.press('r'); expect((await calls(page)).at(-1)).toBe('timed'); await expect(page.locator('.result')).toBeHidden();
    await tell(page, { phase: 'timed' }); await tell(page, { phase: 'done', ms: 42000 }); await expect(page.locator('.versus')).toHaveText('0.797 seconds off your best today.'); await expect(box).toBeHidden(); expect(sent).toHaveLength(2);
  });
  test('a timed lap shows its three sectors: bars under the clock on the way, the times at the end, compared with the best lap of today', async ({ page }) => {
    await page.route('**/api/laps/', (r) => r.fulfill(r.request().method() === 'GET' ? { json: { laps: [] } } : { status: 429, json: { why: 'busy' } }));
    await page.goto('/'); await live(page); await page.keyboard.press('w'); const bars = page.locator('.thirds i'), parts = page.locator('.sectors li'), look = (l: Locator) => l.evaluateAll((all) => all.map((e) => (e as HTMLElement).dataset.is ?? ''));
    await expect(page.locator('.thirds')).toBeHidden(); await page.keyboard.press('t'); await expect(page.locator('.thirds')).toBeHidden();
    const lap = async (...s: [number, number, number]) => { const seen: string[][] = []; let ms = 0; await tell(page, { phase: 'lights', sectors: [], ms: 0 }); await tell(page, { phase: 'timed', ms: 400, sectors: [] }); await expect(page.locator('.thirds')).toBeVisible(); seen.push(await look(bars)); for (const n of [1, 2]) { ms += s[n - 1]!; await tell(page, { ms: ms + 200, sectors: s.slice(0, n) }); seen.push(await look(bars)); } ms += s[2]; await tell(page, { phase: 'done', ms, sectors: s }); await expect(page.locator('#result-time')).toBeVisible(); await expect(page.locator('.thirds')).toBeHidden(); return seen; };
    // nothing to compare with yet
    expect(await lap(13000, 15000, 13203)).toEqual([['', '', ''], ['set', '', ''], ['set', 'set', '']]); await expect(parts).toHaveText(['Sector 1 13.000', 'Sector 2 15.000', 'Sector 3 13.203']); expect(await look(parts)).toEqual(['set', 'set', 'set']); expect(await axe(page)).toEqual([]);
    // slower in all, but quicker in the first
    expect(await lap(12880, 15310, 13203)).toEqual([['', '', ''], ['quick', '', ''], ['quick', 'slow', '']]); await expect(page.locator('.versus')).toHaveText('0.190 seconds off your best today.'); await expect(parts).toHaveText(['Sector 1 12.880 −0.120', 'Sector 2 15.310 +0.310', 'Sector 3 13.203 +0.000']); expect(await look(parts)).toEqual(['quick', 'slow', 'slow']); expect(await axe(page)).toEqual([]);
    // still the best lap, not the best of each sector, and it is remembered
    await page.reload(); await live(page); await page.keyboard.press('w'); await page.keyboard.press('t'); await lap(12900, 14900, 13103); await expect(page.locator('.versus')).toHaveText('Your best today, by 0.300 seconds.'); await expect(parts).toHaveText(['Sector 1 12.900 −0.100', 'Sector 2 14.900 −0.100', 'Sector 3 13.103 −0.100']);
    await lap(12950, 61000, 13103); await expect(parts.nth(1)).toHaveText('Sector 2 1:01.000 +46.100');
  });
  test('someone who drove here while times were kept for good goes on with the time the board has from today, and with nothing else', async ({ page }) => {
    await page.route('**/api/laps/', (r) => r.fulfill({ json: { laps: [{ code: 'NSG', ms: 41000, country: 'IN' }] } })); await page.addInitScript(([key, day]) => { if (!localStorage.getItem(key as string)) localStorage.setItem(key as string, JSON.stringify({ driver: '00000000-0000-4000-8000-000000000001', code: 'NSG', laps: [38500, 41000], sent: 41000, ever: 38500, country: 'IN', day, split: { ms: 38500, sectors: [12000, 14000, 12500] } })); }, [`laps-${RULES}`, dayOf(Date.now())]);
    await page.goto('/'); await live(page); const open = page.locator('#start').getByRole('button', { name: 'Fastest laps' }), board = page.getByRole('dialog', { name: 'Fastest laps' }); await open.click(); await expect(board.locator('.own')).toHaveText('Your best today is 0:41.000.'); await expect(board.locator('.you')).toContainText('0:41.000'); await page.keyboard.press('Escape');
    await page.keyboard.press('w'); await page.keyboard.press('t'); const parts = page.locator('.result .sectors li'), versus = page.locator('.versus'), lap = async (...s: number[]) => { await tell(page, { phase: 'timed', ms: 1000, sectors: [] }); await tell(page, { phase: 'done', ms: s.reduce((a, b) => a + b), sectors: s }); await expect(page.locator('#result-time')).toBeVisible(); };
    // the sectors of today's best lap are not known: then the best lap whose sectors are known is what the next one is compared with
    await lap(13000, 15000, 13203); await expect(versus).toHaveText('0.203 seconds off your best today.'); await expect(parts).toHaveText(['Sector 1 13.000', 'Sector 2 15.000', 'Sector 3 13.203']); await lap(12900, 15000, 13303); await expect(parts).toHaveText(['Sector 1 12.900 −0.100', 'Sector 2 15.000 +0.000', 'Sector 3 13.303 +0.100']); await expect(parts.first()).toHaveAttribute('data-is', 'quick'); await expect(parts.last()).toHaveAttribute('data-is', 'slow');
    await lap(12800, 14900, 13200); await expect(versus).toHaveText('Your best today, by 0.100 seconds.'); await lap(12900, 14900, 13200); await expect(parts.first()).toHaveText('Sector 1 12.900 +0.100');
  });
  test('a sector nobody was quicker in today is purple, and a slow lap brings only that sector to the board', async ({ page }) => {
    const day = dayOf(Date.now()), sent: object[] = [], who = (code: string, ms: number, country = 'CA') => ({ code, ms, country }), lap1 = who('NSG', 41000, 'IN'), first = who('ABC', 40000); let asked = 0, sectors: (object | null)[] = [who('ABC', 12500), who('ABC', 14500), null], ms = 0;
    await page.route('**/api/laps/', (r) => { const board = { laps: [first, lap1], sectors }; if (r.request().method() === 'GET') { asked++; return r.fulfill({ json: board }); } sent.push(r.request().postDataJSON()); return r.fulfill({ json: { ms, best: 41000, day, place: 2, country: 'IN', ...board } }); });
    await page.addInitScript(([key, day]) => localStorage.setItem(key as string, JSON.stringify({ driver: '00000000-0000-4000-8000-000000000001', code: 'NSG', laps: [41000], sent: 41000, day, country: 'IN', split: { ms: 41000, sectors: [12800, 14900, 13300] } })), [`laps-${RULES}`, day]);
    await page.goto('/'); await live(page); await page.keyboard.press('w'); await page.waitForTimeout(200); expect(asked).toBe(0); await page.keyboard.press('t'); await expect.poll(() => asked).toBe(1); await page.waitForTimeout(100);
    const bars = page.locator('.thirds i'), parts = page.locator('.result .sectors li'), said = page.locator('.result .said'), look = (l: Locator) => l.evaluateAll((all) => all.map((e) => (e as HTMLElement).dataset.is ?? ''));
    const lap = async (...s: [number, number, number]) => { ms = s[0] + s[1] + s[2]; await tell(page, { phase: 'timed', ms: 400, sectors: [] }); await tell(page, { ms: s[0] + s[1] + 200, sectors: s.slice(0, 2) }); const seen = await look(bars); await tell(page, { phase: 'done', ms, sectors: s }); await expect(page.locator('#result-time')).toBeVisible(); return seen; };
    // slower than the best lap of today, purple in the second sector. The board says so too, and the lap is not in it
    sectors = [who('ABC', 12500), who('NSG', 14400, 'IN'), who('ABC', 13000)]; expect(await lap(12700, 14400, 14000)).toEqual(['quick', 'best', '']); await expect(said).toHaveText('Fastest today in sector 2.'); expect(sent).toHaveLength(1); expect(await look(parts)).toEqual(['quick', 'best', 'slow']); await expect(parts).toHaveText(['Sector 1 12.700 −0.100', 'Sector 2 14.400 −0.500 fastest today', 'Sector 3 14.000 +0.700']);
    await expect(page.locator('.result .rows li')).toHaveCount(2); await expect(page.locator('.result .you')).toContainText('0:41.000'); await expect(page.locator('.result .rows')).not.toContainText('0:41.100'); await expect(page.getByLabel('Three letters for the board')).toBeHidden(); expect(await axe(page)).toEqual([]);
    // nothing purple: a slower lap stays here
    await lap(12900, 14500, 14100); await page.waitForTimeout(300); expect(sent).toHaveLength(1); expect(await look(parts)).toEqual(['slow', 'quick', 'slow']); await expect(said).toBeHidden();
    // purple when the line was crossed, but someone else was quicker in the meantime
    sectors = [who('XYZ', 12300), who('NSG', 14400, 'IN'), who('ABC', 13000)]; await lap(12400, 14800, 14000); await expect.poll(() => sent.length).toBe(2); await expect(said).toBeHidden(); expect(await look(parts)).toEqual(['quick', 'quick', 'slow']);
    sectors = [who('NSG', 12200, 'IN'), who('NSG', 14300, 'IN'), who('NSG', 12900, 'IN')]; await lap(12200, 14300, 14900); await expect(said).toHaveText('Fastest today in sectors 1 and 2.');
    // who holds them, on the board
    await page.keyboard.press('Escape'); await page.locator('#start').getByRole('button', { name: 'Fastest laps' }).click(); const holders = page.getByRole('dialog', { name: 'Fastest laps' }).getByRole('list', { name: 'Fastest sectors today' }); await expect(holders.getByRole('listitem')).toHaveText(['Sector 1 NSG 12.200', 'Sector 2 NSG 14.300', 'Sector 3 NSG 12.900']); await expect(holders.locator('img[alt="India"]')).toHaveCount(3); await page.waitForTimeout(300); expect(await axe(page)).toEqual([]);
    for (const [width, height] of [[1280, 720], [844, 390], [390, 844], [320, 568]] as const) { await page.setViewportSize({ width, height }); expect(await page.locator('.board').evaluate((e) => [e, ...e.querySelectorAll('.board-in, .sectors li')].map((x) => x.scrollWidth - x.clientWidth).filter((n) => n > 0)), `${width}`).toEqual([]); }
  });
  test('the first laps of a day are purple, and nothing is while the board does not answer', async ({ page }) => {
    let up = false; await page.route('**/api/laps/', (r) => (up && r.request().method() === 'GET' ? r.fulfill({ json: { laps: [], sectors: [null, null, { code: 'ABC', ms: 13000 }] } }) : r.abort()));
    await page.goto('/'); await live(page); await page.keyboard.press('w'); const parts = page.locator('.result .sectors li'), look = () => parts.evaluateAll((all) => all.map((e) => (e as HTMLElement).dataset.is)), lap = async (...s: number[]) => { await page.keyboard.press('t'); await tell(page, { phase: 'lights' }); await page.waitForTimeout(150); await tell(page, { phase: 'timed', ms: 1000, sectors: [] }); await tell(page, { phase: 'done', ms: s.reduce((a, b) => a + b), sectors: s }); await expect(page.locator('#result-time')).toBeVisible(); };
    await lap(13000, 15000, 13200); expect(await look()).toEqual(['set', 'set', 'set']); await page.locator('.result').getByRole('button', { name: 'Go again' }).click(); up = true; await tell(page, { phase: 'free' }); await lap(13100, 15100, 13200); expect(await look()).toEqual(['best', 'best', 'slow']);
    await page.keyboard.press('Escape'); await page.locator('#start').getByRole('button', { name: 'Fastest laps' }).click(); await expect(page.getByRole('list', { name: 'Fastest sectors today' }).getByRole('listitem')).toHaveText(['Sector 1', 'Sector 2', 'Sector 3 ABC 13.000']);
  });
  test('the letters are asked for once, and can be changed', async ({ page }) => {
    const sent: { code: string }[] = []; let answer: [number, object] = [429, { why: 'busy' }]; const good = (ms: number, code: string): [number, object] => [200, { ms, best: ms, day: dayOf(Date.now()), place: 1, country: 'IN', laps: [{ code, ms, country: 'IN' }] }];
    await page.route('**/api/laps/', (r) => { if (r.request().method() === 'GET') return r.fulfill({ json: { laps: [{ code: 'NSG', ms: 41203 }] } }); sent.push(r.request().postDataJSON()); return r.fulfill({ status: answer[0], json: answer[1] }); });
    // someone who saved a time before flags were there
    await page.addInitScript((key) => { if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ driver: '00000000-0000-4000-8000-000000000001', code: 'NSG', laps: [41203], sent: 41203 })); }, `laps-${RULES}`);
    await page.goto('/'); await live(page); await page.keyboard.press('w'); await page.keyboard.press('t'); const said = page.locator('.result .said'), box = page.getByLabel('Three letters for the board'), swap = page.getByRole('button', { name: 'Change letters' });
    const lap = async (ms: number) => { await tell(page, { phase: 'timed', ms: 1000 }); await tell(page, { phase: 'done', ms, sectors: [12000, 14000, ms - 26000] }); await expect(page.locator('#result-time')).toBeVisible(); };
    // it could not be saved: the letters are still there, and one press tries again
    await lap(42000); await expect(said).toContainText('try again'); await expect(box).toHaveValue('NSG'); await expect(swap).toBeHidden(); answer = good(41203, 'NSG'); await page.getByRole('button', { name: 'Save my time' }).click(); await expect(said).toHaveText('You are 1st today.'); await expect(box).toBeHidden(); expect(sent).toHaveLength(2);
    // the board knows this driver and their country: a slower lap stays here, a quicker one goes by itself
    await lap(42500); await page.waitForTimeout(300); expect(sent).toHaveLength(2); await expect(box).toBeHidden(); await expect(said).toBeHidden(); await expect(page.locator('.result .rows li')).toHaveCount(1);
    answer = good(40100, 'NSG'); await lap(40100); await expect(said).toHaveText('You are 1st today.'); await expect(box).toBeHidden(); expect(sent).toHaveLength(3); expect(sent[2]!.code).toBe('NSG'); await expect(page.locator('.result .you')).toContainText('0:40.100');
    answer = good(40100, 'GAN'); await swap.click(); await expect(box).toBeFocused(); await page.keyboard.type('gan'); await expect(box).toHaveValue('GAN'); await page.keyboard.press('Enter'); await expect(page.locator('.result .you')).toContainText('GAN'); await expect(box).toBeHidden(); await expect(swap).toBeVisible();
    // every place on one line, inside the box, and nothing to scroll for except on the smallest phones
    answer = [200, { ms: 38000, best: 38000, day: dayOf(Date.now()), place: 2, country: 'IN', laps: [30000, 38000, 41000, 52345, 99000].map((ms) => ({ code: ms === 38000 ? 'GAN' : 'WWW', ms, country: 'NP' })) }]; await lap(38000); await expect(page.locator('.result .you')).toBeVisible();
    for (const [width, height] of [[1440, 810], [1280, 720], [1366, 650], [412, 915], [390, 844], [360, 660], [320, 568]] as const) {
      await page.setViewportSize({ width, height }); const r = await page.locator('.result').evaluate((e) => ({ over: e.scrollWidth - e.clientWidth, more: e.scrollHeight - e.clientHeight, rows: [...e.querySelectorAll('.rows li')].map((l) => l.getBoundingClientRect().height), out: [...e.querySelectorAll('.rows li')].map((l) => l.scrollWidth - l.clientWidth) }));
      expect(r.over, `${width}`).toBeLessThanOrEqual(0); expect(Math.max(...r.rows), `${width}`).toBeLessThan(43); expect(Math.max(...r.out), `${width}`).toBeLessThanOrEqual(0); if (width > 360) expect(r.more, `${width}`).toBeLessThanOrEqual(0);
      // on a small phone the projects are what is scrolled for, never the way on
      if (width > 320) await expect(page.locator('.result').getByRole('button', { name: 'Go again' }), `${width}`).toBeInViewport({ ratio: 1 });
    }
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.reload(); await live(page); await page.keyboard.press('w'); await page.keyboard.press('t'); answer = good(37000, 'GAN'); await lap(37000); await expect(said).toHaveText('You are 1st today.'); await expect(box).toBeHidden(); expect(sent.at(-1)!.code).toBe('GAN');
  });
  test('a false start is called out, and the reaction time shows after the start and with the result', async ({ browser }) => {
    const { c, page, begin } = await phoneAt(browser); await page.route('**/api/laps/', (r) => r.fulfill({ json: { laps: [] } })); await begin.tap(); await held(page, 40, 0); await page.locator('.acts').getByRole('button', { name: /lap/ }).first().tap(); const wait = page.locator('.wait'), react = page.locator('.react');
    await tell(page, { phase: 'lights', lights: 3 }); await expect(wait).toHaveText('Go when the lights go out'); await tell(page, { lights: 0, early: true }); await expect(wait).toHaveText('False start. Let go and wait for the lights.');
    /** What lies over something else at the top of the screen. */
    const over = () => page.evaluate(() => { const e = [...document.querySelectorAll('.lamps, .wait, .clock, .thirds, .react.on, .steer, .mini .track, .deck, .acts .btn, .speed')].filter((x) => x.checkVisibility({ visibilityProperty: true })).map((x) => [x.getAttribute('class'), x.getBoundingClientRect()] as const); return e.flatMap(([n, a], i) => e.slice(i + 1).filter(([, b]) => Math.min(a.right - b.left, b.right - a.left, a.bottom - b.top, b.bottom - a.top) > 1).map(([m]) => `${n} over ${m}`)).concat(e.filter(([, r]) => r.left < 0 || r.right > innerWidth).map(([n]) => `${n} outside`)); });
    const sizes = [[390, 844], [360, 740], [320, 568], [430, 932], [844, 390], [667, 375]] as const;
    for (const [width, height] of sizes) { await page.setViewportSize({ width, height }); expect(await over(), `false start at ${width} x ${height}`).toEqual([]); }
    await tell(page, { phase: 'timed', early: false, ms: 100 }); await expect(react).not.toHaveClass(/on/); await tell(page, { ms: 400, reaction: 234 }); await expect(react).toHaveText('Reaction 0.23 s'); await expect(react).toHaveClass(/on/);
    for (const [width, height] of sizes) { await page.setViewportSize({ width, height }); expect(await over(), `after the start at ${width} x ${height}`).toEqual([]); }
    await tell(page, { ms: 6000 }); await expect(react).not.toHaveClass(/on/); await tell(page, { phase: 'done', ms: 41203 }); await expect(page.locator('.took')).toHaveText('Reaction 0.23 s');
    for (const [width, height] of sizes) { await page.setViewportSize({ width, height }); expect(await page.locator('.final').evaluate((e) => { const [a, b] = [...e.children].map((x) => { const r = document.createRange(); r.selectNodeContents(x); return r.getBoundingClientRect(); }); return a!.right <= b!.left && b!.right <= e.getBoundingClientRect().right + 1 && a!.height < 100; }), `result at ${width} x ${height}`).toBe(true); }
    await c.close();
  });
  test('a new day starts with nothing, also for someone who was here before, and their first lap goes on the board by itself', async ({ page }) => {
    const sent: { code: string }[] = [], today = dayOf(Date.now()); let ms = 45000;
    await page.route('**/api/laps/', (r) => { const laps = sent.length ? [{ code: 'NSG', ms: 45000, country: 'IN' }] : []; if (r.request().method() === 'GET') return r.fulfill({ json: { laps } }); sent.push(r.request().postDataJSON()); return r.fulfill({ json: { ms, best: ms, day: today, place: 1, country: 'IN', laps: [{ code: 'NSG', ms, country: 'IN' }] } }); });
    await page.addInitScript(([key, day]) => { if (!localStorage.getItem(key as string)) localStorage.setItem(key as string, JSON.stringify({ driver: '00000000-0000-4000-8000-000000000001', code: 'NSG', signed: true, laps: [41203], sent: 41203, day, country: 'IN', split: { ms: 41203, sectors: [13000, 15000, 13203] } })); }, [`laps-${RULES}`, today - 1]);
    await page.goto('/'); await live(page); const open = page.locator('#start').getByRole('button', { name: 'Fastest laps' }), board = page.getByRole('dialog', { name: 'Fastest laps' }); await open.click(); await expect(board).toContainText('No laps yet today. Yours could be the first.'); await expect(board).toContainText('You haven’t set a time today.'); await expect(board.getByRole('listitem')).toHaveCount(0); await page.keyboard.press('Escape');
    await page.keyboard.press('w'); const said = page.locator('.result .said'), box = page.getByLabel('Three letters for the board'), versus = page.locator('.versus'), lap = async (t: number) => { ms = t; await tell(page, { phase: 'timed', ms: 1000 }); await tell(page, { phase: 'done', ms, sectors: [14000, 16000, ms - 30000] }); await expect(page.locator('#result-time')).toBeVisible(); };
    await lap(45000); await expect(said).toHaveText('You are 1st today.'); await expect(box).toBeHidden(); await expect(versus).toHaveText('Your first timed lap today.'); await expect(page.locator('.result .sectors li').first()).toHaveText('Sector 1 14.000'); await expect(page.locator('.result .you')).toContainText('0:45.000'); expect(sent).toHaveLength(1);
    await lap(46000); await expect(versus).toHaveText('1.000 seconds off your best today.'); await expect(page.locator('.result .you')).toContainText('0:45.000'); expect(sent).toHaveLength(1);
    await page.reload(); await live(page); await page.keyboard.press('w'); await lap(40000); await expect(versus).toHaveText('Your best today, by 5.000 seconds.'); await expect(said).toHaveText('You are 1st today.'); expect(sent).toHaveLength(2);
    // midnight, while the page is still open
    await page.clock.setSystemTime(Date.now() + 86_400_000); await lap(47000); await expect(versus).toHaveText('Your first timed lap today.'); expect(sent).toHaveLength(3);
  });
  test('the board shows the laps of today and nothing of other days', async ({ page }) => {
    let body: object = { laps: [{ code: 'ABC', ms: 40000, country: 'SG' }, { code: 'NSG', ms: 41203, country: 'IN' }] }; await page.route('**/api/laps/', (r) => r.fulfill({ json: body }));
    await page.addInitScript(([key, day]) => localStorage.setItem(key as string, JSON.stringify({ driver: '00000000-0000-4000-8000-000000000001', code: 'NSG', signed: true, laps: [41203], sent: 41203, day, country: 'IN' })), [`laps-${RULES}`, dayOf(Date.now())]);
    await page.goto('/'); await live(page); const open = page.locator('#start').getByRole('button', { name: 'Fastest laps' }), board = page.getByRole('dialog', { name: 'Fastest laps' }), today = board.getByRole('list', { name: 'Today' }); await open.click();
    await expect(today.getByRole('listitem')).toHaveCount(2); await expect(today.locator('.you')).toContainText('0:41.203'); await expect(today).toContainText('+1.203'); await expect(board).toContainText('Your best today is 0:41.203.'); await expect(board).not.toContainText(/all-time/i); await page.waitForTimeout(300); expect(await axe(page)).toEqual([]);
    for (const [width, height] of [[1280, 720], [844, 390], [390, 844], [320, 568]] as const) { await page.setViewportSize({ width, height }); expect(await board.evaluate((e) => [e, ...e.querySelectorAll('.board-in, .rows li')].map((x) => x.scrollWidth - x.clientWidth).filter((n) => n > 0)), `${width}`).toEqual([]); }
    // in the morning there is nothing. The board as it was before still names an all-time best: it is not shown
    await page.setViewportSize({ width: 1280, height: 720 }); await page.keyboard.press('Escape'); body = { laps: [], record: { code: 'NSG', ms: 38500, country: 'IN' } }; await open.click(); await expect(board).toContainText('No laps yet today. Yours could be the first.'); await expect(board.getByRole('listitem')).toHaveCount(0); await expect(board.getByRole('heading', { name: 'Today' })).toHaveCount(0); await expect(board).not.toContainText('38.500');
  });
  test('the board opens from the start, also when it can’t be reached', async ({ page }) => {
    await page.route('**/api/laps/', (r) => r.fulfill({ json: { laps: [{ code: 'ABC', ms: 40000, country: 'SG' }, { code: 'XYZ', ms: 61500 }, { code: 'QQQ', ms: 61600, country: 'ZZ' }] } }));
    await page.goto('/'); await live(page); const open = page.locator('#start').getByRole('button', { name: 'Fastest laps' }); await open.click();
    const board = page.getByRole('dialog', { name: 'Fastest laps' }); await expect(board.getByRole('listitem')).toHaveCount(3); await expect(board.getByRole('img')).toHaveCount(1); await expect(board.getByRole('img', { name: 'Singapore' })).toBeVisible(); await expect(board).toContainText('1:01.500'); await expect(board).toContainText('+21.500'); await page.waitForTimeout(300); expect(await axe(page)).toEqual([]);
    await page.keyboard.press('w'); expect(await calls(page)).toEqual([]); await page.keyboard.press('Escape'); await expect(board).toBeHidden(); await expect(open).toBeFocused();
    await page.unroute('**/api/laps/'); await page.route('**/api/laps/', (r) => r.abort()); await open.click(); await expect(board).toContainText('can’t be reached'); await board.getByRole('button', { name: 'Drive a timed lap' }).click(); await expect(board).toBeHidden(); expect(await calls(page)).toEqual(['take timed']);
  });
  /** The phone says how it is held. */
  const held = (page: Page, beta: number, gamma: number) => page.evaluate(([beta, gamma]) => { dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta, gamma })); }, [beta, gamma] as const);
  const phoneAt = async (browser: Browser, before?: (p: Page) => Promise<unknown>) => { const c = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), page = await c.newPage(); await lapMode(page); await fake(page); await before?.(page); await page.goto('/#start'); await live(page); return { c, page, begin: page.locator('#start').getByRole('button', { name: 'Drive yourself' }), pad: (k: string) => page.locator(`[data-pad="${k}"]`) }; };
  test('a phone steers by tilting, with a pedal for each thumb, and the arrows are one press away', async ({ page: desk, browser }) => {
    const { c, page, begin, pad } = await phoneAt(browser); await begin.tap(); await expect(page.locator('.pads')).toBeVisible();
    // a phone that can not tell how it is held keeps the arrows, and does not offer anything else
    const steer = page.locator('.steer'); await expect(pad('left')).toBeVisible(); await expect(steer).toBeHidden();
    await held(page, 40, 0); await expect(steer).toHaveText('Use arrows'); await expect(pad('left')).toBeHidden(); await expect(page.locator('.lean')).toBeVisible(); const [brake, go] = [(await pad('brake').boundingBox())!, (await pad('gas').boundingBox())!]; expect(brake.x).toBeLessThan(30); expect(go.x + go.width).toBeGreaterThan(360); expect(go.width).toBeGreaterThan(80);
    await held(page, 40, 30); expect(await pressed(page)).toEqual({ steer: 8, gas: false, brake: false }); await held(page, 40, -30); expect(await pressed(page)).toMatchObject({ steer: -8 }); await held(page, 40, 1); expect(await pressed(page)).toMatchObject({ steer: 0 });
    const cdp = await c.newCDPSession(page); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: go.x + 40, y: go.y + 40 }] }); await held(page, 40, 14); expect(await pressed(page)).toMatchObject({ gas: true, brake: false }); expect((await pressed(page)).steer).toBeGreaterThan(1); expect((await pressed(page)).steer).toBeLessThan(8); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    // the choice is remembered
    await steer.tap(); await expect(steer).toHaveText('Tilt to steer'); await expect(pad('left')).toBeVisible(); expect(await pressed(page)).toMatchObject({ steer: 0 }); await held(page, 40, 30); expect(await pressed(page)).toMatchObject({ steer: 0 });
    await page.reload(); await live(page); await page.locator('.landing').getByRole('link', { name: 'Drive the lap' }).or(begin).first().waitFor(); await page.evaluate(() => (document.querySelector('#start [data-race="take"]') as HTMLElement).click()); await held(page, 40, 30); await expect(steer).toHaveText('Tilt to steer'); await expect(pad('left')).toBeVisible(); await steer.tap(); await held(page, 40, 30); await expect(pad('left')).toBeHidden(); expect(await pressed(page)).toMatchObject({ steer: 8 });
    // away from the wheel nobody listens any more
    await tell(page, null); await expect(page.locator('html')).not.toHaveAttribute('data-tilt'); await c.close();
    await desk.goto('/#start'); await live(desk); await desk.keyboard.press('w'); await held(desk, 40, 30); expect(await pressed(desk)).toMatchObject({ steer: 0 }); await expect(desk.locator('.steer')).toBeHidden();
  });
  test('an iPhone is asked once, while a button is pressed, and a no leaves the arrows', async ({ browser }) => {
    for (const said of ['granted', 'denied']) {
      const { c, page, begin, pad } = await phoneAt(browser, (p) => p.addInitScript((said) => { (window as never as { asked: boolean[] }).asked = []; (DeviceOrientationEvent as never as { requestPermission(): Promise<string> }).requestPermission = async () => { (window as never as { asked: boolean[] }).asked.push(navigator.userActivation.isActive); return said; }; }, said)), asked = () => page.evaluate(() => (window as never as { asked: boolean[] }).asked);
      expect(await asked()).toEqual([]); await begin.tap(); await expect.poll(asked).toEqual([true]);
      await expect(page.locator('.steer')).toBeHidden(); await expect(pad('left')).toBeVisible(); // nothing has come from the phone yet, and after a no nothing ever does
      if (said === 'granted') { await held(page, 40, 30); await expect(page.locator('.steer')).toHaveText('Use arrows'); await expect(pad('left')).toBeHidden(); expect(await pressed(page)).toMatchObject({ steer: 8 }); } 
      await tell(page, null); await begin.tap(); await expect(page.locator('.hud')).toBeVisible(); expect(await asked()).toEqual([true]); await c.close();
    }
  });
  test('touch pedals work together, and everything fits', async ({ browser }) => {
    const c = await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true }), page = await c.newPage(); await lapMode(page); await fake(page); await page.goto('/#start'); await live(page); await page.locator('#start').getByRole('button', { name: 'Drive yourself' }).tap();
    const spot = async (k: string) => { const b = (await page.locator(`[data-pad="${k}"]`).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }, cdp = await c.newCDPSession(page), go = await spot('gas'), left = await spot('left');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...go, id: 1 }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...go, id: 1 }, { ...left, id: 2 }] }); expect(await pressed(page)).toEqual({ steer: -8, gas: true, brake: false });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); expect(await pressed(page)).toEqual({ steer: 0, gas: false, brake: false });
    await tell(page, { near: 'cifar-diffusion', limiter: true });
    const inside = () => page.evaluate(() => [...document.querySelectorAll('.hud :is(button, a, p, h2, input)')].filter((e) => e.checkVisibility() && !e.closest('.seen')).map((e) => [e.textContent, e.getBoundingClientRect()] as const).filter(([, r]) => r.width && (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight)).map(([t]) => t));
    await expect.poll(inside).toEqual([]); await tell(page, { phase: 'done', near: null, ms: 65432 }); await expect(page.locator('.result')).toBeVisible(); await expect.poll(inside).toEqual([]); await c.close();
  });
  test('on a phone the wheel can be taken anywhere on the lap', async ({ page, browser }) => {
    await page.goto('/#stylelens'); await live(page); await expect(page.locator('.drive')).toBeHidden(); // with a keyboard there is W
    const c = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), phone = await c.newPage(); await lapMode(phone); await fake(phone); await phone.goto('/#start'); await live(phone); const drive = phone.getByRole('button', { name: 'Drive', exact: true });
    await expect(phone.locator('#start').getByRole('button', { name: 'Drive yourself' })).toBeVisible(); await expect(drive).toBeHidden();
    await phone.evaluate(() => scrollTo({ top: document.querySelector('#start')!.getBoundingClientRect().top + scrollY + innerHeight * .8, behavior: 'instant' })); await expect(drive).toBeVisible(); // just past the start, still far from the first project
    for (const id of ['serving-labs', 'stylelens', 'cifar-diffusion', 'pit-lane', 'finish']) {
      await phone.evaluate((id) => { document.getElementById(id)!.scrollIntoView(); (window as never as { stop(id: string): void }).stop(id); }, id);
      for (const [width, height] of [[390, 844], [320, 568], [360, 740], [667, 375], [740, 360], [844, 390]] as const) { await phone.setViewportSize({ width, height }); await expect(drive).toBeVisible(); expect(await phone.evaluate(() => { const e = [...document.querySelectorAll('.bar > .name, .disc, .drive, .menu-open, .bar nav a')].filter((x) => x.checkVisibility()).map((x) => x.getBoundingClientRect()); return e.every((a, i) => a.left >= 0 && a.right <= innerWidth && e.slice(i + 1).every((b) => Math.min(a.right - b.left, b.right - a.left) <= 0)); }), `${id} at ${width} x ${height}`).toBe(true); }
      await drive.tap(); await expect(phone.locator('.hud')).toBeVisible(); await expect(drive).toBeHidden(); expect((await calls(phone)).at(-1)).toBe('take'); await phone.locator('.acts').getByRole('button', { name: /^Leave/ }).tap(); await expect(drive).toBeVisible();
    }
    await c.close();
  });
  test('what can be opened stands beside the speed on a phone, clear of the car and of everything else', async ({ browser }) => {
    const c = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), page = await c.newPage(); await lapMode(page); await fake(page); await page.goto('/#start'); await live(page); await page.locator('#start').getByRole('button', { name: 'Drive yourself' }).tap();
    await page.addStyleTag({ content: '.nearby > * { transition: none !important; }' });
    for (const tilts of [false, true]) for (const [width, height] of [[320, 568], [360, 740], [390, 844], [430, 932], [667, 375], [844, 390]] as const) for (const [near, kmh, limiter] of [['serving-labs', 207, false], ['cifar-diffusion', 207, false], ['cifar-diffusion', 0, false], [null, 80, true], ['about', 80, true], ['projects', 80, true], ['about', 0, false]] as const) {
      await page.setViewportSize({ width, height }); await tell(page, { near, kmh, limiter, ahead: limiter, gear: 4 }); if (tilts) await held(page, 40, 0); await expect(page.locator('html')).toHaveJSProperty('dataset.tilt', tilts ? '' : undefined);
      const found = await page.evaluate(() => {
        const text = (e: Element) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); }, seen = (q: string) => [...document.querySelectorAll(q)].filter((e) => e.checkVisibility());
        const mine = seen('.nearby > *').map((e) => [e.textContent!, e.matches('a') ? e.getBoundingClientRect() : text(e)] as const), rest = [...seen('.speed > *').map((e) => [e.textContent!, text(e)] as const), ...seen('.pads button, .steer, .acts .btn, .mini').map((e) => [e.textContent || e.className, e.getBoundingClientRect()] as const)];
        const over = mine.flatMap(([m, a]) => rest.filter(([, b]) => Math.min(a.right - b.left, b.right - a.left, a.bottom - b.top, b.bottom - a.top) > 0).map(([o]) => `${m} over ${o}`));
        return { many: mine.length, over, middle: innerHeight > innerWidth && mine.some(([, r]) => r.top < innerHeight * .6) };
      });
      expect(found, `${near} at ${width}x${height}, ${kmh} km/h`).toEqual({ many: expect.any(Number), over: [], middle: false }); expect(found.many).toBeGreaterThan(0);
    }
    await c.close();
  });
  test('the landing page waits until the track is ready, and a reload begins there again', async ({ page }) => {
    await page.addInitScript(() => { const w = window as never as { testLap: () => Promise<unknown>; go: () => void }, soon = w.testLap; const wait = new Promise<void>((ok) => { w.go = ok; }); w.testLap = async () => { await wait; return soon(); }; });
    const go = () => page.evaluate(() => (window as never as { go(): void }).go()), y = () => page.evaluate(() => Math.round(scrollY)), from = () => page.evaluate(() => (window as never as { from: unknown }).from);
    await page.route('**/*.js', () => {}); await page.goto('/', { waitUntil: 'commit' }); await expect(page.getByText('Getting the track ready')).toBeVisible(); await expect(page.locator('.mini')).toBeHidden(); await page.unroute('**/*.js');
    await page.goto('/'); await page.mouse.move(400, 400); await page.mouse.wheel(0, 2500); await page.waitForTimeout(300); expect(await y()).toBe(0); await expect(page.getByText('Getting the track ready')).toBeVisible();
    await go(); await live(page); expect(await from()).toBe(-1); await page.mouse.wheel(0, 2500); await expect.poll(y).toBeGreaterThan(2000);
    await page.reload(); await page.waitForTimeout(300); expect(await y()).toBe(0); await go(); await live(page); expect(await from()).toBe(-1);
    // an address that names a stop goes there straight away, and following a link does not wait
    await page.goto('/#stylelens'); await expect.poll(() => top(page, 'stylelens')).toBe(0); await page.reload(); await expect.poll(() => top(page, 'stylelens')).toBe(0); await go(); await live(page); expect(await from()).toBeUndefined();
    await page.goto('about:blank'); await page.goto('/'); await page.locator('nav').getByRole('link', { name: 'Contact' }).click(); expect(await top(page, 'finish')).toBe(0);
    await page.mouse.wheel(0, -12000); await expect.poll(y).toBe(0); await expect(page).toHaveURL('/', { timeout: 4000 });
  });
});

test.describe('the landing page', () => {
  test('the finish has the links and no introduction', async ({ page }) => {
    await lapMode(page); await page.goto('/'); await expect(page.locator('#finish')).not.toContainText(/I like|I’m|I study/); for (const name of ['Resume', 'GitHub', 'LinkedIn']) await expect(page.locator('#finish').getByRole('link', { name, exact: true })).toHaveCount(1);
  });
  /** A stand-in for the 3D that is there at once. */
  const quick = (page: Page) => page.addInitScript(() => { (window as never as Record<string, unknown>).testLap = async () => ({ mountLap: async (o: { onHigh(v: object | null): void }) => { (window as never as Record<string, unknown>).high = o.onHigh; return { goTo: (id: string) => scrollTo(0, id === 'landing' ? 0 : document.getElementById(id)!.offsetTop), pause() {}, resume() {}, destroy() {} }; } }); });
  const begin = (page: Page) => page.locator('#landing').getByRole('link', { name: 'Drive the lap' }), y = (page: Page) => page.evaluate(() => Math.round(scrollY));
  const arrive = async (page: Page) => { await lapMode(page); await quick(page); await page.goto('/'); await expect(page.locator('html')).toHaveAttribute('data-lap', 'live'); };
  test('it says who I am and that there are projects, not which, and starts the lap', async ({ page }) => {
    await arrive(page); await expect(page.locator('h1')).toHaveText('Nisarg Gandhi'); await expect(page.locator('.card .line')).toHaveText(/^I like to build things\. I’m interested in AI\/ML\.\s*Three of my projects are along this track\.$/); await expect(page.locator('#landing').getByRole('link', { name: 'See my projects' })).toBeVisible();
    await expect(page.locator('.down .when-live')).toBeVisible(); await expect(page.locator('.mini')).toBeHidden();
    expect(await page.locator('#landing').innerHTML()).not.toMatch(/serving-labs|stylelens|cifar|pit lane/i); await expect(page.locator('#landing .pin :is(a, button):visible')).toHaveCount(2);
    await begin(page).click(); await expect(page).toHaveURL('/#start'); expect(await top(page, 'start')).toBe(0); await expect(page.locator('#start').getByRole('button', { name: 'Drive yourself' })).toBeVisible(); await expect(page.locator('#start .when-live')).toBeVisible();
    await page.locator('.name').click(); expect(await y(page)).toBe(0); await expect(page).toHaveURL('/'); await begin(page).click(); await expect(page).toHaveURL('/#start'); await page.goBack(); await expect.poll(() => y(page)).toBe(0);
  });
  test('the keyboard starts the lap, and comes back', async ({ page }) => {
    await arrive(page); await page.keyboard.press('ArrowLeft'); expect(await y(page)).toBe(0); await page.keyboard.press('ArrowRight'); expect(await top(page, 'start')).toBe(0); await page.keyboard.press('ArrowRight'); expect(await top(page, 'serving-labs')).toBe(0);
    await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); expect(await y(page)).toBe(0); await begin(page).focus(); await page.keyboard.press('Enter'); await expect(page).toHaveURL('/#start'); expect(await top(page, 'start')).toBe(0);
  });
  test('it cannot be used before it has arrived or after it has gone', async ({ page }) => {
    await arrive(page); const high = (v: object | null) => page.evaluate((v) => (window as never as { high(v: object | null): void }).high(v), v);
    await high({ clear: 0 }); await expect(begin(page)).toBeHidden(); await expect(page.locator('.down .when-live')).toBeHidden(); await high({ clear: 1 }); await expect(begin(page)).toBeVisible(); await high(null); await expect(begin(page)).toBeHidden();
  });
  test('one touch starts the lap on a phone', async ({ browser }) => {
    const c = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), page = await c.newPage(); await arrive(page); await begin(page).tap(); await expect(page).toHaveURL('/#start'); expect(await top(page, 'start')).toBe(0); await c.close();
  });
  test('while the track loads the words can be read whole, and no picture lies over them', async ({ page }) => {
    const seen: string[] = []; page.on('request', (r) => { if (/stills\/landing/.test(r.url())) seen.push(r.url()); });
    await lapMode(page); await quick(page); await page.addInitScript(() => { const w = window as never as { testLap: () => Promise<unknown>; go: () => void }, soon = w.testLap, wait = new Promise<void>((ok) => { w.go = ok; }); w.testLap = async () => { await wait; return soon(); }; });
    const words = page.getByText('Getting the track ready…');
    for (const [width, height] of [[1440, 810], [390, 844], [320, 568], [844, 390]] as const) {
      await page.setViewportSize({ width, height }); await page.goto('/'); await expect(words).toBeVisible(); await expect(page.locator('#landing .still')).toBeHidden(); await expect(begin(page)).toBeHidden();
      const b = (await words.boundingBox())!; expect(b.x).toBeGreaterThanOrEqual(8); expect(b.x + b.width).toBeLessThanOrEqual(width - 8); expect(b.y + b.height).toBeLessThanOrEqual(height); expect(await words.evaluate((e) => { let o = 1; for (let n: Element | null = e; n; n = n.parentElement) o *= +getComputedStyle(n).opacity; return o; })).toBe(1);
    }
    expect(seen).toEqual([]); await page.evaluate(() => (window as never as { go(): void }).go()); await expect(page.locator('html')).toHaveAttribute('data-lap', 'live'); await expect(words).toBeHidden(); await expect(begin(page)).toBeVisible();
  });
  test('without motion there is a picture, and the start below it', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const [width, height, shape] of [[1440, 810, 'wide'], [390, 844, 'tall'], [844, 390, 'wide'], [320, 568, 'tall']] as const) {
      await page.setViewportSize({ width, height }); await page.goto('/'); const img = page.locator('.view img'); await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.currentSrc)).toContain(`landing-${shape}`); await expect(page.locator('h1')).toBeVisible(); await expect(begin(page)).toBeHidden();
      await page.evaluate(() => { location.hash = '#start'; }); await expect(page.locator('#start img')).toBeInViewport();
    }
    expect(await axe(page)).toEqual([]);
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
  await page.locator('.map a[data-go="serving-labs"]').evaluate((a: HTMLElement) => a.click());
  await page.evaluate(() => {
    const o = (window as never as { given: { stops: unknown[]; onStop(s: string): void; onProgress(p: number): void } }).given;
    if (o.stops.length !== 6) throw new Error('six stops expected');
    if ((o as never as { names: Record<string, string>; more: string[] }).names.name !== 'Nisarg Gandhi' || (o as never as { more: string[] }).more.length !== 3) throw new Error('names and projects for the signs expected');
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
  await page.locator(name === 'phone' ? '.menu-open' : '.bar nav [data-go="pit-lane"]').first().click();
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
          if (r.width && !el.closest('.credit, .me p') && (r.height < 43.5 || r.width < 40)) out.push(`${el.textContent} ${r.width}x${r.height}`);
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
  // a link sent to someone shows a picture that every app can read, and the site has an icon where drawings in SVG are not taken
  for (const page of ['', 'work/serving-labs/', 'work/stylelens/', 'work/cifar-diffusion/', 'pit-lane/']) {
    const t = readFileSync(`${OUT}/${page}index.html`, 'utf8'), of = (p: string) => t.match(new RegExp(`<meta (?:property|name)="${p}" content="([^"]*)"`))?.[1], picture = of('og:image')!;
    expect(picture, page).toMatch(/^https?:\/\/.*\/share\/[\w-]+\.jpg$/); expect(await sharp(`${OUT}${new URL(picture).pathname}`).metadata()).toMatchObject({ format: 'jpeg', width: 1200, height: 630 }); expect(readFileSync(`${OUT}${new URL(picture).pathname}`).length).toBeLessThan(300_000);
    expect(of('og:url'), page).toMatch(new RegExp(`/${page}$`)); expect([of('og:type'), of('og:site_name'), of('twitter:card'), of('og:image:width'), of('og:image:height')]).toEqual(['website', 'Nisarg Gandhi', 'summary_large_image', '1200', '630']); expect(of('og:image:alt'), page).toBeTruthy();
    const icon = t.match(/<link rel="apple-touch-icon" href="([^"]+)"/)![1]!; expect(await sharp(`${OUT}${icon}`).metadata()).toMatchObject({ format: 'png', width: 180, height: 180, hasAlpha: false });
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
