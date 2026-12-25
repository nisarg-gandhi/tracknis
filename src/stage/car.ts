// The approved car as dots, its black shape, the streak of light it turns into, and the one red light.
import * as T from 'three';
import { CARLIGHT } from '../dots/glsl';
import type { CarDots } from '../dots/sample.worker';
import { blackMaterial, dotMaterial, gauss, points, seeded, solid, type Uniforms } from './shared';

const PLACE = `uniform vec4 uCar;uniform float uCarY;vec3 toLeg(vec3 p){return vec3(uCar.x+uCar.z*p.x-uCar.w*p.z,uCarY+p.y,uCar.y+uCar.w*p.x+uCar.z*p.z);}vec3 dirCar(vec3 d){return vec3(d.x*uCar.z+d.z*uCar.w,d.y,-d.x*uCar.w+d.z*uCar.z);}
`;
export class Car {
  group = new T.Group();
  own: Uniforms = {
    uMoon: { value: new T.Vector3() }, uFill: { value: new T.Vector3() }, uStudio: { value: new T.Vector4() }, uRoll: { value: 0 }, uFade: { value: 1 },
    uStreak: { value: 0 }, uTail: { value: 55 }, uTailK: { value: 3.26 }, uTailN: { value: 15000 }, uCarS: { value: 0 }, tPath: { value: null }, uPath: { value: new T.Vector2() }, uN: { value: 1 }, uRho: { value: 1 }, uWake: { value: .5 },
  };
  private dots: T.Points; private blacks: T.Mesh[] = []; private total: number;
  constructor(shared: Uniforms, d: CarDots) {
    this.total = d.count; this.own.uN.value = d.count; this.own.uRho.value = d.count / d.area;
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(d.pos, 3)); g.setAttribute('aN', new T.BufferAttribute(d.nor, 4, true)); g.setAttribute('aM', new T.BufferAttribute(d.mat, 4));
    this.dots = points(g, dotMaterial(shared, this.own, PLACE + CARLIGHT + `in vec3 position;in vec4 aN;in vec4 aM;
uniform float uRoll,uStreak,uTail,uTailK,uTailN,uCarS,uN,uRho,uFade;uniform sampler2D tPath;uniform vec2 uPath;
void main(){float xi=(float(gl_VertexID)+.5)/uN;vec3 p=position,n=normalize(aN.xyz);float m=aM.y;
 if(m>4.5){vec2 h=vec2(p.x>0.?1.8:-1.8,.335);float c=cos(uRoll),s=sin(uRoll);mat2 R=mat2(c,-s,s,c);p.xy=h+R*(p.xy-h);n.xy=R*n.xy;}
 vec3 P=toLeg(p);float a=0.,r=.6;float go=s_(0.,1.,uStreak*1.7-.7*(.5*rnd(3)+.5*s_(-2.4,2.9,p.x)));
 if(go<.999){vec3 v=P-uCam;float t=length(v);vec3 rd=dirCar(v/t);float z=max((uView*vec4(P,1.)).z*-1.,.1);float face=-dot(n,rd)*t;
  if(face>0.){float cand=uRho*z*z*z/(uF*uF*face);if(xi*cand<.72*uDens){float l=carLight(p,n,rd,m,aM.x/255.);a=shown(l,xi,cand)*ink(l)*(1.-go);r=dotR(l);}}P-=v/t*.014;}
 float isTail=step(float(gl_VertexID),uTailN);
 if(go>.001){float u=pow(rnd(4),1.7);float s=(uCarS-u*uTail)/uPath.x;float i=clamp(floor(s),0.,uPath.y-2.);vec4 A=texelFetch(tPath,ivec2(int(i),0),0),B=texelFetch(tPath,ivec2(int(i)+1,0),0);vec2 q=mix(A.xy,B.xy,s-i),d=normalize(B.xy-A.xy);
  float w=gauss(5)*(.05+u*.45)*uTailK;vec3 S=vec3(q.x-d.y*w,uCarY+(.18+abs(gauss(8))*(.10+u*.35))*uTailK,q.y+d.x*w);P=mix(P,S,go);
  a+=isTail*go*pow(1.-u,1.5)*.95*(.86+.14*sin(uTime*1.1+rnd(9)*6.283));r=mix(r,.6,go);a=max(a,isTail*(1.-abs(go*2.-1.))*.5);}
 emit(uProj*uView*vec4(P,1.),a*uFade,r);}`));
    this.group.add(this.dots);
    const b = new T.BufferGeometry(); b.setAttribute('position', new T.BufferAttribute(d.mesh, 3)); b.setIndex(new T.BufferAttribute(d.index, 1));
    for (const side of [1, -1]) { const m = solid(b, blackMaterial(shared, { ...this.own, uSide: { value: side } }, PLACE + `in vec3 position;uniform float uSide;void main(){gl_Position=uProj*uView*vec4(toLeg(position*vec3(1,1,uSide)),1.);}`)); this.blacks.push(m); this.group.add(m); }
    // air torn off the car: long broken lines
    const R = seeded(3), W: number[] = []; for (let l = 0; l < 60; l++) { const y0 = .05 + R() * 1.25, z0 = (R() * 2 - 1) * 1.1, ph = R() * 9, b = .2 + .8 * R() ** 2, len = 6 * (.4 + .6 * R()); for (let x = 0; x < len; x += .024) W.push(x + gauss(R) * .02, y0, z0, ph, b, len); }
    const wg = new T.InterleavedBuffer(new Float32Array(W), 6), wb = new T.BufferGeometry(); wb.setAttribute('aA', new T.InterleavedBufferAttribute(wg, 4, 0)); wb.setAttribute('aB', new T.InterleavedBufferAttribute(wg, 2, 4)); wb.setDrawRange(0, W.length / 6);
    this.group.add(points(wb, dotMaterial(shared, this.own, PLACE + `in vec4 aA;in vec2 aB;uniform float uWake,uStreak,uFade;void main(){float k=aA.x/aB.y,x=-2.3-aA.x,g=1.+k*.6;float T=uTime*1.6;float y=aA.y*g+.10*k*sin(x*1.3+aA.w+T)*g,z=aA.z*g+.12*k*cos(x*1.1+aA.w+T);
 float a=aB.x*pow(1.-k,1.3)*uWake*(.4+.6*(sin(x*.9+aA.w*3.+T*2.)*.5+.5))*(1.-s_(0.,.4,uStreak))*uFade;emit(uProj*uView*vec4(toLeg(vec3(x,max(.03,y),z)),1.),a,.55);}`)));
    const rg = new T.BufferGeometry(); rg.setAttribute('position', new T.Float32BufferAttribute([-2.42, .335, 0], 3));
    const red = dotMaterial(shared, this.own, PLACE + `in vec3 position;uniform float uStreak,uTailK,uFade;out float vS;void main(){vec3 p=mix(position,vec3(0.,.35*uTailK,0.),s_(.15,.9,uStreak));vec3 P=toLeg(p);P+=normalize(uCam-P)*.09;gl_Position=uProj*uView*vec4(P,1.);vS=46.*uPx;gl_PointSize=vS;vA=uFade;vR=mix(4.4,3.5,uStreak)*uPx;}`,
      `precision mediump float;in float vA,vR,vS;out vec4 o;void main(){float d=length(gl_PointCoord-.5)*vS;float a=clamp(vR+.5-d,0.,1.)+.42*exp(-d*d/(vS*vS*.022))*(1.-smoothstep(vS*.3,vS*.5,d));a=min(a,1.)*vA;o=vec4(vec3(1.,.29,.21)*a,a);}`);
    const rp = points(rg, red); rp.renderOrder = 20; this.group.add(rp);
  }
  update(dots: number) { const s = this.own.uStreak.value; for (const m of this.blacks) m.visible = s < .12; const n = Math.floor(this.total * dots); this.dots.geometry.setDrawRange(0, s > .995 ? Math.min(n, this.own.uTailN.value) : n); }
  dispose() { this.group.traverse(o => { const m = o as T.Mesh; m.geometry?.dispose(); (m.material as T.Material)?.dispose?.(); }); }
}
