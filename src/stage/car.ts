// The approved car as dots, its black shape, the air behind it, and the one red light.
import * as T from 'three';
import { CARLIGHT } from '../dots/glsl';
import type { CarDots } from '../dots/sample.worker';
import { SEAT_RHO } from '../dots/seat';
import { blackMaterial, dotMaterial, gauss, points, seeded, solid, type Uniforms } from './shared';

/** `uBody`: nose up, right side up, and the whole body up. The wheels stay on the road. */
const PLACE = `uniform vec4 uCar;uniform vec3 uBody;vec3 body(vec3 p){p.y=max(.012,p.y+p.x*uBody.x+p.z*uBody.y+uBody.z);return p;}vec3 toWorld(vec3 p){return vec3(uCar.x+uCar.z*p.x-uCar.w*p.z,p.y,uCar.y+uCar.w*p.x+uCar.z*p.z);}vec3 dirCar(vec3 d){return vec3(d.x*uCar.z+d.z*uCar.w,d.y,-d.x*uCar.w+d.z*uCar.z);}
`;
export class Car {
  group = new T.Group();
  own: Uniforms = {
    uMoon: { value: new T.Vector3() }, uFill: { value: new T.Vector3() }, uStudio: { value: new T.Vector4() }, uRoll: { value: 0 }, /** How much further the rear wheels have turned, spinning. */ uRear: { value: 0 }, uFade: { value: 1 },
    uSteer: { value: 0 }, uSweep: { value: new T.Vector4() }, uN: { value: 1 }, uRho: { value: 1 }, uWake: { value: .5 }, uBody: { value: new T.Vector3() }, uSpin: { value: new T.Vector2() }, uRed: { value: 1 },
  };
  /** The car from the driver's seat, once it is there. `uLeds`: how many of the lights on the steering wheel are on. `uRuns`: whether the engine does. */
  seat: { group: T.Group; own: Uniforms } | null = null; private outside = new T.Group();
  private dots: T.Points; private total: number;
  /** The dots of the car and its black shape, from outside or from the driver's seat. */
  private body(shared: Uniforms, d: CarDots, own: Uniforms, seat: boolean) {
    own.uN!.value = d.count; own.uRho!.value = d.count / d.area;
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(d.pos, 3)); g.setAttribute('aN', new T.BufferAttribute(d.nor, 4, true)); g.setAttribute('aM', new T.BufferAttribute(d.mat, 4));
    const dots = points(g, dotMaterial(shared, own, PLACE + CARLIGHT + (seat ? SEAT_RHO + 'uniform float uLeds,uRuns;' : '') + `in vec3 position;in vec4 aN;in vec4 aM;
uniform float uRoll,uRear,uSteer,uN,uRho,uFade;uniform vec2 uSpin; // spin: turning at all, turning too fast to see clearly
/** Marks on a tyre, by the angle round it: a broken white band on the side; on the tread, soft worn patches. The dots stay where they are and only the marks go round: dots that fly round with the wheel look like snow. */
float tyre(float turn,float r,float z,vec3 n0){float side=s_(.55,.85,abs(n0.z)),q=abs(fract(turn/3.14159)-.5)*2.;float arc=s_(.30,.36,q);
 float band=s_(.017,.008,abs(r-.262))*mix(arc,.62,.75*uSpin.y)*.62;
 float worn=.5+.5*cos(turn*3.+z*1.3),patch_=s_(.2,.8,worn)*(.7+.6*vnoise(vec2(cos(turn),sin(turn))*1.4+vec2(20.+z*1.6,20.)));
 float tread=(.020+.175*uSpin.x*mix(patch_,.42,.28*uSpin.y))*(.25+.75*max(n0.y*.8+.3,0.));
 return mix(tread,band,side);}
void main(){float xi=(float(gl_VertexID)+.5)/uN;vec3 p=position,n=normalize(aN.xyz);float m=aM.y,mark=0.;vec3 n0=n;
 if(m>3.5&&m<6.5){bool front=p.x>0.;vec2 h=vec2(front?1.8:-1.8,.335),e0=p.xy-h;float w=uRoll+(front?0.:uRear),turn=atan(e0.y,e0.x)+w+(front?1.1:0.)+(p.z>0.?.7:0.),c=cos(w),s=sin(w);if(m>4.5){mat2 R=mat2(c,-s,s,c);p.xy=h+R*(p.xy-h);n.xy=R*n.xy;}
  if(front){float e=sign(p.z)*.8;c=cos(uSteer);s=sin(uSteer);mat2 S=mat2(c,s,-s,c);p.xz=vec2(1.8,e)+S*(p.xz-vec2(1.8,e));n.xz=S*n.xz;}if(m<4.5)mark=tyre(turn,length(e0),abs(p.z),n0);}else p=body(p);
 vec3 P=toWorld(p),v=P-uCam;float t=length(v);vec3 rd=dirCar(v/t);float z=max((uView*vec4(P,1.)).z*-1.,.1);float face=-dot(n,rd)*t;if(face<=0.){hide();return;}
 float cand=uRho*${seat ? 'seatRho(position,n0,m)*' : ''}z*z*z/(uF*uF*face);if(xi*cand>.72*uDens){hide();return;}float l=${seat ? 'm>9.5?.10+.42*pow(1.-abs(dot(n,rd)),1.3)+.5*carLight(p,n,rd,1.,1.):m>8.5?carLight(p,n,rd,1.,1.)*1.2+.14:m>7.5?aM.x/255.*(.05+.9*step(aM.z/255.,uLeds)):m>6.5?mix(aM.x,aM.z,uRuns)/255.:' : ''}carLight(p,n,rd,m,aM.x/255.)+mark;P-=v/t*${seat ? 'min(.014,.012*t)' : '.014'};emit(uProj*uView*vec4(P,1.),shown(l,xi,cand)*ink(l)*uFade,dotR(l));}`));
    const b = new T.BufferGeometry(); b.setAttribute('position', new T.BufferAttribute(d.mesh, 3)); b.setIndex(new T.BufferAttribute(d.index, 1));
    const solids: T.Object3D[] = []; for (const side of [1, -1]) { const m = solid(b, blackMaterial(shared, { ...own, uSide: { value: side } }, PLACE + `in vec3 position;uniform float uSide;void main(){vec3 p=position*vec3(1,1,uSide);if(abs(p.z)<.56||length(vec2(abs(p.x)-1.8,p.y-.335))>.36)p=body(p);gl_Position=uProj*uView*vec4(toWorld(p),1.);}`)); solids.push(m); }
    return { dots, solids };
  }
  constructor(shared: Uniforms, d: CarDots) {
    const { dots, solids } = this.body(shared, d, this.own, false); this.dots = dots; this.total = d.count; this.group.add(this.outside); this.outside.add(dots, ...solids);
    // air torn off the car: long broken lines
    const R = seeded(3), W: number[] = []; for (let l = 0; l < 60; l++) { const y0 = .05 + R() * 1.25, z0 = (R() * 2 - 1) * 1.1, ph = R() * 9, b = .2 + .8 * R() ** 2, len = 6 * (.4 + .6 * R()); for (let x = 0; x < len; x += .024) W.push(x + gauss(R) * .02, y0, z0, ph, b, len); }
    const wg = new T.InterleavedBuffer(new Float32Array(W), 6), wb = new T.BufferGeometry(); wb.setAttribute('aA', new T.InterleavedBufferAttribute(wg, 4, 0)); wb.setAttribute('aB', new T.InterleavedBufferAttribute(wg, 2, 4)); wb.setDrawRange(0, W.length / 6);
    this.outside.add(points(wb, dotMaterial(shared, this.own, PLACE + `in vec4 aA;in vec2 aB;uniform float uWake,uFade;void main(){float k=aA.x/aB.y,x=-2.3-aA.x,g=1.+k*.6;float T=uTime*1.6;float y=aA.y*g+.10*k*sin(x*1.3+aA.w+T)*g,z=aA.z*g+.12*k*cos(x*1.1+aA.w+T);
 float a=aB.x*pow(1.-k,1.3)*uWake*(.4+.6*(sin(x*.9+aA.w*3.+T*2.)*.5+.5))*uFade;emit(uProj*uView*vec4(toWorld(vec3(x,max(.03,y),z)),1.),a,.55);}`)));
    const rg = new T.BufferGeometry(); rg.setAttribute('position', new T.Float32BufferAttribute([-2.42, .335, 0], 3));
    const red = dotMaterial(shared, this.own, PLACE + `in vec3 position;uniform float uFade,uRed;out float vS;void main(){vec3 P=toWorld(body(position));P+=normalize(uCam-P)*.09;gl_Position=uProj*uView*vec4(P,1.);vS=46.*uPx*max(1.,uRed);gl_PointSize=vS;vA=uFade*min(1.,uRed);vR=mix(2.6,4.4,s_(70.,9.,gl_Position.w))*uPx*max(1.,uRed*.92);}`,
      `precision mediump float;in float vA,vR,vS;out vec4 o;void main(){float d=length(gl_PointCoord-.5)*vS;float a=clamp(vR+.5-d,0.,1.)+.42*exp(-d*d/(vS*vS*.022))*(1.-smoothstep(vS*.3,vS*.5,d));a=min(a,1.)*vA;o=vec4(vec3(1.,.29,.21)*a,a);}`);
    const rp = points(rg, red); rp.renderOrder = 20; this.outside.add(rp); this.shared = shared;
  }
  private shared: Uniforms;
  setSeat(d: CarDots) { const own: Uniforms = { ...this.own, uN: { value: 1 }, uRho: { value: 1 }, uFade: { value: 1 }, uLeds: { value: 0 }, uRuns: { value: 0 } }, group = new T.Group(), { dots, solids } = this.body(this.shared, d, own, true); group.add(dots, ...solids); group.visible = false; this.group.add(group); this.seat = { group, own }; }
  /** How much the driver looks out of the car: 1 from the seat, 0 from outside. */
  look(k: number, fade: number) { const s = this.seat; if (!s) k = 0; this.outside.visible = k < 1; this.own.uFade!.value = fade * (1 - k); if (!s) return; s.group.visible = k > 0; s.own.uFade!.value = fade * k; s.group.children.forEach((c, i) => { if (i) c.visible = k > .5; }); this.outside.children.forEach((c, i) => { if (i === 1 || i === 2) c.visible = k <= .5; }); }
  update(dots: number) { this.dots.geometry.setDrawRange(0, Math.floor(this.total * dots)); }
  dispose() { this.group.traverse(o => { const m = o as T.Mesh; m.geometry?.dispose(); (m.material as T.Material)?.dispose?.(); }); }
}
