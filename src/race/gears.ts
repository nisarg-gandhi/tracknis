/** Speed in km/h at which each gear hands over to the next. The last number is the car flat out in top gear.
 *  The first four of a real Formula 1 car. This short lap never needs the other four, and the engine gets time to climb. */
export const GEARS = [95, 135, 170, 207] as const;
/** Slower than this, the next gear down goes in. Far below the speeds above, so a corner does not make it hunt up and down. */
const DOWN = [0, 50, 84, 122] as const;
/** Shortest time in a gear before a lower one goes in, in seconds. */
const REST = .8;
/** Turns a minute: ticking over, pulling away, waiting on the grid with the throttle open, and where the next gear goes in. */
export const IDLE = 4200, BITE = 6400, GRID = 10800, SHIFT = 11800;

/** The gear for this speed, coming from `gear`, which has been in for `held` seconds. 0 is backwards. */
export function pick(gear: number, kmh: number, held: number): number {
  if (kmh < -1) return 0;
  if (gear < 1) return 1;
  if (gear < GEARS.length && kmh > GEARS[gear - 1]!) return gear + 1;
  // a wall can take all the speed at once: then there is no waiting
  if (held < REST && kmh > DOWN[gear - 1]! * .6) return gear;
  // after hard braking straight to the gear that fits, not one by one
  let g = gear; while (g > 1 && kmh < DOWN[g - 1]!) g--; return g;
}

/** How fast the engine turns, from speed and gear. Pulling away, the clutch slips: it starts higher and climbs from there. */
export const revs = (kmh: number, gear: number, gas: boolean) => {
  const k = Math.abs(kmh) / GEARS[Math.max(0, gear - 1)]!;
  return Math.min(SHIFT + 300, Math.max(IDLE, gas && gear < 2 ? BITE + (SHIFT - BITE) * k : SHIFT * k));
};
