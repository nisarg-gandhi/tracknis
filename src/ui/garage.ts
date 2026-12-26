// The garages, from the page's side: the screen in front of the driver, the address, and how to get out again.
import type { Report } from '../race/wheel';
import { isGarage, type Garage } from '../world/garages';
import { keepInside, one, over } from './dom';
import type { Lap } from './lap';

/** Milliseconds the screen takes to go up again; the same as in the styles. */
const UP = 500;

export function createGarages(home: string, lap: Lap) {
  /** The garage the visitor is in, and the screen that is down. */
  let now: Garage | null = null, down: HTMLElement | null = null; /** Another garage the visitor has asked for from inside this one. */ let next: Garage | null = null;
  const said = () => (history.state as { garage?: Garage } | null)?.garage;

  function lower(id: Garage | null) {
    if (down?.dataset.screen === id || (!down && !id)) return;
    if (down) { const old = down; old.classList.add('up'); old.inert = true; setTimeout(() => { if (old.classList.contains('up')) old.hidden = true; }, UP); }
    down = id && one(`[data-screen="${id}"]`); if (!down) return;
    down.classList.remove('up'); down.inert = false; down.hidden = false; one('.screen-in', down).scrollTop = 0; one('h2', down).focus({ preventScroll: true });
  }

  /** Called for every picture at the wheel, and with null when that ends. */
  function show(r: Report | null) {
    const g = r?.garage, id = g?.inside ? g.id : null; if (g?.id === next || !g) next = null;
    // on the way to the next garage the screen of this one goes up while the picture turns dark
    if (next) return lower(null);
    lower(id);
    if (id === now) return;
    const was = now; now = id;
    // the address names the garage while the visitor is there, so it can be shared, and the browser's own back button leads out of it
    if (id && said() !== id) { const to = `${home}pit-lane/#${id}`; was ? history.replaceState({ ...history.state, garage: id }, '', to) : over({ garage: id }, to); }
    else if (!id && said()) history.back();
  }
  addEventListener('popstate', () => { const to = said(); if (now && !to) lap.wheel?.out(); else if (to && to !== now) enter(to); });

  /** False when there is no car to drive there. */
  function enter(id: string): boolean { if (!isGarage(id) || !lap.wheel) return false; if (now && now !== id) { next = id; lower(null); } lap.wheel.box(id); return true; }

  document.addEventListener('click', (e) => { const to = (e.target as Element).closest<HTMLElement>('[data-garage]')?.dataset.garage; if (to === 'out') lap.wheel?.out(); else if (to) enter(to); });

  return {
    show, enter,
    /** A key pressed on a visit. True when it was for the garage. */
    key(e: KeyboardEvent): boolean {
      if (down) {
        keepInside(e, down);
        if (['KeyW', 'KeyE', 'Escape'].includes(e.code)) { e.preventDefault(); if (!e.repeat) lap.wheel?.out(); } else if (['ArrowDown', 'ArrowUp'].includes(e.code)) { e.preventDefault(); one('.screen-in', down).scrollBy({ top: e.code === 'ArrowDown' ? 90 : -90, behavior: 'smooth' }); }
      }
      return true;
    },
  };
}
export type Garages = ReturnType<typeof createGarages>;
