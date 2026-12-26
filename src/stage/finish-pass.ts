// Draws the dots into a picture, adds a soft glow at a quarter of the size, and puts the result on screen.
import * as T from 'three';
const VERT = 'in vec3 position;out vec2 v;void main(){v=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
/** Until the next picture has been drawn, or a moment longer when the page is out of sight and draws none. */
export const breath = () => new Promise<void>(ok => { const late = setTimeout(ok, 60); requestAnimationFrame(() => { clearTimeout(late); setTimeout(ok); }); });
/** Bytes of dots that are worth a picture of their own. */
const LARGE = 4e5;
export class Finish {
  private full = new T.WebGLRenderTarget(1, 1, { depthBuffer: true, generateMipmaps: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter }); private a = new T.WebGLRenderTarget(1, 1, { depthBuffer: false }); private b = new T.WebGLRenderTarget(1, 1, { depthBuffer: false });
  private tri = new T.Mesh(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))); private s = new T.Scene(); private cam = new T.Camera();
  private mat(frag: string, u: Record<string, { value: any }>) { return new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: 'precision highp float;' + VERT, fragmentShader: 'precision highp float;in vec2 v;out vec4 o;' + frag, uniforms: u, depthTest: false, depthWrite: false }); }
  private down = this.mat('uniform sampler2D t;uniform vec2 d;void main(){o=.25*(texture(t,v+d)+texture(t,v-d)+texture(t,v+vec2(d.x,-d.y))+texture(t,v+vec2(-d.x,d.y)));}', { t: { value: this.full.texture }, d: { value: new T.Vector2() } });
  private blur = this.mat('uniform sampler2D t;uniform vec2 d;void main(){o=texture(t,v)*.1964;o+=(texture(t,v+d*1.4118)+texture(t,v-d*1.4118))*.2969;o+=(texture(t,v+d*3.2941)+texture(t,v-d*3.2941))*.0945;o+=(texture(t,v+d*5.1765)+texture(t,v-d*5.1765))*.0104;}', { t: { value: null }, d: { value: new T.Vector2() } });
  private out = this.mat('uniform sampler2D t,g;uniform float k,f;void main(){vec3 c=texture(t,v).rgb+texture(g,v).rgb*k;o=vec4(c*f,1.);}', { t: { value: this.full.texture }, g: { value: this.a.texture }, k: { value: .55 }, f: { value: 1 } });
  private q = { w: 1, h: 1 };
  constructor() { this.tri.frustumCulled = false; this.s.add(this.tri); }
  resize(w: number, h: number) { this.full.setSize(w, h); this.q = { w: Math.max(1, w >> 2), h: Math.max(1, h >> 2) }; this.a.setSize(this.q.w, this.q.h); this.b.setSize(this.q.w, this.q.h); this.down.uniforms.d.value.set(1 / w, 1 / h); }
  private pass(r: T.WebGLRenderer, m: T.Material, to: T.WebGLRenderTarget | null) { this.tri.material = m; r.setRenderTarget(to); r.render(this.s, this.cam); }
  render(r: T.WebGLRenderer, scene: T.Scene, cam: T.Camera, glow: boolean, fade: number) {
    r.setRenderTarget(this.full); r.clear(); r.render(scene, cam);
    if (glow) { const px = this.q.h * 10 / 900 / 2.1; this.pass(r, this.down, this.a); for (const k of [1, 1.6]) { this.blur.uniforms.t.value = this.a.texture; this.blur.uniforms.d.value.set(px * k * .5 / this.q.w, 0); this.pass(r, this.blur, this.b); this.blur.uniforms.t.value = this.b.texture; this.blur.uniforms.d.value.set(0, px * k * .5 / this.q.h); this.pass(r, this.blur, this.a); } }
    this.out.uniforms.k.value = glow ? .55 : 0; this.out.uniforms.f.value = fade; this.pass(r, this.out, null);
  }
  /** Lets the graphics chip prepare what it needs for a scene, one program at a time and a picture between them, so what is on screen meanwhile keeps moving. */
  async prepare(r: T.WebGLRenderer, scene: T.Scene, cam: T.Camera, gone: () => boolean) {
    const one = new Map<T.Material, T.Object3D>(); scene.traverse(o => { const m = (o as T.Mesh).material as T.Material | undefined; if (m && !one.has(m)) one.set(m, o); });
    for (const o of one.values()) { if (gone()) return; r.setRenderTarget(this.full); const done = r.compileAsync(o, cam, scene); r.setRenderTarget(null); await done; await breath(); }
  }
  /** Draws the large things once, unseen and one at a time. The first drawing is when their dots go to the chip, and all at once that would hold the picture up for half a second. */
  async warm(r: T.WebGLRenderer, scene: T.Scene, cam: T.Camera, gone: () => boolean, cost: (draw: () => void) => number) {
    const all: T.Mesh[] = []; scene.traverse(o => { if ((o as T.Mesh).material) all.push(o as T.Mesh); }); const size = (o: T.Mesh) => Object.values(o.geometry.attributes).reduce((n, a) => n + ((a as T.BufferAttribute).array?.byteLength ?? LARGE), 0);
    for (const o of all.filter(o => size(o) >= LARGE)) {
      if (gone()) return; const above: T.Object3D[] = []; for (let q = o.parent; q; q = q.parent) above.push(q); const was = [...all, ...above].map(q => [q, q.visible] as const); for (const [q] of was) q.visible = q === o || above.includes(q);
      cost(() => { r.setRenderTarget(this.full); r.render(scene, cam); r.setRenderTarget(null); }); for (const [q, v] of was) q.visible = v; await breath();
    }
  }
  dispose() { this.full.dispose(); this.a.dispose(); this.b.dispose(); this.tri.geometry.dispose(); [this.down, this.blur, this.out].forEach(m => m.dispose()); }
}
