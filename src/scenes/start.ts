// Stop 1. Behind the car on the grid, moon ahead. Numbers come from the approved mockup (n1, and m1 for phones).
import type { Layout, StopScene, V2 } from './types';
const ss = (a: number, b: number, x: number) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const centre = (x: number) => x < 12 ? 0 : 27 * Math.sin((x - 12) * .0235) * ss(12, 75, x);
export function start(layout: Layout): StopScene {
  const road: V2[] = []; for (let x = -60; x <= 150; x += 2) road.push([x, centre(x)]);
  const tall = layout === 'tall';
  return {
    id: 'start', scale: 1, road, car: 30, onCar: true, height: 'chase', seed: 0, light: [.98, .20, -.12], lamps: [], edge: 0, streak: 0, tail: 0, headlight: 1,
    cam: tall ? { o: [-8.4, 2.45, 1.35], t: [9, .75, -.9], f: 1.72, sh: [.11, .07] } : { o: [-6.7, 2.35, 2.75], t: [9, .75, -1.7], f: 1.9, sh: [-.34, -.12] },
    studio: { moon: [.98, .20, -.12], fill: [-.80, .42, .62], strip: [.25, .42, .42, .62] },
    moon: tall ? { file: 'moon-start.webp', at: [.10, .61], r: .352 } : { file: 'moon-start.webp', at: [.12, .34], r: .59 },
  };
}
