// A faint grey under the dots of the road, so it has a body and is not only specks on black.
import * as T from 'three';
import { COMMON, GROUND, ROAD_GLSL } from '../dots/glsl';
import type { Uniforms } from './shared';

/** Half its size, in metres. */
const REACH = 400;
export class Floor {
  readonly mesh: T.Mesh; private own = { uAll: { value: 1 } };
  constructor(shared: Uniforms) {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, -1, 0, 1, 1, 0, 1], 3)); g.setIndex([0, 2, 1, 1, 2, 3]);
    this.mesh = new T.Mesh(g, new T.RawShaderMaterial({ glslVersion: T.GLSL3, uniforms: { ...shared, ...this.own }, side: T.DoubleSide, depthWrite: false,
      vertexShader: `precision highp float;in vec3 position;uniform mat4 uView,uProj;uniform vec3 uCam;out vec2 vP;void main(){vec3 p=vec3(position.x*${REACH}.+uCam.x,0.,position.z*${REACH}.+uCam.z);vP=p.xz;gl_Position=uProj*uView*vec4(p,1.);}`,
      fragmentShader: '#define SURFACE\n' + COMMON + ROAD_GLSL + GROUND + `in vec2 vP;uniform float uAll;out vec4 o;
void main(){vec3 p=vec3(vP.x,0.,vP.y);float t=length(p-uCam),l=0.;Spot r=spot(vP);if(r.off>-30.6&&r.off<15.5){vec4 w=texelFetch(tPath,ivec2(r.i,1),0),f=texelFetch(tPath,ivec2(r.i,2),0);float off=r.off,ad=abs(off);
  // brightest under the light masts and in front of the car, a little darker where everyone drives, and gone in the distance
  if(ad<(off<0.?w.g:w.b)+.3||(off<-8.4&&r.s>uPits.x-48.&&r.s<uPits.y+34.)){vec2 q=toCar(vP)-vec2(2.,0.);float d=length(q),glow=pow(s_(.55,1.,q.x/max(d,.01)),1.5)*exp(-d*.05)*s_(0.,7.,q.x)*uHead;
   l=.030+.030*pool(r.s)*(f.g>1.?1.:.35)*exp(-(off-1.5)*(off-1.5)/60.)+.075*glow;l*=(1.-.2*exp(-pow((off-w.a)/1.5,2.)))*mix(.7,1.,s_(6.9,5.7,ad))*exp(-t*.009)*underCar(p);}}
  // too dark for the steps between one grey and the next to go unseen, so they are mixed
  l=l*uAll+(fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5)/255.;o=vec4(vec3(.957,.937,.894)*l,1.);}` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
  }
  /** `all`: how much of it there is. */
  update(all: number) { this.mesh.visible = all > 0; this.own.uAll.value = all; }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as T.Material).dispose(); }
}
