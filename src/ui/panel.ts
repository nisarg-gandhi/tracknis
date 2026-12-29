import { all, keepInside, moving, one, over, overlay, plain, root } from './dom';
import { isStop, type StopId } from '../data/stops';
import { pitShown } from './pit';

interface Saved { panel?: string; depth?: number; part?: string }

/**
 * A project write-up, the list of all projects or the pit lane over the scene. It shows the project page's own HTML and keeps the address bar right, so back,
 * forward, refresh and sharing work. `depth` counts the write-ups opened since the lap, for "Back to the track".
 * `garage` takes the car into a garage instead, and says false when there is no car yet.
 */
export function createPanel(home: string, goTo: (id: StopId) => void, garage: (id: string) => boolean) {
  /** Opened from the menu and not from its own stop: closing leaves the visitor where they were. */
  let visit = false, opener: HTMLElement | null = null;
  const box = one('.panel');
  const pages = new Map<string, Promise<{ html: string; title: string }>>();
  const title = document.title;
  let shown = '', asked = 0;
  box.addEventListener('scroll', () => box.classList.toggle('moved', box.scrollTop > 40));

  const PIT = 'pit-lane', LIST = 'work';
  const address = (slug: string) => `${home}${slug === PIT || slug === LIST ? '' : 'work/'}${slug}/`;
  const slugOf = (path: string) => (path === address(PIT) ? PIT : path === address(LIST) ? LIST : path.startsWith(`${home}work/`) ? path.slice(home.length + 5).replace(/\/$/, '') : '');
  /** The address of a stop; plain while the visitor drives, because the car is wherever they left it. */
  const stopAt = (slug: string) => (root.dataset.drive || !isStop(slug) ? home : `${home}#${slug}`);
  const saved = () => (history.state ?? {}) as Saved;

  function get(slug: string) {
    let page = pages.get(slug);
    if (!page) {
      page = fetch(address(slug)).then(async (r) => {
        if (!r.ok) throw new Error(`${r.status}`);
        const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
        return { html: all('[data-banner], [data-article]', doc).map((e) => e.outerHTML).join(''), title: doc.title };
      });
      page.catch(() => pages.delete(slug));
      pages.set(slug, page);
    }
    return page;
  }

  async function show(slug: string, push: boolean, part = '') {
    const mine = ++asked;
    try {
      const page = await get(slug);
      if (mine !== asked) return;
      if (push) over({ panel: slug, depth: (saved().depth ?? 0) + 1, part } satisfies Saved, address(slug) + (part && `#${part}`));
      const wasOpen = !box.hidden;
      box.innerHTML = page.html;
      box.prepend(one('.write-top', box)); // stays at the top, over the picture and over the text
      pitShown();
      box.hidden = false;
      box.classList.toggle('wide', slug === LIST);
      box.scrollTop = 0;
      document.title = page.title;
      if (!wasOpen) { overlay('panel', true); visit = !!part; } else if (part) visit = true;
      if (shown && shown !== slug && isStop(slug)) goTo(slug);
      shown = slug;
      const at = part && box.querySelector<HTMLElement>(`#${part}`);
      if (at) box.scrollTop = at.getBoundingClientRect().top - box.getBoundingClientRect().top - one('.write-top', box).offsetHeight + 24;
      one(at ? 'h2' : 'h1', at || box).focus({ preventScroll: true });
    } catch {
      if (mine === asked) location.assign(address(slug));
    }
  }

  function hide(giveBack = true) {
    asked++;
    if (box.hidden) return;
    const slug = shown, from = visit || slug === LIST || root.dataset.drive ? opener : null;
    shown = '';
    box.hidden = true;
    box.replaceChildren();
    document.title = title;
    overlay('panel', false);
    // After "back" the browser moves focus to the #place in the address, so give it back once that is done.
    if (giveBack) setTimeout(() => {
      if (!box.hidden) return;
      const back = from?.getClientRects().length ? from : from ? one('.mini') : document.querySelector<HTMLElement>(`main [data-read="${slug}"]:not([data-part])`);
      back?.focus({ preventScroll: true });
    });
  }

  let leaving = '';
  function back() {
    leaving = shown;
    const { depth } = saved();
    if (depth) history.go(-depth);
    else { history.replaceState(null, '', visit ? home : stopAt(leaving)); settle(); }
  }
  /** Makes the page match the address after back, forward or "Back to the track". */
  function settle() {
    const slug = history.state?.garage ? '' : slugOf(location.pathname);
    if (slug) { if (slug !== shown) show(slug, false, saved().part); return; }
    const from = leaving, stay = visit;
    leaving = '';
    hide();
    if (from && isStop(from) && !stay) {
      history.replaceState(null, '', stopAt(from));
      // The browser puts the old scroll position back just after this event.
      setTimeout(() => goTo(from));
    }
  }
  addEventListener('popstate', settle);

  document.addEventListener('click', (e) => {
    const link = (e.target as Element).closest<HTMLAnchorElement>('[data-read], [data-back]');
    if (!link || !plain(e)) return;
    if (link.matches('[data-back]')) { e.preventDefault(); back(); }
    else if (link.dataset.part && box.hidden && moving() && garage(link.dataset.part)) e.preventDefault();
    else if (moving() || !box.hidden) { e.preventDefault(); if (box.hidden) opener = link; if (link.dataset.read !== shown) show(link.dataset.read!, true, link.dataset.part); }
  });
  const early = (e: Event) => {
    const link = (e.target as Element).closest?.<HTMLElement>('[data-read]');
    if (link && moving()) get(link.dataset.read!).catch(() => {});
  };
  document.addEventListener('pointerover', early);
  document.addEventListener('focusin', early);

  return {
    hide,
    get isOpen() { return !box.hidden; },
    key(e: KeyboardEvent) {
      keepInside(e, box);
      if (e.key === 'Escape') { e.preventDefault(); back(); }
    },
  };
}
