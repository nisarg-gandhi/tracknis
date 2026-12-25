// YouTube's own player, through the way in that YouTube offers to websites. Nothing of it loads before `open` is called.
// It plays out of sight, by Nisarg's choice, as on hxlfed.com. YouTube's rules ask for a player in view, so it may one day refuse to play here:
// https://developers.google.com/youtube/terms/required-minimum-functionality

export interface Film { playVideo(): void; pauseVideo(): void; loadVideoById(id: string): void; setVolume(percent: number): void; destroy(): void }
/** What the player reports: a song plays, rests, has ended, or may not be played here. */
export type Said = 'plays' | 'rests' | 'ended' | 'failed';
interface Api { Player: new (at: HTMLElement, options: object) => Film }

const page = window as unknown as { YT?: Api; onYouTubeIframeAPIReady?: () => void };
let api: Promise<Api> | undefined;
const load = () => api ??= new Promise<Api>((ok, no) => {
  page.onYouTubeIframeAPIReady = () => ok(page.YT!);
  const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.async = true; s.onerror = no; setTimeout(no, 10_000); document.head.append(s);
}).catch((e) => { api = undefined; throw e; });

/** Puts the player in place of `at`, with a song ready to play. */
export async function open(at: HTMLElement, id: string, hear: (what: Said) => void): Promise<Film> {
  const { Player } = await load();
  return new Promise((ok) => {
    const film: Film = new Player(at, {
      width: '100%', height: '100%', videoId: id, host: 'https://www.youtube-nocookie.com', playerVars: { controls: 0, disablekb: 1, playsinline: 1, rel: 0 },
      events: { onReady: () => ok(film), onError: () => hear('failed'), onStateChange: ({ data }: { data: number }) => { const what = ({ 0: 'ended', 1: 'plays', 2: 'rests' } as const)[data as 0]; if (what) hear(what); } },
    });
  });
}
