// The landing page: the car on the start line, seen from the front, with the moon behind it. From there the camera swings round behind the car, to the first stop.
import type { Layout, Stop } from './types';

/** `turn`, `far`, `up`: the camera on a circle round the car, in radians from its nose, metres away and metres high. `look`: what it looks at. The rest is as for a stop. */
export interface Front { turn: number; far: number; up: number; look: [number, number, number]; f: number; sh: [number, number]; moon: Stop['moon']; studio: Stop['studio'] }
const studio: Stop['studio'] = { moon: [.75, .45, .55], fill: [.2, .5, -.8], strip: [.6, .5, .6, .7] };
export const FRONT: Record<Layout, Front> = {
  wide: { turn: .34, far: 5.4, up: .35, look: [.7, .67, -.12], f: 2.08, sh: [.30, -.12], moon: { at: [191, 15], r: .32, show: 1 }, studio },
  tall: { turn: .235, far: 6.4, up: .42, look: [.7, .7, -.02], f: 1.42, sh: [-.12, -.30], moon: { at: [187, 25], r: .33, show: 1 }, studio },
};
/** The middle of that circle: metres in front of the middle of the car. */
export const ROUND = .5;
