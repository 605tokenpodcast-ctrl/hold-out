/**
 * The air over a fire (#318): it rises hot and bends the light that comes through it, so what's behind wavers, in a narrow column a metre or so over the flames; low and
 * weak over green wood, thin over coals, and not at all over a cold hearth. It's laid over the finished picture from a copy of the screen (glow.ts has the one copy, for this
 * and for the halo), as one card for each of the two nearest fires, standing in the fire's own place, so that a trunk, a wall or you hide it as they hide the fire. Only a few
 * pixels: more would look like water. Looks only.
 */
import * as THREE from 'three';
import type { Structure } from '../../src/sim/state';
import { FIRE_SIZE, coalStep, fireTier } from '../../src/game/fire-look';
import { burnOf } from './burning';
import { U, clamp, ease } from './kit';

/** The hot air over a fire that shows: from how high over the ground to how high, how wide to each side (metres), and how strongly it bends what's behind it, 0..1. */
export interface Heat { from: number; top: number; wide: number; k: number }
export function heatOf(f: Structure): Heat | null {
  if (f.fuel > 0) {
    const s = FIRE_SIZE[fireTier(f.fuel)], B = burnOf(f), flames = 0.84 * s * B.tall; // (as high as they mostly reach)
    return { from: 0.55 * flames, top: flames + (0.35 + 0.55 * s) * (1 - 0.55 * B.dull), wide: 0.2 + 0.14 * s, k: Math.min(1, (0.4 + 0.48 * s) * B.bright * (1 - 0.3 * B.dull)) };
  }
  const c = coalStep(f.coals) / 4; return c ? { from: 0.08, top: 0.35 + 0.45 * c, wide: 0.2, k: 0.12 + 0.25 * c } : null;
}

/** A fire, and where it is (metres). `size`: beside a camp fire's. `flue`: it burns under a chimney, which takes nearly all of the heat away: a little shows at the hearth's mouth. */
export interface Hot { st: Structure; at: THREE.Vector3; size?: number; flue?: boolean }
/** `wind`: how hard the air blows on them, and `blow` which way that goes, over x and z (west, out of doors). `hidden`: whether something as big as a cabin stands between the eye and a place. `you`: where your feet are, if you're in the picture. */
export interface About { wind: number; blow?: THREE.Vector2; hidden?: (p: THREE.Vector3) => boolean; you?: THREE.Vector3 | null }

/** How many have it, how far off it's lost to sight (from, to: metres), how far it moves things (metres, there in the fire), and the most it may, and the least height that's worth it, as shares of the screen's height. */
const MOST = 2, FAR = [9, 16] as const, PUSH = 0.016, LIMIT = 0.006, LEAST = 0.03;
const WEST = new THREE.Vector2(-1, 0);
/** Its card is bent by the wind in so many places. */
const ROWS = 6;

export class Shimmer {
  readonly scene = new THREE.Scene();
  readonly air: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[];
  /** The part of the screen it stands on (from the left and the bottom, wide, high: whole pixels), or null: nothing to draw, and nothing to copy. */
  box: THREE.Vector4 | null = null;
  private was = new WeakMap<Structure, Heat>(); private seen = new THREE.Vector4();
  private v = new THREE.Vector3(); private a = new THREE.Vector2(); private b = new THREE.Vector2();
  private shared = { uTime: U.time, seen: { value: null as THREE.Texture | null }, corner: { value: new THREE.Vector2() }, dots: { value: new THREE.Vector2(1, 1) }, part: { value: new THREE.Vector2(1, 1) } };

  constructor() {
    const g = new THREE.PlaneGeometry(2, 1, 1, ROWS).translate(0, 0.5, 0);
    this.air = Array.from({ length: MOST }, () => {
      const m = new THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>(g, new THREE.ShaderMaterial({
        depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.NoBlending,
        uniforms: { ...this.shared, at: { value: new THREE.Vector3() }, heat: { value: new THREE.Vector3() }, lean: { value: new THREE.Vector2() }, push: { value: 0 }, seed: { value: 0 }, you: { value: new THREE.Vector4() }, wide: { value: 0 } },
        vertexShader: `uniform vec3 at, heat; uniform vec2 lean; varying vec2 q, m;
          void main() { // heat: from how high to how high, and how wide
            q = position.xy; vec2 to = normalize(cameraPosition.xz - at.xz); float high = mix(heat.x, heat.y, q.y), wide = heat.z * (0.85 + 0.4 * q.y); m = vec2(q.x * wide, high);
            vec3 p = at + vec3(to.y, 0.0, -to.x) * m.x + vec3(0.0, high, 0.0); p.xz += lean * high * high / (heat.y * heat.y); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
          }`,
        fragmentShader: `uniform sampler2D seen; uniform vec2 corner, dots, part; uniform vec4 you; uniform float uTime, push, seed, wide; varying vec2 q, m;
          float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
          float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
          void main() {
            // Swirls as wide as a hand that climb with the air, and quicker small ones among them.
            float t = mod(uTime, 400.0), edge = 1.0 - q.x * q.x; vec2 a = vec2(m.x * 11.0 + seed, m.y * 6.0 - t * 8.5), b = vec2(m.x * 23.0 - seed, m.y * 13.0 - t * 24.0);
            vec2 d = vec2(vnoise(a) + 0.5 * vnoise(b), 0.7 * vnoise(a + 31.7) + 0.35 * vnoise(b + 17.3)) * 1.7 - vec2(1.275, 0.893);
            d *= push * edge * edge * smoothstep(0.0, 0.2, q.y) * smoothstep(1.0, 0.3, q.y);
            // You, standing before it, are in the copy too: it dies away beside you, or your outline would come off onto what's behind.
            if (wide > 0.0) { vec2 w = gl_FragCoord.xy - you.xy, l = you.zw - you.xy; d *= smoothstep(wide, wide + 4.0 * push + 4.0, length(w - l * clamp(dot(w, l) / max(dot(l, l), 1.0), 0.0, 1.0))); }
            if (dot(d, d) < 0.004) discard; // where nothing moves the picture is left as it was drawn, with its smooth edges
            gl_FragColor = vec4(texture2D(seen, clamp(gl_FragCoord.xy - corner + d, vec2(0.5), part - 0.5) / dots).rgb, 1.0);
          }`,
      }));
      m.frustumCulled = false; m.visible = false; this.scene.add(m); return m;
    });
  }

  /** Which fires have it in this picture: `cam` drew it, `size` is how big it is in pixels. Nothing in `fires` puts it out. */
  look(dt: number, fires: Iterable<Hot>, cam: THREE.PerspectiveCamera, size: THREE.Vector2, o: About) {
    const near: { f: Hot; h: Heat; far: number; px: number }[] = [], tall = cam.projectionMatrix.elements[5] * size.y / 2; this.box = null; for (const m of this.air) m.visible = false;
    for (const f of fires) {
      const far = f.at.distanceTo(cam.position), h = far < FAR[1] + 4 ? this.settle(dt, f.st) : null; if (!h) continue;
      const z = -this.v.copy(f.at).applyMatrix4(cam.matrixWorldInverse).z; if (z < 0.4 || far > FAR[1] || (h.top - h.from) * tall / z < size.y * LEAST) continue;
      near.push({ f, h, far, px: tall / z });
    }
    near.sort((a, b) => a.far - b.far); let n = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const { f, h, far, px } of near) {
      if (n === MOST) break;
      const s = f.size ?? 1, u = this.air[n].material.uniforms, top = (f.flue ? h.from + (h.top - h.from) * 0.5 : h.top) * s, from = h.from * s, k = h.k * (f.flue ? 0.45 : 1) * (1 - ease(FAR[0], FAR[1], far)); if (k < 0.02) continue;
      // It leans as the flames do, and is torn thinner the harder it blows.
      (u.lean.value as THREE.Vector2).copy(o.blow ?? WEST).multiplyScalar(0.42 * clamp(o.wind, 0, 1.2) * top * Math.min(top, 1.6)); const lean = u.lean.value as THREE.Vector2;
      const limit = LIMIT * size.y, push = limit * (1 - Math.exp(-PUSH * px * k * (1 - 0.35 * clamp(o.wind)) / limit)), wide = h.wide * s;
      // The part of the screen it's on, by where its corners come (as its shader puts them), with room for what it fetches from beside it.
      let l = Infinity, d = Infinity, r = -Infinity, t = -Infinity; const ex = cam.position.x - f.at.x, ez = cam.position.z - f.at.z, e = Math.hypot(ex, ez) || 1;
      for (let i = 0; i <= ROWS; i++) for (const side of [-1, 1]) { const y = i / ROWS, high = from + (top - from) * y, x = side * wide * (0.85 + 0.4 * y), by = (high / top) ** 2, p = this.dot(this.v.set(f.at.x + ez / e * x + lean.x * by, f.at.y + high, f.at.z - ex / e * x + lean.y * by), cam, size, this.a); l = Math.min(l, p.x); r = Math.max(r, p.x); d = Math.min(d, p.y); t = Math.max(t, p.y); }
      const more = push * 1.5 + 2; l = Math.max(0, Math.floor(l - more)); d = Math.max(0, Math.floor(d - more)); r = Math.min(size.x, Math.ceil(r + more)); t = Math.min(size.y, Math.ceil(t + more)); if (r - l < 4 || t - d < 4) continue;
      if (o.hidden?.(this.v.set(f.at.x, f.at.y + (from + top) / 2, f.at.z))) continue;
      u.at.value.copy(f.at); u.heat.value.set(from, top, wide); u.push.value = push; u.seed.value = f.st.id * 7.3 % 50; u.wide.value = 0;
      const Y = o.you; if (Y && Y.distanceTo(cam.position) < far + 0.2) { this.dot(this.v.copy(Y).setY(Y.y + 0.1), cam, size, this.a); this.dot(this.v.copy(Y).setY(Y.y + 1.65), cam, size, this.b); u.you.value.set(this.a.x, this.a.y, this.b.x, this.b.y); u.wide.value = 0.36 * tall / Math.max(0.5, -this.v.copy(Y).applyMatrix4(cam.matrixWorldInverse).z); }
      this.air[n++].visible = true; x0 = Math.min(x0, l); y0 = Math.min(y0, d); x1 = Math.max(x1, r); y1 = Math.max(y1, t);
    }
    if (n) this.box = this.seen.set(x0, y0, x1 - x0, y1 - y0);
  }
  /** Where on the screen a place is, in pixels from the left and the bottom. */
  private dot(p: THREE.Vector3, cam: THREE.Camera, size: THREE.Vector2, out: THREE.Vector2) { p.project(cam); return out.set((p.x * 0.5 + 0.5) * size.x, (p.y * 0.5 + 0.5) * size.y); }
  /** What's over a fire as it's shown: it comes and goes over a second or so, for the fire changes all at once by the rules. */
  private settle(dt: number, st: Structure): Heat | null {
    const to = heatOf(st), w = this.was.get(st); if (!w) { if (to) this.was.set(st, to); return to; }
    if (!to && w.k < 0.03) { this.was.delete(st); return null; }
    const e = Math.min(1, dt * 1.8); w.k += ((to?.k ?? 0) - w.k) * e; if (to) { w.from += (to.from - w.from) * e; w.top += (to.top - w.top) * e; w.wide += (to.wide - w.wide) * e; } return w;
  }

  /** Over the picture just drawn. `seen`: a copy of the screen, or of the part of it whose lower left corner is `x`, `y` and that's `w` by `h`; in a picture of `W` by `H`. */
  draw(r: THREE.WebGLRenderer, cam: THREE.Camera, seen: THREE.Texture | null, x = 0, y = 0, w = 1, h = 1, W = 1, H = 1) {
    const s = this.shared; s.seen.value = seen; s.corner.value.set(x, y); s.part.value.set(w, h); s.dots.value.set(W, H);
    const clear = r.autoClear; r.autoClear = false; r.setRenderTarget(null); r.render(this.scene, cam); r.autoClear = clear; s.seen.value = null;
  }
  /** Has its shader made, at the start of a run (World3D.makeShaders), by drawing it no size at all. */
  ready(r: THREE.WebGLRenderer, cam: THREE.Camera) { for (const m of this.air) { m.material.uniforms.heat.value.set(1, 1, 0); m.visible = true; } this.ask(r, cam); this.draw(r, cam, null); for (const m of this.air) m.visible = false; }
  ask(r: THREE.WebGLRenderer, cam: THREE.Camera) { r.compile(this.scene, cam); }
  dispose() { this.air[0].geometry.dispose(); for (const m of this.air) m.material.dispose(); }
}
