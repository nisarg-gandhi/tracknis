/** Speed in km/h at which each gear hands over to the next. The last number is the car flat out in eighth. */
export const GEARS = [78, 116, 150, 184, 218, 252, 284, 316] as const;
/** Turns a minute: ticking over, pulling away, waiting on the grid with the throttle open, and where the next gear goes in. */
export const IDLE = 4200, BITE = 7400, GRID = 10800, SHIFT = 11800;

/** How fast the engine turns, from speed and gear. `gear` 0 is backwards. While pulling away the clutch slips, so it never drops too low. */
export const revs = (kmh: number, gear: number, gas: boolean) =>
  Math.min(SHIFT + 300, Math.max(gas ? (gear < 2 ? BITE : IDLE) : IDLE, SHIFT * Math.abs(kmh) / GEARS[Math.max(0, gear - 1)]!));
