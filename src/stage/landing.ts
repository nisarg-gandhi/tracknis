// The landing page's one big thing: the lap as dots, with a river of light running round it. It arrives as dust that falls into place.
import * as T from 'three';
import { LENGTH } from '../world/circuit';
import { EACH } from '../world/landing';
import { dotMaterial, points, type Uniforms } from './shared';

const L = LENGTH.toFixed(1);
export class Landing {
  readonly mesh: T.Points; private own = { uIn: { value: 1 }, uHeadS: { value: 0 }, uAll: { value: 1 } }; private n: number;
  constructor(shared: Uniforms, dots: Float32Array) {
    this.n = dots.length / EACH; const b = new T.InterleavedBuffer(dots, EACH), g = new T.BufferGeometry(); g.setAttribute('position', new T.InterleavedBufferAttribute(b, 3, 0)); g.setAttribute('aL', new T.InterleavedBufferAttribute(b, 3, 3)); g.setDrawRange(0, this.n);
    this.mesh = points(g, dotMaterial(shared, this.own, `in vec3 position;in vec3 aL;uniform float uIn,uHeadS,uAll;void main(){vec3 p=position;float a=aL.x,r=aL.y;
 if(uIn<1.){float when=.12+.55*rnd(5),k=s_(when,when+.33,uIn);vec3 from=p*1.25+vec3(gauss(6)*150.,60.+abs(gauss(8))*150.,gauss(10)*150.);p=mix(from,p,k);a*=mix(.55,1.,k);}
 if(aL.z>=0.){float lag=mod(uHeadS-aL.z,${L})/${L},f=pow(1.-lag,3.2);a=mix(a,min(1.,a*(.45+f*2.6)+f*.30*rnd(4)),s_(.8,1.,uIn));r+=.10*f;float hd=exp(-lag*lag*90000.);a+=hd;r+=hd*.9;}
 if(aL.z<-1.5){float w=pow(.5+.5*sin(uTime*.9+aL.z*1.1),6.);a*=.55+.9*w;}
 vec4 c=uProj*uView*vec4(p,1.);emit(c,a*uAll*mix(1.,.35,s_(400.,1000.,c.w)),r);}`));
    this.mesh.visible = false;
  }
  /** `grown`: 0 is dust in the air, 1 the finished lap. `all`: how bright it is. `dots`: the share that is drawn. */
  update(grown: number, all: number, time: number, dots: number) {
    this.mesh.visible = all > .01; this.own.uIn.value = grown; this.own.uAll.value = all; this.own.uHeadS.value = 30 + time * 58; this.mesh.geometry.setDrawRange(0, Math.floor(this.n * dots));
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as T.Material).dispose(); }
}
