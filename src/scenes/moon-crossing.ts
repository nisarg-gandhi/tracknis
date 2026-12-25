// Stop 5. The car on a ridge in front of a huge moon, seen through a long lens (mockups n2 and m5).
import type { Layout, StopScene, V2 } from './types';
export function moonCrossing(layout: Layout): StopScene {
  const road: V2[] = []; for (let x = -110; x <= 120; x += 2) road.push([x, 0]); const tall = layout === 'tall';
  return {
    id: 'moon-crossing', scale: 1, road, car: 55, height: 'dune', seed: 0, light: [-.7, .5, .1], lamps: [], edge: 0, streak: 0, tail: 0, headlight: .8,
    cam: tall ? { o: [33, 5.2, 47.5], t: [0, .6, 0], f: 8, sh: [-.055, -.16], roll: .055 } : { o: [33, 5.2, 47.5], t: [0, .6, 0], f: 18.5, sh: [0, -.40], roll: .055 },
    studio: { moon: [-.45, .62, -.42], fill: [.75, .55, .75], strip: [-.62, .22, .72, .34] },
    moon: tall ? { file: 'moon-crossing.webp', at: [0, .13], r: .43 } : { file: 'moon-crossing.webp', at: [.06, -.30], r: .87 },
  };
}
