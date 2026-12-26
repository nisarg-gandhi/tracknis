// Walls and catch fences along both sides of the whole lap. Like the ground, dots sit on nested lengths that wrap
// along the road with the camera, so the wall beside you is always dense and the total never grows.
import * as T from 'three';
import { ROAD_GLSL } from '../dots/glsl';
import { N, STEP, beside, walls } from '../world/circuit';
import { blackMaterial, dotMaterial, seeded, solid, type Uniforms } from './shared';

const LONG = [9, 18, 36, 72, 144, 288, 576], WALL_DOTS = 15000, FENCE_DOTS = 7000, HIGH = 1.05;
const HEAD = ROAD_GLSL + `in vec2 aUv;in float aXi;uniform float uLong,uNear,uAll;uniform int uMine;uniform vec2 uLev[${LONG.length}];uniform float uRho[${LONG.length}];
float at_(out float mine,out float rho,out float side){side=gl_InstanceID==0?-1.:1.;float s=uNear+uLong*(fract(aUv.x-uNear/uLong+.5)-.5);mine=0.;rho=0.;for(int i=0;i<${LONG.length};i++){float e=1.-s_(.72,.88,abs(s-uLev[i].x)/uLev[i].y);rho+=uRho[i]*e;if(i==uMine)mine=e;}return s;}
`;
const WALL = HEAD + `void main(){float mine,rho,side;float s=at_(mine,rho,side);if(mine<=0.||uAll<=0.){hide();return;}
 vec4 P,Q,F;along(s,1,P,Q);along(s,2,P,F);float off=side<0.?Q.g:Q.b,fence=side<0.?F.r:F.g;if(fence<0.){hide();return;}
 vec2 r=vec2(-P.w,P.z)*side;bool top=aUv.y>.84;float h=top?${HIGH}:aUv.y/.84*${HIGH};float o=off+(top?(aUv.y-.84)/.16*.34:0.);vec3 p=vec3(P.x+r.x*o,h,P.y+r.y*o);
 vec4 c=uProj*uView*vec4(p,1.);if(c.w<.2||abs(c.x)>c.w*1.02||abs(c.y)>c.w*1.02){hide();return;}
 vec3 v=p-uCam;float t=length(v);vec3 n=top?vec3(0.,1.,0.):vec3(-r.x,0.,-r.y);float face=-dot(n,v);bool back=face<0.;if(top&&back){hide();return;}face=max(abs(face),.02*t);
 float cand=rho*c.w*c.w*c.w/(uF*uF*face);if(aXi*cand>.72*uDens*mine){hide();return;}
 float L=pool(s)*(side<0.?.8:.5)*(fence>1.?1.:.3),grain=.5+.9*fbm(vec2(s*.9,h*3.+side*7.)),aa=.0016*t;
 float l=(.034+.24*L*(.3+.7*h))*grain;l+=s_(.06+aa,.02,abs(h-.93))*(.26+.24*L);l*=1.-.6*s_(.05+aa,.02,abs(fract(s/4.+.5)-.5)*4.);
 l+=beamAt(p)*(.10+.5*max(dot(n,-normalize(p-vec3(uCar.x,.42,uCar.y))),0.))*grain*.7;
 if(top)l=.12+.26*L;if(back)l=.012*grain+s_(.06+aa,.02,abs(h-.98))*.22;l*=mix(1.,.55,s_(80.,380.,t))*uAll;
 l=clean(l);c.z-=.0006*c.w;still(c,way(p,c),shown(l*mine,aXi,cand)*ink(l),dotR(l),40.);}`;
// fence: posts every three metres, cables between them, and a hint of the mesh
const FENCE = HEAD + `void main(){float mine,rho,side;float s=at_(mine,rho,side);if(mine<=0.||uAll<=0.){hide();return;}float k=rnd(3),h=aUv.y;int kind=k<.34?0:k<.86?1:2;
 if(kind==0)s=floor(s/3.+.5)*3.;vec4 P,Q,F;along(s,1,P,Q);along(s,2,P,F);float off=side<0.?Q.g:Q.b,fence=side<0.?F.r:F.g;if(fence<.25){hide();return;}
 if(kind==1)h=(floor(h*6.)+.9)/6.;float y=${HIGH}+h*fence,lean=.17+max(h-.62,0.)*-1.5;vec2 r=vec2(-P.w,P.z)*side;float o=off+lean;vec3 p=vec3(P.x+r.x*o,y,P.y+r.y*o);
 vec4 c=uProj*uView*vec4(p,1.);if(c.w<.2||abs(c.x)>c.w*1.02||abs(c.y)>c.w*1.02){hide();return;}float t=distance(p,uCam);
 float each=kind==0?rho*.34*3./fence:kind==1?rho*.52/6.:rho*.14;float cand=each*c.w/uF*(kind==2?c.w/uF/fence:1.);
 float want=kind==0?.62:kind==1?.20:.05;float a=clamp((want*mine/max(cand,1e-6)-aXi)/(aXi*.18+.01),0.,1.)*(kind==0?.85:.5);
 a*=(.35+.65*pool(s)+min(beamAt(p),.6))*mix(1.,.45,s_(60.,260.,t))*uAll;if(kind==0)emit(c,a,.55);else still(c,way(p,c),a,.46,40.);}`;

export class Barriers {
  group = new T.Group(); private sets: { mesh: T.Points; own: Uniforms; long: number }[] = []; private all = { value: 1 }; private near = { value: 0 }; private lev = LONG.map(() => new T.Vector2()); private black: T.Mesh;
  constructor(shared: Uniforms) {
    const rnd = seeded(13), make = (n: number) => { const uv = new Float32Array(n * 2), xi = new Float32Array(n); let x = .5, y = .5; for (let i = 0; i < n; i++) { x = (x + .7548776662466927) % 1; y = (y + .5698402909980532) % 1; uv[i * 2] = (x + rnd() * .002) % 1; uv[i * 2 + 1] = y; xi[i] = (i + .5) / n; } return [new T.BufferAttribute(uv, 2), new T.BufferAttribute(xi, 1)] as const; };
    for (const [n, code, per] of [[WALL_DOTS, WALL, (l: number) => WALL_DOTS * .84 / (l * HIGH)], [FENCE_DOTS, FENCE, (l: number) => FENCE_DOTS / l]] as const) {
      const [uv, xi] = make(n), rho = Float32Array.from(LONG, per);
      LONG.forEach((long, i) => { const g = new T.InstancedBufferGeometry(); g.instanceCount = 2; g.setAttribute('aUv', uv); g.setAttribute('aXi', xi); g.setDrawRange(0, n);
        const own = { uLong: { value: long }, uNear: this.near, uAll: this.all, uMine: { value: i }, uLev: { value: this.lev }, uRho: { value: rho } }, mesh = new T.Points(g, dotMaterial(shared, own, code)); mesh.frustumCulled = false; mesh.renderOrder = 10; this.sets.push({ mesh, own, long }); this.group.add(mesh); });
    }
    const pos: number[] = [], ix: number[] = []; let k = 0;
    for (const [w, f, side] of [[walls.left, walls.fenceLeft, -1], [walls.right, walls.fenceRight, 1]] as const) for (let i = 0; i < N; i += 2) { const j = (i + 2) % N; if (f[i] < 0 || f[j] < 0) continue; const a = beside(i * STEP, side * (w[i] + .03)), b = beside(j * STEP, side * (w[j] + .03)), c = beside(i * STEP, side * (w[i] + .33)), d = beside(j * STEP, side * (w[j] + .33)), y = HIGH - .02; pos.push(a[0], 0, a[1], b[0], 0, b[1], a[0], y, a[1], b[0], y, b[1], c[0], y, c[1], d[0], y, d[1]); ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4, k + 3, k + 5, k + 4); k += 6; }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(ix); this.black = solid(g, blackMaterial(shared, {}, 'in vec3 position;void main(){gl_Position=uProj*uView*vec4(position,1.);}')); this.group.add(this.black);
  }
  /** `s`: the road point nearest the camera. `ahead`: 1 when looking along the race direction, -1 against it, 0 across. */
  update(s: number, ahead: number, height: number, dots: number) {
    const all = Math.min(1, Math.max(0, (110 - height) / 70)); this.all.value = all; this.near.value = s; this.group.visible = all > 0; if (all <= 0) return;
    // `near` is what the dots wrap around, so every window has to stay inside half a length of it
    LONG.forEach((l, i) => this.lev[i].set(s + ahead * l * .06, l / 2 * .88)); for (const q of this.sets) q.mesh.geometry.setDrawRange(0, Math.floor((q.mesh.geometry.attributes.aXi as T.BufferAttribute).count * dots));
  }
  dispose() { this.group.traverse(o => { const m = o as T.Mesh; m.geometry?.dispose(); (m.material as T.Material)?.dispose?.(); }); }
}
