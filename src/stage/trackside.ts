// Draws the baked trackside: picks the objects in view and only as many dots of each as its distance needs.
import * as T from 'three';
import { FAR_OF, type Baked } from '../world/kit';
import { RangePoints, type View } from './ground';
import { blackMaterial, dotMaterial, points, seeded, solid, type Uniforms } from './shared';

export class Trackside {
  group = new T.Group(); private dots: RangePoints; private chunks: Baked['chunks']; private turned = { value: 0 }; private record?: T.Points; private at?: T.Vector3; private free: (() => void)[] = [];
  constructor(shared: Uniforms, b: Baked) {
    this.chunks = b.chunks; const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(b.pos, 3)); g.setAttribute('aN', new T.BufferAttribute(b.nor, 4, true)); g.setAttribute('aM', new T.BufferAttribute(b.own, 2)); g.setDrawRange(0, b.pos.length / 3);
    // where it all is, from the objects: asking the dots one by one takes long, and once they are on the chip it can't be done
    const all = new T.Box3(); for (const c of b.chunks) { const at = new T.Vector3(...c.at); all.expandByPoint(at.clone().subScalar(c.r)).expandByPoint(at.addScalar(c.r)); } g.boundingSphere = all.getBoundingSphere(new T.Sphere());
    this.dots = new RangePoints(g, dotMaterial(shared, {}, `in vec3 position;in vec4 aN;in vec2 aM;void main(){vec4 c=uProj*uView*vec4(position,1.);if(c.w<.1||abs(c.x)>c.w*1.03||abs(c.y)>c.w*1.03){hide();return;}
 float l=aN.w,xi=aM.x,t=distance(position,uCam),haze=mix(1.,.5,s_(60.,460.,t));c.z-=.0007*c.w;
 if(aM.y==0.){emit(c,l*haze*.9,mix(1.05,.55,s_(20.,200.,t)));return;}
 if(aM.y<0.){float cand=-aM.y*c.w/uF,want=.16+.62*l;emit(c,clamp((want/max(cand,1e-6)-xi)/(xi*.18+.01),0.,1.)*(.25+.75*l)*haze,.46+.2*l);return;}
 vec3 v=position-uCam;float face=-dot(aN.xyz,v);if(face<=0.){hide();return;}float cand=aM.y*c.w*c.w*c.w/(uF*uF*face);l*=haze;emit(c,shown(l,xi,cand)*ink(l),dotR(l));}`), b.chunks.length);
    const k = new T.BufferGeometry(); k.setAttribute('position', new T.BufferAttribute(b.tri, 3));
    if (b.record) this.spinning(shared, b.record);
    this.group.add(this.dots, solid(k, blackMaterial(shared, {}, 'in vec3 position;void main(){gl_Position=uProj*uView*vec4(position,1.);}')));
  }
  /** The record on the wall. Its dots stay where they are, like all others; the light on them goes round. */
  private spinning(shared: Uniforms, r: NonNullable<Baked['record']>) {
    const n = 26000, R = 1.2, d = new Float32Array(n * 3), rnd = seeded(33); let x = .5, y = .5; for (let i = 0; i < n; i++) { x = (x + .7548776662466927) % 1; y = (y + .5698402909980532) % 1; const q = Math.sqrt(x) * R, t = y * 6.283185; d.set([Math.cos(t) * q, Math.sin(t) * q, (i + rnd()) / n], i * 3); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(d, 3)); this.at = new T.Vector3(...r.at);
    this.record = points(g, dotMaterial(shared, { uTurned: this.turned, uAt: { value: this.at }, uRight: { value: new T.Vector3(...r.right) } }, `in vec3 position;uniform float uTurned;uniform vec3 uAt,uRight;
// a two-tone label, light on one half and dark on the other, with the hole in the middle
float label(vec2 q){return s_(.04,.06,length(q))*(1.-.86*s_(-.02,.02,q.y));}
void main(){vec2 p=position.xy;vec3 w=uAt+uRight*p.x+vec3(0.,p.y,0.);vec4 c=uProj*uView*vec4(w,1.);if(c.w<.1||abs(c.x)>c.w*1.03||abs(c.y)>c.w*1.03){hide();return;}
 vec3 n=vec3(-uRight.z,0.,uRight.x),v=w-uCam;float face=-dot(n,v);if(face<=0.){hide();return;}
 float r=length(p),t=atan(p.y,p.x),g=s_(.25,.9,.5+.5*sin(r*46.)),co=cos(-uTurned),si=sin(-uTurned);vec2 q=vec2(p.x*co-p.y*si,p.x*si+p.y*co);float a=atan(q.y,q.x);
 // the shine stays where the lamp is; the label and small flaws in the grooves go round
 float sh=pow(abs(cos(t-.85+.05*sin(a*2.+r*9.))),9.),l=r<.42?.75*label(q)*(1.-s_(.39,.42,r))+.05:.02+.62*sh*(.25+.75*g)+.1*g+s_(1.13,1.18,r)*.8+.30*s_(.992,1.,cos(a-2.1+r*.5))*s_(1.1,.9,r);
 l=min(.72,1.45*pow(l,1.15))*mix(1.,.5,s_(60.,460.,length(v)));float cand=c.w*c.w*c.w*${(n / (Math.PI * R * R)).toFixed(1)}/(uF*uF*face);c.z-=.0007*c.w;emit(c,shown(l,position.z,cand)*ink(l),dotR(l));}`)); this.group.add(this.record);
  }
  /** `turned`: how far round the record is, in radians. */
  update(v: View, dots: number, turned = 0) {
    this.turned.value = turned; if (this.record) this.record.visible = this.at!.distanceTo(v.cam as T.Vector3) < 90;
    this.dots.none(); const tan = Math.hypot((v.asp + Math.abs(v.sx)) / v.f, 1 / v.f) * 1.25, F = v.F * Math.max(1, Math.sqrt(v.dens));
    for (const c of this.chunks) {
      const x = c.at[0] - v.cam.x, y = c.at[1] - v.cam.y, z = c.at[2] - v.cam.z, d = Math.hypot(x, y, z), ahead = x * v.look.x + y * v.look.y + z * v.look.z; if (ahead < -c.r) continue;
      if (d > c.r && Math.sqrt(Math.max(0, d * d - ahead * ahead)) > Math.max(0, ahead) * tan + c.r * Math.hypot(1, tan)) continue;
      const near = Math.max(.1, d - c.r) / F; let i = -1; while (i < 31 && FAR_OF(i + 1) < near) i++; const n = Math.floor((i < 0 ? c.count : c.steps[i]) * dots); if (n > 0) this.dots.range(c.first, n);
    }
  }
  /** Sends the dots to the chip in slices, with a picture between them. They are by far the most there is: 47 MB in one go is a quarter of a second in which nothing moves. */
  async send(gl: WebGL2RenderingContext, rest: () => Promise<void>, gone: () => boolean) {
    const g = this.dots.geometry, SLICE = 2 ** 22;
    for (const name of ['position', 'aN', 'aM']) {
      const a = g.getAttribute(name) as T.BufferAttribute, bytes = new Uint8Array(a.array.buffer, a.array.byteOffset, a.array.byteLength), to = gl.createBuffer()!; this.free.push(() => gl.deleteBuffer(to));
      gl.bindBuffer(gl.ARRAY_BUFFER, to); gl.bufferData(gl.ARRAY_BUFFER, bytes.length, gl.STATIC_DRAW);
      for (let i = 0; i < bytes.length; i += SLICE) { if (gone()) return; gl.bindBuffer(gl.ARRAY_BUFFER, to); gl.bufferSubData(gl.ARRAY_BUFFER, i, bytes, i, Math.min(SLICE, bytes.length - i)); gl.bindBuffer(gl.ARRAY_BUFFER, null); await rest(); }
      g.setAttribute(name, new T.GLBufferAttribute(to, name === 'aN' ? gl.BYTE : gl.FLOAT, a.itemSize, a.array.BYTES_PER_ELEMENT as 1 | 4, a.count, a.normalized) as unknown as T.BufferAttribute);
    }
  }
  dispose() { this.group.traverse(o => { const m = o as T.Mesh; m.geometry?.dispose(); (m.material as T.Material)?.dispose?.(); }); this.free.forEach(f => f()); }
}
