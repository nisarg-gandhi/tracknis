// Joins the page and the 3D: reads the scroll, moves the calm follower, draws, and reports back.
import { Stage } from '../stage/stage';
import type { Layout, StopScene } from '../scenes/types';
import { start } from '../scenes/start'; import { servingLabs } from '../scenes/serving-labs'; import { stylelens } from '../scenes/stylelens';
import { cifarDiffusion } from '../scenes/cifar-diffusion'; import { moonCrossing } from '../scenes/moon-crossing'; import { finish } from '../scenes/finish';
import type { CarDots } from '../dots/sample.worker';
import { follow, placeFromScroll, startFollow } from './progress';
import { Governor, PHONE_STEPS, STEPS } from './quality';

export interface LapHandle { goTo(id: string): void; pause(): void; resume(): void; destroy(): void }
export interface LapOptions { canvas: HTMLCanvasElement; stops: HTMLElement[]; onStop(id: string): void; onProgress(p: number): void; onFail(reason: string): void }

const layoutNow = (): Layout => (innerHeight > innerWidth ? 'tall' : 'wide');
const scenes = (layout: Layout) => (shared: Stage['shared']): StopScene[] => [start(layout), servingLabs(layout, shared), stylelens(layout, shared), cifarDiffusion(layout, shared), moonCrossing(layout), finish(layout, shared)];

/** Turns the car model into dots, away from the page's own thread. */
async function carDots(url: string, count: number, signal: AbortSignal): Promise<CarDots> {
  const answer = await fetch(url, { signal }); if (!answer.ok) throw new Error(`car model: ${answer.status}`);
  const buf = await answer.arrayBuffer(), worker = new Worker(new URL('../dots/sample.worker.ts', import.meta.url), { type: 'module' });
  try { return await new Promise((ok, no) => { worker.onmessage = e => ok(e.data); worker.onerror = e => no(new Error(e.message || 'worker')); signal.addEventListener('abort', () => no(signal.reason)); worker.postMessage({ buf, count }, [buf]); }); } finally { worker.terminate(); }
}

export async function mountLap(o: LapOptions): Promise<LapHandle> {
  const phone = matchMedia('(pointer: coarse)').matches, base = import.meta.env.BASE_URL.replace(/\/?$/, '/'), off = new AbortController(), { signal } = off;
  let canvas = o.canvas;
  if (canvas.getContext('webgl2')?.isContextLost()) { const fresh = canvas.cloneNode() as HTMLCanvasElement; canvas.replaceWith(fresh); canvas = fresh; } // a lost canvas can not be used again
  let layout = layoutNow(); const stage = new Stage(canvas, layout, base), gov = new Governor(phone ? PHONE_STEPS : STEPS, phone ? 'phone' : 'laptop');
  let failed = false; const fail = (why: string) => { if (failed) return; failed = true; stop(); o.onFail(why); };
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fail('context'); }, { signal });

  let tops: number[] = [], hold = 0, target = 0;
  const measure = () => { tops = o.stops.map(s => s.offsetTop); hold = (tops[1]! - tops[0]!) / 4; read(); }; // text stays pinned for the first quarter of a leg
  const read = () => { target = placeFromScroll(tops, hold, scrollY); };
  const fit = () => { stage.resize(innerWidth, canvas.clientHeight || innerHeight, devicePixelRatio); };

  measure(); let f = startFollow(target), shown = '', raf = 0, last = 0, clock = 0, paused = false, warm = -1, idle = 0;
  const ptr = stage.shared.uPtr!.value; let push = 0;
  const id = (p: number) => o.stops[Math.round(p)]!.dataset.stop!;
  const tell = () => { const at = id(f.phase === 'out' ? target : f.pos); if (at !== shown) { shown = at; o.onStop(at); } o.onProgress(f.phase === 'out' ? target : f.pos); };
  const later = window.requestIdleCallback ?? ((g: () => void) => window.setTimeout(g, 120)), dropLater = window.cancelIdleCallback ?? window.clearTimeout;
  /** While a stop is at rest, get the road ahead and behind ready. */
  const warmUp = () => { const i = Math.round(f.pos); if (warm === i || f.vel || f.phase !== 'drive') return; warm = i; dropLater(idle); const todo = [i, i - 1].filter(j => j >= 0 && j < o.stops.length - 1); const next = () => { const j = todo.shift(); if (j === undefined || signal.aborted) return; stage.prepare(j); idle = later(next); }; idle = later(next); };

  /** Time of one picture, the better of two. */
  const work = (fade = f.fade) => Math.min(stage.cost(f.pos, clock, fade), stage.cost(f.pos, clock, fade));
  const buildAll = async () => { for (let i = 0; i < o.stops.length && !signal.aborted; i++) { stage.build(i); await new Promise(r => setTimeout(r)); } stage.prepare(Math.round(f.pos)); };

  function frame(now: number) {
    raf = requestAnimationFrame(frame); const ms = last ? now - last : 16.7; last = now; const dt = Math.min(ms / 1000, .1); clock += dt;
    f = follow(f, target, dt); push += ((ptr.w ? 1 : 0) - push) * Math.min(1, dt * 5); ptr.z = push; tell();
    try { stage.draw(f.pos, clock, f.fade); } catch (e) { console.error(e); fail('error'); return; }
    warmUp(); const verdict = gov.frame(ms, work); if (verdict === 'give-up') fail('slow'); else if (verdict === 'changed') stage.quality(gov.now, devicePixelRatio);
  }
  const run = () => { if (!raf && !paused && !failed && !document.hidden) { last = 0; gov.rest(); raf = requestAnimationFrame(frame); } };
  function stop() { cancelAnimationFrame(raf); raf = 0; }

  try {
    stage.setStops(scenes(layout)); fit(); stage.quality(gov.now, devicePixelRatio);
    const car = await carDots(base + 'lap/car.bin', phone ? 110000 : 190000, signal); stage.setCar(car);
    // draw unseen until the moon has arrived too, then swap the still for the live picture
    const from = performance.now(); measure(); f = startFollow(target); await buildAll(); await new Promise<void>(done => { const wait = () => { stage.draw(f.pos, 0, 0); if (signal.aborted || stage.ready(Math.round(f.pos)) || performance.now() - from > 4000) done(); else setTimeout(wait, 40); }; wait(); });
    if (failed) throw new Error('context lost while starting');
    // the first picture also warms everything up, so it does not count
    stage.cost(f.pos, 0, 0); if (!gov.begin(() => { stage.quality(gov.now, devicePixelRatio); return work(0); })) { fail('slow'); return { goTo() {}, pause() {}, resume() {}, destroy() { off.abort(); stage.dispose(); } }; }
  } catch (e) { off.abort(); stop(); stage.dispose(); throw e; }

  addEventListener('scroll', read, { passive: true, signal });
  addEventListener('resize', () => { const l = layoutNow(); if (l !== layout) { layout = l; stage.setStops(scenes(l), l); warm = -1; void buildAll(); } fit(); requestAnimationFrame(measure); }, { signal });
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : run()), { signal });
  addEventListener('ui:overlay', e => ((e as CustomEvent<{ open: boolean }>).detail.open ? handle.pause() : handle.resume()), { signal });
  if (!phone) {
    addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const r = stage.renderer.getPixelRatio(); ptr.x = e.clientX * r; ptr.y = (innerHeight - e.clientY) * r; ptr.w = 1; }, { passive: true, signal });
    document.documentElement.addEventListener('pointerleave', () => { ptr.w = 0; }, { signal });
  }
  const handle: LapHandle = {
    goTo(to) { const i = o.stops.findIndex(s => s.dataset.stop === to); if (i < 0) return; scrollTo({ top: tops[i]!, behavior: 'instant' }); read(); },
    pause() { paused = true; stop(); }, resume() { paused = false; run(); },
    destroy() { failed = true; stop(); off.abort(); dropLater(idle); stage.dispose(); },
  };
  for (const s of o.stops) s.style.setProperty('--still', '0');
  if (document.documentElement.matches('[data-map], [data-panel]')) paused = true;
  stage.draw(f.pos, 0, 1); tell(); run();
  return handle;
}
