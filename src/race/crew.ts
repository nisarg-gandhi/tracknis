// The four people who belong to a garage: where they stand, how they walk, and where their hands are. They wait at the doors, run to the car once it stands, push it in and step back.
// Everything is measured from the middle of the doors: x along the pit lane, z out into it, y up.
import type { Part } from './stay';

export type P3 = [number, number, number];
/** A part of a body: a rod with round ends, from one place to another, with its thickness at both. */
export interface Limb { a: P3; b: P3; ra: number; rb: number }
/** The car: its middle, and the direction of its nose. */
export interface Stood { x: number; z: number; a: number }

const { sin, cos, min, max, hypot, atan2, PI, sqrt, exp } = Math;
const turnTo = (a: number, b: number) => { const d = b - a; return d - 2 * PI * Math.round(d / (2 * PI)); };
/** At the doors before a car comes, one of them outside to show it where to stop. Against the back wall while one stands inside, and at the car: ahead of its middle, to its right, the way they face, and what their hands hold (ahead, up, right). The last two walk behind it and steer it by the rear wing. */
const DOORS = [[3.35, -1.5], [1.95, .95], [-3.95, -.5], [-3.3, -1.45]] as const;
const BACK = [[3.5, -7], [-3.55, -7], [2.5, -7.9], [-2.6, -7.9]] as const;
const AT_CAR: { at: readonly [number, number]; face: number; hands: readonly [P3, P3] }[] = [
  { at: [.86, -1.18], face: PI, hands: [[.18, .80, -.62], [.28, .93, -.36]] },
  { at: [.86, 1.18], face: PI, hands: [[.28, .93, .36], [.18, .80, .62]] },
  { at: [-2.98, -.40], face: 0, hands: [[-2.42, .88, -.52], [-2.42, .88, -.20]] },
  { at: [-2.98, .40], face: 0, hands: [[-2.42, .88, .20], [-2.42, .88, .52]] },
];
/** Nobody walks through the car: its length ahead of and behind the middle, and half its width. */
const NOSE = 3, TAIL = -2.7, SIDE = 1.08;
const FAST = 5.8;

interface One { x: number; z: number; a: number; vx: number; vz: number; walked: number; /** Hands on the car, 0..1, and what is left of the way to the right spot beside it. */ held: number; gx: number; gz: number; on: boolean }
const fresh = (i: number): One => ({ x: DOORS[i]![0], z: DOORS[i]![1], a: PI / 2, vx: 0, vz: 0, walked: i * .37, held: 0, gx: 0, gz: 0, on: false });

export class Crew {
  readonly people: One[] = DOORS.map((_, i) => fresh(i));
  /** Everybody back at the doors. */
  reset() { this.people.forEach((p, i) => Object.assign(p, fresh(i))); }

  step(dt: number, part: Part | null, car: Stood) {
    if (dt <= 0) return; const c = cos(car.a), s = sin(car.a), out = (x: number, z: number) => [car.x + c * x - s * z, car.z + s * x + c * z] as const, into = (x: number, z: number) => [c * (x - car.x) + s * (z - car.z), -s * (x - car.x) + c * (z - car.z)] as const;
    this.people.forEach((p, i) => {
      const work = part === 'crew' || part === 'in', spot = AT_CAR[i]!, goal = work ? out(...spot.at) : part && part !== 'stop' ? BACK[i]! : part ? DOORS[i]! : [p.x, p.z] as const, was = [p.x, p.z] as const;
      if (!work) p.on = false;
      if (p.on) { p.gx *= exp(-dt * 7); p.gz *= exp(-dt * 7); p.x = goal[0] + p.gx; p.z = goal[1] + p.gz; p.vx = (p.x - was[0]) / dt; p.vz = (p.z - was[1]) / dt; }
      else {
        const next = around(into(p.x, p.z), into(goal[0], goal[1])), aim = next ? out(...next) : goal, dx = aim[0] - p.x, dz = aim[1] - p.z, far = hypot(dx, dz), top = work ? FAST : 1.7, v = far < .02 ? 0 : next ? top : min(top, sqrt(2 * 9 * far)), k = 1 - exp(-dt * 12);
        p.vx += (dx / max(far, 1e-3) * v - p.vx) * k; p.vz += (dz / max(far, 1e-3) * v - p.vz) * k; if (far < .03 && !work) p.vx = p.vz = 0; p.x += p.vx * dt; p.z += p.vz * dt;
        if (work && hypot(goal[0] - p.x, goal[1] - p.z) < .3) { p.on = true; p.gx = p.x - goal[0]; p.gz = p.z - goal[1]; }
      }
      const speed = hypot(p.vx, p.vz); p.walked += speed * dt; p.held += ((p.on ? 1 : 0) - p.held) * (1 - exp(-dt * (p.on ? 9 : 14)));
      const face = p.on ? car.a + spot.face : speed > .5 ? atan2(p.vz, p.vx) : part && part !== 'stop' ? atan2(car.z - p.z, car.x - p.x) : PI / 2; p.a += turnTo(p.a, face) * (1 - exp(-dt * 9));
    });
  }

  /** The bodies as rods: head, chest, shoulders, then upper arms, forearms, thighs, shins and feet, left and right. `effort`: how hard they push. */
  limbs(car: Stood, effort: number, time: number): Limb[] {
    const c = cos(car.a), s = sin(car.a);
    return this.people.flatMap((p, i) => body(p, i, effort, time, AT_CAR[i]!.hands.map(([x, y, z]) => [car.x + c * x - s * z, y, car.z + s * x + c * z] as P3)));
  }
}

/** Where to go first, seen from the car, so that the way from `a` to `b` stays clear of it; null when the straight way does. */
function around(a: readonly [number, number], b: readonly [number, number]): readonly [number, number] | null {
  if (!crosses(a, b)) return null; let best: readonly [number, number] | null = null, least = 1e9;
  for (const x of [NOSE + .32, TAIL - .4]) for (const z of [SIDE + .3, -SIDE - .3]) { const q = [x, z] as const, on = hypot(q[0] - a[0], q[1] - a[1]); if (on < .3 || crosses(a, q)) continue; const all = on + hypot(b[0] - x, b[1] - z) + (crosses(q, b) ? 3 : 0); if (all < least) { least = all; best = q; } }
  return best;
}
function crosses(a: readonly [number, number], b: readonly [number, number]) {
  let from = 0, to = 1; for (const [p, q, lo, hi] of [[a[0], b[0], TAIL, NOSE], [a[1], b[1], -SIDE, SIDE]] as const) { const d = q - p; if (Math.abs(d) < 1e-6) { if (p <= lo || p >= hi) return false; continue; } const u = (lo - p) / d, v = (hi - p) / d; from = max(from, min(u, v)); to = min(to, max(u, v)); }
  return to - from > 1e-3;
}

const add = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
/** Shoulder and hand, or hip and foot, with the joint between them bent towards `to`. */
function bend(a: P3, b: P3, l1: number, l2: number, to: P3): [P3, P3] {
  const d: P3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], far = hypot(...d) || 1e-3, l = min(far, (l1 + l2) * .998), u: P3 = [d[0] / far, d[1] / far, d[2] / far], k = (l1 * l1 - l2 * l2 + l * l) / (2 * l), h = sqrt(max(0, l1 * l1 - k * k)), dot = to[0] * u[0] + to[1] * u[1] + to[2] * u[2], side = add(to, u, -dot), n = hypot(...side) || 1;
  return [add(add(a, u, k), side, h / n), add(a, u, l)];
}

function body(p: One, i: number, effort: number, time: number, hold: P3[]): Limb[] {
  const speed = hypot(p.vx, p.vz), going = min(1, speed / .8), F: P3 = [cos(p.a), 0, sin(p.a)], R: P3 = [-sin(p.a), 0, cos(p.a)], still = 1 - going, breath = sin(time * 1.5 + i * 2.1), way: P3 = speed > .01 ? [p.vx / speed, 0, p.vz / speed] : F;
  const stride = .34 + .15 * min(speed, 5), turn = p.walked / (2 * stride), lean = .04 + (.05 * min(speed, 5)) * (1 - p.held) + p.held * (i < 2 ? .22 + .34 * effort : .30 + .06 * effort);
  const step = (n: number) => { const q = (turn + n * .5) % 1, d = q < .5 ? 1 - 4 * q : -1 + 4 * (q - .5), up = q < .5 ? 0 : sin((q - .5) * 2 * PI); return [d * stride * .5 * going, up * (.07 + .035 * min(speed, 5)) * going] as const; };
  const hip: P3 = add([p.x, .93 - .012 * min(speed, 5) - .05 * p.held * effort + .018 * going * cos(turn * 4 * PI) + .004 * breath * still, p.z], F, -.30 * lean), tilt = (k: number): P3 => [F[0] * sin(lean * k), cos(lean * k), F[2] * sin(lean * k)];
  const sway = .022 * still * sin(time * .45 + i * 1.7), chest = add(add(hip, tilt(1), .47 + .003 * breath), R, sway), head = add(add(chest, tilt(.45), .245), F, .02);
  const out: Limb[] = [{ a: head, b: add(head, [0, .035, 0]), ra: .138, rb: .148 }, { a: add(hip, [0, .02, 0]), b: add(chest, tilt(1), -.04), ra: .135, rb: .155 }, { a: add(chest, R, -.155), b: add(chest, R, .155), ra: .08, rb: .08 }], arms: Limb[] = [], fore: Limb[] = [], thighs: Limb[] = [], shins: Limb[] = [], feet: Limb[] = [];
  [-1, 1].forEach((e, n) => {
    const [d, up] = step(n), [back] = step(1 - n), foot = add(add([p.x, .085 + up, p.z], R, e * (.10 + .03 * still)), way, d), top = add(hip, R, e * .088), [knee, ankle] = bend(top, foot, .435, .43, add(F, [0, .1, 0])), toe = add(ankle, F, .15); toe[1] = max(.045, ankle[1] - .035 - .25 * up);
    thighs.push({ a: top, b: knee, ra: .088, rb: .062 }); shins.push({ a: knee, b: ankle, ra: .06, rb: .046 }); feet.push({ a: add(ankle, F, -.03), b: toe, ra: .05, rb: .042 });
    const shoulder = add(chest, R, e * .195), run = min(1, speed / 3), free = add(add(add(shoulder, [0, -.52 + .20 * run, 0]), F, .07 + .16 * run + back * 1.1 * (.35 + .4 * run)), R, e * (.05 - .06 * run)), hand = add(free, [0, 0, 0]), grip = hold[n]!; for (const k of [0, 1, 2] as const) hand[k] += (grip[k] - free[k]) * p.held;
    const [elbow, wrist] = bend(shoulder, hand, .29, .29, add(add([0, -.5, 0], F, -.7), R, e * .45)); arms.push({ a: shoulder, b: elbow, ra: .062, rb: .048 }); fore.push({ a: elbow, b: wrist, ra: .047, rb: .046 });
  });
  return [...out, ...arms, ...fore, ...thighs, ...shins, ...feet];
}
/** How many rods one body has. */
export const LIMBS = 13;
