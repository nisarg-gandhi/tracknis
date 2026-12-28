// Steering by tilting the phone. The numbers come from the phone's own sense of up and down, in degrees.

/** Leaning less than this is straight on, and from this far on it is full lock (degrees). */
const LEVEL = 2, FULL = 20;
/** Between two of the steps the steering stays where it was, so a hand that shakes does not make it flutter. */
const STICK = .65;
const rad = Math.PI / 180;

/** How far the right side of the screen hangs down, in degrees, however the phone is held otherwise: upright, half flat, or on its side. `beta` and `gamma` as the browser gives them, `screen` how far the picture is turned. */
export function lean(beta: number, gamma: number, screen = 0): number {
  const b = beta * rad, g = gamma * rad, s = screen * rad, down = Math.cos(s) * Math.cos(b) * Math.sin(g) + Math.sin(s) * Math.sin(b);
  return Math.asin(Math.max(-1, Math.min(1, down))) / rad;
}
/** The steering for it, -8 to 8. `was`: the steering so far. */
export function tilted(degrees: number, was = 0): number {
  const far = Math.max(0, Math.min(1, (Math.abs(degrees) - LEVEL) / (FULL - LEVEL))), exact = Math.sign(degrees) * 8 * far;
  return Math.abs(exact - was) < STICK ? was : Math.round(exact);
}
