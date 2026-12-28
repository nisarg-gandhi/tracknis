// Joins the page and the 3D: reads the scroll, moves the calm follower, draws, and reports back.
import { Stage } from '../stage/stage';
import { breath } from '../stage/finish-pass';
import type { Layout } from '../scenes/types';
import { stops } from '../scenes/stops';
import type { CarDots } from '../dots/sample.worker';
import type { Pedals } from '../race/car';
import { Wheel, type Report } from '../race/wheel';
import { beside as at, lane, near0, ss } from '../world/circuit';
import { GARAGES, mark, room, type Garage } from '../world/garages';
import { AT, A_SCREEN, HOLD, LANDING, SECONDS, mapped, run as placeOn, share } from '../world/drive';
import type { Baked } from '../world/kit';
import { signs } from '../world/signs';
import type { Plan } from '../world/trackside';
import { follow, placeOnPage, startFollow } from './progress';
import { Pull, type Hand, type Sheet } from './pull';
import { Governor, PHONE_STEPS, STEPS } from './quality';

/** The landing page, while it is in the picture: how clear its words are, and whether the visitor takes the wheel as soon as the camera is behind the car. */
export interface High { clear: number; taking: boolean }
export interface LapHandle { goTo(id: string): void; pause(): void; resume(): void; destroy(): void; wheel: WheelHandle }
/** The visitor drives. `take` starts from wherever the car is now, `leave` goes back to scrolling at the nearest stop. */
export interface WheelHandle { take(timed?: boolean): void; press(p: Pedals): void; timed(): void; free(): void; reset(): void; leave(to?: string): void;
  /** Into the driver's seat in a garage, from wherever the visitor is, and out of it again. Someone who came by scrolling goes on scrolling after it: from the pit lane on to the finish, from anywhere else back to where they were. */
  box(id: Garage): void; out(): void; /** What was pressed in the lap just finished. */ tape(): number[] | null }
/** `names` go on the gantries over the road, `more` on the wall of the last garage. */
export interface LapOptions { canvas: HTMLCanvasElement; stops: HTMLElement[]; names: Record<string, string>; more: string[]; onStop(id: string): void; onProgress(p: number): void; onFail(reason: string): void;
  /** Every picture of the landing page, and null once the visitor is on the lap. */
  onHigh?(v: High | null): void;
  /** Every picture while the visitor drives, and null when they stop. */
  onWheel?(report: Report | null): void;
  /** Whether music plays. */
  playing?(): boolean;
  /** Where the visitor is when the live picture appears, if not where the page is. -1 is the landing page. */
  from?: number }

/** Pixels of the page for one pixel of a finger. */
const DRAG = 1.5;
const layoutNow = (): Layout => (innerHeight > innerWidth ? 'tall' : 'wide');
/** Hands work to a worker, away from the page's own thread. */
const ask = <A>(worker: Worker, message: unknown, move: Transferable[], signal: AbortSignal) => new Promise<A>((ok, no) => { worker.onmessage = e => ok(e.data); worker.onerror = e => no(new Error(e.message || 'worker')); signal.addEventListener('abort', () => no(signal.reason)); worker.postMessage(message, move); }).finally(() => worker.terminate());
const load = async (url: string, signal: AbortSignal) => { const answer = await fetch(url, { signal }); if (!answer.ok) throw new Error(`car model: ${answer.status}`); return answer.arrayBuffer(); };
/** The car model as dots, from outside or, with `near`, from the driver's seat. */
const carDots = (buf: ArrayBuffer, count: number, signal: AbortSignal, near?: ArrayBuffer) => ask<CarDots>(new Worker(new URL('../dots/sample.worker.ts', import.meta.url), { type: 'module' }), { buf, count, near }, near ? [buf, near] : [buf], signal);
/** The dust the track is made of on the way in. */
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
  /** Moves the page while the visitor scrolls. `put`: where it was last put. Anything else that moves it, a link or the bar at the side, ends that. */
  const pull = new Pull(); let put = -1; const place = (y: number) => placeOnPage(tops, hold, LANDING.hold * innerHeight, y), sheet = (): Sheet => ({ tops, hold, wait: LANDING.hold * innerHeight, second: innerHeight / A_SCREEN });
  const read = () => { if (pull.on && Math.abs(scrollY - put) < 2) return; pull.on = false; target = place(scrollY); };
  const haul = (now: number) => { pull.rest(f, sheet(), now); if (!pull.on) return; if (place(pull.y) !== target || Math.abs(pull.y - put) > .5) { scrollTo({ top: pull.y, behavior: 'instant' }); put = scrollY; } target = place(pull.y); };
  const measure = () => { tops = o.stops.map(s => s.offsetTop); hold = HOLD * innerHeight; pull.on = false; read(); };
  const fit = () => { stage.resize(innerWidth, canvas.clientHeight || innerHeight, devicePixelRatio); };

  measure(); let f = startFollow(target), shown = '', raf = 0, last = 0, clock = 0, paused = false;
  const ptr = stage.shared.uPtr!.value; let push = 0;
  // the landing page is place -1. `after`: what to do once the camera is behind the car
  let high = false, after: (() => void) | null = null;
  // the way in, once, when the page opens on the landing page: dust becomes the track while the rest still loads, and when all is there the camera dives down to the car. `grown`: seconds of the first, `down`: 0 to 1 of the second
  let way = (o.from ?? target) < -.5 ? { grown: 0, down: 0 } : null, loaded = false;
  const id = (p: number) => (p < -.5 ? 'landing' : o.stops[Math.max(0, Math.round(p))]!.dataset.stop!);
  const leg = (p: number) => Math.min(o.stops.length - 2, Math.max(0, Math.floor(p)));
  const tell = () => { const p = f.phase === 'out' ? target : f.pos, at = id(p), i = leg(p); if (at !== shown) { shown = at; o.onStop(at); } o.onProgress(p < 0 ? 0 : i + share(i, p - i)); };
  /** The picture for where the visitor is now. */
  const picture = (fade: number) => {
    if (f.pos >= 0) { way = null; if (high) { high = false; o.onHigh?.(null); } stage.draw(f.pos, clock, fade); return; }
    if (way) { stage.arrive(way.grown / LANDING.form, ss(0, 1, way.down), clock, fade); if (loaded) { high = true; o.onHigh?.({ clear: ss(.9, 1, way.down) * fade, taking: !!after }); } return; }
    const down = 1 - (1 - (1 + f.pos) ** 1.5) ** 1.5; // sets off gently and arrives gently
    stage.land(down, clock, fade);
    high = true; o.onHigh?.({ clear: (1 - ss(0, .1, down)) * fade, taking: !!after });
  };
  /** What the follower heads for. From the landing page one long scroll can reach far into the first drive, and back: it still goes round the car first, and only then drives. */
  const aim = () => (f.phase === 'out' ? target : f.pos < 0 && target < 1.5 ? Math.min(target, f.pos + 1.3) : target < 0 && f.pos < 1.2 ? Math.max(target, f.pos - 1.3) : target);
  const pace = (to: number) => { const p = to < f.pos ? f.pos - 1e-6 : f.pos; return p < 0 ? LANDING.down : SECONDS[leg(p)]!; };
  /** Time of one picture, the better of two. */
  const work = (fade = f.fade) => { const one = () => (wheel ? stage.drive(wheel.view(), clock, 0, veil) : picture(fade)); return Math.min(stage.cost(one), stage.cost(one)); };

  // the visitor at the wheel. `guest`: they came to a garage while scrolling, and after it they are back where they were. `veil` is the short dip to black when the car is put somewhere else
  let wheel: Wheel | null = null, guest = false, veil = 1, cut: (() => void) | null = null;
  const dip = (then: () => void) => { bound = null; if (cut) { cut(); veil = Math.min(veil, .01); } cut = then; };
  /** The garage the visitor is about to be in, while the picture goes dark. `blind`: seconds the picture has waited for the driver's seat to arrive. */
  let bound: Garage | null = null, blind = 0;
  const seat = (w: Wheel, visit = false) => { wheel = w; way = null; guest = visit; o.onWheel?.(w.report()); };
  /** The page has stayed where it was all along. */
  const goBack = () => dip(() => { wheel = null; guest = false; read(); f = startFollow(target); shown = ''; o.onWheel?.(null); });
  const hands: WheelHandle = {
    take(timed) {
      if (wheel) { if (timed) hands.timed(); return; }
      // from the landing page: round behind the car first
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
      const top = to === 'landing'; dip(() => { wheel = null; scrollTo({ top: top ? 0 : tops[i]!, behavior: 'instant' }); read(); f = startFollow(top ? -1 : i); shown = ''; o.onWheel?.(null); });
    },
    box(id) {
      const n = GARAGES.indexOf(id), w = wheel;
      // on the way there, or already in it
      if (bound === id || w?.stay?.garage === n && w.stay.part === 'still') return;
      dip(() => { bound = null; blind = 0; const v = w ?? new Wheel(AT[4]!, true); v.enter(n); stage.takeOver(); if (!w) seat(v, true); }); bound = id;
    },
    out() { wheel?.leave(); },
    tape: () => (wheel?.phase === 'done' ? wheel.lap!.tape : null),
  };
  const buildAll = async () => { if (way) await stage.prepare(); for (let i = 0; i < o.stops.length && !signal.aborted; i++) { stage.build(i); await breath(); } if (!signal.aborted) stage.cost(() => stage.land(0, 0, 0)); for (const d of [.45, .6, .8]) if (way && !signal.aborted) { await breath(); stage.cost(() => stage.arrive(1, d, 0, 0)); } };

  /** Changes the sharpness when it has to. That empties the canvas, so it comes before the picture is drawn. False when this device can't do it at all. */
  const smooth = (ms: number) => { const v = gov.frame(ms, work); if (v === 'changed') stage.quality(gov.now, devicePixelRatio); if (v === 'give-up') fail('slow'); return v !== 'give-up'; };
  function frame(now: number) {
    raf = requestAnimationFrame(frame); const ms = last ? now - last : 16.7; last = now; const dt = Math.min(ms / 1000, .1); clock += dt; stage.music = !!o.playing?.();
    if (cut) { veil -= dt / .22; if (veil <= 0) { veil = 0; const then = cut; cut = null; then(); } } else if (wheel?.stay && !stage.seated && (blind += dt) < 2.5) veil = 0; else veil = Math.min(1, veil + dt / .45);
    if (wheel) {
      wheel.advance(dt); if (guest && !cut && wheel.stay?.part === 'out' && wheel.stay.t > 1.55) goBack(); const d = wheel.view(); o.onProgress(mapped(d.s)); o.onWheel?.(wheel.report());
      if (!smooth(ms)) return; try { stage.drive(d, clock, dt, veil); } catch (e) { console.error(e); fail('error'); }
      return;
    }
    if (way) {
      // a slow picture while something loads holds the dust up, and does not make it jump. Whoever scrolls on gets there sooner
      const t = Math.min(dt, 1 / 30) * (loaded && target > -.98 ? 3 : 1); way.grown = Math.min(LANDING.form, way.grown + t); if (loaded && way.grown >= LANDING.form) way.down += t / LANDING.dive;
      if (way.down >= 1) way = null;
      if (!loaded) { try { picture(1); } catch (e) { console.error(e); fail('error'); } return; }
    }
    haul(now / 1000); const to = way && f.phase !== 'out' ? -1 : aim(); f = follow(f, to, dt, pace(to), pull.on); pull.see(f.pos, now / 1000);
    if (after && target !== 0) after = null; else if (after && f.pos > -.14) { const then = after; after = null; f = startFollow(0); then(); } // close enough: from here the camera glides behind the car by itself
    push += ((ptr.w ? 1 : 0) - push) * Math.min(1, dt * 5); ptr.z = push; tell();
    if (!smooth(ms)) return; try { picture(f.fade * veil); } catch (e) { console.error(e); fail('error'); }
  }
  const run = () => { if (!raf && !paused && !failed && !document.hidden) { last = 0; gov.rest(); raf = requestAnimationFrame(frame); } };
  function stop() { cancelAnimationFrame(raf); raf = 0; }

  // a phone can be turned at any time. While the page loads only the picture gets its new shape, and the loading below sees to the rest
  const turned = () => { const l = layoutNow(); if (loaded && l !== layout) { layout = l; stage.setStops(stops, l); void buildAll(); if (board) beside({ ...board, tall: l === 'tall' }, signal).then(b => { if (l === layout) stage.setTrackside(b); }).catch(() => {}); } fit(); requestAnimationFrame(measure); };
  addEventListener('resize', turned, { signal });

  let whole: Promise<ArrayBuffer>;
  try {
    stage.setStops(stops); fit(); stage.quality(gov.now, devicePixelRatio);
    if (way) { f = startFollow(-1); void dust(phone ? .6 : 1, signal).then(d => { if (signal.aborted) return; stage.setLanding(d); if (!loaded) run(); }).catch(() => {}); }
    const side = (async () => { board = { tall: false, thin: phone ? .7 : 1, signs: await signs(o.names, o.more) }; return beside({ ...board, tall: layout === 'tall' }, signal); })();
    const model = load(base + 'lap/car.bin', signal); whole = model.then(b => b.slice(0)); whole.catch(() => {}); const [car, made] = await Promise.all([model.then(b => carDots(b, phone ? 110000 : 190000, signal)), side]); if (signal.aborted) throw signal.reason; stage.setCar(car); stage.setTrackside(made);
    const upright = async () => { while (layoutNow() !== layout && !signal.aborted) { layout = layoutNow(); stage.setStops(stops, layout); fit(); stage.setTrackside(await beside({ ...board!, tall: layout === 'tall' }, signal)); } }; await upright();
    // draw unseen until the moon has arrived too, then swap the still for the live picture
    const from = performance.now(); measure(); if (way && target > -.5) { way = null; stop(); } f = startFollow(way ? -1 : o.from ?? target); await buildAll(); if (layoutNow() !== layout) { await upright(); await buildAll(); } await new Promise<void>(done => { const wait = () => { if (!way) picture(0); if (signal.aborted || stage.ready(Math.max(0, Math.round(f.pos))) || performance.now() - from > 4000) done(); else setTimeout(wait, 40); }; wait(); });
    if (failed) throw new Error('context lost while starting');
    // the first picture also warms everything up, so it does not count
    // on the landing page the picture that comes next is timed too
    const next = () => (f.pos < 0 ? stage.cost(() => stage.draw(0, 0, 0)) : 0); const here = () => { const one = () => (f.pos < 0 ? stage.land(0, clock, 0) : picture(0)); return Math.min(stage.cost(one), stage.cost(one)); };
    next(); await breath(); here(); await breath(); const quick = () => gov.begin(() => { stage.quality(gov.now, devicePixelRatio); return Math.max(next(), here()); });
    // something else may be keeping the computer busy just now, so a bad answer is checked again, for about five seconds, while the still picture or the dust shows
    let able = quick(); for (let n = 0; !able && n < 5; n++) { await new Promise(r => setTimeout(r, 900)); if (signal.aborted) throw signal.reason; if (failed) throw new Error('context lost while starting'); gov.step = 0; able = quick(); }
    if (!able) { fail('slow'); return { goTo() {}, pause() {}, resume() {}, destroy() { off.abort(); stage.dispose(); }, wheel: hands }; }
  } catch (e) { off.abort(); stop(); stage.dispose(); throw e; }

  addEventListener('scroll', read, { passive: true, signal });
  // Scrolling, by wheel, finger or key, goes through here while the car follows the page. A page that has been zoomed into, and the list of songs, scroll as usual
  const ours = (e: Event) => !wheel && !paused && !(e.target as Element | null)?.closest?.('.tunes') && (window.visualViewport?.scale ?? 1) < 1.01;
  const by = (d: number, hand: Hand) => { if (d && f.phase !== 'out' && !cut) pull.by(d, hand, scrollY, f.pos, sheet(), performance.now() / 1000); };
  addEventListener('wheel', e => { const lines = e.deltaMode; if (!ours(e) || e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; e.preventDefault(); by(e.deltaY * (lines === 1 ? 100 / 3 : lines === 2 ? innerHeight : 1), 'push'); }, { passive: false, signal });
  addEventListener('keydown', e => {
    const way = ({ ArrowDown: 1, PageDown: 1, ' ': e.shiftKey ? -1 : 1, ArrowUp: -1, PageUp: -1 } as Record<string, number>)[e.key]; if (!way || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || !ours(e) || e.key === ' ' && (e.target as Element).closest?.('a, button, input')) return;
    e.preventDefault(); e.key.startsWith('Arrow') ? by(way * 100, 'push') : by(way * innerHeight * .9, 'stretch');
  }, { signal });
  let finger: { x: number; y: number; drags: boolean } | null = null; const lift = () => { finger = null; pull.touch(false, performance.now() / 1000); };
  addEventListener('touchstart', e => { lift(); if (e.touches.length > 1 || !ours(e)) return; const { clientX: x, clientY: y } = e.touches[0]!; finger = { x, y, drags: false }; pull.touch(true, performance.now() / 1000); }, { passive: true, signal });
  addEventListener('touchmove', e => {
    if (!finger) return; const { clientX: x, clientY: y } = e.touches[0]!, d = finger.y - y;
    // sideways, or down at the very top to load the page again: that is for the browser
    if (!finger.drags && (!e.cancelable || Math.abs(x - finger.x) > Math.abs(d) || d < 0 && scrollY < 1)) { lift(); return; }
    e.preventDefault(); finger = { x, y, drags: true }; by(d * DRAG, 'drag');
  }, { passive: false, signal });
  for (const end of ['touchend', 'touchcancel']) addEventListener(end, lift, { passive: true, signal });
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : run()), { signal });
  addEventListener('ui:overlay', e => ((e as CustomEvent<{ open: boolean }>).detail.open ? handle.pause() : handle.resume()), { signal });
  if (!phone) {
    addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const r = stage.renderer.getPixelRatio(); ptr.x = e.clientX * r; ptr.y = (innerHeight - e.clientY) * r; ptr.w = 1; }, { passive: true, signal });
    document.documentElement.addEventListener('pointerleave', () => { ptr.w = 0; }, { signal });
  }
  const handle: LapHandle = {
    wheel: hands,
    goTo(to) {
      const i = o.stops.findIndex(s => s.dataset.stop === to); after = null;
      // the camera goes round the car between the landing page and the start. Everything else is too far away from there, so it fades
      if (to === 'landing' ? f.pos > .5 : i > 0 && f.pos < -.5) f = { ...f, phase: 'out' };
      if (to === 'landing' || i >= 0) { scrollTo({ top: i < 0 ? 0 : tops[i]!, behavior: 'instant' }); read(); }
      // the next project in a write-up: the drive rests, so the scene beside the text is changed at once
      if (paused && i >= 0 && !wheel) { f = startFollow(i); tell(); picture(1); }
    },
    pause() { paused = true; stop(); }, resume() { paused = false; run(); },
    destroy() { failed = true; stop(); off.abort(); stage.dispose(); },
  };
  for (const s of o.stops) s.style.setProperty('--still', '0');
  if (document.documentElement.matches('[data-map], [data-panel]')) { paused = true; stop(); }
  loaded = true; last = 0; gov.rest(); shown = ''; if (way && target > -.5) { way = null; f = startFollow(target); } picture(1); tell(); run(); if (layoutNow() !== layout) turned();
  // what the driver sees in the garages comes last: nobody needs it before they are in one
  void Promise.all([whole, load(base + 'lap/seat.bin', signal)]).then(([b, near]) => carDots(b, phone ? 120000 : 210000, signal, near)).then(d => { if (!signal.aborted) stage.setSeat(d); }).catch(() => {});
  if (import.meta.env.PUBLIC_LAB) Object.assign(window, { lab: { stage, stop, hands, room, Wheel, wheel: () => wheel, left: (g: number) => mark(g) - near0(wheel!.car.s), aim: () => { const c = wheel!.car, [x, z] = at(c.s + 6, lane(c.s + 6, true)), a = Math.atan2(z - c.z, x - c.x) - c.a; return Math.max(-1, Math.min(1, Math.atan2(Math.sin(a), Math.cos(a)) * 3)); }, seconds: SECONDS, pos: () => f.pos, jump: (i: number) => { scrollTo(0, i < 0 ? 0 : tops[i]!); read(); f = startFollow(i); way = null; } } }); // only for tools/capture.mjs
  return handle;
}
