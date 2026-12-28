// A stand-in driver for the tests: presses and lets go of keys like a person, a moment late.
import { BEND, PIT, beside, lane, near0, read } from '../../src/world/circuit';
import { BRAKE, GRIP, HELP, LOCK, TOP, step, type Car, type Pedals } from '../../src/race/car';
import { tilted } from '../../src/race/tilt';
export interface Skill { /** steps between seeing and doing */ late: number; /** 1 = drives at the limit */ brave: number; pit?: boolean }
export function pilot({ late, brave, pit }: Skill) {
  const queue: Pedals[] = []; let held = 0;
  return (now: Car): Pedals => {
    // people know what they have just pressed: look ahead by playing those keys forward
    const c = { ...now }; for (const p of queue) step(c, p);
    const v = Math.max(4, c.v), far = 7 + v * .3, q = near0(c.s), through = pit && q > PIT.in[0] - 10 && q < PIT.out[1], at = beside(c.s + far, lane(c.s + far, !!through) * (through ? 1 : .8));
    let d = Math.atan2(at[1] - c.z, at[0] - c.x) - c.a; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI));
    const need = 2 * Math.sin(d) / far - (through ? 0 : HELP * read(BEND, c.s + v * .06)), most = Math.min(LOCK, GRIP / (v * v)), share = need / most; // share of full lock
    held = share > (held > 0 ? .16 : .34) ? 1 : share < (held < 0 ? -.16 : -.34) ? -1 : 0;
    let fast = TOP + 4; for (let k = 0; k < 130; k += 3) { const b = Math.abs(read(BEND, c.s + k)), corner = Math.sqrt(GRIP * .8 * brave / Math.max(b, 1e-4)); fast = Math.min(fast, Math.sqrt(corner ** 2 + 2 * BRAKE * .77 * brave * k)); }
    if (through) fast = Math.min(fast, 40);
    queue.push({ steer: held * 8, gas: v < fast, brake: v > fast + 3 });
    return queue.length > late ? queue.shift()! : { steer: 0, gas: false, brake: false };
  };
}

const turnTo = (d: number) => d - 2 * Math.PI * Math.round(d / (2 * Math.PI));
/** Tilts the phone instead: how far for all the steering there is, and how much the hands shake (degrees). */
export interface Tilts { strong: number; shake: number }
/** Somebody who has never driven here, on the arrow keys: sees late, hardly knows what the last key did, aims at the middle of the road, and is careful with the speed. Always makes the same mistakes. `steers`: false for hands in the lap. */
export function novice(steers = true, tilts?: Tilts) {
  const seen: Car[] = []; let key = 0, since = 0, n = 0, brakes = false, hand = 0, level = 0;
  return (c: Car): Pedals => {
    seen.push({ ...c }); const o = seen.length > 38 ? seen.shift()! : seen[0]!, v = Math.max(4, o.v), far = 7 + v * .36, at = beside(o.s + far, 0), off = .05 * Math.sin(n / 170) + .04 * Math.sin(n++ / 67);
    const d = turnTo(Math.atan2(at[1] - o.z, at[0] - o.x) - o.a) - .25 * turnTo(c.a - o.a) + off, share = (2 * Math.sin(Math.max(-1.5, Math.min(1.5, d))) / far - HELP * read(BEND, o.s + v * .06)) / Math.min(LOCK, GRIP / (v * v));
    const next = share > (key > 0 ? .14 : .4) ? 1 : share < (key < 0 ? -.14 : -.4) ? -1 : 0; if (next !== key && n - since > 7) { key = next; since = n; }
    let fast = TOP + 9; for (let k = 0; k < 70; k += 4) fast = Math.min(fast, Math.sqrt(GRIP * .75 / Math.max(Math.abs(read(BEND, o.s + k)), 1e-4) + 2 * BRAKE * .55 * k)); brakes = o.v > fast + (brakes ? 0 : 3);
    if (tilts) { hand += Math.max(-1.6, Math.min(1.6, (Math.max(-45, Math.min(45, share * tilts.strong)) - hand) / 14)); level = tilted(hand + tilts.shake * .6 * (Math.sin(n / 9) + Math.sin(n / 23 + 1)), level); }
    return { steer: tilts ? level : steers ? key * 8 : 0, gas: !brakes, brake: brakes };
  };
}
