import { STOPS, isStop, type StopId } from '../data/stops';
import { all, isOpen, moving, one, plain, root } from './dom';
import { createLap } from './lap';
import { createMap } from './map';
import { createPanel } from './panel';

declare global {
  interface Window { canMove(): boolean; lapPictures(picture: Element): void }
}

const home = import.meta.env.BASE_URL.replace(/\/?$/, '/');
const notice = one('.notice');
const switches = all('[data-motion-switch]');

const lap = createLap((reason) => {
  setMotion(false);
  say(reason === 'slow' ? 'The drive was too slow on this device, so this is the still version.' : 'The drive could not run here, so this is the still version.');
});
const map = createMap();
const panel = createPanel(home, go);

let quiet = 0;
function say(text: string) {
  notice.textContent = text;
  clearTimeout(quiet);
  quiet = window.setTimeout(() => (notice.textContent = ''), 10000);
}

/** Moves to a stop. In the still version the moon crossing is not shown, so it stands for the project before it. */
function go(id: StopId) {
  if (!moving() && id === 'moon-crossing') id = 'cifar-diffusion';
  lap.goTo(id);
}

/** Chosen by the visitor: go there, put it in the address, and carry on with the keyboard from there. */
function choose(id: StopId, step = false) {
  map.close(false);
  panel.hide(false);
  const to = id === 'start' ? home : `${home}#${id}`;
  if (location.pathname + location.hash !== to) history[step ? 'replaceState' : 'pushState'](null, '', to);
  go(id);
  const section = one(`[data-stop="${id}"]`);
  section.tabIndex = -1;
  section.focus({ preventScroll: true });
}

function setMotion(on: boolean) {
  const at = lap.near;
  root.dataset.motion = on ? 'on' : 'off';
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
  requestAnimationFrame(() => idle(() => { if (moving()) lap.mount(); }));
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
  if (!el || !plain(e) || !isStop(el.dataset.go!)) return;
  e.preventDefault();
  choose(el.dataset.go);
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
  if (e.key === 'Escape' && more.classList.contains('open')) { showMore(false); moreOpen.focus(); return; }
  if (!moving() || isOpen() || e.shiftKey) return;
  const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
  const to = step && STOPS[STOPS.indexOf(lap.near) + step];
  if (to) { e.preventDefault(); choose(to, true); }
});

label();
lap.update();
if (moving()) {
  // The browser jumped to #place before the lap was laid out by script; make sure it is exact.
  const id = location.hash.slice(1);
  if (isStop(id) && !history.state) lap.jump(id);
  start();
}
