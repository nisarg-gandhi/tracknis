import { all, keepInside, one, overlay } from './dom';

/** The large track menu. */
export function createMap() {
  const box = one('#map');
  let opener: HTMLElement | null = null;
  const links = () => all('.stops a', box).filter((a) => a.getClientRects().length);

  function open(from: HTMLElement) {
    opener = from;
    box.hidden = false;
    overlay('map', true);
    (box.querySelector<HTMLElement>('[data-here] a') ?? links()[0])?.focus({ preventScroll: true });
  }
  /** Focus goes back to what opened the map, unless the visitor has gone somewhere. */
  function close(giveBack = true) {
    if (box.hidden) return;
    box.hidden = true;
    overlay('map', false);
    if (giveBack) opener?.focus({ preventScroll: true });
  }

  for (const b of all('[data-map-open]')) b.addEventListener('click', () => open(b));
  one('[data-map-close]', box).addEventListener('click', () => close());

  return {
    open, close,
    get isOpen() { return !box.hidden; },
    key(e: KeyboardEvent) {
      keepInside(e, box);
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      const list = links(), i = list.indexOf(document.activeElement as HTMLElement);
      list[i < 0 ? 0 : (i + step + list.length) % list.length]?.focus();
    },
  };
}
