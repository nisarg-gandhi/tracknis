// Joins the page and the 3D: reads the scroll, moves the calm follower, draws, and reports back.
import { Stage } from '../stage/stage';
import type { Layout } from '../scenes/types';
import { stops } from '../scenes/stops';
import type { CarDots } from '../dots/sample.worker';
import type { Pedals } from '../race/car';
import { Wheel, type Report } from '../race/wheel';
import { LENGTH, beside as at, lane, near0, ss } from '../world/circuit';
import { GARAGES, mark, room, type Garage } from '../world/garages';
import { AT, HOLD, LANDING, SECONDS, run as placeOn, share } from '../world/drive';
import type { Baked } from '../world/kit';
import { photo, signs } from '../world/signs';
import type { Plan } from '../world/trackside';
import { follow, placeOnPage, startFollow } from './progress';
import { Governor, PHONE_STEPS, STEPS } from './quality';

/** The landing page, while it is in the picture: how clear its words are, where the start line is on the page, and whether the visitor takes the wheel as soon as they are down. */
export interface High { clear: number; at: readonly [number, number]; taking: boolean }
export interface LapHandle { goTo(id: string): void; pause(): void; resume(): void; destroy(): void; wheel: WheelHandle }
/** The visitor drives. `take` starts from wherever the car is now, `leave` goes back to scrolling at the nearest stop. */
export interface WheelHandle { take(timed?: boolean): void; press(p: Pedals): void; timed(): void; free(): void; reset(): void; leave(to?: string): void;
  /** Into the driver's seat in a garage, from wherever the visitor is, and out of it again. Someone who came by scrolling goes on scrolling after it: from the pit lane on to the finish, from anywhere else back to where they were. */
  box(id: Garage): void; out(): void; /** What was pressed in the lap just finished. */ tape(): number[] | null }
/** `names` go on the gantries over the road, `more` on the wall of the workshop, `photos` on the wall next to it. */
export interface LapOptions { canvas: HTMLCanvasElement; stops: HTMLElement[]; names: Record<string, string>; more: string[]; photos: string[]; onStop(id: string): void; onProgress(p: number): void; onFail(reason: string): void;
  /** Every picture of the landing page, and null once the visitor is on the lap. */
  onHigh?(v: High | null): void;
  /** Every picture while the visitor drives, and null when they stop. */
  onWheel?(report: Report | null): void;
  /** Whether music plays. */
  playing?(): boolean;
  /** Where the visitor is when the live picture appears, if not where the page is. -1 is the landing page, which then arrives as dust. */
  from?: number }

const layoutNow = (): Layout => (innerHeight > innerWidth ? 'tall' : 'wide');
/** Hands work to a worker, away from the page's own thread. */
const ask = <A>(worker: Worker, message: unknown, move: Transferable[], signal: AbortSignal) => new Promise<A>((ok, no) => { worker.onmessage = e => ok(e.data); worker.onerror = e => no(new Error(e.message || 'worker')); signal.addEventListener('abort', () => no(signal.reason)); worker.postMessage(message, move); }).finally(() => worker.terminate());
const load = async (url: string, signal: AbortSignal) => { const answer = await fetch(url, { signal }); if (!answer.ok) throw new Error(`car model: ${answer.status}`); return answer.arrayBuffer(); };
/** The car model as dots, from outside or, with `near`, from the driver's seat. */
const carDots = (buf: ArrayBuffer, count: number, signal: AbortSignal, near?: ArrayBuffer) => ask<CarDots>(new Worker(new URL('../dots/sample.worker.ts', import.meta.url), { type: 'module' }), { buf, count, near }, near ? [buf, near] : [buf], signal);
/** The landing page's lap as dots. */
const dust = (thin: number, signal: AbortSignal) => ask<Float32Array>(new Worker(new URL('../world/landing.worker.ts', import.meta.url), { type: 'module' }), thin, [], signal);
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
  const read = () => { target = placeOnPage(tops, hold, LANDING.hold * innerHeight, scrollY); };
  const fit = () => { stage.resize(innerWidth, canvas.clientHeight || innerHeight, devicePixelRatio); };

  measure(); let f = startFollow(target), shown = '', raf = 0, last = 0, clock = 0, paused = false;
  const ptr = stage.shared.uPtr!.value; let push = 0;
  // the landing page is place -1. `under`: the stop the camera comes down to from there. `grown`: seconds since its dust began to fall. `after`: what to do once down
  let under = 0, grown = o.from === -1 ? 0 : LANDING.arrive, high = false, after: (() => void) | null = null;
  const id = (p: number) => (p < -.5 ? 'landing' : o.stops[p < 0 ? under : Math.round(p)]!.dataset.stop!);
  const leg = (p: number) => Math.min(o.stops.length - 2, Math.max(0, Math.floor(p)));
  const tell = () => { const p = f.phase === 'out' ? target : f.pos, at = id(p), i = leg(p); if (at !== shown) { shown = at; o.onStop(at); } o.onProgress(p < 0 ? (p < -.5 ? 0 : under) : i + share(i, p - i)); };
  /** The picture for where the visitor is now. */
  const picture = (fade: number) => {
    if (f.pos >= 0) { if (high) { high = false; o.onHigh?.(null); } stage.draw(f.pos, clock, fade); return; }
    const down = 1 - (1 - (1 + f.pos) ** 1.5) ** 1.5; // sets off gently and arrives gently
    stage.land(Math.min(1, grown / LANDING.arrive), down, under, clock, fade);
    high = true; o.onHigh?.({ clear: ss(LANDING.arrive - 1.5, LANDING.arrive, grown) * (1 - ss(0, .1, down)) * fade, at: stage.here, taking: !!after });
  };
  /** What the follower heads for. From the landing page one long scroll can reach far into the first drive, and back: it still comes down first, and only then drives. */
  const aim = () => (under && target >= 0 ? 0 : f.pos < 0 && target < 1.5 ? Math.min(target, f.pos + 1.3) : target < 0 && f.pos < 1.2 ? Math.max(target, f.pos - 1.3) : target);
  const pace = (to: number) => { const p = to < f.pos ? f.pos - 1e-6 : f.pos; return p < 0 ? LANDING.down : SECONDS[leg(p)]!; };
  /** Time of one picture, the better of two. */
  const work = (fade = f.fade) => { const one = () => (wheel ? stage.drive(wheel.view(), clock, 0, veil) : picture(fade)); return Math.min(stage.cost(one), stage.cost(one)); };

  // the visitor at the wheel. `guest`: they came to a garage by scrolling, and after it the lap goes on from there, or it goes back to where they were. `veil` is the short dip to black when the car is put somewhere else
  let wheel: Wheel | null = null, guest: 'along' | 'back' | null = null, veil = 1, cut: (() => void) | null = null;
  const dip = (then: () => void) => { bound = null; if (cut) { cut(); veil = Math.min(veil, .01); } cut = then; };
  /** The garage the visitor is about to be in, while the picture goes dark. `blind`: seconds the picture has waited for the driver's seat to arrive. */
  let bound: Garage | null = null, blind = 0;
  const seat = (w: Wheel, after: typeof guest = null) => { wheel = w; guest = after; o.onWheel?.(w.report()); };
  /** The car has left the garage and goes on along the scrolled lap, to the finish. */
  const rejoin = (w: Wheel) => {
    const c = w.car, s = near0(c.s) + LENGTH, last = AT.length - 2; let a = 0, b = 1; for (let n = 0; n < 30; n++) { const m = (a + b) / 2; if (placeOn(last, m) < s) a = m; else b = m; }
    const e = .01, pace = (placeOn(last, a + e) - placeOn(last, a - e)) / (2 * e); stage.handBack(c, clock); wheel = guest = null; under = 0; scrollTo({ top: tops[last + 1]!, behavior: 'instant' }); read(); f = { ...startFollow(last + a), vel: Math.min(1.2 / SECONDS[last]!, c.v / Math.max(1, pace)) }; shown = ''; o.onWheel?.(null);
  };
  /** The page has stayed where it was all along. */
  const goBack = () => dip(() => { wheel = guest = null; read(); f = startFollow(target); under = 0; shown = ''; o.onWheel?.(null); });
  /** Place on the map for a distance along the lap. */
  const mapped = (s: number) => { const u = ((s - AT[0]!) % LENGTH + LENGTH) % LENGTH + AT[0]!; let i = 0; while (i < 4 && u >= AT[i + 1]!) i++; return i + (u - AT[i]!) / ((i < 4 ? AT[i + 1]! : LENGTH + AT[0]!) - AT[i]!); };
  const hands: WheelHandle = {
    take(timed) {
      if (wheel) { if (timed) hands.timed(); return; }
      // from the landing page: down to the line first
      if (f.pos < 0 && !timed) { handle.goTo('start'); after = () => hands.take(); return; }
      const i = leg(f.pos), w = new Wheel(placeOn(i, f.pos - i), i >= 3), { x, z } = w.car;
      if (!timed && stage.takeOver(x, z)) seat(w); else dip(() => { stage.takeOver(); if (timed) w.timed(); seat(w); });
    },
    press(p) { if (wheel) wheel.press = p; },
    timed() { const w = wheel; if (w) dip(() => { w.timed(); stage.takeOver(); }); },
    free() { wheel?.free(); },
    reset() { const w = wheel; if (w) dip(() => { w.reset(); stage.takeOver(); }); },
    leave(to) {
      const w = wheel; if (!w) return; const c = w.view(), q = near0(c.s), named = o.stops.findIndex(e => e.dataset.stop === to), i = named >= 0 ? named : c.box ? 4 : [0, 1, 2, 3].reduce((a, b) => (Math.abs(near0(q - AT[b]!)) < Math.abs(near0(q - AT[a]!)) ? b : a));
      const top = to === 'landing'; dip(() => { wheel = null; scrollTo({ top: top ? 0 : tops[i]!, behavior: 'instant' }); read(); f = startFollow(top ? -1 : i); under = 0; shown = ''; o.onWheel?.(null); });
    },
    box(id) {
      const n = GARAGES.indexOf(id), w = wheel, there = !w && !cut && f.phase === 'drive' && Math.abs(f.pos - 4) < .02;
      // on the way there, or already in it
      if (bound === id || w?.stay?.garage === n && w.stay.part === 'still') return;
      dip(() => { bound = null; blind = 0; const v = w ?? new Wheel(AT[4]!, true); v.enter(n); stage.takeOver(); if (!w) seat(v, there ? 'along' : 'back'); }); bound = id;
    },
    out() { wheel?.leave(); },
    tape: () => (wheel?.phase === 'done' ? wheel.lap!.tape : null),
  };
  const buildAll = async () => { for (let i = 0; i < o.stops.length && !signal.aborted; i++) { stage.build(i); await new Promise(r => setTimeout(r)); } if (!signal.aborted) stage.cost(() => stage.land(1, 0, 0, 0, 0)); };

  function frame(now: number) {
    raf = requestAnimationFrame(frame); const ms = last ? now - last : 16.7; last = now; const dt = Math.min(ms / 1000, .1); clock += dt; stage.music = !!o.playing?.();
    if (cut) { veil -= dt / .22; if (veil <= 0) { veil = 0; const then = cut; cut = null; then(); } } else if (wheel?.stay && !stage.seated && (blind += dt) < 2.5) veil = 0; else veil = Math.min(1, veil + dt / .45);
    if (wheel) {
      const visiting = !!wheel.stay; wheel.advance(dt); if (visiting && !wheel.stay && guest === 'along') { rejoin(wheel); return; } if (guest === 'back' && !cut && wheel.stay?.part === 'out' && wheel.stay.t > 1.55) goBack(); const d = wheel.view(); o.onProgress(mapped(d.s)); o.onWheel?.(wheel.report());
      try { stage.drive(d, clock, dt, veil); } catch (e) { console.error(e); fail('error'); return; }
      const verdict = gov.frame(ms, work); if (verdict === 'give-up') fail('slow'); else if (verdict === 'changed') stage.quality(gov.now, devicePixelRatio);
      return;
    }
    if (f.pos < 0) grown += dt; const to = aim(); f = follow(f, to, dt, pace(to));
    if (under && f.pos >= 0 && target >= 0) { f = startFollow(under); under = 0; } else if (f.pos <= -1 && target < 0) under = 0;
    if (after && target !== 0) after = null; else if (after && f.pos > -.14) { const then = after; after = null; f = startFollow(0); then(); } // close enough: from here the camera glides behind the car by itself
    push += ((ptr.w ? 1 : 0) - push) * Math.min(1, dt * 5); ptr.z = push; tell();
    try { picture(f.fade * veil); } catch (e) { console.error(e); fail('error'); return; }
    const verdict = gov.frame(ms, work); if (verdict === 'give-up') fail('slow'); else if (verdict === 'changed') stage.quality(gov.now, devicePixelRatio);
  }
  const run = () => { if (!raf && !paused && !failed && !document.hidden) { last = 0; gov.rest(); raf = requestAnimationFrame(frame); } };
  function stop() { cancelAnimationFrame(raf); raf = 0; }

  let whole: Promise<ArrayBuffer>;
  try {
    stage.setStops(stops); fit(); stage.quality(gov.now, devicePixelRatio);
    const side = (async () => { const [s, photos] = await Promise.all([signs(o.names, o.more), Promise.all(o.photos.map(photo))]); board = { tall: false, thin: phone ? .7 : 1, signs: s, photos: photos.filter(p => !!p) }; return beside({ ...board, tall: layout === 'tall' }, signal); })();
    const model = load(base + 'lap/car.bin', signal); whole = model.then(b => b.slice(0)); whole.catch(() => {}); const [car, made, lap] = await Promise.all([model.then(b => carDots(b, phone ? 110000 : 190000, signal)), side, dust(phone ? .6 : 1, signal)]); if (signal.aborted) throw signal.reason; stage.setCar(car); stage.setTrackside(made); stage.setLanding(lap);
    // draw unseen until the moon has arrived too, then swap the still for the live picture
    const from = performance.now(); measure(); f = startFollow(o.from ?? target); await buildAll(); await new Promise<void>(done => { const wait = () => { picture(0); if (signal.aborted || stage.ready(Math.max(0, Math.round(f.pos))) || performance.now() - from > 4000) done(); else setTimeout(wait, 40); }; wait(); });
    if (failed) throw new Error('context lost while starting');
    // the first picture also warms everything up, so it does not count
    // on the landing page the start line is timed too: that picture comes next, and it holds more
    const next = () => (f.pos < 0 ? stage.cost(() => stage.draw(0, 0, 0)) : 0); next(); stage.cost(() => picture(0)); const quick = () => gov.begin(() => { stage.quality(gov.now, devicePixelRatio); return Math.max(next(), work(0)); });
    // something else may be keeping the computer busy just now, so a bad answer is checked again, for about five seconds, while the still picture shows
    let able = quick(); for (let n = 0; !able && n < 5; n++) { await new Promise(r => setTimeout(r, 900)); if (signal.aborted) throw signal.reason; if (failed) throw new Error('context lost while starting'); gov.step = 0; able = quick(); }
    if (!able) { fail('slow'); return { goTo() {}, pause() {}, resume() {}, destroy() { off.abort(); stage.dispose(); }, wheel: hands }; }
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
    wheel: hands,
    goTo(to) {
      const i = o.stops.findIndex(s => s.dataset.stop === to), here = f.phase === 'drive' && Number.isInteger(f.pos) ? f.pos : -1; after = null;
      // from the landing page the camera comes straight down to a place, and it goes back up the same way. The finish is seen from high up itself, so that one fades
      if (to === 'landing') { if (here > 0 && here < 5) { under = here; f = startFollow(0); } } else if (i >= 0 && f.pos <= -.999 && i < 5) under = i;
      if (to === 'landing' || i >= 0) { scrollTo({ top: i < 0 ? 0 : tops[i]!, behavior: 'instant' }); read(); }
      // the next project in a write-up: the drive rests, so the scene beside the text is changed at once
      if (paused && i >= 0 && !wheel) { f = startFollow(i); under = 0; tell(); picture(1); }
    },
    pause() { paused = true; stop(); }, resume() { paused = false; run(); },
    destroy() { failed = true; stop(); off.abort(); stage.dispose(); },
  };
  for (const s of o.stops) s.style.setProperty('--still', '0');
  if (document.documentElement.matches('[data-map], [data-panel]')) paused = true;
  picture(1); tell(); run();
  // what the driver sees in the garages comes last: nobody needs it before they are in one
  void Promise.all([whole, load(base + 'lap/seat.bin', signal)]).then(([b, near]) => carDots(b, phone ? 120000 : 210000, signal, near)).then(d => { if (!signal.aborted) stage.setSeat(d); }).catch(() => {});
  if (import.meta.env.PUBLIC_LAB) Object.assign(window, { lab: { stage, stop, hands, room, Wheel, wheel: () => wheel, left: (g: number) => mark(g) - near0(wheel!.car.s), aim: () => { const c = wheel!.car, [x, z] = at(c.s + 6, lane(c.s + 6, true)), a = Math.atan2(z - c.z, x - c.x) - c.a; return Math.max(-1, Math.min(1, Math.atan2(Math.sin(a), Math.cos(a)) * 3)); }, seconds: SECONDS, jump: (i: number) => { scrollTo(0, i < 0 ? 0 : tops[i]!); read(); f = startFollow(i); grown = LANDING.arrive; } } }); // only for tools/capture.mjs
  return handle;
}
