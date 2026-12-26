// The music: whole songs from YouTube, chosen in the music garage or from the record in the header. They play on while the visitor drives.
// Works on the pit lane page and in the panel, so it listens on the document.
import { SONGS } from '../data/songs';
import { all, one, root } from './dom';
import { open as openFilm, type Film, type Said } from './youtube';

const ICON = { play: 'M6 3.5v13l11-6.5z', pause: 'M5 3.5h3.6v13H5zM11.4 3.5H15v13h-3.6z' };
const icon = (name: keyof typeof ICON) => `<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="${ICON[name]}"/></svg>`;
type Song = (typeof SONGS)[number];
const disc = document.querySelector<HTMLElement>('.disc'), tunes = document.querySelector<HTMLElement>('.tunes');

/** The song that was chosen, whether it should play, and whether it can be heard. `said` is for when it can't. */
let now: Song | undefined, on = false, heard = false, said = '';
/** YouTube's player once it is there, and the song it was last given. */
let film: Film | undefined, opening = false, given = '';
/** An iPhone or iPad only lets a song start if the player was already there when the visitor tapped, and only from inside that tap. `locked`: no song has played there yet. */
const apple = /^iP/.test(navigator.platform) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); let locked = apple, began = 0;
const HELD = 'This browser held the song back. Please press play again.';
/** `resting`: a pause was asked for and has not happened yet. `lost`: songs in a row that would not play. */
let resting = false, lost = 0, late = 0;

/** Makes every button say what it will do. */
function label() {
  const what = (b: Element, mine: boolean, name: string) => { const goes = mine && on; (b.querySelector('i') ?? b).innerHTML = icon(goes ? 'pause' : 'play'); b.setAttribute('aria-label', `${goes ? 'Pause' : 'Play'} ${name}`); };
  for (const b of all('[data-song]')) {
    const s = SONGS.find((x) => x.id === b.dataset.song)!; b.hidden = false; what(b, s === now, `${s.name}, ${s.by}`); b.closest('li')!.classList.toggle('on', s === now);
  }
  for (const p of all('.said[data-music]')) if (p.textContent !== said) p.textContent = said;
  if (disc && tunes) {
    disc.hidden = false; disc.setAttribute('aria-label', on ? `Music. Now playing ${now!.name}, ${now!.by}` : 'Music');
    one('h2', tunes).textContent = now?.name ?? 'Music'; one('h2 + p', tunes).textContent = now?.by ?? `${SONGS.length} songs`; for (const b of all('[data-tune="play"]')) what(b, true, 'music');
    // beside the record: the song, pause and next
    if (now) { const song = one('.song', disc); song.hidden = one('.knobs').hidden = false; one('b', song).textContent = now.name; one('span', song).textContent = now.by; root.dataset.tuned = ''; }
  }
  // the record in the garage, and the one in the header, turn while this is on
  root.toggleAttribute('data-playing', on && heard);
}

let loud = 0, turning = 0;
/** Turns the volume up or down over half a second, like a hand on the knob. */
function fade(to: number, then?: () => void) {
  clearInterval(turning); const from = loud, start = performance.now();
  turning = window.setInterval(() => { const k = Math.min(1, (performance.now() - start) / 450); film?.setVolume(loud = Math.round(from + (to - from) * k)); if (k === 1) { clearInterval(turning); turning = 0; then?.(); } }, 40);
}

/** Brings the player in line with what was chosen. A song that can be heard fades out first. */
function settle() {
  if (!film || !now) return;
  const go = () => {
    if (!on) film!.pauseVideo();
    else { film!.setVolume(loud = 0); if (given === now!.id || locked) film!.playVideo(); if (given !== now!.id) film!.loadVideoById(given = now!.id); }
  };
  if (!heard) go(); else if (on && given === now.id) fade(100); else fade(0, go);
  clearTimeout(late); if (on) late = window.setTimeout(() => { if (!on || heard) return; on = false; said = HELD; label(); }, apple ? 5000 : 10_000);
}
async function play(song: Song) {
  now = song; on = true; resting = false; said = ''; label();
  if (film) settle(); else await fetchFilm(song.id); // while it is still on its way, it will start with whatever song is wanted by then
}
/** Puts YouTube's player on the page, out of sight, with a song ready. */
async function fetchFilm(id: string) {
  if (film || opening) return;
  opening = true; const box = document.createElement('div'); box.className = 'offstage'; box.inert = true; box.setAttribute('aria-hidden', 'true'); box.innerHTML = '<i></i>'; document.body.append(box);
  try { film = await openFilm(one('i', box), given = id, hear); settle(); } catch { box.remove(); if (on) said = 'The music can’t be reached right now.'; on = false; label(); }
  opening = false;
}
function pause() { on = false; resting = true; settle(); label(); }
/** The song after this one, or before it, round and round. */
const skip = (by = 1) => play(SONGS[((now ? SONGS.indexOf(now) + by : 0) + SONGS.length) % SONGS.length]!);

function hear(what: Said) {
  heard = what === 'plays';
  if (what === 'plays') { began = performance.now(); if (given === now?.id) locked = false; if (resting) { if (!turning) film?.pauseVideo(); } else { on = true; lost = 0; if (given === now?.id) fade(100); } }
  // paused by the keyboard's own music keys, or as was asked. Right after it began it was the browser
  else if (what === 'rests') { if (on && !resting && given === now?.id && performance.now() - began < 1200) said = HELD; on = on && given !== now?.id; resting = false; }
  else if (what === 'ended') { if (on) void skip(); }
  else if (on) {
    const { name } = now!;
    if (++lost >= SONGS.length) { on = false; lost = 0; said = 'These songs can’t be played right now.'; } else { void skip(); said = `${name} can’t be played here, so this is the next one.`; }
  }
  label();
}

/** Opens or closes the list under the record. */
function list(open: boolean, giveBack = false) {
  if (!disc || !tunes || tunes.hidden === !open) return;
  tunes.hidden = !open; disc.setAttribute('aria-expanded', String(open));
  if (open) { const at = tunes.querySelector<HTMLElement>('.on'), ol = one('ol', tunes); ol.scrollTop = at ? at.offsetTop - ol.offsetTop - 60 : 0; if (!root.dataset.drive) one('[data-tune="play"]', tunes).focus({ preventScroll: true }); } else if (giveBack) disc.focus({ preventScroll: true });
}
document.addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLElement>('[data-song], [data-tune]'); if (!b) return;
  const { song, tune } = b.dataset, toggle = (s: Song) => { if (now === s && on) pause(); else void play(s); };
  if (song) toggle(SONGS.find((s) => s.id === song)!);
  else if (tune === 'list') list(!!tunes?.hidden);
  else if (tune === 'play') toggle(now ?? SONGS[0]!);
  else void skip(tune === 'back' ? -1 : 1);
  // at the wheel the space bar is the brake, not this button
  if (root.dataset.drive) b.blur();
});
// anything else the visitor does puts the list away
addEventListener('pointerdown', (e) => { if (!(e.target as Element).closest?.('.tunes, .deck')) list(false); }, true);
addEventListener('ui:overlay', () => list(false));
document.addEventListener('keydown', (e) => {
  if (!tunes || tunes.hidden) return;
  if (e.key === 'Escape') { e.preventDefault(); list(false, !root.dataset.drive); } else if (root.dataset.drive && !['Tab', 'Enter', 'Shift'].includes(e.key) && !tunes.contains(document.activeElement)) list(false);
});
/** On an iPhone the player is fetched as soon as a list of songs comes into view, see `apple`. */
const eye = apple ? new IntersectionObserver((seen) => { if (seen.some((e) => e.isIntersecting)) void fetchFilm(SONGS[0]!.id); }) : null;
/** Call after new pit lane content has been put on the page. */
export const pitShown = () => { label(); if (eye) for (const e of all('.songs, .tunes')) eye.observe(e); };
pitShown();
