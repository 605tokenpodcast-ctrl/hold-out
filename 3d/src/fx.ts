/** Things made of air and light: flames, smoke, sparks, breath and spray, and the prints left in the snow. */
import * as THREE from 'three';
import { S, U } from './kit';
import type { Textures } from './paint';

/** What a puff looks like: a plain soft dot, thin wisps (steam, breath), or a billow of smoke. The cells of `puff` in paint.ts. */
export const PUFF = { soft: 0, wisp: 1, smoke: 2 } as const;

/** A pool of puffs that curl and come apart, or (with no picture) of glowing embers, moved here and drawn as one set of points. */
export class Puffs {
  readonly points: THREE.Points;
  private p: Float32Array; private v: Float32Array; private life: Float32Array; private look: Float32Array;
  private pos: THREE.BufferAttribute; private data: THREE.BufferAttribute; private col: THREE.BufferAttribute; private vel: THREE.BufferAttribute | null = null;
  private next = 0;
  private live = 0;
  private t = 0;
  readonly px = { value: 900 };

  constructor(private n: number, tex: THREE.Texture | null, fog: { near: number; far: number; color: THREE.Color }) {
    this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 4); this.life = new Float32Array(n * 2); this.look = new Float32Array(n * 3);
    const g = new THREE.BufferGeometry();
    // data: size, strength, turn, and which cell of the picture plus how far through its life (0..1) it is.
    this.pos = new THREE.BufferAttribute(this.p, 3); this.data = new THREE.BufferAttribute(new Float32Array(n * 4), 4); this.col = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    g.setAttribute('position', this.pos); g.setAttribute('data', this.data); g.setAttribute('tint', this.col);
    if (!tex) { this.vel = new THREE.BufferAttribute(new Float32Array(n * 3), 3); this.vel.setUsage(THREE.DynamicDrawUsage); g.setAttribute('vel', this.vel); }
    for (const a of [this.pos, this.data, this.col]) a.setUsage(THREE.DynamicDrawUsage);
    this.fogU = { fogC: { value: new THREE.Color() }, fogR: { value: new THREE.Vector2() } };
    this.fogOf = () => { this.fogU.fogC.value.copy(fog.color).convertLinearToSRGB(); this.fogU.fogR.value.set(fog.near, fog.far); };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, ...(tex ? {} : GLOWING),
      uniforms: { map: { value: tex }, px: this.px, ...this.fogU },
      vertexShader: tex
        ? `attribute vec4 data; attribute vec3 tint; varying vec3 c; varying float a, z, age; varying vec2 cell; varying mat2 turn; uniform float px;
          void main() {
            vec4 v = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * v; z = -v.z; gl_PointSize = min(data.x * px / max(z, 0.2), 512.0);
            a = data.y * smoothstep(0.25, 1.1, z); c = tint; age = fract(data.w); float k = floor(data.w); cell = vec2(mod(k, 2.0), 1.0 - floor(k / 2.0)) * 0.5; turn = mat2(cos(data.z), -sin(data.z), sin(data.z), cos(data.z));
          }`
        // An ember is drawn out along the way it's going, as the eye sees it.
        : `attribute vec4 data; attribute vec3 tint, vel; varying vec3 c; varying float a; varying vec2 way; uniform float px;
          void main() {
            vec4 v = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = clamp(data.x * 2.4 * px / max(-v.z, 0.2), data.y > 0.0 ? 2.5 : 0.0, 96.0);
            vec2 d = (viewMatrix * vec4(vel, 0.0)).xy + v.xy / max(-v.z, 0.2) * (viewMatrix * vec4(vel, 0.0)).z; way = d / max(length(d), 0.001);
            float age = fract(data.w); a = data.y * smoothstep(0.25, 1.1, -v.z); c = tint * mix(vec3(1.25, 1.35, 1.5), vec3(0.85, 0.35, 0.1), smoothstep(0.0, 0.8, age));
          }`,
      fragmentShader: tex
        // A puff doesn't just fade: its thin places open first, till only shreds are left.
        ? `uniform sampler2D map; uniform vec3 fogC; uniform vec2 fogR; varying vec3 c; varying float a, z, age; varying vec2 cell; varying mat2 turn;
          void main() {
            vec2 p = turn * (gl_PointCoord - 0.5); if (a <= 0.0 || dot(p, p) > 0.245) discard;
            vec4 t = texture2D(map, cell + (vec2(p.x, -p.y) + 0.5) * 0.5); float soft = step(cell.x + 1.0 - cell.y, 0.6), k = mix(smoothstep(age * 0.45 - 0.1, age * 0.45 + 0.6, t.a), t.a, soft);
            gl_FragColor = vec4(mix(c * mix(0.8 + 0.3 * t.r, 1.0, soft), fogC, smoothstep(fogR.x, fogR.y, z)), a * k);
          }`
        : `varying vec3 c; varying float a; varying vec2 way;
          void main() { vec2 q = (gl_PointCoord - 0.5) * vec2(1.0, -1.0); float d = length(vec2(dot(q, way), dot(q, vec2(-way.y, way.x)) * 2.6)), k = a * smoothstep(0.5, 0.06, d); gl_FragColor = vec4(c * k, k * 0.8); }`,
    }));
    this.points.frustumCulled = false; this.points.renderOrder = 12;
  }
  private fogU: { fogC: { value: THREE.Color }; fogR: { value: THREE.Vector2 } };
  private fogOf: () => void;

  /** A puff from (x, y, z) moving at (vx, vy, vz) m/s, growing from size a to b over its life, at a peak opacity. `fall`: m/s² down. `kind`: see PUFF. */
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, secs: number, a: number, b: number, alpha: number, color: [number, number, number], fall = 0, kind: number = PUFF.soft) {
    const i = this.next; this.next = (i + 1) % this.n;
    this.p.set([x, y, z], i * 3); this.v.set([vx, vy, vz, fall], i * 4); this.life.set([0, secs], i * 2); this.look.set([a, b, alpha], i * 3);
    (this.col.array as Float32Array).set(color, i * 3);
    (this.data.array as Float32Array).set([a, 0, Math.random() * 6, kind === PUFF.smoke && i % 2 ? 3 : kind], i * 4); // two shapes of billow
    this.live = Math.max(this.live, secs);
    this.col.needsUpdate = true;
  }
  update(dt: number, windX: number) {
    this.points.visible = this.live > 0;
    if (this.live <= 0) return;
    this.live -= dt; this.t += dt; this.fogOf();
    const d = this.data.array as Float32Array, T = this.t, e = this.vel?.array as Float32Array | undefined;
    for (let i = 0; i < this.n; i++) {
      const end = this.life[i * 2 + 1];
      if (!end) continue;
      const t = (this.life[i * 2] += dt) / end, kind = Math.floor(d[i * 4 + 3]);
      if (t >= 1) { this.life[i * 2 + 1] = 0; d[i * 4 + 1] = 0; continue; }
      this.v[i * 4 + 1] -= this.v[i * 4 + 3] * dt;
      let vx = this.v[i * 4] - windX * Math.min(1, t * 1.6), vz = this.v[i * 4 + 2];
      const vy = this.v[i * 4 + 1], y = this.p[i * 3 + 1];
      // Rising air winds from side to side: puffs at one height go the same way, so a column curls as a whole. Embers dart.
      if (e) { vx += 0.55 * Math.sin(T * 5.1 + i * 2.4) + 0.3 * Math.sin(y * 4 - T * 3); vz += 0.55 * Math.sin(T * 4.3 + i * 1.7); e[i * 3] = vx; e[i * 3 + 1] = vy; e[i * 3 + 2] = vz; }
      else if (kind) { const k = Math.min(1, t * 5) * (kind === PUFF.wisp ? 0.16 : 0.42); vx += k * (Math.sin(y * 1.5 - T * 1.5) + 0.5 * Math.sin(y * 3.4 - T * 2.6)); vz += k * Math.cos(y * 1.3 - T * 1.2 + 1); d[i * 4 + 2] += (i % 5 - 2) * 0.16 * dt; }
      this.p[i * 3] += vx * dt; this.p[i * 3 + 1] += vy * dt; this.p[i * 3 + 2] += vz * dt;
      d[i * 4] = this.look[i * 3] + (this.look[i * 3 + 1] - this.look[i * 3]) * Math.sqrt(t);
      d[i * 4 + 1] = this.look[i * 3 + 2] * Math.min(1, t * 9) * (e ? 1 - t * t : 1 - t); d[i * 4 + 3] = kind + Math.min(0.999, t);
    }
    this.pos.needsUpdate = this.data.needsUpdate = true; if (this.vel) this.vel.needsUpdate = true;
  }
  dispose() { this.points.geometry.dispose(); (this.points.material as THREE.Material).dispose(); }
}

/** Light that also covers some of what's behind it. Only adding its light turns a flame to plain white in front of snow or a bright sky. */
const GLOWING = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
const flameGeo = new THREE.PlaneGeometry(1, 1, 1, 6).translate(0, 0.5, 0);
/** How `flame` is laid out (../art/fire/film.py): cells across and down, and frames a second. */
const FILM = { across: 8, down: 6, rate: 24 } as const;
/**
 * A fire's flames: a film of burning gas worked out from the air's own motion (../art/fire/), on cards that turn to face you. Each card
 * starts at its own place in the film, some the other way round. The picture holds how much light comes off, and a thin flame is
 * orange and a deep one yellow, as soot glows. Without the picture: tongues torn by noise that climbs faster than it changes.
 */
export class Flame {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  constructor(seed: number, private film: THREE.Texture | null = null) {
    this.mesh = new THREE.Mesh(flameGeo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, ...GLOWING,
      uniforms: { uTime: U.time, uWind: U.wind, size: { value: new THREE.Vector2(1, 1) }, seed: { value: seed % 97 }, k: { value: 1 }, film: { value: film } },
      vertexShader: `uniform vec2 size; uniform float uWind, uTime, seed; varying vec2 q;
        void main() {
          q = vec2(uv.x * 2.0 - 1.0, uv.y);
          vec4 o = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0); vec3 f = cameraPosition - o.xyz; f.y = 0.0; f = normalize(f); vec3 r = vec3(f.z, 0.0, -f.x);
          vec3 p = o.xyz + r * position.x * size.x + vec3(0.0, position.y * size.y, 0.0) + f * 0.12;
          p.x -= position.y * position.y * size.y * uWind * (0.5 + 0.2 * sin(uTime * 6.0 + seed));
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: film ? `varying vec2 q; uniform sampler2D film; uniform float uTime, seed, k;
        const vec2 N = vec2(${FILM.across}.0, ${FILM.down}.0);
        float cell(float n) { vec2 c = vec2(mod(n, N.x), N.y - 1.0 - floor(n / N.x)); return texture2D(film, (c + clamp(vec2(q.x * (mod(floor(seed), 2.0) * 2.0 - 1.0) * 0.5 + 0.5, q.y), vec2(0.01), vec2(0.99))) / N).r; }
        void main() {
          float t = mod(uTime * ${FILM.rate}.0 + seed * 17.0, N.x * N.y), n = floor(t), e = mix(cell(n), cell(mod(n + 1.0, N.x * N.y)), t - n); e *= e * 3.2 * smoothstep(0.0, 0.05, q.y);
          if (e < 0.004) discard;
          vec3 c = 1.0 - exp(-e * vec3(3.4, 1.02, 0.22)); float a = 0.85 - 0.85 * exp(-e * 2.0);
          gl_FragColor = vec4(c * k, a * k);
        }` : `varying vec2 q; uniform float uTime, seed, k;
        float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          float t = mod(uTime, 600.0), y = q.y, s = seed * 7.3;
          // The whole fire sways; then each part of it is dragged sideways by the air it rises through.
          float x = q.x + (n2(vec2(s, y * 1.3 - t * 1.4)) - 0.5) * 0.9 * y;
          x += (n2(vec2(x * 2.2 + s, y * 2.6 - t * 2.7)) - 0.5) * 0.75 * smoothstep(0.05, 0.6, y);
          float lick = n2(vec2(x * 3.6 - s, y * 1.7 - t * 2.3)) * 0.65 + n2(vec2(x * 7.5 + s, y * 4.2 - t * 4.1)) * 0.35;
          float w = 0.54 * sqrt(max(0.0, 1.0 - y)) * (0.72 + 0.6 * smoothstep(0.0, 0.18, y) * (1.0 - y));
          // How deep in the fire: high in the middle and low down, eaten away between the tongues further up.
          float f = 1.0 - abs(x) / max(w, 0.001); f = min(f, 0.85) * (1.15 - 0.75 * y) - (1.0 - lick) * (0.3 + 1.45 * y) + 0.2;
          f *= smoothstep(0.0, 0.05, y) * smoothstep(1.0, 0.8, y);
          vec3 c = mix(vec3(0.66, 0.07, 0.0), vec3(0.98, 0.36, 0.03), smoothstep(0.03, 0.24, f)); c = mix(c, vec3(1.0, 0.66, 0.16), smoothstep(0.24, 0.5, f)); c = mix(c, vec3(1.0, 0.88, 0.5), smoothstep(0.5, 0.85, f));
          float a = smoothstep(0.0, 0.2, f) * k;
          gl_FragColor = vec4(c * a, a * 0.8);
        }`,
    }));
    this.mesh.renderOrder = 13; this.mesh.frustumCulled = false;
  }
  set(w: number, h: number, k: number) { const u = this.mesh.material.uniforms; (u.size.value as THREE.Vector2).set(w, h); u.k.value = k; this.mesh.visible = k > 0.01; }
  dispose() { this.mesh.material.dispose(); this.mesh.removeFromParent(); }
}

export type PrintKind = keyof Textures['prints'];
/** Marks pressed into the ground: they darken what's under them, so they sit in any light, and the wall of each that faces the sun or moon catches it. */
export class Marks {
  readonly group = new THREE.Group();
  private sets = new Map<PrintKind, THREE.InstancedMesh>();
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private q2 = new THREE.Quaternion(); private up = new THREE.Vector3(0, 1, 0); private n = new THREE.Vector3(); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private c = new THREE.Color();

  constructor(tex: Textures, private height: (x: number, y: number) => number, max = 700) {
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    for (const k of Object.keys(tex.prints) as PrintKind[]) {
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
        blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor, // twice the colour drawn times what's there: under half darkens, over half lightens
        uniforms: { map: { value: tex.prints[k] }, sun: U.sun, light: U.sunCol },
        vertexShader: 'varying vec2 u; varying vec3 c; varying float z; varying vec4 ax; void main() { u = uv; c = instanceColor; mat3 m = mat3(instanceMatrix); ax = vec4(normalize(m[0]).xz, -normalize(m[2]).xz); vec4 v = modelViewMatrix * instanceMatrix * vec4(position, 1.0); z = -v.z; gl_Position = projectionMatrix * v; }',
        fragmentShader: `uniform sampler2D map; uniform vec3 sun, light; varying vec2 u; varying vec3 c; varying float z; varying vec4 ax;
          void main() {
            float a = texture2D(map, u).a, near = smoothstep(34.0, 14.0, z);
            vec2 rise = vec2(texture2D(map, u + vec2(0.04, 0.0)).a - texture2D(map, u - vec2(0.04, 0.0)).a, texture2D(map, u + vec2(0.0, 0.04)).a - texture2D(map, u - vec2(0.0, 0.04)).a);
            float wall = dot(ax.xy * rise.x + ax.zw * rise.y, normalize(sun.xz + 1e-5)) * min(1.0, 1.3 * max(light.r, light.b)) * (1.0 - c.r);
            gl_FragColor = vec4(mix(vec3(1.0), c, a * near) * clamp(1.0 + wall * near, 0.5, 1.6) * 0.5, 1.0);
          }`,
      });
      const m = new THREE.InstancedMesh(geo, mat, max);
      m.setColorAt(0, this.c); m.count = 0; m.frustumCulled = false; m.renderOrder = 1;
      this.sets.set(k, m); this.group.add(m);
    }
  }
  clear() { for (const m of this.sets.values()) m.count = 0; }
  /** A print at (x, y) tiles, `ang` the way it points (0 = east, clockwise over the map), `len` metres long, `dark` 0..1. */
  add(kind: PrintKind, x: number, y: number, ang: number, len: number, dark: number, snow: boolean) {
    const m = this.sets.get(kind)!;
    if (m.count >= m.instanceMatrix.count) return;
    const h = this.height(x, y), e = 0.12;
    this.n.set((this.height(x - e, y) - this.height(x + e, y)) / (2 * e * S), 1, (this.height(x, y - e) - this.height(x, y + e)) / (2 * e * S)).normalize();
    // The picture's top (−z once laid flat) points along the track.
    this.q.setFromUnitVectors(this.up, this.n).multiply(this.q2.setFromAxisAngle(this.up, -ang - Math.PI / 2));
    this.m.compose(this.p.set(x * S, h + 0.012, y * S), this.q, this.s.set(len, 1, len));
    m.setMatrixAt(m.count, this.m);
    m.setColorAt(m.count, snow ? this.c.setRGB(1 - dark * 0.62, 1 - dark * 0.5, 1 - dark * 0.33) : this.c.setRGB(1 - dark * 0.6, 1 - dark * 0.62, 1 - dark * 0.65));
    m.count++;
  }
  done() { for (const m of this.sets.values()) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } }
  dispose() { for (const m of this.sets.values()) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); } }
}
