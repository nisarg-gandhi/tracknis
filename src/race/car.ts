// The car when a visitor drives it: engine, brakes, grip and walls. Plain numbers in, plain numbers out, in fixed small
// steps, so the same keys always give the same lap. The page and the leaderboard both run this file.
import { BEND, LENGTH, LINE, PIT, ROAD, car as onLap, centre, heading, near0, read, walls } from '../world/circuit';

/** Change this whenever the driving below changes: old times then no longer compare, and the board starts afresh. 2: a slower car, whose speed fits its four gears. */
export const RULES = 2;
export const STEP_S = 1 / 120;

/** What the driver is doing: steering -8 (left) to 8 (right), pedals down or not. */
export interface Pedals { steer: number; gas: boolean; brake: boolean }
export const REST: Pedals = { steer: 0, gas: false, brake: false };

export interface Car {
  x: number; z: number;
  /** Direction the nose points, in radians, and speed over the ground. */
  a: number; vx: number; vz: number;
  /** Where the front wheels are now, -1..1. They take a moment to follow the keys. */
  turn: number;
  /** Place along the lap in metres, counting on past the line, and metres right of the middle of the road. */
  s: number; off: number;
  /** Speed along the nose, in metres a second. */
  v: number;
  /** How hard a wall was touched in this step, 0 for not at all. */
  hit: number;
  /** What a wall still does to the car after touching it: how far it has yet to turn, how fast it turns (radians, 1/s), and how much speed it still scrubs off. */
  swing: number; spin: number; scrub: number;
  limiter: boolean;
}

const { abs, cos, sin, exp, hypot, max, min, sign, atan2, PI } = Math;
/** Metres a second and metres a second squared. Flat out is 207 km/h, where fourth gear ends in a real car. */
export const TOP = 57.5, PULL = 16, BRAKE = 46, COAST = 7, GRIP = 46, BACK = 8, LIMIT = 80 / 3.6;
/** Tightest turn when slow (1/metres), how fast the wheels turn in and straighten (1/s), how fast a slide stops (1/s). */
export const LOCK = 1 / 8.5, IN = 5.5, OUT = 9, HOLD = 13;
/** How much of each corner the car takes by itself while it points along the road. Makes it kind to beginners. */
export const HELP = .4;
/** After a wall: how quickly the car swings round to run along it, and how quickly the rubbing dies away (1/s). A third of a second in all, so it never jumps. */
const SWING = 9, HEAVY = 30, RUB = 9;
/** The car is two circles, one at each end. */
const ENDS = [2.0, -1.9] as const, WIDE = 1.02;

/** Nearest place on the lap to a point, starting from a good guess. */
export function locate(x: number, z: number, guess: number): { s: number; off: number } {
  let s = guess, off = 0;
  for (let n = 0; n < 3; n++) {
    const p = centre(s), h = heading(s), dx = x - p[0], dz = z - p[1];
    off = dx * -h[1] + dz * h[0];
    s += max(-4, min(4, (dx * h[0] + dz * h[1]) / max(.25, 1 - off * read(BEND, s))));
  }
  return { s, off };
}

/** Standing still on the lap, on the line the scrolled car takes. */
export function park(s: number, pit = false): Car {
  const c = onLap(s, pit);
  return { x: c.x, z: c.z, a: atan2(c.s, c.c), vx: 0, vz: 0, turn: 0, ...locate(c.x, c.z, s), v: 0, hit: 0, swing: 0, spin: 0, scrub: 0, limiter: false };
}
/** On the grid, just behind the line. */
export const grid = () => park(-9);

/** The wall between the pit lane and the road, with the gap where cars leave. */
const PIT_WALL = [[PIT.from, -52], [-16, PIT.to]] as const, PIT_WALL_AT = [-8.75, -8.2] as const;
export const inPit = (c: { s: number; off: number }) => { const q = near0(c.s); return c.off < -9.6 && q > PIT.from && q < PIT.to; };

/** Pushes one end of the car out of whatever it has run into. Gives the way out (unit vector) and how far. */
function touch(x: number, z: number, guess: number): [number, number, number] | null {
  const { s, off } = locate(x, z, guess), h = heading(s), l = read(walls.left, s) - WIDE, r = read(walls.right, s) - WIDE;
  if (off > r) return [h[1], -h[0], off - r];
  if (off < -l) return [-h[1], h[0], -l - off];
  const q = near0(s);
  for (const [from, to] of PIT_WALL) {
    const ds = q - max(from, min(to, q)), n = max(PIT_WALL_AT[0], min(PIT_WALL_AT[1], off)), d = off - n, far = hypot(ds, d);
    if (far >= WIDE) continue;
    if (far > 1e-6) { const u = ds / far, v = d / far; return [h[0] * u - h[1] * v, h[1] * u + h[0] * v, WIDE - far]; }
    const side = off > (PIT_WALL_AT[0] + PIT_WALL_AT[1]) / 2 ? 1 : -1; return [-h[1] * side, h[0] * side, WIDE];
  }
  return null;
}

/** One step of 1/120 second. Changes `c`. */
export function step(c: Car, p: Pedals): Car {
  const dt = STEP_S, want = max(-1, min(1, p.steer / 8)), quick = (abs(want) < abs(c.turn) || want * c.turn < 0 ? OUT : IN) * dt;
  c.turn += max(-quick, min(quick, want - c.turn));
  let fx = cos(c.a), fz = sin(c.a), v = c.vx * fx + c.vz * fz, slide = c.vz * fx - c.vx * fz;
  const loose = max(0, min(1, (abs(c.off) - ROAD - .6) / 1.2)) * (inPit(c) || near0(c.s) > -170 && near0(c.s) < 75 && c.off < 0 ? 0 : 1), hold = 1 - .22 * loose;

  // nose
  const most = min(LOCK, GRIP * hold * (p.brake && v > 8 ? .86 : 1) / max(1, v * v));
  const h = heading(c.s), along = fx * h[0] + fz * h[1], help = v > 6 && along > .8 && !inPit(c) ? HELP * read(BEND, c.s + v * .06) * min(1, (along - .8) / .15) : 0;
  c.a += max(-most, min(most, c.turn * most + help)) * v * dt;
  if (c.swing || c.spin) { c.spin += (c.swing * SWING - c.spin) * (1 - exp(-HEAVY * dt)); const d = c.spin * dt; c.a += d; c.swing -= d; if (abs(c.swing) < 1e-4 && abs(c.spin) < 1e-3) c.swing = c.spin = 0; }
  if (c.a > PI) c.a -= 2 * PI; else if (c.a < -PI) c.a += 2 * PI;

  // pedals
  let push = -sign(v) * min(abs(v) / dt, COAST * .25 + COAST * .75 * (v / TOP) ** 2 + 9 * loose * min(1, abs(v) / 20));
  if (p.brake) push = v > .3 ? -BRAKE * hold : v > -BACK ? -BACK * 1.2 : 0;
  else if (p.gas) push = v < -.3 ? BRAKE * .6 : PULL * hold * max(0, 1 - (max(0, v) / TOP) ** 2.2) - 9 * loose * min(1, v / 20);
  c.limiter = inPit(c) && v > LIMIT * .97; if (inPit(c) && v > LIMIT) push = max(-BRAKE * .8, (LIMIT - v) / dt);
  v += push * dt; if (c.scrub) { const rub = c.scrub * (1 - exp(-RUB * dt)); v *= 1 - rub; slide *= 1 - rub; c.scrub = c.scrub < 1e-3 ? 0 : c.scrub - rub; } if (!p.gas && !p.brake && abs(v) < .05) v = 0;

  // the road pulls the car round to where the nose points
  slide = (c.vz * cos(c.a) - c.vx * sin(c.a)) * exp(-HOLD * hold * dt); fx = cos(c.a); fz = sin(c.a);
  c.vx = fx * v - fz * slide; c.vz = fz * v + fx * slide; c.x += c.vx * dt; c.z += c.vz * dt;

  // walls
  c.hit = 0;
  for (const e of ENDS) {
    const t = touch(c.x + fx * e, c.z + fz * e, c.s + e); if (!t) continue;
    const [nx, nz, deep] = t, into = -(c.vx * nx + c.vz * nz); c.x += nx * deep; c.z += nz * deep;
    if (into > 0) {
      c.vx += nx * into * 1.15; c.vz += nz * into * 1.15; const rub = 1 - .36 * dt; c.vx *= rub; c.vz *= rub; c.hit = max(c.hit, into); c.scrub = min(2, c.scrub + into * .026);
      // the wall turns the nose along itself, over the next moments
      const run = -nz * fx + nx * fz > 0 ? atan2(nx, -nz) : atan2(-nx, nz); let d = run - c.a; d -= 2 * PI * Math.round(d / (2 * PI)); if (e > 0 === v > 0) c.swing = d * min(1, .4 + into * .03);
    }
  }
  const at = locate(c.x, c.z, c.s); c.s = at.s; c.off = at.off; c.v = c.vx * cos(c.a) + c.vz * sin(c.a);
  return c;
}

/** The end of a lap that began on the grid. */
export const GOAL = LINE + LENGTH;
