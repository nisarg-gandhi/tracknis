// The car as the driver sees it: where the eyes are, the steering wheel, and where the dots go. In the car's own space: x forward, y up, z to the right.
/** The driver's eyes. */
export const EYE = [.36, .81, 0] as const;
/** The steering wheel: its middle, and how far its face leans back, so that the driver looks straight at it. */
export const WHEEL = { x: .735, y: .655, lean: .40 };
/** What of the car is drawn afresh and finer for the driver's view, from here to there. Behind the first number the driver sees nothing. */
export const NEAR = { from: [.02, .47, -.56], to: [1.16, 1.0, .56] } as const;

const { abs, hypot, max, min, sin, cos, floor } = Math;
/** The screen, lights and buttons on the wheel are small, so they get this many times more. */
const FINE = 2.6;
/** How many dots a place on the car gets: as many as it takes for the picture to be filled evenly when seen from the eyes. `m`: what it is made of. The same as SEAT_RHO in the shader. */
export function weight(x: number, y: number, z: number, nx: number, ny: number, nz: number, m: number) { const a = EYE[0] - x, b = EYE[1] - y, c = EYE[2] - z, t = max(.05, hypot(a, b, c)); return max(.12 * t, a * nx + b * ny + c * nz) / t ** 3 * (m > 6.5 ? FINE : 1); }
export const SEAT_RHO = `float seatRho(vec3 p,vec3 n,float m){vec3 v=vec3(${EYE.map(e => e.toFixed(3)).join()})-p;float t=max(.05,length(v));return max(.12*t,dot(v,n))/(t*t*t)*(m>6.5?${FINE.toFixed(2)}:1.);}`;

const stroke = (x: number, y: number, ax: number, ay: number, bx: number, by: number, w: number) => { const dx = bx - ax, dy = by - ay, k = min(1, max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))); return hypot(x - ax - dx * k, y - ay - dy * k) < w ? 1 : 0; };
/** What the screen on the steering wheel shows: a large N with the engine off, a 1 when it runs, and rows of small figures beside it. Metres from the middle of the screen. Light from 0 to 1. */
export function screen(x: number, y: number): [number, number] {
  const n = max(stroke(x, y, -.0085, -.014, -.0085, .012, .0021), stroke(x, y, .0085, -.014, .0085, .012, .0021), stroke(x, y, -.0085, .012, .0085, -.014, .0021)), one = max(stroke(x, y, .001, -.014, .001, .012, .0022), stroke(x, y, .001, .012, -.006, .006, .0020), stroke(x, y, -.006, -.014, .008, -.014, .0020));
  let rest = .05; const c = abs(x); if (c > .020 && c < .043) { const row = floor((y + .022) / .0095), v = (y + .022) / .0095 - row, u = (c - .020) / .0046, cell = floor(u), long = [4, 2, 5, 3][((row % 4) + 4) % 4]! - (x > 0 ? 1 : 0); if (row >= 0 && row < 4 && v > .25 && v < .72 && cell < long && u - cell < .74) rest = .5; }
  if (abs(abs(x) - .0455) < .0009 || abs(abs(y - .0) - .0285) < .0009) rest = .4;
  return [max(rest, n * .95), max(rest, one * .95)];
}
/** Lights along the top of the wheel. They come on from the left. */
export const LEDS = 15;
/** Place on the face of the wheel: to the right and up from its middle. */
export const onWheel = (x: number, y: number, z: number): [number, number] => [z, (x - WHEEL.x) * sin(WHEEL.lean) + (y - WHEEL.y) * cos(WHEEL.lean)];
