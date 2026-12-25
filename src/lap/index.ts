// Joins the page and the 3D: reads the scroll, moves the calm follower, draws, and reports back.
import { Stage } from '../stage/stage';
import type { Layout } from '../scenes/types';
import { stops } from '../scenes/stops';
import type { CarDots } from '../dots/sample.worker';
import { HOLD, SECONDS, share } from '../world/drive';
import type { Baked } from '../world/kit';
import { photo, signs } from '../world/signs';
import type { Plan } from '../world/trackside';
import { follow, placeFromScroll, startFollow } from './progress';
import { Governor, PHONE_STEPS, STEPS } from './quality';

export interface LapHandle { goTo(id: string): void; pause(): void; resume(): void; destroy(): void }
/** `names` go on the gantries over the road, `more` on the wall of the workshop, `photos` on the wall next to it. */
export interface LapOptions { canvas: HTMLCanvasElement; stops: HTMLElement[]; names: Record<string, string>; more: string[]; photos: string[]; onStop(id: string): void; onProgress(p: number): void; onFail(reason: string): void }

const layoutNow = (): Layout => (innerHeight > innerWidth ? 'tall' : 'wide');
/** Hands work to a worker, away from the page's own thread. */
const ask = <A>(worker: Worker, message: unknown, move: Transferable[], signal: AbortSignal) => new Promise<A>((ok, no) => { worker.onmessage = e => ok(e.data); worker.onerror = e => no(new Error(e.message || 'worker')); signal.addEventListener('abort', () => no(signal.reason)); worker.postMessage(message, move); }).finally(() => worker.terminate());
/** The car model as dots. */
async function carDots(url: string, count: number, signal: AbortSignal) {
  const answer = await fetch(url, { signal }); if (!answer.ok) throw new Error(`car model: ${answer.status}`);
  const buf = await answer.arrayBuffer();
  return ask<CarDots>(new Worker(new URL('../dots/sample.worker.ts', import.meta.url), { type: 'module' }), { buf, count }, [buf], signal);
}
/** Everything that stands beside the road. */
const beside = (plan: Plan, signal: AbortSignal) => ask<Baked>(new Worker(new URL('../world/trackside.worker.ts', import.meta.url), { type: 'module' }), plan, [], signal);

export async function mountLap(o: LapOptions): Promise<LapHandle> {
  const phone = matchMedia('(pointer: coarse)').matches, base = import.meta.env.BASE_URL.replace(/\/?$/, '/'), off = new AbortController(), { signal } = off;
  let canvas = o.canvas;
  if (canvas.getContext('webgl2')?.isContextLost()) { const fresh = canvas.cloneNode() as HTMLCanvasElement; canvas.replaceWith(fresh); canvas = fresh; } // a lost canvas can not be used again
  let layout = layoutNow(); const stage = new Stage(canvas, layout, base), gov = new Governor(phone ? PHONE_STEPS : STEPS, phone ? 'phone' : 'laptop');
  let board: Plan | undefined, failed = false; const fail = (why: string) => { if (failed) return; failed = true; stop(); o.onFail(why); };
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fail('context'); }, { signal });

  let tops: number[] = [], hold = 0, target = 0;
  const measure = () => { tops = o.stops.map(s => s.offsetTop); hold = HOLD * innerHeight; read(); };
  const read = () => { target = placeFromScroll(tops, hold, scrollY); };
  const fit = () => { stage.resize(innerWidth, canvas.clientHeight || innerHeight, devicePixelRatio); };

  measure(); let f = startFollow(target), shown = '', raf = 0, last = 0, clock = 0, paused = false;
  const ptr = stage.shared.uPtr!.value; let push = 0;
  const id = (p: number) => o.stops[Math.round(p)]!.dataset.stop!;
  const leg = (p: number) => Math.min(o.stops.length - 2, Math.max(0, Math.floor(p)));
  const tell = () => { const p = f.phase === 'out' ? target : f.pos, at = id(p), i = leg(p); if (at !== shown) { shown = at; o.onStop(at); } o.onProgress(i + share(i, p - i)); };
  /** Time of one picture, the better of two. */
  const work = (fade = f.fade) => Math.min(stage.cost(f.pos, clock, fade), stage.cost(f.pos, clock, fade));
  const buildAll = async () => { for (let i = 0; i < o.stops.length && !signal.aborted; i++) { stage.build(i); await new Promise(r => setTimeout(r)); } };

  function frame(now: number) {
    raf = requestAnimationFrame(frame); const ms = last ? now - last : 16.7; last = now; const dt = Math.min(ms / 1000, .1); clock += dt;
    f = follow(f, target, dt, SECONDS[leg(target < f.pos ? f.pos - 1e-6 : f.pos)]); push += ((ptr.w ? 1 : 0) - push) * Math.min(1, dt * 5); ptr.z = push; tell();
    try { stage.draw(f.pos, clock, f.fade); } catch (e) { console.error(e); fail('error'); return; }
    const verdict = gov.frame(ms, work); if (verdict === 'give-up') fail('slow'); else if (verdict === 'changed') stage.quality(gov.now, devicePixelRatio);
  }
  const run = () => { if (!raf && !paused && !failed && !document.hidden) { last = 0; gov.rest(); raf = requestAnimationFrame(frame); } };
  function stop() { cancelAnimationFrame(raf); raf = 0; }

  try {
    stage.setStops(stops); fit(); stage.quality(gov.now, devicePixelRatio);
    const side = (async () => { const [s, photos] = await Promise.all([signs(o.names, o.more), Promise.all(o.photos.map(photo))]); board = { tall: false, thin: phone ? .7 : 1, signs: s, photos: photos.filter(p => !!p) }; return beside({ ...board, tall: layout === 'tall' }, signal); })();
    const [car, made] = await Promise.all([carDots(base + 'lap/car.bin', phone ? 110000 : 190000, signal), side]); if (signal.aborted) throw signal.reason; stage.setCar(car); stage.setTrackside(made);
    // draw unseen until the moon has arrived too, then swap the still for the live picture
    const from = performance.now(); measure(); f = startFollow(target); await buildAll(); await new Promise<void>(done => { const wait = () => { stage.draw(f.pos, 0, 0); if (signal.aborted || stage.ready(Math.round(f.pos)) || performance.now() - from > 4000) done(); else setTimeout(wait, 40); }; wait(); });
    if (failed) throw new Error('context lost while starting');
    // the first picture also warms everything up, so it does not count
    stage.cost(f.pos, 0, 0); if (!gov.begin(() => { stage.quality(gov.now, devicePixelRatio); return work(0); })) { fail('slow'); return { goTo() {}, pause() {}, resume() {}, destroy() { off.abort(); stage.dispose(); } }; }
  } catch (e) { off.abort(); stop(); stage.dispose(); throw e; }

  addEventListener('scroll', read, { passive: true, signal });
  addEventListener('resize', () => { const l = layoutNow(); if (l !== layout) { layout = l; stage.setStops(stops, l); void buildAll(); if (board) beside({ ...board, tall: l === 'tall' }, signal).then(b => { if (l === layout) stage.setTrackside(b); }).catch(() => {}); } fit(); requestAnimationFrame(measure); }, { signal });
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : run()), { signal });
  addEventListener('ui:overlay', e => ((e as CustomEvent<{ open: boolean }>).detail.open ? handle.pause() : handle.resume()), { signal });
  if (!phone) {
    addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const r = stage.renderer.getPixelRatio(); ptr.x = e.clientX * r; ptr.y = (innerHeight - e.clientY) * r; ptr.w = 1; }, { passive: true, signal });
    document.documentElement.addEventListener('pointerleave', () => { ptr.w = 0; }, { signal });
  }
  const handle: LapHandle = {
    goTo(to) { const i = o.stops.findIndex(s => s.dataset.stop === to); if (i < 0) return; scrollTo({ top: tops[i]!, behavior: 'instant' }); read(); },
    pause() { paused = true; stop(); }, resume() { paused = false; run(); },
    destroy() { failed = true; stop(); off.abort(); stage.dispose(); },
  };
  for (const s of o.stops) s.style.setProperty('--still', '0');
  if (document.documentElement.matches('[data-map], [data-panel]')) paused = true;
  stage.draw(f.pos, 0, 1); tell(); run();
  if (import.meta.env.PUBLIC_LAB) Object.assign(window, { lab: { stage, stop, seconds: SECONDS, jump: (i: number) => { scrollTo(0, tops[i]!); read(); f = startFollow(i); } } }); // only for tools/capture.mjs
  return handle;
}
