import { STOPS, isStop, type Place, type StopId } from '../data/stops';
import { all, isOpen, moving, one, ownPlace, plain, root } from './dom';
import { createGarages } from './garage';
import { createLanding } from './landing';
import { createLap } from './lap';
import { createMap } from './map';
import { createPanel } from './panel';
import { createRace } from './race';
import './pit';

declare global {
  interface Window { canMove(): boolean; lapPictures(picture: Element): void }
}

const home = import.meta.env.BASE_URL.replace(/\/?$/, '/');
const notice = one('.notice');
const switches = all('[data-motion-switch]');

const landing = createLanding();
const lap = createLap((reason) => {
  setMotion(false);
  say(reason === 'slow' ? 'The drive was too slow on this device, so this is the still version.' : 'The drive could not run here, so this is the still version.');
}, (report) => race.show(report), () => { release(); race.ready(); }, landing);
const garages = createGarages(home, lap);
const race = createRace(lap, garages);
const map = createMap();
// The pit lane can be opened from the menu too: the menu goes away first.
document.addEventListener('click', (e) => { if (plain(e) && (e.target as Element).closest('.map [data-read]')) map.close(false); }, true);
const panel = createPanel(home, go, garages.enter);

let quiet = 0;
function say(text: string) {
  notice.textContent = text;
  clearTimeout(quiet);
  quiet = window.setTimeout(() => (notice.textContent = ''), 10000);
}

/**
 * Someone who arrives waits on the landing page until the track is ready, so it is seen first and not wherever
 * the page has been scrolled to meanwhile. Following a link, or a slow connection, lets the page go.
 */
let fresh = false, patience = 0;
/** The browser may still put an old scroll position back while the page waits. */
const stay = () => { if (scrollY) scrollTo({ top: 0, behavior: 'instant' }); };
function hold() { fresh = true; root.dataset.hold = ''; addEventListener('scroll', stay); patience = window.setTimeout(release, 9000); }
function release() { clearTimeout(patience); removeEventListener('scroll', stay); delete root.dataset.hold; }

function go(id: Place) {
  release();
  fresh = false;
  if (!race.driving) lap.goTo(id);
}

/** Chosen by the visitor: go there, put it in the address, and carry on with the keyboard from there. */
function choose(id: Place, step = false) {
  map.close(false);
  panel.hide(false);
  const to = id === 'landing' ? home : `${home}#${id}`;
  if (location.pathname + location.hash !== to) history[step ? 'replaceState' : 'pushState'](null, '', to);
  if (race.driving) lap.wheel?.leave(id);
  go(id);
  const section = one(`#${id}`);
  section.tabIndex = -1;
  section.focus({ preventScroll: true });
}

function setMotion(on: boolean) {
  const at = lap.near;
  root.dataset.motion = on ? 'on' : 'off';
  release();
  document.querySelectorAll('picture').forEach(window.lapPictures);
  if (!on) lap.unmount();
  lap.measure();
  lap.update();
  go(at);
  label();
  if (on) start();
}
function label() {
  for (const b of switches) b.textContent = `Turn motion ${moving() ? 'off' : 'on'}`;
}
/** The 3D comes after the page has been drawn and the browser has a moment. */
function start() {
  const idle = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 200));
  requestAnimationFrame(() => idle(() => { if (moving()) lap.mount(fresh ? -1 : undefined); }));
}

const able = moving() || window.canMove();
for (const b of switches) {
  b.hidden = !able;
  b.addEventListener('click', () => {
    const on = !moving();
    try { localStorage.setItem('motion', on ? 'on' : 'off'); } catch { /* the choice lasts for this visit only */ }
    map.close(false);
    notice.textContent = '';
    setMotion(on);
    if (!b.getClientRects().length) one('.bar .name').focus({ preventScroll: true });
  });
}

document.addEventListener('click', (e) => {
  const el = (e.target as Element).closest<HTMLElement>('[data-go]');
  const to = el?.dataset.go;
  if (!to || !plain(e) || !(isStop(to) || to === 'landing') || !document.getElementById('landing')) return;
  e.preventDefault();
  choose(to);
});

const more = one('.more'), moreOpen = one('.more-open');
function showMore(on: boolean) {
  more.classList.toggle('open', on);
  moreOpen.setAttribute('aria-expanded', String(on));
}
moreOpen.addEventListener('click', () => showMore(!more.classList.contains('open')));
document.addEventListener('click', (e) => { if (!more.contains(e.target as Node)) showMore(false); });

document.addEventListener('keydown', (e) => {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
  if (map.isOpen) return map.key(e);
  if (panel.isOpen) return panel.key(e);
  if (race.boardOpen) return race.boardKey(e);
  if (!more.classList.contains('open') && race.key(e)) return;
  if (e.key === 'Escape' && more.classList.contains('open')) { showMore(false); moreOpen.focus(); return; }
  if (!moving() || isOpen() || e.shiftKey) return;
  const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
  // the landing page comes before the first stop
  const at = STOPS.indexOf(lap.near as StopId) + step, to: Place | undefined = at === -1 ? 'landing' : STOPS[at];
  if (step && to) { e.preventDefault(); choose(to, true); }
});

label();
ownPlace();
// A reload begins again on the landing page, unless the address names a stop. Going back in history still returns to the old place.
const again = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'reload';
if (moving() && again && !location.hash) scrollTo({ top: 0, behavior: 'instant' });
lap.update();
if (moving()) {
  // The browser jumped to #place before the lap was laid out by script; make sure it is exact.
  const id = location.hash.slice(1);
  if (isStop(id) && !history.state) lap.jump(id);
  else if (!id && scrollY < 2 && lap.waits) hold();
  start();
}
