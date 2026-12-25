// Music, photos and the big pictures. Works on the pit lane page and in the panel, so everything listens on the document.
import { all, plain } from './dom';
import { player } from './player';

let dock: HTMLElement | undefined;
function label() { for (const b of all('[data-music]')) { b.hidden = false; b.textContent = dock ? 'Stop music' : 'Play music'; } }
/** The player stays in a corner while the visitor drives on, and goes away completely when stopped. */
function music(address: string) {
  if (dock) { dock.remove(); dock = undefined; return label(); }
  dock = document.createElement('aside'); dock.className = 'dock'; dock.setAttribute('aria-label', 'Music');
  const frame = document.createElement('iframe'); frame.src = player(address); frame.title = 'Spotify player'; frame.allow = 'autoplay; encrypted-media'; frame.height = '80';
  const stop = document.createElement('button'); stop.type = 'button'; stop.className = 'btn'; stop.textContent = 'Stop'; stop.setAttribute('aria-label', 'Stop music');
  stop.addEventListener('click', () => { music(address); all('[data-music]')[0]?.focus(); });
  dock.append(frame, stop); document.body.append(dock); label();
}

let viewer: HTMLElement | undefined, from: HTMLElement | undefined;
function close() { viewer?.remove(); viewer = undefined; from?.focus({ preventScroll: true }); }
function look(at: HTMLAnchorElement) {
  const wall = at.closest('.photos'), photos = wall ? all<HTMLAnchorElement>('[data-photo]', wall) : [at], i = photos.indexOf(at);
  if (!viewer) {
    viewer = document.createElement('div'); viewer.className = 'viewer'; viewer.setAttribute('role', 'dialog'); viewer.setAttribute('aria-modal', 'true'); viewer.setAttribute('aria-label', wall ? 'Photo' : 'Picture');
    viewer.innerHTML = '<img alt=""><p aria-live="polite"></p><div class="row"><button class="btn" type="button" data-turn="-1">Previous</button><button class="btn" type="button" data-turn="1">Next</button><button class="btn" type="button" data-shut>Close</button></div>';
    document.body.append(viewer);
  }
  from = at;
  const img = viewer.querySelector('img')!; img.src = at.dataset.tall && innerHeight > innerWidth ? at.dataset.tall : at.href; img.alt = at.dataset.alt ?? at.dataset.photo!; viewer.querySelector('p')!.textContent = at.dataset.photo!;
  for (const b of all<HTMLButtonElement>('[data-turn]', viewer)) { b.hidden = photos.length < 2; b.onclick = () => turn(Number(b.dataset.turn)); }
  viewer.querySelector<HTMLElement>('[data-shut]')!.onclick = close;
  if (!viewer.contains(document.activeElement)) viewer.querySelector<HTMLElement>('[data-shut]')!.focus();
  function turn(step: number) { look(photos[(i + step + photos.length) % photos.length]!); }
  viewer.classList.toggle('whole', !wall); viewer.dataset.at = String(i);
}

document.addEventListener('click', (e) => {
  const on = e.target as Element, play = on.closest<HTMLElement>('button[data-music]'), pic = on.closest<HTMLAnchorElement>('[data-photo]');
  if (play) music(play.dataset.music!);
  else if (pic && plain(e)) { e.preventDefault(); look(pic); }
});
// Before the page's own keys: while a photo is open they belong to it.
document.addEventListener('keydown', (e) => {
  if (!viewer) return;
  const buttons = all<HTMLButtonElement>('button', viewer).filter((b) => !b.hidden), now = buttons.indexOf(document.activeElement as HTMLButtonElement);
  e.stopImmediatePropagation();
  if (e.key === 'Escape') { e.preventDefault(); close(); }
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); viewer.querySelector<HTMLElement>(`[data-turn="${e.key === 'ArrowLeft' ? -1 : 1}"]`)!.click(); }
  else if (e.key === 'Tab') { e.preventDefault(); buttons[(now + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length]!.focus(); }
}, true);
addEventListener('popstate', () => { if (viewer) { from = undefined; close(); } });
label();
/** Call after new pit lane content has been put on the page. */
export const pitShown = label;
