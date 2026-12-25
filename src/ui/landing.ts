import type { High } from '../lap/index';
import { all, moving, one, root } from './dom';

/** The landing page's places and its card. The 3D says where on the page each place stands. */
export function createLanding() {
  const box = one('#landing'), places = all<HTMLElement>('[data-place]', box), cards = all<HTMLElement>('[data-card]', box);
  let soon = 0, touch = false;

  function pick(id: string) {
    clearTimeout(soon);
    for (const p of places) p.toggleAttribute('data-picked', p.dataset.place === id);
    for (const c of cards) c.hidden = c.dataset.card !== id;
  }
  for (const p of places) {
    const id = p.dataset.place!;
    // A short wait, so a place that is only passed on the way to the card is not picked.
    p.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { clearTimeout(soon); soon = window.setTimeout(() => pick(id), 90); } });
    p.addEventListener('pointerleave', () => clearTimeout(soon));
    p.addEventListener('focusin', () => { if (!touch) pick(id); });
    // Without a mouse there is no pointing at a place before going there: the first touch picks it, the next one goes. The plain version has no card, so there it goes at once.
    p.addEventListener('pointerdown', (e) => { touch = e.pointerType !== 'mouse'; });
    p.addEventListener('click', (e) => { const first = touch && moving() && !p.hasAttribute('data-picked'); touch = false; if (first) { e.preventDefault(); pick(id); } });
  }

  return {
    /** Every picture while the landing page can be seen, and null when it no longer can. */
    show(v: High | null) {
      box.style.setProperty('--clear', (v?.clear ?? 0).toFixed(3));
      root.toggleAttribute('data-below', !v || v.clear < .02); root.toggleAttribute('data-taking', !!v?.taking);
      v?.at.forEach(([x, y], i) => { const s = places[i]!.style; s.left = s.top = '0'; s.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`; });
    },
    /** The 3D has gone: back to the places on the still picture. */
    rest() { box.style.removeProperty('--clear'); root.removeAttribute('data-below'); root.removeAttribute('data-taking'); for (const p of places) for (const k of ['left', 'top', 'translate']) p.style.removeProperty(k); },
    /** Left and right go round the places. True when the key was for them. */
    key(e: KeyboardEvent): boolean {
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!step) return false;
      const now = places.findIndex((p) => p.hasAttribute('data-picked')); e.preventDefault(); touch = false;
      one('a', places[(now + step + places.length) % places.length]!).focus({ preventScroll: true }); return true;
    },
  };
}
