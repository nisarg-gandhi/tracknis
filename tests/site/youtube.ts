import type { Page } from '@playwright/test';

/** Stands in for YouTube: its script, and a player that does what it is told. `refuse` are songs it will not play. `window.film.at` is its volume. */
export const quiet = (page: Page, refuse = '') => page.route(/youtube(-nocookie)?\.com/, (r) => r.request().url().endsWith('/iframe_api') ? r.fulfill({ contentType: 'text/javascript', body: `
  window.YT = { Player: function (at, o) { const f = document.createElement('iframe'); f.src = o.host + '/embed/' + o.videoId; f.title = o.videoId; at.replaceWith(f); let id = o.videoId; const say = (data) => setTimeout(() => o.events.onStateChange({ data }), 5);
    const start = () => '${refuse}'.includes(id) ? setTimeout(() => o.events.onError({ data: 150 }), 5) : say(1);
    Object.assign(this, { playVideo: start, pauseVideo: () => say(2), loadVideoById: (x) => { id = f.title = x; start(); }, setVolume: (v) => { this.at = v; }, destroy: () => f.remove(), end: () => say(0) }); window.film = this; setTimeout(() => o.events.onReady({}), 30); } }; setTimeout(() => onYouTubeIframeAPIReady(), 5);` }) : r.fulfill({ contentType: 'text/html', body: '<title>player</title><button>Pause</button>' }));
