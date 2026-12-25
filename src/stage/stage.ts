// Owns the one canvas: size, camera, passes and quality. It is told where on the lap to draw; it never looks at the page.
import * as T from 'three';
import { makeLeg, onRoad, place, turn, type Leg } from '../scenes/leg';
import { HEIGHTS, type Cam, type Layout, type SceneParts, type StopScene, type V3 } from '../scenes/types';
import type { CarDots } from '../dots/sample.worker';
import type { Step } from '../lap/quality';
import { Car } from './car'; import { Ground } from './ground'; import { moon, stars } from './sky'; import { sharedUniforms } from './shared'; import { Finish } from './finish-pass';

const ss = (a: number, b: number, x: number) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
interface Pose { o: T.Vector3; q: T.Quaternion; f: number; sx: number; sy: number }

interface Moon { mesh: T.Points | null; missing?: boolean; at: T.Vector4; c: T.Vector3; x: T.Vector3; y: T.Vector3; own: { uSky: { value: number } } }

export class Stage {
  readonly shared = sharedUniforms();
  readonly renderer: T.WebGLRenderer;
  private scene = new T.Scene(); private cam3 = new T.Camera(); private ground: Ground; private car: Car | null = null; private finish: Finish;
  private legs: Leg[] = []; private parts = new Map<string, SceneParts>(); private moons = new Map<string, Moon>();
  private sky = { uSky: { value: 1 }, uMoonAt: { value: new T.Vector4(0, 1, 0, 0) }, uTurn: { value: new T.Vector2(1, 0) } }; private turns: number[] = [];
  private w = 1; private h = 1; private step: Step = { dpr: 1, glow: true, dots: 1 }; private roll = 0; private lastS: number | null = null;
  private stops: StopScene[] = [];
  constructor(canvas: HTMLCanvasElement, public layout: Layout, private base: string) {
    this.renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' });
    this.renderer.autoClear = false; this.renderer.setClearColor(0x000000, 1); this.scene.matrixWorldAutoUpdate = false;
    this.ground = new Ground(this.renderer, this.shared); this.finish = new Finish();
    this.scene.add(this.ground.group, stars(this.shared, this.sky));
  }
  private layLegs() { this.legs = []; this.turns = [0]; for (let i = 0; i < this.stops.length - 1; i++) { const l = makeLeg(this.stops[i], this.stops[i + 1]); this.legs.push(l); this.turns.push(this.turns[i] - Math.atan2(l.b.s, l.b.c)); } }
  /** Puts other scenes on the road, for example when a phone is turned. */
  setStops(make: (shared: Stage['shared']) => StopScene[], layout = this.layout) {
    for (const p of this.parts.values()) { this.scene.remove(p.group); p.dispose(); } this.parts.clear();
    for (const m of this.moons.values()) if (m.mesh) { this.scene.remove(m.mesh); m.mesh.geometry.dispose(); (m.mesh.material as T.Material).dispose(); } this.moons.clear();
    this.ground.forget(); this.lastS = null; this.layout = layout; this.stops = make(this.shared); this.layLegs();
  }
  setCar(d: CarDots) { this.car = new Car(this.shared, d); this.scene.add(this.car.group); }

  resize(w: number, h: number, dpr: number) {
    this.w = w; this.h = h; const r = Math.min(dpr, this.step.dpr); this.renderer.setPixelRatio(r); this.renderer.setSize(w, h, false); const W = Math.floor(w * r), H = Math.floor(h * r); this.finish.resize(W, H); this.shared.uRes.value.set(W, H);
    const tall = this.layout === 'tall'; // phones hold far more dots per unit, so dots are finer there
    this.shared.uPx.value = H / 900; this.shared.uDens.value = tall ? 1.75 : 1.04; this.shared.uSize.value = tall ? Math.max(.76, .62 / (H / 900) * .84) : Math.max(1, .62 / (H / 900));
  }
  quality(s: Step, dpr: number) { this.step = s; this.resize(this.w, this.h, dpr); }
  get size() { return { w: this.w, h: this.h }; }

  /** Camera pose from a mockup-style description, placed by a frame (turn, scale, shift). */
  private pose(c: Cam, f: { x: number; z: number; c: number; s: number; k: number }): Pose {
    const at = (p: V3) => { const q = place(f, [p[0], p[2]]); return new T.Vector3(q[0], p[1] * f.k, q[1]); };
    const o = at(c.o), z = at(c.t).sub(o).normalize(), x = new T.Vector3().crossVectors(z, new T.Vector3(0, 1, 0)).normalize(), y = new T.Vector3().crossVectors(x, z);
    if (c.roll) { const a = c.roll, X = x.clone(); x.multiplyScalar(Math.cos(a)).addScaledVector(y, -Math.sin(a)); y.multiplyScalar(Math.cos(a)).addScaledVector(X, Math.sin(a)); }
    // a window narrower than the mockup's shape gets a wider view, so the subject still fits
    const asp = this.w / this.h, want = this.layout === 'tall' ? .462 : 1.6, k = Math.min(1, asp / want);
    return { o, q: new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z.negate())), f: c.f * k, sx: c.sh[0] * k, sy: c.sh[1] };
  }
  private blend(a: Pose, b: Pose, t: number): Pose { return { o: a.o.clone().lerp(b.o, t), q: a.q.clone().slerp(b.q, t), f: a.f * (b.f / a.f) ** t, sx: mix(a.sx, b.sx, t), sy: mix(a.sy, b.sy, t) }; }

  /** The moon hangs at a fixed place in a stop's picture. Each leg has its own axes, so its direction is worked out again for the leg in use. */
  private aimMoon(s: StopScene, frame: { x: number; z: number; c: number; s: number; k: number }) {
    if (!s.moon) return; let m = this.moons.get(s.id);
    const p = this.pose(s.cam, frame), k = p.f / s.cam.f, r = s.moon.r * k, X = new T.Vector3(1, 0, 0).applyQuaternion(p.q), Y = new T.Vector3(0, 1, 0).applyQuaternion(p.q), Z = new T.Vector3(0, 0, -1).applyQuaternion(p.q);
    if (!m) {
      const made: Moon = m = { mesh: null, at: new T.Vector4(), c: new T.Vector3(), x: new T.Vector3(), y: new T.Vector3(), own: { uSky: { value: 1 } } }, { at, hide } = s.moon, R = s.moon.r; this.moons.set(s.id, made);
      moon(this.shared, this.base + 'lap/' + s.moon.file, made, made.own, Math.PI * (r * 450) ** 2, hide && ((u, v) => hide(at[0] + u * R, at[1] + v * R))).then(mesh => { if (this.moons.get(s.id) !== made) { mesh.geometry.dispose(); return; } made.mesh = mesh; this.scene.add(mesh); }).catch(() => { made.missing = true; });
    }
    m.c.copy(Z).multiplyScalar(p.f).addScaledVector(X, s.moon.at[0] * k - p.sx).addScaledVector(Y, s.moon.at[1] - p.sy); m.x.copy(X).multiplyScalar(r); m.y.copy(Y).multiplyScalar(r);
    const D = m.c.length(); m.at.set(m.c.x / D, m.c.y / D, m.c.z / D, Math.cos(Math.atan(r / D))); return m;
  }

  private partsOf(s: StopScene) { let p = this.parts.get(s.id); if (!p && s.build) { p = s.build(); p.group.matrixAutoUpdate = false; this.parts.set(s.id, p); this.scene.add(p.group); } return p; }

  /** Makes a stop's dots and draws it once unseen. Done for every stop before the live view shows: the browser finishes shaders at their first use, which would stutter mid-drive. */
  build(i: number) { if (this.stops[i]) this.cost(i, 0, 0); }
  /** Draws one picture and waits for the graphics chip to finish it: the true cost in ms. */
  cost(pos: number, time: number, fade: number) { const g = this.renderer.getContext(), px = new Uint8Array(4), sync = () => g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); sync(); const t = performance.now(); this.draw(pos, time, fade); sync(); return performance.now() - t; }

  /** Gets the land of a leg ready ahead of time. */
  prepare(i: number) { if (this.legs[i]) this.ground.prepare(this.legs[i]); }
  ready(i: number) { const s = this.stops[i]; return !!this.car && (this.parts.get(s.id)?.ready?.() ?? true) && (!s.moon || !!(this.moons.get(s.id)?.mesh || this.moons.get(s.id)?.missing)); }

  /** Draws the lap at `pos` (0 = first stop, 1.5 = halfway from the second to the third). */
  draw(pos: number, time: number, fade = 1) {
    const S = this.shared, last = this.legs.length, i = Math.min(last - 1, Math.floor(Math.max(0, pos))), t = Math.min(1, Math.max(0, pos - i)), leg = this.legs[i], A = leg.from, B = leg.to;
    const go = this.ground.use(leg), cut = !!(A.cut || B.cut), m = cut ? (t < .5 ? 0 : 1) : ss(.22, .8, t), e = ss(0, 1, t), cs = mix(leg.carA, leg.carB, e), car = onRoad(leg, cs);
    S.uTime.value = time; S.uMix.value = m;
    [[A, leg.a, S.uLampA] as const, [B, leg.b, S.uLampB] as const].forEach(([s, f, L], k) => {
      S.uKind.value[k] = HEIGHTS[s.height]; S.uFrame.value[k].set(f.x, f.z, f.c, f.s); S.uK.value[k] = f.k; S.uEdge.value[k] = s.edge; const d = turn(f, [s.light[0], s.light[2]]); S.uL.value[k].set(d[0], s.light[1], d[1]).normalize();
      if (s.height === 'flat') { const bay = (k ? S.uBayB : S.uBayA).value; s.lamps.forEach((l, j) => bay[j].set(...l)); L.value.forEach((l: T.Vector4) => l.set(0, 0, 0, 0)); return; }
      const near = k ? t : 1 - t; for (let j = 0; j < 5; j++) { const l = s.lamps[j]; if (!l) { L.value[j].set(0, 0, 0, 0); continue; } const q = place(f, [l[0], l[2]]); L.value[j].set(q[0], l[1] * f.k, q[1], l[3] * Math.min(1, Math.max(0, (near - .34 - j * .09) / .22))); }
    });
    // height of the road under the car, on the same blend the ground uses
    const lx = A.height === 'chase' ? Math.max(0, car.x / leg.a.k - 16) : 0; S.uCarY.value = (1 - m) * .00033 * lx * lx * (1 - ss(300, 380, car.x)) ;
    S.uCar.value.set(car.x, car.z, car.c, car.s);
    const from = ss(.12, .5, t), to = ss(.5, .88, t), near0 = t < .5 ? A : B, streak = cut ? near0.streak : A.streak === B.streak ? A.streak : A.streak ? 1 - to : from; S.uBody.value = 1 - streak; S.uHead.value = mix(A.headlight, B.headlight, ss(.3, .85, t)); S.uTar.value = mix(A.height === 'dune' ? 0 : 1, B.height === 'dune' ? 0 : 1, m);
    // three camera poses: leaving, following above the road, arriving
    const at = (s: StopScene, f: Leg['a']) => s.onCar ? this.pose(s.cam, { x: car.x, z: car.z, c: car.c, s: car.s, k: s.scale }) : this.pose(s.cam, f);
    const tall = this.layout === 'tall', pa = at(A, leg.a), pb = at(B, leg.b), above = this.pose({ o: [-19, 7.5, 3], t: [24, 0, 0], f: tall ? 1.75 : 1.8, sh: [0, 0] }, { x: car.x, z: car.z, c: car.c, s: car.s, k: 1 });
    // arrive only as the car does: the closer the car is to its stop, the more the view belongs to that stop
    const rest = Math.max(0, leg.carB - cs - 4), join = ss(0, .35, t), lift = S.uCarY.value;
    const stop = onRoad(leg, leg.carB), side = tall || B.cam.f > 6, reach = side ? Math.max(10, Math.hypot(pb.o.x - stop.x, pb.o.z - stop.z) * .18) : 0;
    const wo = join / (1 + (rest / (side ? reach : 11)) ** 1.6), wq = join / (1 + (rest / (side ? reach * .85 : 22)) ** 1.8);
    if (A.onCar) pa.o.y += lift; above.o.y += lift; if (B.onCar) pb.o.y += lift;
    const g = this.blend(pa, above, ss(.05, .55, t)), p = cut ? (t < .5 ? pa : pb) : this.blend(g, pb, wo);
    // tall screens see little to the sides, so on them the view keeps turning towards the car on the way in
    if (cut) { const lift2 = t < .5 ? ss(0, .5, t) * .5 : (1 - ss(.5, 1, t)) * -14; p.o.y += lift2; if (t < .5) p.f *= 1 - .12 * ss(0, .5, t); } // one place fades out, the next fades in with a slow rise
    else if (tall || B.cam.f > 6 || A.cam.f > 6) { const see = new T.Matrix4().lookAt(p.o, new T.Vector3(car.x + car.c * 6, lift + 1, car.z + car.s * 6), new T.Vector3(0, 1, 0)); g.q.slerp(new T.Quaternion().setFromRotationMatrix(see), ss(.1, .4, t)); }
    if (!cut) p.q.copy(g.q).slerp(pb.q, wq);
    const view = new T.Matrix4().compose(p.o, p.q, new T.Vector3(1, 1, 1)).invert(), asp = this.w / this.h, n = .12, far = 4000;
    S.uCam.value.copy(p.o); S.uView.value.copy(view); S.uF.value = p.f * 450; S.uProj.value.set(p.f / asp, 0, -p.sx / asp, 0, 0, p.f, -p.sy, 0, 0, 0, -(far + n) / (far - n), -2 * far * n / (far - n), 0, 0, -1, 0);
    const look = new T.Vector3(0, 0, -1).applyQuaternion(p.q), down = Math.atan((1 + p.sy) / p.f) - Math.asin(look.y), bottom = down > .01 ? p.o.y / Math.tan(Math.min(1.5, down)) : 1e4;
    this.ground.hides = near0.height !== 'flat'; // from high above, the black land would cover the city
    this.ground.update(leg, t < .5 ? 'from' : 'to', { cam: p.o, look, bottom, f: p.f, asp, sx: p.sx, dens: S.uDens.value, F: p.f * 450 }, this.step.dots);
    if (this.car) { this.car.group.visible = near0.car3d !== false; const c = this.car.own; const back = (s: StopScene) => s.streak ? s : null, sk = back(B) ?? back(A) ?? B; const near = t < .5 ? A : B, st = (near.studio ?? A.studio); c.uMoon.value.set(...st.moon).normalize(); c.uFill.value.set(...st.fill).normalize(); c.uStudio.value.set(...st.strip); c.uStreak.value = streak;
      c.uTailK.value = A.streak && B.streak ? mix(A.scale, B.scale, ss(.3, .7, t)) : sk.scale; c.uTail.value = (A.streak && B.streak ? mix(A.tail * A.scale, B.tail * B.scale, ss(.3, .7, t)) : sk.tail * sk.scale); c.uCarS.value = cs; c.tPath.value = go.path; c.uPath.value.set(leg.step, leg.n);
      if (this.lastS !== null && Math.abs(cs - this.lastS) < 20) this.roll -= (cs - this.lastS) / .335; this.lastS = cs; c.uRoll.value = this.roll % 6.28318; this.car.update(this.step.dots); }
    for (const [k, s, f, near] of [[i, A, leg.a, 1 - t], [i + 1, B, leg.b, t]] as const) { const q = this.partsOf(s); if (q) { q.group.matrix.set(f.k * f.c, 0, -f.k * f.s, f.x, 0, f.k, 0, 0, f.k * f.s, 0, f.k * f.c, f.z, 0, 0, 0, 1); q.group.matrixWorld.copy(q.group.matrix); q.update(near, time); } void k; }
    for (const [id, q] of this.parts) if (id !== A.id && id !== B.id) q.group.visible = false;
    const ma = this.aimMoon(A, A.onCar ? { ...onRoad(leg, leg.carA), k: 1 } : leg.a), mb = this.aimMoon(B, leg.b);
    for (const [id, q] of this.moons) if (q.mesh) { const v = id === A.id ? 1 - ss(.45, .8, t) : id === B.id ? ss(.55, .95, t) : 0; q.mesh.visible = v > 0; q.own.uSky.value = v; }
    this.sky.uTurn.value.set(Math.cos(this.turns[i]), Math.sin(this.turns[i]));
    this.sky.uMoonAt.value.copy((t < .5 ? ma : mb)?.at ?? new T.Vector4(0, 1, 0, 0));
    this.finish.render(this.renderer, this.scene, this.cam3, this.step.glow, fade * (cut ? ss(0, .22, Math.abs(t - .5)) : 1));
  }
  dispose() { for (const p of this.parts.values()) p.dispose(); for (const m of this.moons.values()) m.mesh?.geometry.dispose(); this.car?.dispose(); this.ground.dispose(); this.finish.dispose(); this.renderer.dispose(); }
}
