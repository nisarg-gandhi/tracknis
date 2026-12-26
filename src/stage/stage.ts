// Owns the one canvas: size, camera, passes and quality. It is told where on the lap to draw; it never looks at the page.
import * as T from 'three';
import type { CarDots } from '../dots/sample.worker';
import type { Step } from '../lap/quality';
import { EYE } from '../dots/seat';
import { ASIDE, RING, SEAT } from '../scenes/garage';
import { room } from '../world/garages';
import { FRONT, ROUND } from '../scenes/landing';
import { overview } from '../scenes/overview';
import { eye } from '../world/landing';
import type { Cam, Frame, Layout, SceneParts, Stop, V3 } from '../scenes/types';
import { BEND, LENGTH, MAST_GAP, N, PIT, POINTS, STEP, beside, car as carAt, centre, heading, lane, near0, read, walls, onKerb } from '../world/circuit';
import { locate } from '../race/car';
import { FIRE, type Part } from '../race/stay';
import { UNIT } from '../world/city';
import { run } from '../world/drive';
import type { Baked } from '../world/kit';
import { Barriers } from './barriers';
import { Bits } from './bits';
import { Car } from './car';
import { Finish, breath } from './finish-pass';
import { Floor } from './floor';
import { Ground } from './ground';
import { Landing } from './landing';
import { sharedUniforms } from './shared';
import { moon, Skyline, stars, type Moon } from './sky';
import { Trackside } from './trackside';

const ss = (a: number, b: number, x: number) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const UP = new T.Vector3(0, 1, 0);
/** For how many seconds the light of a dot stays in the picture while the camera moves on. */
const TRAIL = .03;
/** How much of the headlight is left while the camera looks at the car from the front. All of it would cover the road there with specks. */
const FACING = .3;
interface Pose { o: T.Vector3; q: T.Quaternion; f: number; sx: number; sy: number }
/** The car as a visitor drives it: place, direction, place along and across the lap, speed, metres driven, front wheels, bump, in the pit lane, pedals, gear, and whether the driver is free to stop and look around. */
export interface Driven { x: number; z: number; a: number; s: number; off: number; v: number; trip: number; steer: number; hit: number; box: boolean; gas: boolean; brake: boolean; gear: number; limiter: boolean; free: boolean; /** How far the rear wheels have turned on the spot, in metres. */ spun: number; /** On a visit to a garage, see race/stay.ts. */ stay: { garage: number; part: Part; t: number; slip: number } | null }
/** One picture, once it is clear where the car and the camera are. `i` and `j`: the stops before and after. `moon`, `city`: how far the light has changed from one to the other.
 *  `moonAs`: the moon as here, and not as at a stop. `world`: how much of everything is there but the lap made of dust, which is `dust`. */
interface Painted { i: number; j: number; s: number; car: { x: number; z: number; c: number; s: number }; p: Pose; time: number; fade: number; moon: number; city: number; moonUp: number; studio(k: 'moon' | 'fill' | 'strip'): number[]; rolled: number; steer: number; box: boolean; body?: [number, number, number]; red?: number; rest?: number; spun?: number; /** 1: seen from the driver's seat. */ seat?: number; leds?: number; moonAs?: Stop['moon']; world?: number; dust?: { grown: number; all: number } }

/** Where a project stands: beside the road, on the right, facing the camera on the left. */
export function frameOf(stop: Stop): Frame { const h = heading(stop.s), p = centre(stop.s), { scale: k, car, road } = stop.set!, c = -h[0], s = -h[1]; return { c, s, k, x: p[0] - k * (c * car - s * road), z: p[1] - k * (s * car + c * road) }; }

export class Stage {
  readonly shared = sharedUniforms(); readonly renderer: T.WebGLRenderer;
  private scene = new T.Scene(); private cam3 = new T.Camera(); private ground: Ground; private floor: Floor; private landing: Landing | null = null; private walls: Barriers; private car: Car | null = null; private side: Trackside | null = null; private finish: Finish; private bits: Bits; private sky!: Skyline; private above!: ReturnType<typeof overview>;
  private moon: Awaited<ReturnType<typeof moon>> | null = null; private moonMissing = false; private moonAt = { value: new T.Vector4() };
  private stops: Stop[] = []; private frames: (Frame | null)[] = []; private parts = new Map<string, SceneParts>();
  private w = 1; private h = 1; private step: Step = { dpr: 1, glow: true, dots: 1 }; private roll = 0; private spin = [0, 0]; private lastS: number | null = null; private rear = 0; private lastSpun = 0; private gone = false;
  constructor(canvas: HTMLCanvasElement, public layout: Layout, base: string) {
    this.renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' });
    this.renderer.autoClear = false; this.renderer.setClearColor(0x000000, 1); this.scene.matrixWorldAutoUpdate = false;
    this.ground = new Ground(this.renderer, this.shared); this.floor = new Floor(this.shared); this.walls = new Barriers(this.shared); this.finish = new Finish(); this.bits = new Bits(this.shared); this.scene.add(this.bits.mesh, this.floor.mesh, this.ground.group, this.walls.group, stars(this.shared, this.moonAt));
    moon(this.shared, base + 'lap/moon.webp').then(m => { if (this.gone) return m.dispose(); this.moon = m; this.scene.add(m.mesh); }).catch(() => { this.moonMissing = true; });
  }
  /** Puts the stops for a layout on the lap, for example when a phone is turned. */
  setStops(make: (layout: Layout, shared: Stage['shared']) => Stop[], layout = this.layout) {
    for (const p of this.parts.values()) { this.scene.remove(p.group); p.dispose(); } this.parts.clear(); if (this.sky) { this.scene.remove(this.sky.group, this.above.mesh); this.sky.dispose(); this.above.dispose(); }
    this.layout = layout; this.lastS = null; this.stops = make(layout, this.shared); this.frames = this.stops.map(s => s.set ? frameOf(s) : null);
    this.sky = new Skyline(this.shared, layout); this.above = overview(this.shared, layout === 'tall', this.stops[this.stops.length - 1]!.s); this.scene.add(this.sky.group, this.above.mesh);
  }
  setCar(d: CarDots) { this.car = new Car(this.shared, d); this.scene.add(this.car.group); }
  /** The car from the driver's seat, for the garages. It may come later than the rest. */
  setSeat(d: CarDots) { this.car?.setSeat(d); if (this.car?.seat) { const g = this.car.seat.group; g.visible = true; this.renderer.compile(g, this.cam3, this.scene); g.visible = false; } }
  get seated() { return !!this.car?.seat; }
  /** Music is playing, so the record in the garage turns: 33 times a minute. */
  music = false; private turned = 0; private clock = 0;
  setTrackside(b: Baked) { if (this.side) { this.scene.remove(this.side.group); this.side.dispose(); } this.side = new Trackside(this.shared, b); this.scene.add(this.side.group); }

  setLanding(dots: Float32Array) { this.landing = new Landing(this.shared, dots); this.scene.add(this.landing.mesh); }

  resize(w: number, h: number, dpr: number) {
    this.w = w; this.h = h; const r = Math.min(dpr, this.step.dpr); this.renderer.setPixelRatio(r); this.renderer.setSize(w, h, false); const W = Math.floor(w * r), H = Math.floor(h * r); this.finish.resize(W, H); this.shared.uRes!.value.set(W, H);
    const tall = this.layout === 'tall'; // phones hold far more dots per unit, so dots are finer there
    this.shared.uPx!.value = H / 900; this.shared.uDens!.value = tall ? 2 : 1.25; this.shared.uSize!.value = tall ? Math.max(.76, .62 / (H / 900) * .84) : Math.max(1, .62 / (H / 900));
  }
  quality(s: Step, dpr: number) { this.step = s; this.resize(this.w, this.h, dpr); }
  get size() { return { w: this.w, h: this.h }; }

  /** Camera from a mockup-style description, placed by a frame. */
  private pose(c: Cam, f: Frame): Pose {
    const at = (p: V3) => new T.Vector3(f.x + f.k * (f.c * p[0] - f.s * p[2]), p[1] * f.k, f.z + f.k * (f.s * p[0] + f.c * p[2]));
    const o = at(c.o), z = at(c.t).sub(o).normalize(), x = new T.Vector3().crossVectors(z, UP).normalize(), y = new T.Vector3().crossVectors(x, z);
    if (c.roll) { const a = c.roll, X = x.clone(); x.multiplyScalar(Math.cos(a)).addScaledVector(y, -Math.sin(a)); y.multiplyScalar(Math.cos(a)).addScaledVector(X, Math.sin(a)); }
    // a window narrower than the mockup's shape gets a wider view, so the subject still fits
    const want = this.layout === 'tall' ? .462 : 1.6, k = Math.min(1, this.w / this.h / want);
    return { o, q: new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z.negate())), f: c.f * k, sx: c.sh[0] * k, sy: c.sh[1] };
  }
  private blend(a: Pose, b: Pose, t: number): Pose { return { o: a.o.clone().lerp(b.o, t), q: a.q.clone().slerp(b.q, t), f: a.f * (b.f / a.f) ** t, sx: mix(a.sx, b.sx, t), sy: mix(a.sy, b.sy, t) }; }
  /** Behind the car, on the road: it trails along the line the car took and looks into the corner ahead. */
  private chase(s: number, pit: boolean): Pose {
    const tall = this.layout === 'tall', back = tall ? 9.4 : 7.8, far = tall ? 10 : 15, at = (d: number, k: number, y: number): V3 => { const p = beside(d, lane(d, pit) * k); return [p[0], y, p[1]]; };
    // looks at the middle of a long stretch of road ahead, so quick left-rights do not throw the view about
    let bx = 0, bz = 0, b = 0, w = 0; for (let k = -2; k <= 2; k++) { const g = 1 - Math.abs(k) / 3.2, q = at(s + far + k * 6.5, .8, 0); bx += q[0] * g; bz += q[2] * g; b += read(BEND, s + 14 + k * 6) * g; w += g; }
    const bend = b / w, o = at(s - back, .92, tall ? 3 : 2.45), t: V3 = [bx / w, tall ? 1.6 : 1.0, bz / w];
    return this.pose({ o, t, f: tall ? 1.45 : 1.66, sh: [0, tall ? .10 : -.10], roll: bend * .7 }, { x: 0, z: 0, c: 1, s: 0, k: 1 });
  }
  /** Looking from `o` at the car, `up` metres above the road. */
  private watch(o: T.Vector3, car: { x: number; z: number }, up: number) { const w = new T.Vector3(o.x - car.x, o.y - up, o.z - car.z).normalize(), x = new T.Vector3().crossVectors(UP, w).normalize(); return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, new T.Vector3().crossVectors(w, x), w)); }
  /** Where the car was in the last picture: -1..1 across and up, and how far away in metres. */
  get carInView() { const S = this.shared as Record<string, { value: any }>, c = S.uCar!.value, v = new T.Vector4(c.x, .5, c.y, 1).applyMatrix4(S.uView!.value), far = -v.z; v.applyMatrix4(S.uProj!.value); return [v.x / v.w, v.y / v.w, far] as const; }
  private aimMoon(a: Stop['moon'], b: Stop['moon'], t: number, up: number, all: number) {
    const D = Math.PI / 180, az = mix(a.at[0], b.at[0], t) * D, el = mix(a.at[1], b.at[1], t) * D, r = mix(a.r, b.r, t), c = new T.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)), x = new T.Vector3().crossVectors(c, UP).normalize(), y = new T.Vector3().crossVectors(x, c);
    const m: Moon = { c, x: x.multiplyScalar(r), y: y.multiplyScalar(r), at: this.moonAt.value.set(c.x, c.y, c.z, Math.cos(Math.atan(r))), show: all * (a.show && b.show ? 1 : mix(a.show ? 1 - ss(.3, .6, t) : 0, b.show ? 1 : 0, ss(.35, .6, t))) };
    if (m.show < .5) this.moonAt.value.w = 0; this.shared.uGlint!.value.set(Math.sin(az), -Math.cos(az), Math.atan(r), m.show); this.moon?.set(m, up); return m;
  }
  private partsOf(i: number) { const s = this.stops[i]!, f = this.frames[i]; if (!s.set || !f) return; let p = this.parts.get(s.id); if (!p) { p = s.set.build(); p.group.matrixAutoUpdate = false; p.group.matrix.set(f.k * f.c, 0, -f.k * f.s, f.x, 0, f.k, 0, 0, f.k * f.s, 0, f.k * f.c, f.z, 0, 0, 0, 1); p.group.matrixWorld.copy(p.group.matrix); this.parts.set(s.id, p); this.scene.add(p.group); } return p; }

  /** Makes a stop's dots and draws it once unseen. Done for every stop before the live view shows: the browser finishes shaders at their first use, which would stutter mid-drive. */
  build(i: number) { if (this.stops[i]) this.cost(() => this.draw(i, 0, 0)); }
  /** Everything there is, prepared in the background and piece by piece, so what is on screen meanwhile keeps moving. */
  async prepare() { for (let i = 0; i < this.stops.length && !this.gone; i++) { this.partsOf(i); await breath(); } await this.finish.prepare(this.renderer, this.scene, this.cam3, () => this.gone); }
  /** Draws one picture and waits for the graphics chip to finish it: the true cost in ms. */
  cost(draw: () => void) { const g = this.renderer.getContext(), px = new Uint8Array(4), sync = () => g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); sync(); const t = performance.now(); draw(); sync(); return performance.now() - t; }
  ready(i: number) { const s = this.stops[i]!; return !!this.car && !!this.side && (this.parts.get(s.id)?.ready?.() ?? true) && (!s.moon.show || !!this.moon || this.moonMissing); }

  /** The camera of a stop, with the car at `car`. */
  private stand(n: Stop, i: number, car: Frame) { return this.pose(n.cam, n.on === 'car' ? car : n.on === 'set' ? this.frames[i]! : { x: 0, z: 0, c: 1, s: 0, k: UNIT }); }

  /** The landing page's camera: the car from the front. `k`: how far it has swung round behind it; at 1 it is the camera of the first stop. */
  private front(k: number, time: number, car: { x: number; z: number; c: number; s: number }) {
    const A = FRONT[this.layout], end = this.stops[0]!.cam, arc = Math.sin(Math.PI * k);
    // it drifts a little for as long as anyone looks at it. On the way round it comes closer, rises, and sees more
    const turn = mix(A.turn + .045 * Math.sin(time * .32), Math.atan2(end.o[2], end.o[0] - ROUND) + 2 * Math.PI, k), far = mix(A.far - .12 * (1 - Math.cos(time * .21)), Math.hypot(end.o[2], end.o[0] - ROUND), k) - arc, near = ss(0, .4, k), on = ss(.42, 1, k), at = (q: 0 | 1 | 2) => mix(mix(A.look[q], [0, .6, 0][q]!, near), end.t[q], on);
    return this.pose({ o: [ROUND + far * Math.cos(turn), mix(A.up, end.o[1], k) + .9 * arc, far * Math.sin(turn)], t: [at(0), at(1), at(2)], f: mix(A.f, end.f, k) * (1 - .3 * arc), sh: [mix(A.sh[0], end.sh[0], k), mix(A.sh[1], end.sh[1], k)], roll: 0 }, { ...car, k: 1 });
  }
  /** Draws the landing page. `down`: how far the camera has swung round behind the car; at 1 it is the picture of the first stop. */
  land(down: number, time: number, fade = 1) {
    const S = this.shared as Record<string, { value: any }>, n = this.stops[0]!, s = n.s, car = carAt(s, false), A = FRONT[this.layout];
    S.uTime!.value = time; S.uCar!.value.set(car.x, car.z, car.c, car.s); S.uHead!.value = n.headlight * mix(FACING, 1, ss(.3, 1, down));
    // halfway round no moon is in the picture, so there it can change its place
    this.paint({ i: 0, j: 1, s, car, p: this.front(down, time, car), time, fade, moon: 0, city: 0, moonUp: -.002, moonAs: down < .5 ? A.moon : n.moon, studio: q => A.studio[q].map((v, m) => mix(v, n.studio[q][m]!, down)), rolled: s, steer: 0, box: false, rest: 1 - down });
  }
  /** Draws the way in. `grown`: how much of the dust has become the track. `down`: how far the camera has dived from high up to the car; at 1 it is the landing page. */
  arrive(grown: number, down: number, time: number, fade = 1) {
    const S = this.shared as Record<string, { value: any }>, n = this.stops[0]!, s = n.s, car = carAt(s, false), A = FRONT[this.layout], world = ss(.40, .82, down);
    S.uTime!.value = time; S.uCar!.value.set(car.x, car.z, car.c, car.s); S.uHead!.value = n.headlight * FACING * world;
    const high = this.pose({ ...eye(this.layout === 'tall', .05 * Math.sin(time * .15) + .35 * (1 - ss(0, 1, grown))), roll: 0 }, { x: 0, z: 0, c: 1, s: 0, k: 1 }); let p = high;
    if (down > 0) {
      const low = this.front(0, time, car), ahead = (q: T.Quaternion) => new T.Vector3(0, 0, -1).applyQuaternion(q), look = ahead(low.q).setY(0).normalize();
      // along a curve that ends over the road in front of the car, so the picture glides in and does not drop
      const near = low.o.clone().addScaledVector(look, -40).setY(low.o.y + 15), mid = high.o.clone().lerp(near, .55).setY(mix(high.o.y, near.y, .72)), u = 1 - down, o = new T.Vector3().addScaledVector(high.o, u ** 3).addScaledVector(mid, 3 * u * u * down).addScaledVector(near, 3 * u * down * down).addScaledVector(low.o, down ** 3), turn = ss(.05, .9, down);
      // it turns to the car and then to the landing page's view, and stays level all the way
      const angles = (v: T.Vector3) => [Math.atan2(v.z, v.x), Math.asin(v.y)] as const, to = (a: readonly [number, number], b: readonly [number, number], k: number) => [a[0] + Math.atan2(Math.sin(b[0] - a[0]), Math.cos(b[0] - a[0])) * k, mix(a[1], b[1], k)] as const, [yaw, tip] = to(to(angles(ahead(high.q)), angles(ahead(this.watch(o, car, 1))), ss(.02, .55, down)), angles(ahead(low.q)), ss(.5, 1, down));
      p = { o, q: this.watch(new T.Vector3(-Math.cos(yaw) * Math.cos(tip), -Math.sin(tip), -Math.sin(yaw) * Math.cos(tip)), { x: 0, z: 0 }, 0), f: high.f * (low.f / high.f) ** turn, sx: mix(high.sx, low.sx, turn), sy: mix(high.sy, low.sy, turn) };
    }
    this.paint({ i: 0, j: 1, s, car, p, time, fade, moon: 0, city: 0, moonUp: p.o.y > 20 ? -p.o.y / 1500 : -.002, moonAs: A.moon, studio: q => A.studio[q], rolled: s, steer: 0, box: false, rest: 1, world, dust: { grown, all: 1 - ss(.62, .92, down) } });
  }

  /** Draws the lap at `pos` (0 = first stop, 1.5 = halfway from the second to the third). */
  draw(pos: number, time: number, fade = 1) {
    const S = this.shared as Record<string, { value: any }>, last = this.stops.length - 1, i = Math.min(last - 1, Math.floor(Math.max(0, pos))), t = Math.min(1, Math.max(0, pos - i)), A = this.stops[i]!, B = this.stops[i + 1]!, tall = this.layout === 'tall';
    const pit = i >= 3, s = run(i, t), car = carAt(s, pit), onCar: Frame = { ...car, k: 1 }, end = B.on === 'lap', e = ss(.2, .8, t);
    S.uTime!.value = time; S.uCar!.value.set(car.x, car.z, car.c, car.s); S.uHead!.value = mix(A.headlight, B.headlight, end ? ss(.55, .9, t) : e) + (A.on === 'lap' ? 0 : .45 * ss(.05, .3, t) * (1 - ss(.7, .95, t)) * (A.headlight < .9 ? 1 : 0));
    // camera: leave the stop, drive behind the car, arrive. At a project it rides along beside the car, so the car can never outrun it
    const at = (n: Stop, j: number): Pose => { const q = this.stand(n, j, onCar); if (n.on === 'set') { const h = carAt(n.s, pit); q.o.x += car.x - h.x; q.o.z += car.z - h.z; } return q; }, behind = this.chase(s, pit);
    const out = ss(0, .2, t), into = end ? 0 : ss(.74, 1, t);
    let p = t <= 0 ? at(A, i) : this.blend(at(A, i), behind, out); if (into > 0) p = this.blend(p, at(B, i + 1), into);
    // while the camera swings between a stop and the car's back, it keeps its eye on the car
    const swing = Math.max(A.on === 'set' ? 1 - Math.abs(2 * out - 1) : 0, B.on === 'set' ? 1 - Math.abs(2 * into - 1) : 0); if (swing > 0) p.q.slerp(this.watch(p.o, car, tall ? 1.2 : 2.2), ss(0, .8, swing) * .8);
    if (end) { // the crane: up and back while it keeps watching the car, then it turns to the whole lap and the bay
      const k = ss(.40, 1, t), z = at(B, i + 1), y = p.o.y, q = p.q; p = this.blend(p, z, k); p.o.y = y * (z.o.y / y) ** ss(.24, .72, t);
      const turn = ss(.58, 1, t);
      p.q = q.clone().slerp(this.watch(p.o, car, .8), ss(.24, .42, t)).slerp(z.q, turn); p.sx = mix(behind.sx, z.sx, turn); p.sy = mix(behind.sy, z.sy, turn); }
    const w = end ? 0 : ss(.3, .7, t), studio = (k: 'moon' | 'fill' | 'strip') => A.studio[k].map((q, j) => mix(q, B.studio[k][j]!, w));
    this.paint({ i, j: i + 1, s, car, p, time, fade, moon: end ? ss(.3, 1, t) : t, city: e, moonUp: p.o.y > 20 ? -p.o.y / 1500 : -.002, studio, rolled: s, steer: Math.atan(3.6 * read(BEND, s + 2)) * 1.3,
      box: pit && near0(s) > -150 && near0(s) < PIT.to });
  }

  /** Draws the car wherever a visitor has driven it. `dt`: seconds since the last picture, for the camera, which follows a little late. */
  drive(d: Driven, time: number, dt: number, fade = 1) {
    const S = this.shared as Record<string, { value: any }>, tall = this.layout === 'tall', from = this.stops[0]!.s, s = ((d.s - from) % LENGTH + LENGTH) % LENGTH + from, pits = this.stops.length - 2;
    let i = 0; while (i < pits && s >= this.stops[i + 1]!.s) i++; const j = i === pits ? 0 : i + 1, A = this.stops[i]!, B = this.stops[j]!, t = (s - A.s) / ((j ? B.s : from + LENGTH) - A.s), e = ss(.2, .8, t);
    const car = { x: d.x, z: d.z, c: Math.cos(d.a), s: Math.sin(d.a) }, C = this.chaser, late = (k: number) => 1 - Math.exp(-dt * k), fast = Math.min(1, Math.abs(d.v) / 54);
    if (!C.on) { C.on = C.fresh = true; C.a = d.a; C.fast = fast; C.box = d.box ? 1 : 0; C.shake = 0; C.v = d.v; C.was = d.a; C.push = C.side = C.shift = C.rest = C.look = 0; C.gear = d.gear; }
    let turn = d.a - C.a; turn -= 2 * Math.PI * Math.round(turn / (2 * Math.PI)); C.a += turn * late(5.5); C.fast += (fast - C.fast) * late(2.5); C.box += ((d.box ? 1 : 0) - C.box) * late(3); C.shake = Math.max(C.shake * Math.exp(-dt * 7), Math.min(1, d.hit / 16));
    // what the driver feels: pushed back or forward, to the side, a nudge at every gear change, kerbs under the wheels
    if (dt > 0) { let yaw = d.a - C.was; yaw -= 2 * Math.PI * Math.round(yaw / (2 * Math.PI)); C.push += (Math.max(-60, Math.min(40, (d.v - C.v) / dt)) - C.push) * late(7); C.side += (Math.max(-55, Math.min(55, d.v * yaw / dt)) - C.side) * late(7); C.v = d.v; C.was = d.a; }
    if (d.gear > C.gear && d.gas) C.shift = 1; C.gear = d.gear; C.shift *= Math.exp(-dt * 9);
    const kerb = Math.abs(d.v) > 8 ? onKerb(s, d.off) * Math.min(1, Math.abs(d.v) / 30) : 0, rumble = Math.max(C.shake, .32 * kerb, .10 * C.fast ** 2);
    if (dt > 0) {
      // the floor touches down at top speed for a moment at a time, and wherever the car hits something
      const low = d.v > 34 && Math.sin(d.trip * .021) + Math.sin(d.trip * .057 + 1) > .55 ? 120 + (d.v - 34) * 38 : 0; this.bits.sparks(car, d.v, time, dt, low + (d.hit > 2.5 ? 700 : 0) + (kerb > .7 ? 60 : 0));
      this.bits.smoke(car, d.v, time, dt, !d.stay && !d.gas && d.brake && d.v > 22 ? 160 : 0); }
    S.uTime!.value = time; S.uCar!.value.set(car.x, car.z, car.c, car.s); S.uHead!.value = mix(1, .3, C.box);
    // behind the car, inside the walls, looking where the road goes as long as the car points that way
    const back = (tall ? 9.2 : 7.4) + .35 * C.fast + Math.max(-.9, Math.min(.6, C.push * .02)) - .14 * C.shift, ahead = tall ? 10 : 15, h = heading(s), along = Math.min(1, Math.max(0, (h[0] * car.c + h[1] * car.s - .5) / .4)) * mix(1, .3, C.box), dir = [Math.cos(C.a), Math.sin(C.a)] as const;
    let o: V3 = [d.x - dir[0] * back, (tall ? 3 : 2.45) - .25 * C.fast + .1 * rumble * Math.sin(time * 61), d.z - dir[1] * back]; const at = d.stay ? { s, off: 0 } : locate(o[0], o[2], s - back * .8), off = Math.min(read(walls.right, at.s) - .7, Math.max(.7 - read(walls.left, at.s), at.off)); if (Math.abs(off - at.off) > .01 && Math.abs(at.s - s) < 30) { const q = beside(at.s, off); o = [q[0], o[1], q[1]]; }
    let bx = 0, bz = 0, w = 0; for (let k = -2; k <= 2; k++) { const g = 1 - Math.abs(k) / 3.2, q = beside(s + ahead + k * 6, Math.min(4, Math.max(-4, d.off)) * .5); bx += q[0] * g; bz += q[1] * g; w += g; }
    // eased: a car that a wall has just turned would otherwise be thrown across the picture
    C.along += (along - C.along) * (C.fresh ? 1 : late(3)); C.fresh = false; const straight = [d.x + dir[0] * ahead, d.z + dir[1] * ahead] as const, lean = .5 * C.along;
    let p = this.pose({ o, t: [mix(straight[0], bx / w, lean), (tall ? 1.6 : 1) + .06 * rumble * Math.sin(time * 47), mix(straight[1], bz / w, lean)], f: (tall ? 1.45 : 1.66) * (1 - .2 * C.fast ** 1.5), sh: [0, tall ? .16 : -.10], roll: turn * .10 }, { x: 0, z: 0, c: 1, s: 0, k: 1 });
    // stopped beside a project: the camera swings round to the picture, and back when the car moves off
    const beside0 = d.free && Math.abs(d.v) < 2.2 ? this.stops.findIndex(n => n.set && s - n.s > -50 && s - n.s < 34) : -1;
    C.rest = beside0 > 0 ? C.rest + dt : 0; if (beside0 > 0) C.at0 = beside0; C.look = Math.max(0, Math.min(1, C.look + (C.rest > .45 ? dt / 1.5 : -dt / .8))); const view = this.stops[C.at0]!, k0 = ss(0, 1, C.look);
    if (k0 > 0) { p = this.blend(p, this.pose(view.cam, this.frames[C.at0]!), k0); p.q.slerp(this.watch(p.o, car, tall ? 1.2 : 2.2), ss(0, .8, 1 - Math.abs(2 * k0 - 1)) * .6); S.uHead!.value = mix(S.uHead!.value, view.headlight, k0); }
    // in a garage the driver looks out of the car. To leave, the view rises out of the seat, lets the car go from under it, and then follows it out
    const y = d.stay; let indoors = 0, seat = 0, leds = 0;
    if (y && y.part !== 'out') {
      const fire = y.part === 'fire' ? y.t : 0, rise = ss(FIRE - .42, FIRE, fire), hum = fire ? .0016 * ss(.2, .45, fire) : 0, still = 1 - ss(0, .3, fire), up = .62 * rise + (this.seated ? 0 : .3), v = SEAT[this.layout];
      const o: V3 = [EYE[0] + .004 * Math.sin(time * .5) * still + hum * Math.sin(time * 71), EYE[1] + up + .003 * Math.sin(time * .83) * still + hum * Math.sin(time * 97), .005 * Math.sin(time * .37) * still];
      p = C.stand = this.pose({ o, t: [o[0] + 10, o[1] + 10 * v.look - 1.6 * rise, o[2] + .10 * Math.sin(time * .23) * still], f: v.f, sh: [this.layout === 'wide' && this.h <= 500 ? ASIDE * (1 - rise) : 0, v.sh * (1 - rise)] }, { x: d.x, z: d.z, c: car.c, s: car.s, k: 1 }); C.left = 0; C.door = room(y.garage);
      seat = 1 - ss(FIRE - .30, FIRE - .08, fire); indoors = 1; leds = fire ? Math.min(1, ss(.15, .75, fire) + .001) : 0; S.uHead!.value *= ss(.25, .6, fire);
    } else if (C.stand) {
      // first out through the doors, then along the lane, and looking at the road in front of the car as long as the car is right below
      C.left += dt / 1.9; const l = C.left, from = C.stand.o, to = p.o, f = C.door, dx = to.x - from.x, dz = to.z - from.z, along = ss(.30, 1, l) * (dx * f.c + dz * f.s), out = ss(.08, .82, l) * (dz * f.c - dx * f.s), front = 7 * (1 - ss(.15, .6, l)); from.y += dt * 1.1 * (1 - ss(0, .5, l)); p = this.blend(C.stand, p, ss(.12, 1, l));
      p.o.x = from.x + along * f.c - out * f.s; p.o.z = from.z + along * f.s + out * f.c; p.q.slerp(this.watch(p.o, { x: d.x + front * car.c, z: d.z + front * car.s }, .9), ss(.02, .28, l) * (1 - ss(.55, 1, l))); indoors = 1 - ss(.35, .8, C.left); if (C.left >= 1) C.stand = null;
    }
    // taking over from the scrolled drive: glide from where the camera was, unless that is far away
    if (C.from) { C.glide = Math.min(1, C.glide + dt / .9); const k = ss(0, 1, C.glide), rest: Pose = { ...C.from, o: C.from.o.clone().add(new T.Vector3(d.x - C.at[0], 0, d.z - C.at[1])) }; p = this.blend(rest, p, k); p.q.slerp(this.watch(p.o, car, tall ? 1.2 : 2.2), ss(0, .8, 1 - Math.abs(2 * k - 1)) * .7); if (C.glide >= 1) C.from = null; }
    const studio = (k: 'moon' | 'fill' | 'strip') => this.stops[0]!.studio[k].map((q, n) => mix(q, this.stops[pits]!.studio[k][n]!, C.box)).map((q, n) => mix(mix(q, view.studio[k][n]!, k0), RING[k][n]!, indoors));
    this.paint({ i, j, s, car, p, time, fade, moon: t, city: e, moonUp: -.002, studio, rolled: d.trip, steer: d.steer, box: d.box,
      body: [C.push * .00042 - .004 * C.shift, C.side * .00062, .012 * rumble * Math.sin(time * 53)], red: d.limiter ? (Math.sin(time * 15) > 0 ? 1.15 : .25) : d.brake && d.v > 1 ? 1.45 : 1, rest: Math.max(k0, C.stand ? 1 - C.left : 0), spun: d.spun, seat, leds });
  }
  private chaser: { on: boolean; a: number; fast: number; box: number; shake: number; from: Pose | null; at: [number, number]; glide: number; v: number; was: number; push: number; side: number; gear: number; shift: number; rest: number; look: number; at0: number; along: number; fresh: boolean; /** Where the camera rose out of the car that is leaving its garage, and how far it has gone after it. */ stand: Pose | null; left: number; door: { c: number; s: number } } = { on: false, along: 0, fresh: true, a: 0, fast: 0, box: 0, shake: 0, from: null, at: [0, 0], glide: 1, v: 0, was: 0, push: 0, side: 0, gear: 1, shift: 0, rest: 0, look: 0, at0: 1, stand: null, left: 0, door: { c: 1, s: 0 } };
  /** The camera of the last picture. */
  private last: { p: Pose; x: number; z: number } | null = null;
  /** The next `drive` starts afresh. Says whether the camera is close enough to glide there; if not, fade across. */
  takeOver(x = 1e9, z = 1e9) { const C = this.chaser, l = this.last; C.on = false; C.stand = null; C.from = null; C.glide = 1; this.bits.clear(); if (!l || Math.hypot(l.p.o.x - x, l.p.o.y - 2, l.p.o.z - z) > 90 || l.p.o.y > 20) return false; C.from = l.p; C.at = [l.x, l.z]; C.glide = 0; return true; }

  private way: { p: Pose; time: number }[] = [];
  /** Where the camera was a moment ago, so that what stands still can leave a trail. Nowhere else when it has just been put somewhere new. */
  private trail(p: Pose, time: number, asp: number, n: number, far: number) {
    const S = this.shared as Record<string, { value: any }>, W = this.way, l = W[W.length - 1], when = time - TRAIL;
    if (l && (time < l.time || time - l.time > .15 || l.p.o.distanceTo(p.o) > 9)) W.length = 0; W.push({ p, time }); while (W.length > 2 && W[1]!.time <= when) W.shift();
    const a = W[0]!, b = W[1] ?? a, k = b.time > a.time ? Math.max(0, (when - a.time) / (b.time - a.time)) : 0, q = this.blend(a.p, b.p, Math.min(1, k));
    const m = new T.Matrix4().compose(q.o, q.q, new T.Vector3(1, 1, 1)).invert(); S.uPast!.value.set(q.f / asp, 0, -q.sx / asp, 0, 0, q.f, -q.sy, 0, 0, 0, -(far + n) / (far - n), -2 * far * n / (far - n), 0, 0, -1, 0).multiply(m);
    return q.o.distanceToSquared(p.o) > 1e-8 || q.q.angleTo(p.q) > 1e-5;
  }

  private paint({ i, j, s, car, p, time, fade, moon, city, moonUp, studio, rolled, steer, box, body = [0, 0, 0], red = 1, rest = 0, spun = 0, seat = 0, leds = 0, moonAs, world = 1, dust }: Painted) {
    const S = this.shared as Record<string, { value: any }>, tall = this.layout === 'tall', last = this.stops.length - 1, A = this.stops[i]!, B = this.stops[j]!; this.last = { p, x: car.x, z: car.z };
    const view = new T.Matrix4().compose(p.o, p.q, new T.Vector3(1, 1, 1)).invert(), asp = this.w / this.h, n = .12, far = 4000;
    // the car stays clear of the edges: on a narrow phone the picture slides over a little when it would not. Not while the driver has stopped to look at a project
    const c = new T.Vector3(car.x, .5, car.z).applyMatrix4(view), u = (p.f * c.x / -c.z + p.sx) / asp, edge = tall ? .45 : .55; if (c.z < -1 && Math.abs(u) > edge) p.sx -= (u - Math.sign(u) * edge) * asp * .9 * (1 - rest);
    S.uCam!.value.copy(p.o); S.uView!.value.copy(view); S.uF!.value = p.f * 450; S.uProj!.value.set(p.f / asp, 0, -p.sx / asp, 0, 0, p.f, -p.sy, 0, 0, 0, -(far + n) / (far - n), -2 * far * n / (far - n), 0, 0, -1, 0);
    if (dust) this.way.length = 0; // nothing trails on the way in
    const moving = this.trail(p, time, asp, n, far);
    const look = new T.Vector3(0, 0, -1).applyQuaternion(p.q), down = Math.atan((1 + p.sy) / p.f) - Math.asin(look.y), bottom = down > .01 ? p.o.y / Math.tan(Math.min(1.5, down)) : 1e4, high = p.o.y;
    // the projects: lamps on the ground and dots, brighter the closer the car is
    const fin = this.stops[last]!, dir = [fin.cam.t[0] - fin.cam.o[0], fin.cam.t[2] - fin.cam.o[2]]; S.uBay!.value.set(dir[0], dir[1], (tall ? 14.5 : 10.2) * UNIT, 0);
    [[i, S.uLampA!], [j, S.uLampB!]].forEach(([n, L], k) => { const stop = this.stops[n as number]!, f = this.frames[n as number], near = Math.max(1 - Math.min(1, Math.abs(s - stop.s) / 150), n === this.chaser.at0 ? rest : 0), lamps = (L as { value: T.Vector4[] }).value; S.uK!.value[k] = f?.k ?? 1; for (let q = 0; q < 5; q++) { const l = stop.set?.lamps[q]; if (!l || !f) { lamps[q]!.set(0, 0, 0, 0); continue; } lamps[q]!.set(f.x + f.k * (f.c * l[0] - f.s * l[2]), l[1] * f.k, f.z + f.k * (f.s * l[0] + f.c * l[2]), l[3] * Math.min(1, Math.max(0, (near - .3 - q * .09) / .22))); } this.partsOf(n as number)?.update(near, time); });
    for (const [id, q] of this.parts) if (world <= 0 || id !== A.id && id !== B.id) q.group.visible = false;
    // the road point nearest the camera, for the walls
    let best = 1e9, cs = s; for (let k = -140; k <= 60; k += 2) { const q = POINTS[((Math.round((s + k) / STEP) % N) + N) % N]!, d = Math.hypot(q[0] - p.o.x, q[1] - p.o.z); if (d < best) { best = d; cs = s + k; } }
    const h = heading(cs), v = { cam: p.o, look, bottom, f: p.f, asp, sx: p.sx, dens: S.uDens!.value, F: p.f * 450 };
    const there = this.step.dots * world; this.floor.update((1 - ss(9, 26, high)) * world); this.ground.group.visible = this.sky.group.visible = world > 0; if (world > 0) this.ground.update(v, there, moving); this.walls.update(cs, h[0] * look.x + h[1] * look.z, world > 0 ? high : 1e4, there); if (this.music) this.turned = (this.turned - Math.min(.1, Math.max(0, time - this.clock)) * 3.49) % (2 * Math.PI); this.clock = time; if (this.side) { this.side.group.visible = world > 0; if (world > 0) this.side.update(v, there, this.turned); }
    this.above.show(dust ? 0 : ss(22, 110, high)); this.landing?.update(dust?.grown ?? 1, dust?.all ?? 0, time, this.step.dots); this.sky.own.uAll.value = mix(A.city, B.city, city) * world; this.sky.own.uHigh.value = ss(20, 120, high); this.aimMoon(moonAs ?? A.moon, moonAs ?? B.moon, moon, moonUp, world);
    if (this.car) {
      const c = this.car.own; this.car.group.visible = world > 0; this.car.look(seat, world); if (this.car.seat) { const q = this.car.seat.own; q.uLeds!.value = leds; q.uRuns!.value = leds > 0 ? 1 : 0; } c.uMoon!.value.set(...studio('moon')).normalize(); c.uFill!.value.set(...studio('fill')).normalize(); c.uStudio!.value.set(...studio('strip'));
      // the mast ahead sweeps its light over the car as it passes
      const q = near0(s) / MAST_GAP, d = (Math.round(q) - q) * MAST_GAP; c.uSweep!.value.set(d, 9, box ? -3 : 3, box ? .5 : .75);
      const ds = this.lastS === null ? 0 : rolled - this.lastS; // a wheel that turns too far between two pictures seems to stand still or run backwards, so the turn shown is held below that
      const turn = Math.abs(ds) < 20 ? ds / .335 : 0; this.roll += .30 * Math.tanh(turn / .30); this.lastS = rolled; c.uRoll!.value = this.roll % 6.28318;
      const extra = (spun - this.lastSpun) / .335; this.lastSpun = spun; this.rear += .30 * Math.tanh(Math.abs(extra) < 20 ? extra / .30 : 0); c.uRear!.value = this.rear % 6.28318;
      [Math.min(1, Math.abs(turn) / .12), Math.abs(turn) / (Math.abs(turn) + 2)].forEach((w, q) => { this.spin[q]! += (w - this.spin[q]!) * .3; }); c.uSpin!.value.set(...this.spin); c.uBody!.value.set(...body); c.uRed!.value = red; c.uSteer!.value = steer; this.car.update(this.step.dots); }
    this.finish.render(this.renderer, this.scene, this.cam3, this.step.glow, fade);
  }
  dispose() { this.gone = true; for (const p of this.parts.values()) p.dispose(); this.moon?.dispose(); this.side?.dispose(); this.sky?.dispose(); this.above?.dispose(); this.car?.dispose(); this.landing?.dispose(); this.walls.dispose(); this.ground.dispose(); this.floor.dispose(); this.finish.dispose(); this.bits.dispose(); this.renderer.dispose(); }
}
