// The four garages that can be entered: where they stand in the pit lane, how big they are, and where the car stops for them.
// The picture, the driving and the page all read the same numbers.
import { PIT, beside, heading, near0 } from './circuit';

export const GARAGES = ['about', 'music', 'photos', 'workshop'] as const;
export type Garage = (typeof GARAGES)[number];
export const isGarage = (id: string | null | undefined): id is Garage => (GARAGES as readonly string[]).includes(id ?? '');
/** In metres: from one garage to the next, half the width inside, how deep, how high. */
export const PITCH = 10, HALF = 4.5, DEEP = 9, HIGH = 3.2;
/** From the middle of the car to its front wheels, and to its rear wheels. */
export const AXLE = 1.8;
/** The middle of a garage, along the lap. */
export const middle = (i: number) => PIT.first + i * PITCH;
/** Where the middle of the car stands with its front wheels on the line, right in front of the doors. */
export const mark = (i: number) => middle(i) - AXLE;
/** How far behind the doors the middle of the car stands once it is inside. */
export const INSIDE = 4.3;

/** Every bay of the pit building, from the way in to the way out. The named ones are numbered 0 to 3, the others carry on both ways. */
export const BAYS = (() => {
  const a = middle(0) - PITCH / 2, b = middle(GARAGES.length - 1) + PITCH / 2, left = (a - PIT.from) / 3, right = (PIT.to - b) / 14;
  return [
    ...[-3, -2, -1].map(i => ({ i, c: a + (i + .5) * left, w: left, kind: null })),
    ...GARAGES.map((kind, i) => ({ i, c: middle(i), w: PITCH, kind })),
    ...Array.from({ length: 14 }, (_, n) => ({ i: GARAGES.length + n, c: b + (n + .5) * right, w: right, kind: null })),
  ] as { i: number; c: number; w: number; kind: Garage | null }[];
})();

/** The garage whose doors a place in the pit lane lies in front of, or -1. */
export const doorsAt = (s: number) => { const n = Math.floor((near0(s) - middle(0)) / PITCH + .5); return n >= 0 && n < GARAGES.length ? n : -1; };
/** A garage as a place to stand in: x runs along the pit lane, z out through the doors, both from the middle of the doors. */
export function room(i: number) { const s = middle(i), p = beside(s, -PIT.facade), h = heading(s); return { x: p[0], z: p[1], c: h[0], s: h[1], k: 1 }; }
