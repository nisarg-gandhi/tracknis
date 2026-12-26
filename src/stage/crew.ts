// The people in the garages as dots: white helmets, dark overalls that show by their edges. Under them a black shape, so nothing shines through.
import * as T from 'three';
import { Crew, LIMBS, type Limb } from '../race/crew';
import type { Part } from '../race/stay';
import { GARAGES, room } from '../world/garages';
import { blackMaterial, dotMaterial, points, seeded, solid, type Uniforms } from './shared';

const PEOPLE = 4, RODS = PEOPLE * LIMBS;
/** A rod's surface: `w` below 0 is the round end at `a`, above 1 the one at `b`. */
const ROD = `uniform vec4 uA[${RODS}],uB[${RODS}];void rod(int k,float w,vec2 r,float slim,out vec3 p,out vec3 n){vec4 A=uA[k],B=uB[k];vec3 d=B.xyz-A.xyz;d/=max(length(d),1e-4);vec3 e=normalize(cross(d,abs(d.y)<.9?vec3(0,1,0):vec3(1,0,0))),f=cross(d,e),q=e*r.x+f*r.y;
 float lat=w<0.?w*1.5708:w>1.?(w-1.)*1.5708:0.,t=clamp(w,0.,1.);n=q*cos(lat)+d*sin(lat);p=mix(A.xyz,B.xyz,t)+n*(mix(A.w,B.w,t)-slim);}
`;
export class Crews {
  readonly group = new T.Group();
  private crews = GARAGES.map((_, i) => ({ crew: new Crew(), own: { uA: { value: Array.from({ length: RODS }, () => new T.Vector4()) }, uB: { value: Array.from({ length: RODS }, () => new T.Vector4()) }, uN: { value: 1 }, uRho: { value: 1 } } as Uniforms, at: room(i), group: new T.Group(), away: true }));
  private total: number; private time = 0; private since = 0;
  constructor(shared: Uniforms, thin: number) {
    // the same dots for everybody, spread evenly over the rods of a body of ordinary size
    const probe = new Crew().limbs({ x: 0, z: 0, a: 0 }, 0, 0), R = seeded(21), long = (l: Limb) => Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1], l.b[2] - l.a[2]), area = probe.map(l => [2 * Math.PI * l.ra ** 2, Math.PI * (l.ra + l.rb) * long(l), 2 * Math.PI * l.rb ** 2] as const), sum = area.map(a => a[0] + a[1] + a[2]), whole = sum.reduce((a, b) => a + b);
    this.total = Math.round(whole * 7200 * thin); const d = new Float32Array(this.total * 4);
    for (let i = 0; i < this.total; i++) {
      let u = R() * whole, k = 0; while (k < RODS - 1 && u > sum[k]!) u -= sum[k++]!; const [a, b] = area[k]!, w = u < a ? -Math.asin(R()) / 1.5708 : u < a + b ? R() : 1 + Math.asin(R()) / 1.5708, t = R() * 2 * Math.PI; d.set([k, w, Math.cos(t), Math.sin(t)], i * 4);
    }
    const g = new T.BufferGeometry(); g.setAttribute('aD', new T.BufferAttribute(d, 4));
    // the black shape: every rod as a tube of eight sides with blunt ends
    const V: number[] = [], I: number[] = [], rings = [-1, -.5, 0, 1, 1.5, 2], n = 8; for (let k = 0; k < RODS; k++) { const from = V.length / 4; for (const w of rings) for (let q = 0; q < n; q++) V.push(k, w, Math.cos(q / n * 2 * Math.PI), Math.sin(q / n * 2 * Math.PI)); for (let r = 0; r + 1 < rings.length; r++) for (let q = 0; q < n; q++) { const a = from + r * n + q, b = from + r * n + (q + 1) % n; I.push(a, b, a + n, b, b + n, a + n); } }
    const m = new T.BufferGeometry(); m.setAttribute('aD', new T.Float32BufferAttribute(V, 4)); m.setIndex(I);
    for (const c of this.crews) {
      c.own.uN!.value = this.total; c.own.uRho!.value = this.total / whole;
      const dots = points(g, dotMaterial(shared, c.own, ROD + `in vec4 aD;uniform float uN,uRho;
void main(){int k=int(aD.x+.5),b=k%${LIMBS};float xi=(float(gl_VertexID)+.5)/uN;vec3 p,n;rod(k,aD.y,aD.zw,0.,p,n);vec3 v=p-uCam;float t=length(v);vec3 rd=v/t;float face=-dot(n,rd)*t;if(face<=0.){hide();return;}
 float z=max(-(uView*vec4(p,1.)).z,.1),cand=uRho*z*z*z/(uF*uF*face);if(xi*cand>.72*uDens){hide();return;}
 float up=n.y*.5+.5,edge=pow(1.-face/t,2.6),l=.035+.15*up*up+.55*edge*(.35+.65*up); // dark cloth: the lamps above catch its top and its edges
 if(b==0){l=.22+.66*up*up+.25*edge;vec3 h=p-uA[k].xyz;l*=mix(1.,.12,s_(.03,.015,abs(h.y+.005))*s_(-.2,.35,dot(normalize(vec3(n.x,0.,n.z)),normalize(vec3(uB[k+11].x-uA[k+11].x,0.,uB[k+11].z-uA[k+11].z)))));} // helmet, with a dark visor on the side the feet point to
 else if(b==2)l+=.20*up; else if(b>=5&&b<=6)l+=.34*s_(.72,.80,aD.y)*up; else if(b>=9&&b<=10)l+=.22*s_(.10,.06,abs(aD.y-.55)); // shoulders, gloves, a band round each leg
 p-=rd*.012;emit(uProj*uView*vec4(p,1.),shown(l,xi,cand)*ink(l),dotR(l));}`));
      c.group.add(dots, solid(m, blackMaterial(shared, c.own, ROD + `in vec4 aD;void main(){vec3 p,n;rod(int(aD.x+.5),aD.y,aD.zw,.006,p,n);gl_Position=uProj*uView*vec4(p,1.);}`))); c.group.visible = false; this.group.add(c.group);
    }
  }
  /** `car`: its place and direction in the world. `visit`: the garage it is called into, and how far that has come. */
  update(eye: T.Vector3, car: { x: number; z: number; c: number; s: number }, visit: { garage: number; part: Part; since: number; pushed: number } | null, time: number, dots: number) {
    // a visitor in a hurry makes the crew hurry too
    const real = Math.min(.1, Math.max(0, time - this.time)), more = visit ? visit.since - this.since : 0, dt = more > real && more < .4 ? more : real; this.time = time; this.since = visit?.since ?? 0;
    this.crews.forEach((c, i) => {
      const f = c.at, far = Math.hypot(eye.x - f.x, eye.z - f.z), mine = visit?.garage === i, dx = car.x - f.x, dz = car.z - f.z, here = { x: f.c * dx + f.s * dz, z: -f.s * dx + f.c * dz, a: Math.atan2(car.s, car.c) - Math.atan2(f.s, f.c) };
      if (mine) c.away = false; else if (!c.away && Math.hypot(dx, dz) > 26) { c.away = true; c.crew.reset(); }
      c.group.visible = dots > 0 && far < 90; if (!c.group.visible && !mine) return;
      for (let left = dt; left > 0; left -= 1 / 60) c.crew.step(Math.min(left, 1 / 60), mine ? visit!.part : c.away ? null : 'still', here);
      const u = mine && visit!.part === 'in' ? visit!.pushed : 0, A = c.own.uA!.value as T.Vector4[], B = c.own.uB!.value as T.Vector4[];
      c.crew.limbs(here, u > 0 ? Math.min(1, u / .12, (1 - u) / .12) : 0, time + i * 5).forEach((l, k) => { for (const [V, p, r] of [[A, l.a, l.ra], [B, l.b, l.rb]] as const) V[k]!.set(f.x + f.c * p[0] - f.s * p[2], p[1], f.z + f.s * p[0] + f.c * p[2], r); });
    });
  }
  dispose() { for (const c of this.crews) c.group.traverse(o => { const m = o as T.Mesh; m.geometry?.dispose(); (m.material as T.Material)?.dispose?.(); }); }
}
