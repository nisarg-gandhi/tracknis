import type { Object3D } from 'three';
export type V2 = [number, number]; export type V3 = [number, number, number]; export type V4 = [number, number, number, number];
export type Layout = 'wide' | 'tall';
export const HEIGHTS = { chase: 0, plain: 1, dune: 2, flat: 3 } as const;

/** Camera: where, looking at, focal length (half window heights), picture shift, roll. Same meaning as in the mockups. */
export interface Cam { o: V3; t: V3; f: number; sh: V2; roll?: number }
/** One stop, described in its own units. `scale` turns those into metres. */
export interface StopScene {
  id: string; scale: number;
  /** Centre of the road in travel order, and how far along the car stops. */
  road: V2[]; car: number;
  cam: Cam;
  /** Camera is fixed to the car (true) or to the place (false). */
  onCar?: boolean;
  height: keyof typeof HEIGHTS; seed: number;
  light: V3; lamps: V4[]; edge: number;
  /** 0 = the full car, 1 = a streak of light. */
  streak: number; tail: number;
  headlight: number;
  studio: { moon: V3; fill: V3; strip: V4 };
  /** True when the view fades to black on the way here instead of driving. */
  cut?: boolean;
  /** False when the car itself is not part of this scene. */
  car3d?: boolean;
  moon?: { file: string; at: V2; r: number; hide?: (x: number, y: number) => boolean };
  /** Dots and black shapes that belong to this place, in its own units. */
  build?: () => SceneParts;
}
export interface SceneParts { group: Object3D; /** Absent when the dots are there from the start. */ ready?: () => boolean; /** near: 0 far away .. 1 at the stop */ update(near: number, time: number): void; dispose(): void }
