// The music garage: songs, and a small player that stays while the visitor drives on. Works on the pit lane page and in the panel, so it listens on the document.
import { all, one, root } from './dom';
import { open as openSpotify, type Controller } from './spotify';

const ICON = { play: 'M6 3.5v13l11-6.5z', pause: 'M5 3.5h3.6v13H5zM11.4 3.5H15v13h-3.6z', next: 'M4 3.5v13l9-6.5zM14 3.5h2.4v13H14z', stop: 'M4 4L16 16M16 4L4 16' };
const icon = (name: keyof typeof ICON) => `<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"${name === 'stop' ? ' class="thin"' : ''}><path d="${ICON[name]}"/></svg>`;
interface Song { id: string; name: string; src: string }
const songs: Song[] = [];
let sound: HTMLAudioElement | undefined, now: Song | undefined, dock: HTMLElement | undefined, failed = '';
/** Spotify's player, once it is there, and whether it plays. */
let spotify: Controller | undefined, spotifyPlays = false;
const playing = () => now ? !!sound && !sound.paused : spotifyPlays;

/** Makes every button say what it will do. */
function label() {
  for (const b of all('[data-song]')) {
    const { song, name, src } = b.dataset as { song: string; name: string; src: string }, mine = now?.id === song, on = mine && playing();
    if (!songs.some((s) => s.id === song)) songs.push({ id: song, name, src });
    b.hidden = false; b.innerHTML = icon(on ? 'pause' : 'play'); b.setAttribute('aria-label', `${on ? 'Pause' : 'Play'} ${name}`); b.closest('li')!.classList.toggle('on', mine);
  }
  for (const b of all('button[data-music]')) { b.hidden = false; b.textContent = dock && !now ? 'Close Spotify' : 'Play from Spotify'; }
  for (const p of all('#music .said')) p.textContent = failed;
  if (dock) { const b = one('[data-dock="play"]', dock); b.innerHTML = icon(playing() ? 'pause' : 'play'); b.setAttribute('aria-label', playing() ? 'Pause music' : 'Play music'); if (now) one('p', dock).textContent = now.name; }
  // the record in the garage turns while this is on
  root.toggleAttribute('data-playing', playing());
}
function open(html: string) { dock?.remove(); dock = document.createElement('aside'); dock.className = 'dock'; dock.setAttribute('aria-label', 'Music'); dock.innerHTML = html; document.body.append(dock); return dock; }

function play(song: Song) {
  if (!sound) {
    sound = new Audio();
    for (const e of ['play', 'pause']) sound.addEventListener(e, label);
    sound.addEventListener('ended', () => skip());
  }
  failed = '';
  if (now !== song) {
    if (!now) { if (dock) stop(); open(`<button type="button" data-dock="play"></button><p></p><button type="button" data-dock="next" aria-label="Next song">${icon('next')}</button><button type="button" data-dock="stop" aria-label="Stop music">${icon('stop')}</button>`); }
    now = song; sound.src = song.src;
    if ('mediaSession' in navigator) { navigator.mediaSession.metadata = new MediaMetadata({ title: song.name }); navigator.mediaSession.setActionHandler('nexttrack', () => skip()); }
  }
  sound.play().catch((error: Error) => { if (error.name === 'AbortError' || now !== song) return; stop(); failed = 'That song can’t be played right now.'; label(); });
  label();
}
const skip = () => { if (now) play(songs[(songs.findIndex((s) => s.id === now!.id) + 1) % songs.length]!); };
function stop() { sound?.pause(); sound?.removeAttribute('src'); now = undefined; spotify?.destroy(); spotify = undefined; spotifyPlays = false; failed = ''; dock?.remove(); dock = undefined; label(); }

/** Songs from Spotify, in Spotify's own player. Pressed again, it closes. */
async function playlist(address: string) {
  const was = dock && !now; stop(); if (was) return;
  const mine = open(`<div class="spotify"><i></i></div><button type="button" data-dock="play"></button><button type="button" data-dock="stop" aria-label="Stop music">${icon('stop')}</button>`); mine.classList.add('wide'); label();
  try {
    const c = await openSpotify(one('i', mine), address, (on) => { if (dock === mine && on !== spotifyPlays) { spotifyPlays = on; label(); } });
    if (dock !== mine) { c.destroy(); return; }
    spotify = c; one('iframe', mine).title = 'Spotify player';
  } catch { if (dock !== mine) return; stop(); failed = 'Spotify can’t be reached right now.'; label(); }
}
// a click inside Spotify's player takes the keys with it; at the wheel they go back to the car
addEventListener('blur', () => { setTimeout(() => { const f = document.activeElement; if (f instanceof HTMLIFrameElement && dock?.contains(f) && root.dataset.drive) { f.blur(); window.focus(); } }, 250); });

document.addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLElement>('[data-song], [data-dock], button[data-music]'); if (!b) return;
  const { song, dock: what, music } = b.dataset;
  if (song) { const s = songs.find((x) => x.id === song)!; if (now === s && playing()) sound!.pause(); else play(s); }
  else if (music) void playlist(music);
  else if (what === 'play') now ? (playing() ? sound!.pause() : play(now)) : (playing() ? spotify?.pause() : spotify?.resume());
  else if (what === 'next') skip();
  else { const back = now ? 'button[data-song]' : 'button[data-music]'; stop(); all(back)[0]?.focus(); }
  // at the wheel the space bar is the brake, not this button
  if (root.dataset.drive) b.blur();
});
label();
/** Call after new pit lane content has been put on the page. */
export const pitShown = label;
