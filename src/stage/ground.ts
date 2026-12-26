// Road and land. Dots sit on nested square tiles that wrap around the camera, so each dot keeps its place
// in the world while the number of dots stays the same however far you drive. The circuit is flat.
import * as T from 'three';
import { GROUND, ROAD_GLSL } from '../dots/glsl';
import * as circuit from '../world/circuit';
import { dotMaterial, seeded, type Uniforms } from './shared';

const TILES = [14, 28, 56, 112, 224, 448, 896, 1792], COUNTS = [60, 80, 90, 90, 90, 90, 90, 120].map(n => n * 1000), MAX = 120000;
const GRID = 8; // every tile is cut into 8 x 8 cells, and only cells in view are drawn
const WORLD_PX = 2048, WORLD_SIZE = 640;

/** Points drawn as a list of ranges in one call. Three.js offers this for batched meshes; the same path works for points. */
export class RangePoints extends T.Points {
  isBatchedMesh = true; _multiDrawStarts: Int32Array; _multiDrawCounts: Int32Array; _multiDrawCount = 0; _multiDrawInstances = null; _matricesTexture = null; _indirectTexture = null; _colorsTexture = null;
  constructor(g: T.BufferGeometry, m: T.Material, most: number) { super(g, m); this._multiDrawStarts = new Int32Array(most); this._multiDrawCounts = new Int32Array(most); this.frustumCulled = false; this.renderOrder = 10; }
  none() { this._multiDrawCount = 0; }
  range(first: number, count: number) { const k = this._multiDrawCount++; this._multiDrawStarts[k] = first; this._multiDrawCounts[k] = count; }
  /** Draws every two points as a line. */
  asLines() { const o = this as unknown as { isPoints: boolean; isLine: boolean; isLineSegments: boolean }; o.isPoints = false; o.isLine = o.isLineSegments = true; return this; }
}
/** Tiles up to this size also have lines: farther away no dot moves enough across the picture to need one. A dot that moves less than `SHORT` units stays a dot. */
const LINED = 224, SHORT = '5.';
export interface View { cam: T.Vector3; look: T.Vector3; bottom: number; f: number; asp: number; sx: number; dens: number; F: number }

export class Ground {
  group = new T.Group();
  private levels: { mesh: RangePoints; lines?: RangePoints; tile: number; count: number; own: Uniforms; first: Int32Array; size: Int32Array }[] = [];
  private lev = TILES.map(() => new T.Vector3()); private rho = new Float32Array(TILES.length); private world: T.WebGLRenderTarget; private path: T.DataTexture;
  constructor(r: T.WebGLRenderer, shared: Uniforms) {
    // one evenly spread square of points; brightest-needed points first inside every cell
    const X = new Float32Array(MAX), Y = new Float32Array(MAX), rnd = seeded(5); let x = .5, y = .5;
    for (let i = 0; i < MAX; i++) { x = (x + .7548776662466927) % 1; y = (y + .5698402909980532) % 1; const j = .36 / Math.sqrt(i + 1); X[i] = (x + (rnd() - .5) * j + 2) % 1; Y[i] = (y + (rnd() - .5) * j + 2) % 1; }
    const packs = new Map<number, { uv: T.BufferAttribute; xi: T.BufferAttribute; first: Int32Array; size: Int32Array }>();
    const pack = (n: number) => { let k = packs.get(n); if (k) return k; const cell = new Uint8Array(n), size = new Int32Array(GRID * GRID), first = new Int32Array(GRID * GRID), at = new Int32Array(GRID * GRID), uv = new Uint16Array(n * 2), xi = new Uint16Array(n); for (let i = 0; i < n; i++) size[cell[i] = Math.floor(Y[i] * GRID) * GRID + Math.floor(X[i] * GRID)]++; for (let c = 1; c < first.length; c++) first[c] = first[c - 1] + size[c - 1]; at.set(first); for (let i = 0; i < n; i++) { const o = at[cell[i]]++; uv[o * 2] = X[i] * 65535; uv[o * 2 + 1] = Y[i] * 65535; xi[o] = i / n * 65535; } k = { uv: new T.BufferAttribute(uv, 2, true), xi: new T.BufferAttribute(xi, 1, true), first, size }; packs.set(n, k); return k; };
    // both ends of a line are the same point
    const pairs = new Map<number, { uv: T.BufferAttribute; xi: T.BufferAttribute }>(), twice = (n: number) => { let k = pairs.get(n); if (k) return k; const { uv, xi } = pack(n), U = new Uint16Array(n * 4), X2 = new Uint16Array(n * 2); for (let i = 0; i < n * 2; i++) { const j = i >> 1; U[i * 2] = uv.array[j * 2]!; U[i * 2 + 1] = uv.array[j * 2 + 1]!; X2[i] = xi.array[j]!; } k = { uv: new T.BufferAttribute(U, 2, true), xi: new T.BufferAttribute(X2, 1, true) }; pairs.set(n, k); return k; };
    TILES.forEach((tile, i) => {
      const n = COUNTS[i], k = pack(n), g = new T.BufferGeometry(); g.setAttribute('aUv', k.uv); g.setAttribute('aXi', k.xi); g.setDrawRange(0, n);
      const own = { uTile: { value: tile }, uCount: { value: 1 }, uSnap: { value: new T.Vector2() }, uMine: { value: i }, uLev: { value: this.lev }, uRho: { value: this.rho } };
      const code = ROAD_GLSL + GROUND + `in vec2 aUv;in float aXi;uniform float uTile,uCount;uniform vec2 uSnap;uniform int uMine;uniform vec3 uLev[${TILES.length}];uniform float uRho[${TILES.length}];
void main(){vec2 q=aUv*uTile;q+=uTile*floor((uSnap-q)/uTile+.5);vec3 p=vec3(q.x,0.,q.y);vec4 clip=uProj*uView*vec4(p,1.);
 if(clip.w<.2||abs(clip.x)>clip.w*1.01||abs(clip.y)>clip.w*1.01){hide();return;}
 vec2 d_=way(p,clip);bool far_=length(d_)>=${SHORT}*uPx;
#ifdef LINES
 if(!far_){hide();return;}
#else
 if(far_&&uTile<=${LINED}.){hide();return;}
#endif
 float rho=0.,mine=0.;for(int i=0;i<${TILES.length};i++){vec2 d=abs(q-uLev[i].xy)/uLev[i].z;float e=1.-s_(.72,.86,max(d.x,d.y));rho+=uRho[i]*e;if(i==uMine)mine=e;}
 float xi=aXi/uCount,cand=rho*clip.w*clip.w*clip.w/(uF*uF*uCam.y);if(xi*cand>.72*uDens*mine){hide();return;}
 vec3 v=p-uCam;float t=length(v);float l=clean(groundLight(p,spot(q),v/t,t));l*=mix(s_(.09,.24,l),1.,s_(.5,.9,uCam.y));float a=shown(l*mine,xi,cand);clip.z-=.0004*clip.w;still(clip,d_,a*ink(l),dotR(l),90.);}`, mesh = new RangePoints(g, dotMaterial(shared, own, code), GRID * GRID);
      let lines: RangePoints | undefined; if (tile <= LINED) { const t = twice(n), q = new T.BufferGeometry(); q.setAttribute('aUv', t.uv); q.setAttribute('aXi', t.xi); q.setDrawRange(0, n * 2); lines = new RangePoints(q, dotMaterial(shared, own, code, undefined, true), GRID * GRID).asLines(); this.group.add(lines); }
      this.levels.push({ mesh, lines, tile, count: n, own, first: k.first, size: k.size }); this.group.add(mesh);
    });
    const { N, STEP, LENGTH, MAST_GAP, PIT, LINE, POLE } = circuit;
    this.path = new T.DataTexture(circuit.pathTexture(), N, 3, T.RGBAFormat, T.FloatType); this.path.needsUpdate = true; this.world = this.survey(r);
    shared.tPath.value = this.path; shared.tWorld.value = this.world.texture; shared.uWin.value.set(-WORLD_SIZE / 2, -WORLD_SIZE / 2, 1 / WORLD_SIZE, WORLD_PX); shared.uLap.value.set(LENGTH, STEP, N); shared.uMast.value = MAST_GAP; shared.uPits.value.set(PIT.from, PIT.to, PIT.facade, PIT.first); shared.uLine.value = LINE; shared.uPole.value.set(POLE.off, POLE.front);
  }

  /** Draws, once, how far every place in the world is from the road and which road point is nearest. */
  private survey(r: T.WebGLRenderer) {
    const to = new T.WebGLRenderTarget(WORLD_PX, WORLD_PX, { type: T.HalfFloatType, format: T.RGFormat, magFilter: T.LinearFilter, minFilter: T.LinearFilter, generateMipmaps: false, depthBuffer: true });
    const HALF = 40, pos: number[] = [], dat: number[] = [], ix: number[] = [], { N, STEP } = circuit;
    for (let i = 0; i <= N; i++) { const c = circuit.centre(i * STEP), h = circuit.heading(i * STEP); for (let k = 0; k < 3; k++) { const e = (k - 1) * HALF; pos.push((c[0] - h[1] * e) / WORLD_SIZE * 2, (c[1] + h[0] * e) / WORLD_SIZE * 2, Math.abs(k - 1)); dat.push(e, i); } if (i < N) for (let k = 0; k < 2; k++) { const a = i * 3 + k; ix.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('d', new T.Float32BufferAttribute(dat, 2)); g.setIndex(ix);
    // nearest part of the road wins where the ribbon overlaps itself
    const m = new T.RawShaderMaterial({ glslVersion: T.GLSL3, side: T.DoubleSide, vertexShader: 'in vec3 position;in vec2 d;out vec2 v;void main(){v=d;gl_Position=vec4(position.xy,position.z*1.9-.95,1.);}', fragmentShader: 'precision highp float;in vec2 v;out vec4 o;void main(){o=vec4(v,0.,1.);}' });
    const s = new T.Scene(), mesh = new T.Mesh(g, m); mesh.frustumCulled = false; s.add(mesh); const back = new T.Color(); r.getClearColor(back);
    r.setRenderTarget(to); r.setClearColor(new T.Color(999, 0, 0), 1); r.clear(); r.render(s, new T.Camera()); r.setRenderTarget(null); r.setClearColor(back, 1); g.dispose(); m.dispose(); return to;
  }

  /** Moves the tiles under the camera and lists the cells worth drawing. */
  update(v: View, dots: number, moving = false) {
    const h = Math.hypot(v.look.x, v.look.z) || 1, lx = v.look.x / h, lz = v.look.z / h, ax = v.cam.x, az = v.cam.z, rx = -lz, rz = lx, B = v.bottom;
    this.levels.forEach((l, i) => { const far = Math.max(l.tile * .38, B * .9 + l.tile * .42); this.lev[i].set(ax + lx * far, az + lz * far, l.tile / 2); this.rho[i] = l.tile > Math.min(B * .55, B * 1.7 * v.asp / v.f) ? l.count * dots / (l.tile * l.tile) : 0; });
    const tan = (v.asp + Math.abs(v.sx)) / v.f * 1.12, slope = Math.hypot(1, tan);
    this.levels.forEach((l, i) => {
      const m = l.mesh, w = l.lines; m.none(); w?.none(); m.visible = this.rho[i] > 0; if (w) w.visible = m.visible && moving; if (!m.visible) return; l.own.uCount.value = dots;
      const c = l.tile / GRID, r = c * .72, sx = Math.round(this.lev[i].x / c) * c, sz = Math.round(this.lev[i].y / c) * c; l.own.uSnap.value.set(sx, sz);
      for (let a = 0; a < GRID; a++) for (let b = 0; b < GRID; b++) {
        let X = (b + .5) * c, Z = (a + .5) * c; X += l.tile * Math.floor((sx - X) / l.tile + .5); Z += l.tile * Math.floor((sz - Z) / l.tile + .5);
        const qx = X - ax, qz = Z - az, z = qx * lx + qz * lz, x = qx * rx + qz * rz, d = Math.hypot(qx, qz); if (z < -r || Math.abs(x) - r * slope > tan * Math.max(0, z) + .5 || d + r < B * .8) continue;
        let rho = 0; for (let j = 0; j < this.lev.length; j++) if (this.rho[j] && Math.max(Math.abs(X - this.lev[j].x), Math.abs(Z - this.lev[j].y)) + c * .5 < this.lev[j].z * .72) rho += this.rho[j]; rho = Math.max(rho, this.rho[i]);
        // how much of this cell could ever be shown from here: the rest is not even sent
        const zn = Math.max(.6, (z - r) * .96), most = Math.min(1, .72 * v.dens * v.F * v.F * v.cam.y / (rho * zn * zn * zn * .72)) * dots, o = a * GRID + b, n = Math.ceil(l.size[o] * most); if (n < 1) continue; m.range(l.first[o], n); if (w?.visible) w.range(l.first[o] * 2, n * 2);
      }
    });
  }
  dispose() { this.world.dispose(); this.path.dispose(); this.group.traverse(o => { const m = o as T.Mesh; m.geometry?.dispose(); (m.material as T.Material)?.dispose?.(); }); }
}
