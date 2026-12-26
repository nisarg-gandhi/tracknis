// Help at the wheel, for everybody. A held key asks for a direction across the road instead of for ever more turning, and with
// no key held the car straightens up along the road. Without this a newcomer, who lets go a moment late, goes from wall to wall.
// It changes what is pressed and never the car, so what is on the tape is a real lap and all earlier times still count.
import { BEND, heading, read } from '../world/circuit';
import { atan2, cos, sin } from '../world/exact';
import { GRIP, HELP, LOCK, inPit, type Car } from './car';

/** How far across the road a held key points the car (radians), how soon it should get there (seconds), and how much of the steering the car uses with no key held. A corner needs far more than that. */
const ACROSS = .3, SOON = .3, ALONE = .25;
/** Below the first speed the driver steers alone, from the second on there is all the help (metres a second). */
const SLOW = 8, BRISK = 15;
const { abs, max, min, round } = Math, clip = (x: number, most: number) => max(-most, min(most, x));

/** The steering for this moment, -8 to 8, for what the driver asks for. */
export function aim(c: Car, asked: number): number {
  const v = c.v, help = max(0, min(1, (v - SLOW) / (BRISK - SLOW))); if (!help || inPit(c)) return asked;
  const h = heading(c.s + v * .12), along = atan2(h[1], h[0]) - c.a, off = atan2(sin(along), cos(along)); if (abs(off) > 1) return asked; // across the road or the wrong way round: no guessing
  const want = asked / 8, held = abs(want), turn = (off + want * ACROSS) / (v * SOON) + held * (1 - HELP) * .9 * read(BEND, c.s + v * .06), room = ALONE + (1 - ALONE) * held;
  const steer = clip(turn / min(LOCK, GRIP / (v * v)), room); // against the key only as gently as with no key at all
  return round(8 * (want + ((steer * want < 0 ? clip(steer, ALONE) : steer) - want) * help));
}
