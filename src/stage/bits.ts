// Small things thrown up by the car: sparks from under the floor and smoke off the tyres. They stay where they were left on the road.
import * as T from 'three';
import { dotMaterial, points, type Uniforms } from './shared';

const MOST = 7000;
export class Bits {
  readonly mesh: T.Points; private at = new Float32Array(MOST * 4); private go = new Float32Array(MOST * 4); private next = 0; private a: T.BufferAttribute; private b: T.BufferAttribute; private owed = { spark: 0, smoke: 0 };
  constructor(shared: Uniforms) {
    this.at.fill(-1e6); const g = new T.BufferGeometry(); this.a = new T.BufferAttribute(this.at, 4); this.b = new T.BufferAttribute(this.go, 4); this.a.setUsage(T.DynamicDrawUsage); this.b.setUsage(T.DynamicDrawUsage); g.setAttribute('aAt', this.a); g.setAttribute('aGo', this.b); g.setDrawRange(0, MOST);
    // aAt: where and when it began. aGo: how fast it left, and how long it lasts; below zero means smoke
    this.mesh = points(g, dotMaterial(shared, {}, `in vec4 aAt;in vec4 aGo;void main(){float age=uTime-aAt.w,life=abs(aGo.w);if(age<0.||age>life){hide();return;}float k=age/life;vec3 p=aAt.xyz;float a,r;
 if(aGo.w>0.){p+=aGo.xyz*(1.-exp(-age*2.2))/2.2;p.y+=-4.9*age*age;p.y=p.y<.02?.02+abs(p.y-.02)*.3:p.y;a=(1.-k)*(.75+.25*rnd(3));r=.62;}
 else{p+=aGo.xyz*(1.-exp(-age*3.))/3.;p.y+=.35*age;a=1.1*s_(0.,.10,k)*pow(1.-k,1.3);r=.85+.5*k;}
 emit(uProj*uView*vec4(p,1.),a,r);}`));
  }
  private put(x: number, y: number, z: number, t: number, vx: number, vy: number, vz: number, life: number) { const i = this.next * 4; this.at.set([x, y, z, t], i); this.go.set([vx, vy, vz, life], i); this.next = (this.next + 1) % MOST; }
  /** `rate`: how many a second. `car`: place, direction, speed. */
  sparks(car: { x: number; z: number; c: number; s: number }, v: number, time: number, dt: number, rate: number) {
    this.owed.spark = Math.min(90, this.owed.spark + rate * dt); if (this.owed.spark < 1) return; const R = Math.random;
    while (this.owed.spark-- >= 1) { const back = R() * dt, x = -1.2 - R() * 1.1, z = (R() - .5) * .7, keep = .25 + R() * .45, side = (R() - .5) * 5, X = car.x + car.c * (x - v * back) - car.s * z, Z = car.z + car.s * (x - v * back) + car.c * z; this.put(X, .05, Z, time - back, car.c * v * keep - car.s * side, 1 + R() ** 2 * 5.5, car.s * v * keep + car.c * side, .22 + R() * .5); }
    this.owed.spark = Math.max(0, this.owed.spark); this.a.needsUpdate = this.b.needsUpdate = true;
  }
  smoke(car: { x: number; z: number; c: number; s: number }, v: number, time: number, dt: number, rate: number, front: boolean) {
    this.owed.smoke = Math.min(130, this.owed.smoke + rate * dt); if (this.owed.smoke < 1) return; const R = Math.random;
    while (this.owed.smoke-- >= 1) { const back = R() * dt, side = R() < .5 ? -1 : 1, x = (front ? 1.75 : -1.95) - R() * .3 - v * back, z = side * (.8 + (R() - .5) * .35), out = side * (R() * 2.6 - .5), X = car.x + car.c * x - car.s * z, Z = car.z + car.s * x + car.c * z, along = v * .25 - 2.4 * R(); this.put(X, .04 + R() * .12, Z, time - back, car.c * along - car.s * out, R() * R() * 3.4, car.s * along + car.c * out, -(.5 + R() * 1.1)); }
    this.owed.smoke = Math.max(0, this.owed.smoke); this.a.needsUpdate = this.b.needsUpdate = true;
  }
  /** Nothing left hanging in the air when the car is put somewhere else. */
  clear() { this.at.fill(-1e6); this.a.needsUpdate = true; }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as T.Material).dispose(); }
}
