// What the driver sees in a garage: from the seat, over the steering wheel, out through the doors into the pit lane.
import type { Layout, Stop } from './types';

/** `f`: how much is in view, less is more. `look`: up or down. `sh`: moves the picture up or down, so that the screen has its place above the steering wheel. */
export const SEAT: Record<Layout, { f: number; look: number; sh: number }> = { wide: { f: 1.28, look: -.10, sh: -.13 }, tall: { f: 1.06, look: -.10, sh: .50 } };
/** On a phone on its side the screen takes the right half, so the seat moves to the left. */
export const ASIDE = -.8;
/** Light on the car under the ring on the ceiling. */
export const RING: Stop['studio'] = { moon: [.35, .9, -.2], fill: [-.72, .62, .1], strip: [.2, .8, .9, .95] };
