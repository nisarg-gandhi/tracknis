// The six stops of the lap, in order, for each layout. All numbers that decide a picture are here.
import type { Uniforms } from '../stage/shared';
import { FINALE, type Layout } from '../world/city';
import { AT } from '../world/drive';
import { cifarDiffusion } from './cifar-diffusion';
import { servingLabs } from './serving-labs';
import { stylelens } from './stylelens';
import type { Stop } from './types';

const NIGHT: Stop['studio'] = { moon: [.98, .20, -.12], fill: [-.80, .42, .62], strip: [.25, .42, .42, .62] };
/** Lit from the camera's side at the project stops, so the whole car reads. */
const SIDE: Stop['studio'] = { moon: [-.45, .62, -.42], fill: [-.55, .55, -.75], strip: [-.62, .30, .72, .55] };
const BOX: Stop['studio'] = { moon: [.30, .72, -.62], fill: [-.6, .5, .62], strip: [.45, .55, .85, .7] };

export function stops(layout: Layout, shared: Uniforms): Stop[] {
  const tall = layout === 'tall', v = FINALE[layout], deg = 180 / Math.PI, away = { at: [15, 10] as [number, number], r: .28, show: 0 };
  const end: Stop['moon'] = { at: [Math.atan2(v.moon[0], v.f) * deg + (tall ? -90 : 0), Math.atan2(v.moon[1] - v.sh, Math.hypot(v.f, v.moon[0])) * deg], r: v.moon[2] / v.f, show: 1 };
  return [
    { id: 'start', s: AT[0]!, on: 'car', headlight: 1, city: .85, studio: NIGHT, moon: tall ? { at: [5, 17], r: .20, show: 1 } : { at: [15, 12], r: .30, show: 1 },
      cam: tall ? { o: [-9, 2.5, -1.1], t: [9, .75, -.8], f: 1.42, sh: [0, .16] } : { o: [-6.9, 2.3, -2.05], t: [9, .75, -2.05], f: 1.9, sh: [.02, -.14] } },
    { id: 'serving-labs', s: AT[1]!, on: 'set', headlight: .55, city: .3, studio: SIDE, moon: away, set: { ...servingLabs(tall, shared), scale: 2.2, road: tall ? 12.5 : 26.6, car: tall ? 1.1 : 13.4 },
      cam: tall ? { o: [1.5, 1.15, 19.2], t: [.2, 1.15, 0], f: 1.5, sh: [0, -.02] } : { o: [18.6, 1.75, 30.2], t: [4.6, 1.7, 6], f: 1.42, sh: [.02, -.20] } },
    { id: 'stylelens', s: AT[2]!, on: 'set', headlight: .55, city: 0, studio: SIDE, moon: away, set: { ...stylelens(tall, shared), scale: 2.2, road: tall ? 17.5 : 19.4, car: tall ? 1.15 : 5.2 },
      cam: tall ? { o: [1.5, 1.15, 24.2], t: [.1, 1.15, 0], f: 1.5, sh: [0, -.06] } : { o: [6.8, 1.7, 25], t: [.6, 4.6, 0], f: 1.55, sh: [0, -.08] } },
    { id: 'cifar-diffusion', s: AT[3]!, on: 'set', headlight: .55, city: 0, studio: SIDE, moon: away, set: { ...cifarDiffusion(tall, shared), scale: 2.2, road: tall ? 12.5 : 25.4, car: tall ? .85 : 4.4 },
      cam: tall ? { o: [1.2, 1.15, 19.2], t: [0, 1.15, 0], f: 1.5, sh: [0, -.06] } : { o: [6.6, 2, 31.5], t: [1.6, 3.9, 0], f: 1.62, sh: [0, -.06] } },
    { id: 'pit-lane', s: AT[4]!, on: 'car', headlight: .15, city: .9, studio: BOX, moon: { at: [9, 17], r: .21, show: 1 },
      cam: tall ? { o: [-8.7, 2.2, 2.65], t: [0, 2.2, .26], f: 1.42, sh: [0, -.12] } : { o: [-8.3, 1.95, 3.35], t: [0, 1.95, .49], f: 1.75, sh: [0, -.16] } },
    { id: 'finish', s: AT[5]!, on: 'lap', headlight: 0, city: 1, studio: NIGHT, moon: end,
      cam: { o: v.o, t: [v.o[0] + v.d[0], v.o[1], v.o[2] + v.d[1]], f: v.f, sh: [0, v.sh] } },
  ];
}
