// Turns simple surfaces, lines and lettering into dots with their light already worked out. Runs in a worker.
// Every dot remembers the greatest distance at which it can still be seen, so far things cost almost nothing.
import { seeded } from '../dots/random';
export type V3 = [number, number, number];
export interface Mask { w: number; h: number; data: Uint8Array }
export interface Baked { pos: Float32Array; nor: Int8Array; own: Float32Array; tri: Float32Array; chunks: Chunk[];
  /** The record on the wall of the music garage: its middle, and which way is right along the wall. It is drawn separately, because it turns. */
  record?: { at: V3; right: V3 } }
/** One object: its dots, where it is, and how many dots are needed at 32 distances. */
export interface Chunk { first: number; count: number; at: V3; r: number; steps: number[] }
/** Largest distance a chunk's table covers, per unit of lens length. */
export const FAR_OF = (i: number) => .0025 * 1.27 ** i;
const add = (a: V3, u: V3, s: number, v?: V3, t = 0): V3 => [a[0] + u[0] * s + (v ? v[0] * t : 0), a[1] + u[1] * s + (v ? v[1] * t : 0), a[2] + u[2] * s + (v ? v[2] * t : 0)];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);

/** Closer than the distances named in the plan, things may look a little sparse. This is by how much. */
const COARSE = 2;

export class Kit {
  private D: Float32Array[] = []; private now = new Float32Array(9 * 65536); private m = 0; private tri: number[] = []; private chunks: Chunk[] = []; private rnd = seeded(41); private x = .5; private y = .5; private total = 0;
  /** `most`: thins everything out for weaker devices. */
  constructor(private most = 1) {}
  private put(x: number, y: number, z: number, nx: number, ny: number, nz: number, l: number, xi: number, rho: number) { if (this.m + 9 > this.now.length) { const more = new Float32Array(this.now.length * 2); more.set(this.now); this.now = more; } const d = this.now; let m = this.m; d[m++] = x; d[m++] = y; d[m++] = z; d[m++] = nx; d[m++] = ny; d[m++] = nz; d[m++] = l; d[m++] = xi; d[m++] = rho; this.m = m; }
  random() { return this.rnd(); }
  /** A lit rectangle: corner, two edges, light 0..1 at (a, b), and how near anyone gets to it in metres. */
  face(o: V3, u: V3, v: V3, near: number, light: (a: number, b: number) => number, solid = true, top = .5) {
    if (solid) this.black(o, u, v);
    const n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], A = len(n); if (A < 1e-6) return; const rho = 1.15 * (830 / (near * COARSE)) ** 2 * this.most, all = rho * A;
    let best = 0; for (let i = 0; i < 400; i++) best = Math.max(best, light(this.rnd(), this.rnd())); const count = Math.ceil(all * Math.min(top, Math.min(.66, best) * 1.05));
    for (let i = 0; i < count; i++) { this.x = (this.x + .7548776662466927) % 1; this.y = (this.y + .5698402909980532) % 1; const a = this.x, b = this.y, l = Math.min(1, light(a, b)), xi = (i + this.rnd()) / all; if (l <= 0 || xi > Math.min(.66, l) * 1.05) continue; this.put(o[0] + u[0] * a + v[0] * b, o[1] + u[1] * a + v[1] * b, o[2] + u[2] * a + v[2] * b, n[0] / A, n[1] / A, n[2] / A, l, xi, rho); }
  }
  /** A row of dots. `near` as above. */
  line(a: V3, b: V3, l: number, near = 8, spread = .012) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), rho = 830 / (near * COARSE) * .8 * this.most, all = Math.max(1, Math.round(L * rho)), n = Math.ceil(all * Math.min(1, (.16 + .62 * l) * 1.25));
    for (let i = 0; i < n; i++) { const t = this.rnd(), g = () => (this.rnd() + this.rnd() - 1) * spread; this.put(a[0] + (b[0] - a[0]) * t + g(), a[1] + (b[1] - a[1]) * t + g(), a[2] + (b[2] - a[2]) * t + g(), 0, 0, 0, l, (i + .5) / all, -rho); }
  }
  /** Single points of light that stay visible however far away they are. */
  spark(p: V3, l: number) { this.put(p[0], p[1], p[2], 0, 0, 0, l, 0, 0); }
  black(o: V3, u: V3, v: V3) { const p = (a: number, b: number) => add(o, u, a, v, b); this.tri.push(...p(0, 0), ...p(1, 0), ...p(1, 1), ...p(0, 0), ...p(1, 1), ...p(0, 1)); }
  /** Lettering or a picture on a rectangle: reads the mask with b going up. */
  static read(m: Mask, a: number, b: number) { return m.data[Math.min(m.h - 1, Math.floor((1 - b) * m.h)) * m.w + Math.min(m.w - 1, Math.floor(a * m.w))] / 255; }
  /** Finishes an object. Dots are ordered by how far away they still count, so any distance needs only the first part. */
  end() {
    const d = this.now, n = this.m / 9; if (!n) return; const far = new Float32Array(n), id = new Uint32Array(n), lo: V3 = [1e9, 1e9, 1e9], hi: V3 = [-1e9, -1e9, -1e9];
    for (let i = 0; i < n; i++) { id[i] = i; const xi = Math.max(1e-6, d[i * 9 + 7]), rho = d[i * 9 + 8]; far[i] = rho > 0 ? Math.sqrt(1.3 / (xi * rho)) : rho < 0 ? 1.5 / (xi * -rho) : 1e9; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], d[i * 9 + k]); hi[k] = Math.max(hi[k], d[i * 9 + k]); } }
    id.sort((a, b) => far[b] - far[a]); const o = new Float32Array(n * 9); for (let i = 0; i < n; i++) for (let k = 0; k < 9; k++) o[i * 9 + k] = d[id[i] * 9 + k];
    const steps: number[] = []; let j = n; for (let i = 0; i < 32; i++) { while (j > 0 && far[id[j - 1]] < FAR_OF(i)) j--; steps.push(j); }
    this.chunks.push({ first: this.total, count: n, at: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2], r: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2, steps }); this.D.push(o); this.total += n; this.m = 0;
  }
  done(): Baked {
    const n = this.total, pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), own = new Float32Array(n * 2); let i = 0;
    for (const d of this.D) for (let k = 0; k < d.length; k += 9, i++) { pos.set([d[k], d[k + 1], d[k + 2]], i * 3); nor.set([d[k + 3] * 127, d[k + 4] * 127, d[k + 5] * 127, d[k + 6] * 127], i * 4); own.set([d[k + 7], d[k + 8]], i * 2); }
    return { pos, nor, own, tri: Float32Array.from(this.tri), chunks: this.chunks };
  }
}
