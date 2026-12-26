// Small helpers for placing things beside the circuit: a point in the world from metres along the lap, metres right of the middle, and height.
import { beside, heading } from './circuit';
import type { V3 } from './kit';

export const UP: V3 = [0, 1, 0];
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const at = (s: number, off: number, y: number): V3 => { const p = beside(s, off); return [p[0], y, p[1]]; };
export const ahead = (s: number): V3 => { const h = heading(s); return [h[0], 0, h[1]]; };
export const right = (s: number): V3 => { const h = heading(s); return [-h[1], 0, h[0]]; };
/** Light as it is meant, turned into how many dots show it. */
export const tone = (l: number) => Math.min(.72, 1.45 * Math.max(0, l) ** 1.15);
/** The same number every time for the same `i`, but no pattern in them. */
export const hash = (i: number) => { const v = Math.sin(i * 12.99 + 4.1) * 437.5; return v - Math.floor(v); };
