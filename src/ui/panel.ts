import { keepInside, moving, one, overlay, plain, root } from './dom';
import { isStop, type StopId } from '../data/stops';
import { pitShown } from './pit';

interface Saved { panel?: string; depth?: number }

/**
 * A project write-up or the pit lane over the scene. It shows the project page's own HTML and keeps the address bar right, so back,
 * forward, refresh and sharing work. `depth` counts the write-ups opened since the lap, for "Back to the track".
 */
export function createPanel(home: string, goTo: (id: StopId) => void) {
  const box = one('.panel');
  const pages = new Map<string, Promise<{ html: string; title: string }>>();
  const title = document.title;
  let shown = '', asked = 0;

  const PIT = 'pit-lane';
  const address = (slug: string) => `${home}${slug === PIT ? '' : 'work/'}${slug}/`;
  const slugOf = (path: string) => (path === address(PIT) ? PIT : path.startsWith(`${home}work/`) ? path.slice(home.length + 5).replace(/\/$/, '') : '');
  /** The address of a stop; plain while the visitor drives, because the car is wherever they left it. */
  const stopAt = (slug: string) => (root.dataset.drive ? home : `${home}#${slug}`);
  const saved = () => (history.state ?? {}) as Saved;

  function get(slug: string) {
    let page = pages.get(slug);
    if (!page) {
      page = fetch(address(slug)).then(async (r) => {
        if (!r.ok) throw new Error(`${r.status}`);
        const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
        return { html: one('[data-article]', doc).outerHTML, title: doc.title };
      });
      page.catch(() => pages.delete(slug));
      pages.set(slug, page);
    }
    return page;
  }

  async function show(slug: string, push: boolean) {
    const mine = ++asked;
    try {
      const page = await get(slug);
      if (mine !== asked) return;
      if (push) history.pushState({ panel: slug, depth: (saved().depth ?? 0) + 1 } satisfies Saved, '', address(slug));
      const wasOpen = !box.hidden;
      box.innerHTML = page.html;
      pitShown();
      box.hidden = false;
      box.scrollTop = 0;
      document.title = page.title;
      if (!wasOpen) overlay('panel', true);
      if (shown && isStop(slug)) goTo(slug);
      shown = slug;
      one('h1', box).focus({ preventScroll: true });
    } catch {
      if (mine === asked) location.assign(address(slug));
    }
  }

  function hide(giveBack = true) {
    asked++;
    if (box.hidden) return;
    const slug = shown;
    shown = '';
    box.hidden = true;
    box.replaceChildren();
    document.title = title;
    overlay('panel', false);
    // After "back" the browser moves focus to the #place in the address, so give it back once that is done.
    if (giveBack) setTimeout(() => {
      if (box.hidden) document.querySelector<HTMLElement>(`main [data-read="${slug}"]`)?.focus({ preventScroll: true });
    });
  }

  let leaving = '';
  function back() {
    leaving = shown;
    const { depth } = saved();
    if (depth) history.go(-depth);
    else { history.replaceState(null, '', stopAt(leaving)); settle(); }
  }
  /** Makes the page match the address after back, forward or "Back to the track". */
  function settle() {
    const slug = slugOf(location.pathname);
    if (slug) { if (slug !== shown) show(slug, false); return; }
    const from = leaving;
    leaving = '';
    hide();
    if (from && isStop(from)) {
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
    else if (moving() || !box.hidden) { e.preventDefault(); show(link.dataset.read!, true); }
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
