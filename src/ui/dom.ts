export const root = document.documentElement;
export const all = <T extends Element = HTMLElement>(q: string, from: ParentNode = document) => [...from.querySelectorAll<T>(q)];
export const one = <T extends Element = HTMLElement>(q: string, from: ParentNode = document) => from.querySelector<T>(q)!;
export const moving = () => root.dataset.motion === 'on';

/** A plain left click that should stay on this page. */
export const plain = (e: MouseEvent) => !e.defaultPrevented && e.button === 0 && !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey);

/** Keeps Tab inside `box`. Call on every keydown while it is open. */
export function keepInside(e: KeyboardEvent, box: HTMLElement) {
  if (e.key !== 'Tab') return;
  const stops = all('a[href], button, input', box).filter((el) => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
  const first = stops[0], last = stops.at(-1), now = document.activeElement;
  if (!first || !last) return;
  const outside = !box.contains(now);
  if (e.shiftKey ? now === first || outside || now === one('[tabindex="-1"]', box) : now === last || outside) {
    e.preventDefault();
    (e.shiftKey ? last : first).focus();
  }
}

/** A new address over the lap. It remembers the stop, for a refresh there and then Back. A refresh shows that page on its own, so the place the lap was scrolled to must not be put back on it. */
export function over(state: object, to: string) { history.pushState({ ...state, from: (history.state as { from?: string } | null)?.from ?? root.dataset.now }, '', to); history.scrollRestoration = 'manual'; }
/** A moment after a page has loaded, a refresh keeps the visitor's place again. Not sooner: the browser would still put the old place back. And not for a page opened over it meanwhile. */
export const ownPlace = () => { const here = location.pathname; addEventListener('load', () => setTimeout(() => { if (location.pathname === here) history.scrollRestoration = 'auto'; }, 600)); };

const open = new Set<string>();
/** Marks the map or the panel as open: the page behind goes quiet and the 3D is told. */
export function overlay(name: 'map' | 'panel' | 'board', on: boolean) {
  const before = open.size > 0;
  if (on && !open.size) root.style.setProperty('--scrollbar', `${innerWidth - root.clientWidth}px`);
  root.toggleAttribute(`data-${name}`, on);
  on ? open.add(name) : open.delete(name);
  const now = open.size > 0;
  for (const el of all('main, .mini')) el.inert = now || root.hasAttribute('data-drive');
  for (const el of all('.hud')) el.inert = now;
  one('.panel').inert = open.has('map');
  if (before !== now) dispatchEvent(new CustomEvent('ui:overlay', { detail: { open: now } }));
}
export const isOpen = (name?: string) => (name ? open.has(name) : open.size > 0);
