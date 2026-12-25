// The music garage: songs, and a small player that stays while the visitor drives on. Works on the pit lane page and in the panel, so it listens on the document.
// Songs come from YouTube (whole, no signing in) or are the pieces made for this site.
import { all, one, root } from './dom';
import { open as openFilm, type Film, type Said } from './youtube';

const ICON = { play: 'M6 3.5v13l11-6.5z', pause: 'M5 3.5h3.6v13H5zM11.4 3.5H15v13h-3.6z', next: 'M4 3.5v13l9-6.5zM14 3.5h2.4v13H14z', stop: 'M4 4L16 16M16 4L4 16' };
const icon = (name: keyof typeof ICON) => `<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"${name === 'stop' ? ' class="thin"' : ''}><path d="${ICON[name]}"/></svg>`;
/** `src` is the sound file of a piece made for this site. Without it the song is on YouTube, under its id. */
interface Song { id: string; name: string; src?: string }
const songs: Song[] = [];
let sound: HTMLAudioElement | undefined, now: Song | undefined, dock: HTMLElement | undefined, said = '';
/** YouTube's player, once it is there, the song it was given, and whether it plays. `lost` are songs in a row that would not play. */
let film: Film | undefined, given = '', filmPlays = false, lost = 0;
const playing = () => now?.src ? !!sound && !sound.paused : filmPlays;

/** Makes every button say what it will do. */
function label() {
  for (const b of all('[data-song]')) {
    const { song, name, src } = b.dataset as { song: string; name: string; src?: string }, mine = now?.id === song, on = mine && playing();
    if (!songs.some((s) => s.id === song)) songs.push({ id: song, name, src });
    b.hidden = false; b.innerHTML = icon(on ? 'pause' : 'play'); b.setAttribute('aria-label', `${on ? 'Pause' : 'Play'} ${name}`); b.closest('li')!.classList.toggle('on', mine);
  }
  for (const p of all('#music .said')) p.textContent = said;
  if (dock) { const b = one('[data-dock="play"]', dock); b.innerHTML = icon(playing() ? 'pause' : 'play'); b.setAttribute('aria-label', playing() ? 'Pause music' : 'Play music'); one('p', dock).textContent = now!.name; }
  // the record in the garage turns while this is on
  root.toggleAttribute('data-playing', playing());
}
function open(video: boolean) {
  dock?.remove(); dock = document.createElement('aside'); dock.className = video ? 'dock film' : 'dock'; dock.setAttribute('aria-label', 'Music');
  dock.innerHTML = `${video ? '<div class="screen"><i></i></div>' : ''}<div class="knobs"><button type="button" data-dock="play"></button><p></p><button type="button" data-dock="next" aria-label="Next song">${icon('next')}</button><button type="button" data-dock="stop" aria-label="Stop music">${icon('stop')}</button></div>`;
  document.body.append(dock); return dock;
}

function play(song: Song) {
  said = '';
  if (!!now?.src !== !!song.src || !dock) { stop(); open(!song.src); }
  if (song.src) playFile(song); else void playFilm(song);
  label();
}
function playFile(song: Song) {
  if (!sound) {
    sound = new Audio();
    for (const e of ['play', 'pause']) sound.addEventListener(e, label);
    sound.addEventListener('ended', () => skip());
  }
  if (now !== song) {
    now = song; sound.src = song.src!;
    if ('mediaSession' in navigator) { navigator.mediaSession.metadata = new MediaMetadata({ title: song.name }); navigator.mediaSession.setActionHandler('nexttrack', () => skip()); }
  }
  sound.play().catch((error: Error) => { if (error.name === 'AbortError' || now !== song) return; stop(); said = 'That song can’t be played right now.'; label(); });
}
async function playFilm(song: Song) {
  const again = now === song, mine = dock!; now = song;
  if (film) { if (again) film.playVideo(); else film.loadVideoById(given = song.id); return; }
  if (given) return; // it is on its way, and will start with whatever song is wanted by then
  given = song.id;
  try {
    const f = await openFilm(one('i', mine), given, (what) => { if (dock === mine) hear(what); });
    if (dock !== mine) { f.destroy(); return; }
    film = f; f.getIframe().title ||= 'YouTube player'; if (now!.id !== given) f.loadVideoById(given = now!.id);
  } catch { if (dock !== mine) return; stop(); said = 'YouTube can’t be reached right now.'; label(); }
}
function hear(what: Said) {
  if (what === 'plays') lost = 0;
  if (what === 'failed') {
    const name = now!.name; if (++lost >= songs.filter((s) => !s.src).length) { stop(); said = 'These songs can’t be played right now.'; } else { skip(); said = `${name} can’t be played here, so this is the next one.`; }
  } else if (what === 'ended') skip();
  filmPlays = what === 'plays'; label();
}
/** The next song of the same kind, and after the last one the first. */
const skip = () => { if (!now) return; const same = songs.filter((s) => !s.src === !now!.src); play(same[(same.indexOf(now) + 1) % same.length]!); };
function stop() { sound?.pause(); sound?.removeAttribute('src'); now = undefined; film?.destroy(); film = undefined; given = ''; filmPlays = false; said = ''; dock?.remove(); dock = undefined; label(); }

// a click inside YouTube's player takes the keys with it; at the wheel they go back to the car
addEventListener('blur', () => { setTimeout(() => { const f = document.activeElement; if (f instanceof HTMLIFrameElement && dock?.contains(f) && root.dataset.drive) { f.blur(); window.focus(); } }, 250); });

document.addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLElement>('[data-song], [data-dock]'); if (!b) return;
  const { song, dock: what } = b.dataset, toggle = (s: Song) => { if (now !== s || !playing()) play(s); else if (s.src) sound!.pause(); else film?.pauseVideo(); };
  if (song) toggle(songs.find((x) => x.id === song)!);
  else if (what === 'play') toggle(now!);
  else if (what === 'next') skip();
  else { const { id } = now!; stop(); all('button[data-song]').find((x) => x.dataset.song === id)?.focus(); }
  // at the wheel the space bar is the brake, not this button
  if (root.dataset.drive) b.blur();
});
label();
/** Call after new pit lane content has been put on the page. */
export const pitShown = label;
