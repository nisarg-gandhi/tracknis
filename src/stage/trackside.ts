// Draws the baked trackside: picks the objects in view and only as many dots of each as its distance needs.
import * as T from 'three';
import { FAR_OF, type Baked } from '../world/kit';
import { RangePoints, type View } from './ground';
import { blackMaterial, dotMaterial, solid, type Uniforms } from './shared';

export class Trackside {
  group = new T.Group(); private dots: RangePoints; private chunks: Baked['chunks']; private show = { value: 1 };
  constructor(shared: Uniforms, b: Baked) {
    this.chunks = b.chunks; const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(b.pos, 3)); g.setAttribute('aN', new T.BufferAttribute(b.nor, 4, true)); g.setAttribute('aM', new T.BufferAttribute(b.own, 2)); g.setDrawRange(0, b.pos.length / 3);
    this.dots = new RangePoints(g, dotMaterial(shared, { uShow: this.show }, `in vec3 position;in vec4 aN;in vec2 aM;uniform float uShow;void main(){vec4 c=uProj*uView*vec4(position,1.);if(c.w<.1||abs(c.x)>c.w*1.03||abs(c.y)>c.w*1.03){hide();return;}
 float l=aN.w,xi=aM.x,t=distance(position,uCam),haze=mix(1.,.5,s_(60.,460.,t))*uShow;c.z-=.0007*c.w;
 if(aM.y==0.){emit(c,l*haze*.9,mix(1.05,.55,s_(20.,200.,t)));return;}
 if(aM.y<0.){float cand=-aM.y*c.w/uF,want=.16+.62*l;emit(c,clamp((want/max(cand,1e-6)-xi)/(xi*.18+.01),0.,1.)*(.25+.75*l)*haze,.46+.2*l);return;}
 vec3 v=position-uCam;float face=-dot(aN.xyz,v);if(face<=0.){hide();return;}float cand=aM.y*c.w*c.w*c.w/(uF*uF*face);l*=haze;emit(c,shown(l,xi,cand)*ink(l),dotR(l));}`), b.chunks.length);
    const k = new T.BufferGeometry(); k.setAttribute('position', new T.BufferAttribute(b.tri, 3));
    this.group.add(this.dots, solid(k, blackMaterial(shared, {}, 'in vec3 position;void main(){gl_Position=uProj*uView*vec4(position,1.);}')));
  }
  update(v: View, dots: number, show: number) {
    this.show.value = show; this.dots.none(); const tan = Math.hypot((v.asp + Math.abs(v.sx)) / v.f, 1 / v.f) * 1.25, F = v.F * Math.max(1, Math.sqrt(v.dens));
    for (const c of this.chunks) {
      const x = c.at[0] - v.cam.x, y = c.at[1] - v.cam.y, z = c.at[2] - v.cam.z, d = Math.hypot(x, y, z), ahead = x * v.look.x + y * v.look.y + z * v.look.z; if (ahead < -c.r) continue;
      if (d > c.r && Math.sqrt(Math.max(0, d * d - ahead * ahead)) > Math.max(0, ahead) * tan + c.r * Math.hypot(1, tan)) continue;
      const near = Math.max(.1, d - c.r) / F; let i = -1; while (i < 31 && FAR_OF(i + 1) < near) i++; const n = Math.floor((i < 0 ? c.count : c.steps[i]) * dots); if (n > 0) this.dots.range(c.first, n);
    }
    this.group.visible = show > 0;
  }
  dispose() { this.group.traverse(o => { const m = o as T.Mesh; m.geometry?.dispose(); (m.material as T.Material)?.dispose?.(); }); }
}
