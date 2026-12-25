// Road and land. Dots sit on nested square tiles that wrap around the camera, so each dot keeps its place
// in the world while the number of dots stays the same however long the road is.
import * as T from 'three';
import { GROUND, WORLD } from '../dots/glsl';
import { HEIGHTS } from '../scenes/types';
import { onRoad, type Leg } from '../scenes/leg';
import { blackMaterial, dotMaterial, seeded, solid, type Uniforms } from './shared';

const TILES = [14, 28, 56, 112, 224, 448, 896, 1792], COUNTS = [60, 80, 90, 90, 90, 100, 110, 150].map(n => n * 1000), MAX = 150000;
const GRID = 8; // every tile is cut into 8 x 8 cells, and only cells in view are drawn
const WORLD_PX = 2048;

const HEIGHT_FRAG = `precision highp float;precision highp int;in vec2 vP;out vec4 o;uniform sampler2D tRoad;uniform vec4 uFr[2];uniform float uKk[2],uSeed[2];uniform int uHk[2];uniform vec4 uBox;
float s_(float a,float b,float x){x=clamp((x-a)/(b-a),0.,1.);return x*x*(3.-2.*x);}
float chase(vec2 p,float dd){float a=p.x*.018,b=p.y*.022;float h=.5+.5*sin(a*1.7+1.3*sin(b*1.4)+1.);h=h*.6+.4*(1.-abs(sin(a*2.6+b*1.9+sin(b*3.))));h+=.12*sin(a*9.+b*7.+sin(b*11.));h+=.035*sin(a*31.+2.*sin(b*17.))*sin(b*27.);
 float e=max(p.x-16.,0.);return .00033*e*e*(1.-s_(300.,380.,p.x))+s_(6.5,75.,dd)*(5.+.085*max(p.x,0.))*h*1.15-.10*s_(6.,7.5,dd);}
float plain(vec2 p,float w){float f=s_(55.,190.,length(p-vec2(0.,10.)));float h=.5+.5*sin(p.x*.031+1.3*sin(p.y*.027)+w);h=.55*h+.45*(1.-abs(sin(p.x*.047+p.y*.039+sin(p.y*.05)+w)));h+=.09*sin(p.x*.16+p.y*.13+sin(p.y*.2))+.03*sin(p.x*.5+2.*sin(p.y*.3));return f*24.*h*h;}
float dune(vec2 p){float a=s_(2.6,16.,abs(p.y))*(3.4+.9*sin(p.x*.32+p.y*.2)+.5*sin(p.x*.9-p.y*.6));float far=s_(4.,30.,abs(p.x));return -a+far*(.12*sin(p.x*.17+1.)-.05)-max(abs(p.y)-12.,0.)*.14;}
float at(int i,vec2 P,float dd){vec2 q=P-uFr[i].xy;vec2 p=vec2(q.x*uFr[i].z+q.y*uFr[i].w,-q.x*uFr[i].w+q.y*uFr[i].z)/uKk[i];int k=uHk[i];
 if(k==0)return chase(p,dd);if(k==1)return plain(p,uSeed[i])*uKk[i]*s_(8.,45.,dd);if(k==2)return dune(p)*uKk[i];return 0.;}
void main(){vec4 r=texelFetch(tRoad,ivec2(gl_FragCoord.xy),0);float dd=r.r;if(r.b<.5)dd=999.;o=vec4(at(0,vP,abs(dd)),at(1,vP,abs(dd)),dd,r.g);}`;

/** Points drawn as a list of ranges in one call. Three.js offers this for batched meshes; the same path works for points. */
class CellPoints extends T.Points { isBatchedMesh = true; _multiDrawStarts = new Int32Array(GRID * GRID); _multiDrawCounts = new Int32Array(GRID * GRID); _multiDrawCount = 0; _multiDrawInstances = null; _matricesTexture = null; _indirectTexture = null; _colorsTexture = null; }
export interface View { cam: T.Vector3; look: T.Vector3; bottom: number; f: number; asp: number; sx: number; dens: number; F: number }

export class Ground {
  group = new T.Group();
  private levels: { mesh: CellPoints; tile: number; count: number; own: Uniforms; first: Int32Array; size: Int32Array }[] = [];
  private cache = new Map<Leg, { tex: T.WebGLRenderTarget; path: T.DataTexture }>();
  private lev = TILES.map(() => new T.Vector3()); private rho = new Float32Array(TILES.length);
  private anchor = new T.Vector4(0, 0, 1, 0);
  private black: T.Mesh; set hides(on: boolean) { this.black.visible = on; } private look = { value: new T.Vector2(1, 0) };
  constructor(private r: T.WebGLRenderer, private shared: Uniforms) {
    // one evenly spread square of points; brightest-needed points first inside every cell
    const X = new Float32Array(MAX), Y = new Float32Array(MAX), rnd = seeded(5); let x = .5, y = .5;
    for (let i = 0; i < MAX; i++) { x = (x + .7548776662466927) % 1; y = (y + .5698402909980532) % 1; const j = .36 / Math.sqrt(i + 1); X[i] = (x + (rnd() - .5) * j + 2) % 1; Y[i] = (y + (rnd() - .5) * j + 2) % 1; }
    const packs = new Map<number, { uv: T.BufferAttribute; xi: T.BufferAttribute; first: Int32Array; size: Int32Array }>();
    const pack = (n: number) => { let k = packs.get(n); if (k) return k; const cell = new Uint8Array(n), size = new Int32Array(GRID * GRID), first = new Int32Array(GRID * GRID), at = new Int32Array(GRID * GRID), uv = new Uint16Array(n * 2), xi = new Uint16Array(n); for (let i = 0; i < n; i++) size[cell[i] = Math.floor(Y[i] * GRID) * GRID + Math.floor(X[i] * GRID)]++; for (let c = 1; c < first.length; c++) first[c] = first[c - 1] + size[c - 1]; at.set(first); for (let i = 0; i < n; i++) { const o = at[cell[i]]++; uv[o * 2] = X[i] * 65535; uv[o * 2 + 1] = Y[i] * 65535; xi[o] = i / n * 65535; } k = { uv: new T.BufferAttribute(uv, 2, true), xi: new T.BufferAttribute(xi, 1, true), first, size }; packs.set(n, k); return k; };
    TILES.forEach((tile, i) => {
      const n = COUNTS[i], k = pack(n), g = new T.BufferGeometry(); g.setAttribute('aUv', k.uv); g.setAttribute('aXi', k.xi); g.setDrawRange(0, n);
      const own = { uTile: { value: tile }, uCount: { value: 1 }, uSnap: { value: new T.Vector2() }, uMine: { value: i }, uLev: { value: this.lev }, uRho: { value: this.rho }, uAnchor: { value: this.anchor } };
      const mesh = new CellPoints(g, dotMaterial(shared, own, WORLD + GROUND + `in vec2 aUv;in float aXi;uniform float uTile,uCount;uniform vec2 uSnap;uniform int uMine;uniform vec3 uLev[${TILES.length}];uniform float uRho[${TILES.length}];uniform vec4 uAnchor;
void main(){vec2 q=aUv*uTile;q+=uTile*floor((uSnap-q)/uTile+.5);
 vec2 g=uAnchor.xy+vec2(q.x*uAnchor.z-q.y*uAnchor.w,q.x*uAnchor.w+q.y*uAnchor.z);
 vec4 w=world(g);vec3 p=vec3(g.x,high(w),g.y);vec4 clip=uProj*uView*vec4(p,1.);
 if(clip.w<.2||abs(clip.x)>clip.w*1.01||abs(clip.y)>clip.w*1.01){hide();return;}
 float rho=0.,mine=0.;for(int i=0;i<${TILES.length};i++){vec2 d=abs(q-uLev[i].xy)/uLev[i].z;float e=1.-s_(.72,.86,max(d.x,d.y));rho+=uRho[i]*e;if(i==uMine)mine=e;}
 float xi=aXi/uCount,most=.72*uDens*mine;vec3 v=p-uCam;float t=length(v),base=rho*clip.w*clip.w*clip.w/(uF*uF);vec3 n=vec3(0,1,0);
 if(abs(w.b)>5.){if(xi*base*.35>most*t){hide();return;} // cheap test first: most candidates stop here
  n=normalize(mix(groundN(g,max(uWin.w,.004*t)),n,1.-s_(5.,8.,abs(w.b))));}
 vec3 rd=v/t;
 float face=-dot(n,v);if(face<=0.){hide();return;}
 float cand=base*n.y/face;if(xi*cand>most){hide();return;}
 float l=groundLight(p,w,n,rd,t);float a=shown(l*mine,xi,cand);clip.z-=.0004*clip.w;emit(clip,a*ink(l),dotR(l));}`));
      mesh.frustumCulled = false; mesh.renderOrder = 10; this.levels.push({ mesh, tile, count: n, own, first: k.first, size: k.size }); this.group.add(mesh);
    });
    const na = 200, nr = 170, pos = new Float32Array(na * nr * 3), ix: number[] = [];
    for (let j = 0; j < nr; j++) for (let i = 0; i < na; i++) { pos.set([i / (na - 1) * 2 - 1, j / (nr - 1), 0], (j * na + i) * 3); if (i < na - 1 && j < nr - 1) { const a = j * na + i; ix.push(a, a + 1, a + na, a + 1, a + na + 1, a + na); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setIndex(ix);
    this.black = solid(g, blackMaterial(shared, { uLook: this.look }, WORLD + `in vec3 position;uniform vec2 uLook;void main(){float a=position.x*1.35,r=1.2*pow(1250.,position.y);vec2 d=vec2(uLook.x*cos(a)-uLook.y*sin(a),uLook.x*sin(a)+uLook.y*cos(a));vec2 g=uCam.xz+d*r;gl_Position=uProj*uView*vec4(g.x,high(world(g))-.02-.0022*r,g.y,1.);}`));
    this.group.add(this.black);
  }

  /** Draws heights and road position for a leg into a texture. Done once per leg. */
  prepare(leg: Leg) {
    const old = this.cache.get(leg); if (old) return old;
    for (const [k, v] of this.cache) if (this.cache.size > 1) { v.tex.dispose(); v.path.dispose(); this.cache.delete(k); }
    const opts = { type: T.HalfFloatType, format: T.RGBAFormat, magFilter: T.NearestFilter, minFilter: T.NearestFilter, generateMipmaps: false };
    const road = new T.WebGLRenderTarget(WORLD_PX, WORLD_PX, { ...opts, depthBuffer: true }), tex = new T.WebGLRenderTarget(WORLD_PX, WORLD_PX, { ...opts, magFilter: T.LinearFilter, minFilter: T.LinearFilter, depthBuffer: false });
    const x0 = leg.mid[0] - leg.size / 2, z0 = leg.mid[1] - leg.size / 2, HALF = 90;
    // ribbon along the road; nearest part of the road wins where the ribbon overlaps itself
    const m = 3, pos: number[] = [], dat: number[] = [], ix: number[] = []; const N = Math.floor(leg.n / 2);
    for (let i = 0; i < N; i++) { const s = i / (N - 1) * leg.length, p = onRoad(leg, s); for (let k = 0; k < m; k++) { const e = (k - 1) * HALF; const X = p.x - p.s * e, Z = p.z + p.c * e; pos.push((X - x0) / leg.size * 2 - 1, (Z - z0) / leg.size * 2 - 1, Math.abs(k - 1)); dat.push(e, s - leg.length / 2, 1); } if (i < N - 1) for (let k = 0; k < m - 1; k++) { const a = i * m + k; ix.push(a, a + 1, a + m, a + 1, a + m + 1, a + m); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('d', new T.Float32BufferAttribute(dat, 3)); g.setIndex(ix);
    const M1 = new T.RawShaderMaterial({ glslVersion: T.GLSL3, side: T.DoubleSide, vertexShader: 'in vec3 position;in vec3 d;out vec3 v;void main(){v=d;gl_Position=vec4(position.xy,position.z*1.9-.95,1.);}', fragmentShader: 'precision highp float;in vec3 v;out vec4 o;void main(){o=vec4(v,1.);}' });
    const f = (a: Leg['a']) => new T.Vector4(a.x, a.z, a.c, a.s), H = HEIGHTS;
    const M2 = new T.RawShaderMaterial({ glslVersion: T.GLSL3, depthTest: false, depthWrite: false, uniforms: { tRoad: { value: road.texture }, uFr: { value: [f(leg.a), f(leg.b)] }, uKk: { value: [leg.a.k, leg.b.k] }, uSeed: { value: [leg.from.seed, leg.to.seed] }, uHk: { value: [H[leg.from.height], H[leg.to.height]] }, uBox: { value: new T.Vector4(x0, z0, leg.size, 0) } }, vertexShader: 'in vec3 position;out vec2 vP;uniform vec4 uBox;void main(){vP=uBox.xy+(position.xy*.5+.5)*uBox.z;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: HEIGHT_FRAG });
    const tri = new T.BufferGeometry(); tri.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const cam = new T.Camera(), s1 = new T.Scene(), s2 = new T.Scene(), a = new T.Mesh(g, M1), b = new T.Mesh(tri, M2); a.frustumCulled = b.frustumCulled = false; s1.add(a); s2.add(b);
    this.r.setRenderTarget(road); this.r.setClearColor(0, 0); this.r.clear(); this.r.render(s1, cam); this.r.setRenderTarget(tex); this.r.render(s2, cam); this.r.setRenderTarget(null);
    road.dispose(); g.dispose(); tri.dispose(); M1.dispose(); M2.dispose();
    const path = new T.DataTexture(leg.path, leg.n, 1, T.RGBAFormat, T.FloatType); path.needsUpdate = true;
    const e = { tex, path }; this.cache.set(leg, e); return e;
  }

  use(leg: Leg) { const e = this.prepare(leg), s = this.shared; s.tWorld.value = e.tex.texture; s.uWin.value.set(leg.mid[0] - leg.size / 2, leg.mid[1] - leg.size / 2, 1 / leg.size, leg.size / WORLD_PX); return e; }

  /** Moves the tiles under the camera and lists the cells worth drawing. Dots are tied to the nearer scene, so a stop always shows the same dots. */
  update(leg: Leg, near: 'from' | 'to', v: View, dots: number) {
    const f = near === 'from' ? leg.a : leg.b; this.anchor.set(f.x, f.z, f.c, f.s);
    const h = Math.hypot(v.look.x, v.look.z) || 1, dx = v.look.x / h, dz = v.look.z / h; this.look.value.set(dx, dz);
    const flat = (x: number, z: number) => [x * f.c + z * f.s, -x * f.s + z * f.c]; // leg -> anchored
    const [ax, az] = flat(v.cam.x - f.x, v.cam.z - f.z), [lx, lz] = flat(dx, dz), rx = -lz, rz = lx, B = v.bottom;
    this.levels.forEach((l, i) => { const far = Math.max(l.tile * .38, B * .9 + l.tile * .42); this.lev[i].set(ax + lx * far, az + lz * far, l.tile / 2); this.rho[i] = l.tile > Math.min(B * .55, B * 1.7 * v.asp / v.f) ? l.count * dots / (l.tile * l.tile) : 0; });
    const tanL = (v.asp + Math.abs(v.sx)) / v.f, tan = tanL * 1.12, slope = Math.hypot(1, tan);
    this.levels.forEach((l, i) => {
      const m = l.mesh; m._multiDrawCount = 0; m.visible = this.rho[i] > 0; if (!m.visible) return; l.own.uCount.value = dots;
      const c = l.tile / GRID, r = c * .72, sx = Math.round(this.lev[i].x / c) * c, sz = Math.round(this.lev[i].y / c) * c; l.own.uSnap.value.set(sx, sz); let k = 0;
      for (let a = 0; a < GRID; a++) for (let b = 0; b < GRID; b++) {
        let X = (b + .5) * c, Z = (a + .5) * c; X += l.tile * Math.floor((sx - X) / l.tile + .5); Z += l.tile * Math.floor((sz - Z) / l.tile + .5);
        const qx = X - ax, qz = Z - az, z = qx * lx + qz * lz, x = qx * rx + qz * rz, d = Math.hypot(qx, qz); if (z < -r || Math.abs(x) - r * slope > tan * Math.max(0, z) + .5 || d + r < B * .8) continue;
        let rho = 0; for (let j = 0; j < this.lev.length; j++) if (this.rho[j] && Math.max(Math.abs(X - this.lev[j].x), Math.abs(Z - this.lev[j].y)) + c * .5 < this.lev[j].z * .72) rho += this.rho[j]; rho = Math.max(rho, this.rho[i]);
        // how much of this cell could ever be shown from here: the rest is not even sent
        const zn = Math.max(.6, (z - r) * .96), t = d + r, face = Math.min(t, v.cam.y + t * .5), most = Math.min(1, .72 * v.dens * v.F * v.F * face / (rho * zn * zn * zn * .72)) * dots;
        const o = a * GRID + b, n = Math.ceil(l.size[o] * most); if (n < 1) continue; m._multiDrawStarts[k] = l.first[o]; m._multiDrawCounts[k++] = n;
      }
      m._multiDrawCount = k;
    });
  }
  forget() { for (const v of this.cache.values()) { v.tex.dispose(); v.path.dispose(); } this.cache.clear(); }
  dispose() { for (const v of this.cache.values()) { v.tex.dispose(); v.path.dispose(); } this.group.traverse(o => { const m = o as T.Mesh; m.geometry?.dispose(); (m.material as T.Material)?.dispose?.(); }); }
}
