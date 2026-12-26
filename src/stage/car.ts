// The approved car as dots, its black shape, the air behind it, and the one red light.
import * as T from 'three';
import { CARLIGHT } from '../dots/glsl';
import type { CarDots } from '../dots/sample.worker';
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
  private dots: T.Points; private total: number;
  constructor(shared: Uniforms, d: CarDots) {
    this.total = d.count; this.own.uN.value = d.count; this.own.uRho.value = d.count / d.area;
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(d.pos, 3)); g.setAttribute('aN', new T.BufferAttribute(d.nor, 4, true)); g.setAttribute('aM', new T.BufferAttribute(d.mat, 4));
    this.dots = points(g, dotMaterial(shared, this.own, PLACE + CARLIGHT + `in vec3 position;in vec4 aN;in vec4 aM;
uniform float uRoll,uRear,uSteer,uN,uRho,uFade;uniform vec2 uSpin; // spin: turning at all, turning too fast to see clearly
/** Marks on a tyre, by the angle round it: a broken white band on the side; on the tread, bands of light that only show while it turns. */
float tyre(float turn,float r,float z,vec3 n0,vec3 n){float side=s_(.55,.85,abs(n0.z)),q=abs(fract(turn/3.14159)-.5)*2.;float arc=s_(.30,.36,q);
 float band=s_(.017,.008,abs(r-.262))*mix(arc,.62,.75*uSpin.y)*.62;
 float worn=s_(.46,.66,vnoise(vec2(cos(turn),sin(turn))*2.3+vec2(20.+z*2.6,20.-z*1.7))),rings=.55+.9*vnoise(vec2(z*52.,7.5));
 float u=fract(turn*.95493+z*.9),bars=s_(.02,.16,u)*s_(.60,.42,u);
 float tread=(.05*worn+.02+uSpin.x*(bars*(.62+.38*worn)*mix(1.,.72,uSpin.y)*mix(1.,rings,.45*uSpin.y)*.50+.03*uSpin.y))*(.42+.58*max(n.y*.75+.35,0.));
 return mix(tread,band,side);}
void main(){float xi=(float(gl_VertexID)+.5)/uN;vec3 p=position,n=normalize(aN.xyz);float m=aM.y,mark=0.;vec3 n0=n;
 if(m>3.5){bool front=p.x>0.;vec2 h=vec2(front?1.8:-1.8,.335),e0=p.xy-h;float turn=atan(e0.y,e0.x)+(front?1.1:0.)+(p.z>0.?.7:0.);float w=uRoll+(front?0.:uRear),c=cos(w),s=sin(w);mat2 R=mat2(c,-s,s,c);p.xy=h+R*(p.xy-h);n.xy=R*n.xy;
  if(front){float e=sign(p.z)*.8;c=cos(uSteer);s=sin(uSteer);mat2 S=mat2(c,s,-s,c);p.xz=vec2(1.8,e)+S*(p.xz-vec2(1.8,e));n.xz=S*n.xz;}if(m<4.5)mark=tyre(turn,length(e0),abs(p.z),n0,n);}else p=body(p);
 vec3 P=toWorld(p),v=P-uCam;float t=length(v);vec3 rd=dirCar(v/t);float z=max((uView*vec4(P,1.)).z*-1.,.1);float face=-dot(n,rd)*t;if(face<=0.){hide();return;}
 float cand=uRho*z*z*z/(uF*uF*face);if(xi*cand>.72*uDens){hide();return;}float l=carLight(p,n,rd,m,aM.x/255.)+mark;P-=v/t*.014;emit(uProj*uView*vec4(P,1.),shown(l,xi,cand)*ink(l)*uFade,dotR(l));}`));
    this.group.add(this.dots);
    const b = new T.BufferGeometry(); b.setAttribute('position', new T.BufferAttribute(d.mesh, 3)); b.setIndex(new T.BufferAttribute(d.index, 1));
    for (const side of [1, -1]) { const m = solid(b, blackMaterial(shared, { ...this.own, uSide: { value: side } }, PLACE + `in vec3 position;uniform float uSide;void main(){vec3 p=position*vec3(1,1,uSide);if(abs(p.z)<.56||length(vec2(abs(p.x)-1.8,p.y-.335))>.36)p=body(p);gl_Position=uProj*uView*vec4(toWorld(p),1.);}`)); this.group.add(m); }
    // air torn off the car: long broken lines
    const R = seeded(3), W: number[] = []; for (let l = 0; l < 60; l++) { const y0 = .05 + R() * 1.25, z0 = (R() * 2 - 1) * 1.1, ph = R() * 9, b = .2 + .8 * R() ** 2, len = 6 * (.4 + .6 * R()); for (let x = 0; x < len; x += .024) W.push(x + gauss(R) * .02, y0, z0, ph, b, len); }
    const wg = new T.InterleavedBuffer(new Float32Array(W), 6), wb = new T.BufferGeometry(); wb.setAttribute('aA', new T.InterleavedBufferAttribute(wg, 4, 0)); wb.setAttribute('aB', new T.InterleavedBufferAttribute(wg, 2, 4)); wb.setDrawRange(0, W.length / 6);
    this.group.add(points(wb, dotMaterial(shared, this.own, PLACE + `in vec4 aA;in vec2 aB;uniform float uWake,uFade;void main(){float k=aA.x/aB.y,x=-2.3-aA.x,g=1.+k*.6;float T=uTime*1.6;float y=aA.y*g+.10*k*sin(x*1.3+aA.w+T)*g,z=aA.z*g+.12*k*cos(x*1.1+aA.w+T);
 float a=aB.x*pow(1.-k,1.3)*uWake*(.4+.6*(sin(x*.9+aA.w*3.+T*2.)*.5+.5))*uFade;emit(uProj*uView*vec4(toWorld(vec3(x,max(.03,y),z)),1.),a,.55);}`)));
    const rg = new T.BufferGeometry(); rg.setAttribute('position', new T.Float32BufferAttribute([-2.42, .335, 0], 3));
    const red = dotMaterial(shared, this.own, PLACE + `in vec3 position;uniform float uFade,uRed;out float vS;void main(){vec3 P=toWorld(body(position));P+=normalize(uCam-P)*.09;gl_Position=uProj*uView*vec4(P,1.);vS=46.*uPx*max(1.,uRed);gl_PointSize=vS;vA=uFade*min(1.,uRed);vR=mix(2.6,4.4,s_(70.,9.,gl_Position.w))*uPx*max(1.,uRed*.92);}`,
      `precision mediump float;in float vA,vR,vS;out vec4 o;void main(){float d=length(gl_PointCoord-.5)*vS;float a=clamp(vR+.5-d,0.,1.)+.42*exp(-d*d/(vS*vS*.022))*(1.-smoothstep(vS*.3,vS*.5,d));a=min(a,1.)*vA;o=vec4(vec3(1.,.29,.21)*a,a);}`);
    const rp = points(rg, red); rp.renderOrder = 20; this.group.add(rp);
  }
  update(dots: number) { this.dots.geometry.setDrawRange(0, Math.floor(this.total * dots)); }
  dispose() { this.group.traverse(o => { const m = o as T.Mesh; m.geometry?.dispose(); (m.material as T.Material)?.dispose?.(); }); }
}
