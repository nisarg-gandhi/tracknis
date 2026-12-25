// YouTube's own player, through the way in that YouTube offers to websites. Nothing of it loads before `open` is called.
// Its rules: the picture stays in view, at least 200 by 200, with nothing over it. https://developers.google.com/youtube/terms/required-minimum-functionality

export interface Film { playVideo(): void; pauseVideo(): void; loadVideoById(id: string): void; destroy(): void; getIframe(): HTMLIFrameElement }
/** What the player reports: a song plays, rests, has ended, or may not be shown here. */
export type Said = 'plays' | 'rests' | 'ended' | 'failed';
interface Api { Player: new (at: HTMLElement, options: object) => Film }

const page = window as unknown as { YT?: Api; onYouTubeIframeAPIReady?: () => void };
let api: Promise<Api> | undefined;
const load = () => api ??= new Promise<Api>((ok, no) => {
  page.onYouTubeIframeAPIReady = () => ok(page.YT!);
  const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.async = true; s.onerror = no; setTimeout(no, 10_000); document.head.append(s);
}).catch((e) => { api = undefined; throw e; });

/** Puts the player in place of `at` and starts the song. */
export async function open(at: HTMLElement, id: string, hear: (what: Said) => void): Promise<Film> {
  const { Player } = await load(); if (!at.isConnected) throw new DOMException('closed again', 'AbortError');
  return new Promise((ok) => {
    const film: Film = new Player(at, {
      width: '100%', height: '100%', videoId: id, host: 'https://www.youtube-nocookie.com', playerVars: { autoplay: 1, controls: 0, disablekb: 1, playsinline: 1, rel: 0 },
      events: { onReady: () => { film.playVideo(); ok(film); }, onError: () => hear('failed'), onStateChange: ({ data }: { data: number }) => { const what = ({ 0: 'ended', 1: 'plays', 2: 'rests' } as const)[data as 0]; if (what) hear(what); } },
    });
  });
}
