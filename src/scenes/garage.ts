// How a visit to a garage is filmed. Seen from the middle of the doors: x along the pit lane, z out into it, so below zero is inside.
import type { Cam, Layout, Stop } from './types';

/** `watch`: from the lane while the crew push the car in. `inside`: next to the doors, with the car, the name and the picture on the wall in view. A part of it stays free for the screen: on the right, or at the bottom on phones. */
export const FILM: Record<Layout, { watch: Cam; inside: Cam }> = {
  wide: { watch: { o: [-4.4, 1.7, 8.4], t: [.6, .95, -.8], f: 1.55, sh: [0, -.06] }, inside: { o: [-3.75, 1.7, -.5], t: [4.5, 1.05, -5.7], f: 1.42, sh: [-.40, 0] } },
  tall: { watch: { o: [-3.4, 1.9, 10.4], t: [0, 1.2, -1], f: 1.5, sh: [0, .10] }, inside: { o: [-3.9, 1.75, -.4], t: [4.0, 1.05, -5.5], f: .92, sh: [-.02, .62] } },
};
/** Light on the car under the ring on the ceiling. */
export const RING: Stop['studio'] = { moon: [.1, .9, -.35], fill: [.7, .5, .5], strip: [.2, .8, .8, .7] };
