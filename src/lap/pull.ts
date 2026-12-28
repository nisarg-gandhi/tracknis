// Scrolling pulls the car along. It is never pulled further ahead than a short way, so it goes while the visitor scrolls and
// stops when they do, however hard they scroll. And nobody is carried past a stop: the next one takes a new scroll.
// Knows nothing about the page: places on it are given in pixels, times in seconds.
import type { Follow } from './progress';

/** Where things are on the page: the top of every stop, how long a stop stays still, the same for the landing page, and how far the page moves in a second of driving. */
export interface Sheet { tops: number[]; hold: number; wait: number; second: number }

/** What moves the car: a wheel or a key pushes, a finger drags, and Space or Page down asks for a longer stretch at once. */
export type Hand = 'push' | 'drag' | 'stretch';
/** The furthest the car may be behind the page, in seconds of driving. A swipe is over sooner than a turn of the wheel and has to reach further. */
const LEAD: Record<Hand, number> = { push: .5, drag: 1.3, stretch: 60 };
/** Seconds the car stands at a stop before it can be pulled on. Seconds without a turn of the wheel that end a scroll, and seconds after which a wheel that never rests goes on all the same. */
const STAND = .45, PAUSE = .16, ENOUGH = 1;
/** A finger that lies still this long stops the car, which rolls this far. */
const REST = .12, ROLL = .2;

/** The place on the page where the car is: first and last pixel. They differ only at a stop, where the page moves a little and the car does not. */
export function spot({ tops, hold, wait }: Sheet, pos: number): [number, number] {
  const top = tops[0]!, end = tops.length - 1;
  if (pos < 0) { const y = wait + (pos + 1) * (top - wait); return pos <= -1 ? [0, wait] : [y, y]; }
  const i = Math.min(end, Math.floor(pos)), a = tops[i]!; if (i === end) return [a, a];
  const y = a + hold + (pos - i) * (tops[i + 1]! - a - hold); return pos === i ? [a, y] : [y, y];
}

export class Pull {
  /** Where the page should be. */
  y = 0;
  /** Whether the car goes where it was pulled to, and not after a link or a bar that was dragged. */
  on = false;
  private stood = -Infinity; private open = true; private last = -Infinity; private began = -Infinity; private strong = 0; private down = false;

  /** Every picture: where the car is now. */
  see(pos: number, now: number) {
    if (Number.isInteger(pos)) { if (this.stood === Infinity) { this.stood = now; this.open = false; this.strong = 0; } } else this.stood = Infinity;
  }
  /** A finger touches the screen, or leaves it. */
  touch(down: boolean, now: number) { this.down = down; if (down) { this.began = now; this.last = now; } }

  /** Moves the page by `d` pixels, as far as that is allowed. `y` is where it is and `pos` where the car is. */
  by(d: number, hand: Hand, y: number, pos: number, page: Sheet, now: number) {
    if (!this.on) this.y = y; this.on = true;
    if (hand !== 'drag') { if (now - this.last > PAUSE) this.began = now; this.strong = Math.max(this.strong, Math.abs(d)); } this.last = now;
    if (Number.isInteger(pos) && !this.open) {
      // the same scroll that led here is not meant for the next stop. A touchpad goes on by itself for a while, but ever more gently
      const stood = now - this.stood; if (stood < STAND || this.began < this.stood && (hand === 'drag' || stood < ENOUGH || Math.abs(d) < this.strong * .8)) return;
      this.open = true;
    }
    const { tops, second } = page, [first, end] = spot(page, pos), lead = LEAD[hand] * second, here = Math.max(first, Math.min(end, this.y));
    if ((this.y - here) * d < 0) this.y = here; // the other way: at once, and not only once the rest has been driven
    if (d > 0) this.y = Math.max(this.y, Math.min(this.y + d, end + lead, tops[Math.min(tops.length - 1, Math.floor(pos) + 1)]!));
    else this.y = Math.min(this.y, Math.max(this.y + d, first - lead, tops[Math.ceil(pos) - 1] ?? 0));
  }
  /** Whether a finger that lies still has just stopped the car. */
  rest(f: Follow, page: Sheet, now: number) {
    if (!this.on || !this.down || now - this.last < REST) return;
    const [first, end] = spot(page, f.pos), roll = ROLL * page.second; this.y = Math.max(first - roll, Math.min(end + roll, this.y)); this.last = Infinity;
  }
}
