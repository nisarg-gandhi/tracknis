// Spotify's own player, through the way in that Spotify offers to websites. Nothing of it loads before `open` is called.
// https://developer.spotify.com/documentation/embeds/references/iframe-api

interface Controller { play(): void; resume(): void; pause(): void; destroy(): void; addListener(event: string, f: (e: { data?: { isPaused?: boolean } }) => void): void }
interface Api { createController(at: HTMLElement, options: object, ready: (c: Controller) => void): void }

/** True for the address of a playlist, album or song. */
export const isSpotify = (address: string) => /^https:\/\/open\.spotify\.com\/(?:intl-\w+\/)?(playlist|album|track)\/\w+(?:\?.*)?$/.test(address);

let api: Promise<Api> | undefined;
const load = () => api ??= new Promise<Api>((ok, no) => {
  (window as unknown as { onSpotifyIframeApiReady: (a: Api) => void }).onSpotifyIframeApiReady = ok;
  const s = document.createElement('script'); s.src = 'https://open.spotify.com/embed/iframe-api/v1'; s.async = true; s.onerror = no; setTimeout(no, 10_000); document.head.append(s);
}).catch((e) => { api = undefined; throw e; });

/** Puts the player in place of `at` and starts it. `change` hears whether music plays. */
export async function open(at: HTMLElement, address: string, change: (playing: boolean) => void): Promise<Controller> {
  const a = await load(); if (!at.isConnected) throw new DOMException('closed again', 'AbortError');
  return new Promise((ok) => a.createController(at, { url: address, width: '100%', height: '100%', theme: 'dark' }, (c) => {
    c.addListener('ready', () => c.play()); c.addListener('playback_update', (e) => change(e.data?.isPaused === false)); ok(c);
  }));
}
export type { Controller };
