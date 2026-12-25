import type { WheelHandle } from '../lap/index';
import type { Report } from '../race/wheel';
import { STOPS, isStop, type StopId } from '../data/stops';
import { all, isOpen, moving, one, root } from './dom';
import { outline } from './outline';
import { progressAt, scrollAt, settle, textOpacity } from './progress';

interface LapHandle { goTo(id: string): void; pause(): void; resume(): void; destroy(): void; wheel?: WheelHandle }
interface LapOptions {
  canvas: HTMLCanvasElement;
  stops: HTMLElement[];
  onStop(id: string): void;
  names: Record<string, string>;
  more: string[];
  photos: string[];
  onProgress(p: number): void;
  onFail(reason: string): void;
  onWheel(report: Report | null): void;
  playing(): boolean;
  from?: number;
}
type LapModule = { mountLap(o: LapOptions): Promise<LapHandle> };

// A glob, so the site still builds when the 3D is not there.
// The tests build with PUBLIC_LAP=test and put their own stand-in on the window.
const load = import.meta.env.PUBLIC_LAP === 'test'
  ? (window as { testLap?: () => Promise<LapModule> }).testLap
  : Object.values(import.meta.glob<LapModule>('../lap/index.ts'))[0];

/** The page as a lap: which stop we are at, how far along, text fades, and the 3D when it is running. */
export function createLap(failed: (reason: string) => void, wheel: (report: Report | null) => void, ready: () => void) {
  const stops = all<HTMLElement>('[data-stop]');
  const draw = outline();
  let tops: number[] = [], place = 0, current: StopId = 'start', handle: LapHandle | undefined, run = 0, queued = false, moved = 0;

  const measure = () => { tops = stops.map((s) => s.offsetTop); };

  function setCurrent(id: StopId) {
    // The address names a stop only while the visitor is there, so a reload later does not go back to it. Waits, because places change quickly after a jump.
    if (id !== current) {
      clearTimeout(moved);
      moved = window.setTimeout(() => {
        const named = location.hash.slice(1);
        if (moving() && !isOpen() && isStop(named) && named !== current) history.replaceState(history.state, '', location.pathname + location.search);
      }, 1200);
    }
    current = id;
    root.dataset.now = id;
    for (const s of stops) s.toggleAttribute('data-current', s.dataset.stop === id);
    // On the map, the finish is the start line.
    const spot = id === 'finish' ? 'start' : id;
    for (const li of all('.stops li')) {
      const here = li.dataset.at === spot;
      li.toggleAttribute('data-here', here);
      const a = one('a', li), note = li.querySelector<HTMLElement>('.here-note');
      here ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current');
      if (note) note.hidden = !here;
    }
  }

  function update() {
    queued = false;
    if (moving()) {
      place = progressAt(scrollY, tops);
      stops.forEach((s, i) => s.style.setProperty('--text', textOpacity((scrollY - tops[i]!) / innerHeight).toFixed(3)));
      if (handle) return;
      draw(settle(place));
      setCurrent(STOPS[Math.round(place)]!);
    } else {
      // The still version: the section that has reached the upper part of the window.
      let i = 0;
      stops.forEach((s, j) => { if (s.offsetParent && s.getBoundingClientRect().top < innerHeight * 0.45) i = j; });
      if (scrollY + innerHeight >= root.scrollHeight - 2) i = stops.length - 1;
      place = i;
      draw(i);
      setCurrent(STOPS[i]!);
    }
  }
  const later = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };

  addEventListener('scroll', later, { passive: true });
  addEventListener('resize', () => {
    const before = tops, p = place;
    measure();
    // Turning a phone changes every height. Stay at the same place on the lap.
    if (moving() && before.some((t, i) => t !== tops[i])) scrollTo({ top: scrollAt(p, tops), behavior: 'instant' });
    later();
  });

  function jump(id: StopId) {
    const i = STOPS.indexOf(id), s = stops[i]!;
    if (moving()) scrollTo({ top: tops[i]!, behavior: 'instant' });
    else if (id === 'start') scrollTo({ top: 0, behavior: 'instant' });
    else s.scrollIntoView({ behavior: 'instant' });
    update();
  }

  /** `from`: where the car waits, if not where the page is. */
  async function mount(from?: number) {
    if (!load || handle) return;
    const mine = ++run;
    try {
      const { mountLap } = await load();
      if (mine !== run || !moving()) return;
      const canvas = one<HTMLCanvasElement>('#lap');
      const made = await mountLap({
        canvas, ...JSON.parse(canvas.dataset.signs!),
        stops,
        from,
        onStop: (id) => { if (mine === run && isStop(id)) setCurrent(id); },
        onProgress: (p) => { if (mine === run) draw(p); },
        onFail: (reason) => { if (mine === run) failed(reason); },
        playing: () => root.hasAttribute('data-playing'),
        onWheel: (report) => { if (mine === run) wheel(report); },
      });
      if (mine !== run) return made.destroy();
      handle = made;
      root.dataset.lap = 'live';
      ready();
    } catch (error) {
      console.error(error);
      if (mine === run) failed('error');
    }
  }
  function unmount() {
    run++;
    const old = handle;
    handle = undefined;
    delete root.dataset.lap;
    if (root.dataset.drive) wheel(null);
    for (const s of stops) s.style.removeProperty('--still');
    try { old?.destroy(); } catch (error) { console.error(error); }
  }

  measure();
  return {
    measure, update, mount, unmount, jump,
    get current() { return current; },
    /** Whether there is any 3D to wait for. */
    waits: !!load,
    /** Only while the 3D runs. */
    get wheel() { return handle?.wheel; },
    /** Where the scroll is, even if the 3D is still catching up. */
    get near() { return STOPS[Math.round(moving() ? progressAt(scrollY, tops) : place)]!; },
    goTo(id: StopId) { handle ? handle.goTo(id) : jump(id); },
  };
}
export type Lap = ReturnType<typeof createLap>;
