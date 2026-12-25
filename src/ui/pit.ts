// The music garage: songs, and a small player that stays while the visitor drives on. Works on the pit lane page and in the panel, so it listens on the document.
import { all, one, root } from './dom';
import { player } from './player';

const ICON = { play: 'M6 3.5v13l11-6.5z', pause: 'M5 3.5h3.6v13H5zM11.4 3.5H15v13h-3.6z', next: 'M4 3.5v13l9-6.5zM14 3.5h2.4v13H14z', stop: 'M4 4L16 16M16 4L4 16' };
const icon = (name: keyof typeof ICON) => `<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"${name === 'stop' ? ' class="thin"' : ''}><path d="${ICON[name]}"/></svg>`;
interface Song { id: string; name: string; src: string }
const songs: Song[] = [];
let sound: HTMLAudioElement | undefined, now: Song | undefined, dock: HTMLElement | undefined, failed = false;
const playing = () => !!sound && !sound.paused;

/** Makes every button say what it will do. */
function label() {
  for (const b of all('[data-song]')) {
    const { song, name, src } = b.dataset as { song: string; name: string; src: string }, mine = now?.id === song, on = mine && playing();
    if (!songs.some((s) => s.id === song)) songs.push({ id: song, name, src });
    b.hidden = false; b.innerHTML = icon(on ? 'pause' : 'play'); b.setAttribute('aria-label', `${on ? 'Pause' : 'Play'} ${name}`); b.closest('li')!.classList.toggle('on', mine);
  }
  for (const b of all('button[data-music]')) { b.hidden = false; b.textContent = dock && !now ? 'Stop my playlist' : 'Play my playlist'; }
  for (const p of all('.songs + .said')) p.textContent = failed ? 'That song can’t be played right now.' : '';
  if (dock && now) { const b = one('[data-dock="play"]', dock); b.innerHTML = icon(playing() ? 'pause' : 'play'); b.setAttribute('aria-label', playing() ? 'Pause music' : 'Play music'); one('p', dock).textContent = now.name; }
  // the record in the garage turns while this is on
  root.toggleAttribute('data-playing', playing() || !!dock && !now);
}
function open(html: string) { dock?.remove(); dock = document.createElement('aside'); dock.className = 'dock'; dock.setAttribute('aria-label', 'Music'); dock.innerHTML = html; document.body.append(dock); return dock; }

function play(song: Song) {
  if (!sound) {
    sound = new Audio();
    for (const e of ['play', 'pause']) sound.addEventListener(e, label);
    sound.addEventListener('ended', () => skip());
  }
  failed = false;
  if (now !== song) {
    if (!now) open(`<button type="button" data-dock="play"></button><p></p><button type="button" data-dock="next" aria-label="Next song">${icon('next')}</button><button type="button" data-dock="stop" aria-label="Stop music">${icon('stop')}</button>`);
    now = song; sound.src = song.src;
    if ('mediaSession' in navigator) { navigator.mediaSession.metadata = new MediaMetadata({ title: song.name }); navigator.mediaSession.setActionHandler('nexttrack', () => skip()); }
  }
  sound.play().catch((error: Error) => { if (error.name === 'AbortError' || now !== song) return; stop(); failed = true; label(); });
  label();
}
const skip = () => { if (now) play(songs[(songs.findIndex((s) => s.id === now!.id) + 1) % songs.length]!); };
function stop() { sound?.pause(); sound?.removeAttribute('src'); now = undefined; dock?.remove(); dock = undefined; label(); }

/** The visitor's own Spotify player, for a playlist. */
function spotify(address: string) {
  const was = dock && !now; stop(); if (was) return;
  open('<button class="btn" type="button" data-dock="stop" aria-label="Stop music">Stop</button>').classList.add('wide');
  const frame = document.createElement('iframe'); frame.src = player(address); frame.title = 'Spotify player'; frame.allow = 'autoplay; encrypted-media'; frame.height = '80'; dock!.prepend(frame); label();
}

document.addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLElement>('[data-song], [data-dock], button[data-music]'); if (!b) return;
  const { song, dock: what, music } = b.dataset;
  if (song) { const s = songs.find((x) => x.id === song)!; if (now === s && playing()) sound!.pause(); else play(s); }
  else if (music) spotify(music);
  else if (what === 'play') playing() ? sound!.pause() : play(now!);
  else if (what === 'next') skip();
  else { stop(); all('button[data-song]')[0]?.focus(); }
  // at the wheel the space bar is the brake, not this button
  if (root.dataset.drive) b.blur();
});
label();
/** Call after new pit lane content has been put on the page. */
export const pitShown = label;
