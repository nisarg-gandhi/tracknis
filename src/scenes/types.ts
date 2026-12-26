import type { Object3D } from 'three';
export type { Layout } from '../world/city';
export type V3 = [number, number, number]; export type V4 = [number, number, number, number];

/** Camera: where, looking at, focal length (half window heights), picture shift, roll. Same meaning as in the mockups. */
export interface Cam { o: V3; t: V3; f: number; sh: [number, number]; roll?: number }
/** Turns a place's own coordinates into metres: shift, turn, scale. */
export interface Frame { x: number; z: number; c: number; s: number; k: number }

/** What stands beside the road at a project stop, in its own units. */
/** Makes the dots of a project. Every `yield` is a place where a picture may be drawn in between, because this happens while the page opens. */
export type Making = Generator<void, SceneParts, void>;
export interface Set { lamps: V4[]; build(): SceneParts | Making }
export interface SceneParts { group: Object3D; /** Absent when the dots are there from the start. */ ready?: () => boolean; /** near: 0 far away .. 1 at the stop */ update(near: number, time: number): void; dispose(): void }

/** One stop on the lap. */
export interface Stop {
  id: string;
  /** Where the car stops, in metres along the lap. */
  s: number;
  cam: Cam;
  /** What the camera is placed against: the moving car, the project beside the road, or the whole circuit. */
  on: 'car' | 'set' | 'lap';
  /** The project: `scale` metres to one of its units, `road` how far in front of it the road runs, `car` where along it the car stops. */
  set?: Set & { scale: number; road: number; car: number };
  /** Light on the car: moon direction, soft light direction (both as seen from the car), strip light, rims, fill. */
  studio: { moon: V3; fill: V3; strip: V4 };
  headlight: number;
  /** Moon: compass bearing and height in degrees, half its width (as a tangent), how much of it shows. */
  moon: { at: [number, number]; r: number; show: number };
  /** How bright the city is here. */
  city: number;
}
