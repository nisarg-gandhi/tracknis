// The approved car as dots, its black shape, the air behind it, and the one red light.
import * as T from 'three';
import { CARLIGHT } from '../dots/glsl';
import type { CarDots } from '../dots/sample.worker';
import { blackMaterial, dotMaterial, gauss, points, seeded, solid, type Uniforms } from './shared';

const PLACE = `uniform vec4 uCar;vec3 toWorld(vec3 p){return vec3(uCar.x+uCar.z*p.x-uCar.w*p.z,p.y,uCar.y+uCar.w*p.x+uCar.z*p.z);}vec3 dirCar(vec3 d){return vec3(d.x*uCar.z+d.z*uCar.w,d.y,-d.x*uCar.w+d.z*uCar.z);}
`;
export class Car {
  group = new T.Group();
  own: Uniforms = {
    uMoon: { value: new T.Vector3() }, uFill: { value: new T.Vector3() }, uStudio: { value: new T.Vector4() }, uRoll: { value: 0 }, uFade: { value: 1 },
    uSteer: { value: 0 }, uSweep: { value: new T.Vector4() }, uN: { value: 1 }, uRho: { value: 1 }, uWake: { value: .5 },
  };
  private dots: T.Points; private total: number;
  constructor(shared: Uniforms, d: CarDots) {
    this.total = d.count; this.own.uN.value = d.count; this.own.uRho.value = d.count / d.area;
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(d.pos, 3)); g.setAttribute('aN', new T.BufferAttribute(d.nor, 4, true)); g.setAttribute('aM', new T.BufferAttribute(d.mat, 4));
    this.dots = points(g, dotMaterial(shared, this.own, PLACE + CARLIGHT + `in vec3 position;in vec4 aN;in vec4 aM;
uniform float uRoll,uSteer,uN,uRho,uFade;
void main(){float xi=(float(gl_VertexID)+.5)/uN;vec3 p=position,n=normalize(aN.xyz);float m=aM.y;
 if(m>4.5){bool front=p.x>0.;vec2 h=vec2(front?1.8:-1.8,.335);float c=cos(uRoll),s=sin(uRoll);mat2 R=mat2(c,-s,s,c);p.xy=h+R*(p.xy-h);n.xy=R*n.xy;
  if(front){float e=sign(p.z)*.8;c=cos(uSteer);s=sin(uSteer);mat2 S=mat2(c,s,-s,c);p.xz=vec2(1.8,e)+S*(p.xz-vec2(1.8,e));n.xz=S*n.xz;}}
 vec3 P=toWorld(p),v=P-uCam;float t=length(v);vec3 rd=dirCar(v/t);float z=max((uView*vec4(P,1.)).z*-1.,.1);float face=-dot(n,rd)*t;if(face<=0.){hide();return;}
 float cand=uRho*z*z*z/(uF*uF*face);if(xi*cand>.72*uDens){hide();return;}float l=carLight(p,n,rd,m,aM.x/255.);P-=v/t*.014;emit(uProj*uView*vec4(P,1.),shown(l,xi,cand)*ink(l)*uFade,dotR(l));}`));
    this.group.add(this.dots);
    const b = new T.BufferGeometry(); b.setAttribute('position', new T.BufferAttribute(d.mesh, 3)); b.setIndex(new T.BufferAttribute(d.index, 1));
    for (const side of [1, -1]) { const m = solid(b, blackMaterial(shared, { ...this.own, uSide: { value: side } }, PLACE + `in vec3 position;uniform float uSide;void main(){gl_Position=uProj*uView*vec4(toWorld(position*vec3(1,1,uSide)),1.);}`)); this.group.add(m); }
    // air torn off the car: long broken lines
    const R = seeded(3), W: number[] = []; for (let l = 0; l < 60; l++) { const y0 = .05 + R() * 1.25, z0 = (R() * 2 - 1) * 1.1, ph = R() * 9, b = .2 + .8 * R() ** 2, len = 6 * (.4 + .6 * R()); for (let x = 0; x < len; x += .024) W.push(x + gauss(R) * .02, y0, z0, ph, b, len); }
    const wg = new T.InterleavedBuffer(new Float32Array(W), 6), wb = new T.BufferGeometry(); wb.setAttribute('aA', new T.InterleavedBufferAttribute(wg, 4, 0)); wb.setAttribute('aB', new T.InterleavedBufferAttribute(wg, 2, 4)); wb.setDrawRange(0, W.length / 6);
    this.group.add(points(wb, dotMaterial(shared, this.own, PLACE + `in vec4 aA;in vec2 aB;uniform float uWake,uFade;void main(){float k=aA.x/aB.y,x=-2.3-aA.x,g=1.+k*.6;float T=uTime*1.6;float y=aA.y*g+.10*k*sin(x*1.3+aA.w+T)*g,z=aA.z*g+.12*k*cos(x*1.1+aA.w+T);
 float a=aB.x*pow(1.-k,1.3)*uWake*(.4+.6*(sin(x*.9+aA.w*3.+T*2.)*.5+.5))*uFade;emit(uProj*uView*vec4(toWorld(vec3(x,max(.03,y),z)),1.),a,.55);}`)));
    const rg = new T.BufferGeometry(); rg.setAttribute('position', new T.Float32BufferAttribute([-2.42, .335, 0], 3));
    const red = dotMaterial(shared, this.own, PLACE + `in vec3 position;uniform float uFade;out float vS;void main(){vec3 P=toWorld(position);P+=normalize(uCam-P)*.09;gl_Position=uProj*uView*vec4(P,1.);vS=46.*uPx;gl_PointSize=vS;vA=uFade;vR=mix(2.6,4.4,s_(70.,9.,gl_Position.w))*uPx;}`,
      `precision mediump float;in float vA,vR,vS;out vec4 o;void main(){float d=length(gl_PointCoord-.5)*vS;float a=clamp(vR+.5-d,0.,1.)+.42*exp(-d*d/(vS*vS*.022))*(1.-smoothstep(vS*.3,vS*.5,d));a=min(a,1.)*vA;o=vec4(vec3(1.,.29,.21)*a,a);}`);
    const rp = points(rg, red); rp.renderOrder = 20; this.group.add(rp);
  }
  update(dots: number) { this.dots.geometry.setDrawRange(0, Math.floor(this.total * dots)); }
  dispose() { this.group.traverse(o => { const m = o as T.Mesh; m.geometry?.dispose(); (m.material as T.Material)?.dispose?.(); }); }
}
