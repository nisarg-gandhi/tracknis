// How the car drives the lap: where it stops, and how fast it goes in between. Slow through corners, quick on the straights.
import { BEND, LENGTH, PIT, STAGE, read } from './circuit';

/** The stops in metres along the lap, in order: start, the three projects, the pit box, and past the line where the pit lane has come back to the road. */
export const AT = [-9, STAGE['serving-labs'], STAGE.stylelens, STAGE['cifar-diffusion'], LENGTH + PIT.box, LENGTH + 82];
/** Metres a second and metres a second squared: top speed, grip in corners, pulling away, braking. */
const TOP = 92, GRIP = 70, PULL = 34, BRAKE = 76;
/** The last leg is short, but the camera climbs above the whole lap while it lasts. */
const LAST = 6;
const STEPS = 480;

/** One leg: seconds it takes at full speed, and the distance after each equal share of that time. */
function leg(from: number, to: number) {
  const n = Math.ceil((to - from) * 2), d = (to - from) / n, v = Array.from({ length: n + 1 }, (_, j) => Math.min(TOP, Math.sqrt(GRIP / Math.max(1e-4, Math.abs(read(BEND, from + j * d))))));
  v[0] = v[n] = 2.5;
  for (let j = 1; j <= n; j++) v[j] = Math.min(v[j]!, Math.sqrt(v[j - 1]! ** 2 + 2 * PULL * d));
  for (let j = n - 1; j >= 0; j--) v[j] = Math.min(v[j]!, Math.sqrt(v[j + 1]! ** 2 + 2 * BRAKE * d));
  const time = [0]; for (let j = 0; j < n; j++) time.push(time[j]! + 2 * d / (v[j]! + v[j + 1]!));
  const total = time[n]!, at = new Float64Array(STEPS + 1); let j = 0;
  for (let i = 0; i <= STEPS; i++) { const t = i / STEPS * total; while (j < n - 1 && time[j + 1]! < t) j++; at[i] = from + d * (j + Math.min(1, (t - time[j]!) / (time[j + 1]! - time[j]!))); }
  return { seconds: total, at };
}
const legs = AT.slice(1).map((to, i) => leg(AT[i]!, to));
/** The shortest time each leg takes, however fast the page is scrolled. */
export const SECONDS = legs.map((l, i) => (i === legs.length - 1 ? LAST : l.seconds));
/** Where the car is after a share `t` of the time between stop `i` and the next. */
export function run(i: number, t: number) { const a = legs[i]!.at, u = Math.min(1, Math.max(0, t)) * STEPS, k = Math.min(STEPS - 1, Math.floor(u)); return a[k]! + (a[k + 1]! - a[k]!) * (u - k); }
/** The same as a share of the road between the two stops. */
export const share = (i: number, t: number) => (run(i, t) - AT[i]!) / (AT[i + 1]! - AT[i]!);

/** Metres round the lap from the first stop, wherever the car is. Parked right there, rounding puts it a hair in front of the stop in one picture and a hair behind it in the next. A hair behind is still the stop, and not a whole lap further on. */
export function round(s: number) { const u = ((s - AT[0]!) % LENGTH + LENGTH) % LENGTH; return u > LENGTH - .001 ? 0 : u; }
/** The same as a place on the map: 0 at the first stop, 1.5 halfway from the second to the third. */
export function mapped(s: number) { const u = round(s) + AT[0]!; let i = 0; while (i < 4 && u >= AT[i + 1]!) i++; return i + (u - AT[i]!) / ((i < 4 ? AT[i + 1]! : LENGTH + AT[0]!) - AT[i]!); }

/** Screens of scrolling before the car leaves a stop, and in all for each leg. */
export const HOLD = .06;
/** The landing page comes before all of them: screens of scrolling until the car's own first stop, the part of it that does nothing yet, and the seconds the camera takes to go round behind the car. On the way in: seconds for the dust to become the track, and for the camera to dive down to the car. */
export const LANDING = { screens: 1.15, hold: .05, down: 3.4, form: 3.4, dive: 3.2 };
/** Seconds of driving in one screen of scrolling. */
export const A_SCREEN = 3.4;
export const SCREENS = SECONDS.map(s => Math.round((HOLD + s / A_SCREEN) * 20) / 20);
