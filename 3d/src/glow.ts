/**
 * The soft halo round a fire, embers, the northern lights and a low sun (#174). It takes the finished picture, keeps what's
 * brightest at a quarter of the size, spreads it and lays it back on top. Looks only, and never a sign of how you're doing (#84).
 * Not worth a look by day, so it costs nothing then; nor on a device that's already short of time (pace.ts).
 * The one copy of the screen is here, for the halo and for the air that wavers over a fire (shimmer.ts), which goes under it.
 */
import * as THREE from 'three';
import { clamp, ease, mix } from './kit';
import type { Shimmer } from './shimmer';

/** How strong the halo is (0: not drawn) and how bright a thing must be to have one, by how dark it is out and how low and warm the sun is, both 0..1. */
export function haloFor(dark: number, warm: number): { k: number; from: number } {
  const k = Math.max(ease(0.12, 0.6, dark), ease(0.25, 0.9, warm) * 0.55);
  return { k: k < 0.03 ? 0 : k * 0.85, from: mix(0.8, 0.62, ease(0.2, 0.8, dark)) };
}

const FLAT = 'varying vec2 at; void main() { at = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const pass = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string, more: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: FLAT, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...more });

/** For so many pictures the copy of the screen is kept with nobody wanting it. */
const KEPT = 600;

export class Glow {
  private seen: THREE.FramebufferTexture | null = null; private idle = 0; private from = new THREE.Vector2();
  private small = [0, 1, 2, 3].map(() => { const t = new THREE.WebGLRenderTarget(8, 8, { depthBuffer: false }); t.texture.generateMipmaps = false; return t; });
  private scene = new THREE.Scene(); private cam = new THREE.Camera(); private size = new THREE.Vector2();
  private tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)));
  private pick = pass({ from: { value: null }, px: { value: new THREE.Vector2() }, least: { value: 0.6 } }, `varying vec2 at; uniform sampler2D from; uniform vec2 px; uniform float least;
    // Flames, embers, the low sun and the lights in the sky have a colour of their own; snow and ground lit up beside them are pale, and get none.
    // The halo's a deeper colour than its source, or it would only whiten what it falls on.
    // Each of four spots is weighed down by its own brightness, so one glint can't flash.
    vec4 one(vec2 o) { vec3 c = texture2D(from, at + o * px).rgb; float l = max(c.r, max(c.g, c.b)), hue = 1.0 - min(c.r, min(c.g, c.b)) / max(l, 0.01); return vec4(c * c / max(l, 0.01) * smoothstep(least, least + 0.3, l) * smoothstep(0.3, 0.62, hue), 1.0) / (1.0 + l); }
    void main() { vec4 s = one(vec2(-1.0, -1.0)) + one(vec2(1.0, -1.0)) + one(vec2(-1.0, 1.0)) + one(vec2(1.0, 1.0)); gl_FragColor = vec4(s.rgb * 0.45, 1.0); }`);
  private blur = pass({ from: { value: null }, px: { value: new THREE.Vector2() } }, `varying vec2 at; uniform sampler2D from; uniform vec2 px;
    void main() { vec3 c = texture2D(from, at).rgb * 0.227; c += (texture2D(from, at + px * 1.385).rgb + texture2D(from, at - px * 1.385).rgb) * 0.316; c += (texture2D(from, at + px * 3.231).rgb + texture2D(from, at - px * 3.231).rgb) * 0.0703; gl_FragColor = vec4(c, 1.0); }`);
  private lay = pass({ near: { value: null }, far: { value: null }, k: { value: 0 } }, `varying vec2 at; uniform sampler2D near, far; uniform float k;
    void main() { vec3 c = texture2D(near, at).rgb * 0.4 + texture2D(far, at).rgb * 0.75; float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5; gl_FragColor = vec4(max(c * k + n / 255.0, 0.0), 1.0); }`,
  // Laid on as light is: what's bright already hardly changes, so nothing washes out.
  { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneMinusDstColorFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });

  constructor() { this.tri.frustumCulled = false; this.scene.add(this.tri); }

  /** Has its shaders made ahead: made with the first halo, at nightfall, all three had to be waited for at once. */
  ask(r: THREE.WebGLRenderer) { const was = r.getRenderTarget(); for (const m of [this.pick, this.blur, this.lay]) { this.tri.material = m; r.setRenderTarget(m === this.lay ? null : this.small[0]); r.compile(this.scene, this.cam); } r.setRenderTarget(was); }
  /** Over the picture just drawn to the screen. `air`: what wavers over the fires in it, and the camera that drew it. */
  draw(r: THREE.WebGLRenderer, dark: number, warm: number, air?: { it: Shimmer; cam: THREE.Camera }) {
    const { k, from } = haloFor(clamp(dark), clamp(warm)), box = air?.it.box;
    if (!k && !box) { if (this.seen && ++this.idle > KEPT) this.again(); return; }
    this.idle = 0; r.getDrawingBufferSize(this.size);
    const w = this.size.x, h = this.size.y, S = this.small;
    if (!this.seen || this.seen.image.width !== w || this.seen.image.height !== h) {
      this.seen?.dispose(); this.seen = new THREE.FramebufferTexture(w, h); this.seen.format = THREE.RGBFormat; this.seen.internalFormat = 'RGB8'; this.seen.minFilter = this.seen.magFilter = THREE.LinearFilter;
      S.forEach((t, i) => t.setSize(Math.max(2, Math.round(w / (i < 2 ? 4 : 16))), Math.max(2, Math.round(h / (i < 2 ? 4 : 16))))); r.initTexture(this.seen);
    }
    if (k) r.copyFramebufferToTexture(this.seen);
    else { // only as much as wavers: three.js copies as many pixels as it's told the picture has
      const im = this.seen.image; im.width = box!.z; im.height = box!.w; r.copyFramebufferToTexture(this.seen, this.from.set(box!.x, box!.y)); im.width = w; im.height = h;
    }
    // The halo is worked out from the still picture, so it's what it was; and it's laid on last.
    if (box) { if (k) air!.it.draw(r, air!.cam, this.seen, 0, 0, w, h, w, h); else air!.it.draw(r, air!.cam, this.seen, box.x, box.y, box.z, box.w, w, h); }
    if (!k) return;
    this.pick.uniforms.least.value = from;
    this.run(r, this.pick, this.seen, 1 / w, 1 / h, S[0]);
    this.spread(r, S[0].texture, S[1], S[0]); this.spread(r, S[0].texture, S[3], S[2]); this.spread(r, S[2].texture, S[3], S[2]);
    const u = this.lay.uniforms; u.near.value = S[0].texture; u.far.value = S[2].texture; u.k.value = k;
    this.tri.material = this.lay;
    const clear = r.autoClear; r.autoClear = false; r.setRenderTarget(null); r.render(this.scene, this.cam); r.autoClear = clear;
  }
  /** Sideways into `mid`, then up and down into `to`. */
  private spread(r: THREE.WebGLRenderer, from: THREE.Texture, mid: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget) {
    this.run(r, this.blur, from, 1 / mid.width, 0, mid); this.run(r, this.blur, mid.texture, 0, 1 / to.height, to);
  }
  private run(r: THREE.WebGLRenderer, m: THREE.ShaderMaterial, from: THREE.Texture, x: number, y: number, to: THREE.WebGLRenderTarget) {
    m.uniforms.from.value = from; m.uniforms.px.value.set(x, y); this.tri.material = m;
    r.setRenderTarget(to); r.render(this.scene, this.cam);
  }
  /** Lets go of the copy: the graphics were lost and are back, or it isn't wanted. */
  again() { this.seen?.dispose(); this.seen = null; this.idle = 0; }
  dispose() { this.seen?.dispose(); for (const t of this.small) t.dispose(); for (const m of [this.pick, this.blur, this.lay]) m.dispose(); this.tri.geometry.dispose(); }
}
