/** Things made of air and light: flames, smoke, sparks, breath and spray, and the prints left in the snow. */
import * as THREE from 'three';
import { S, U } from './kit';
import type { Textures } from './paint';

/** A pool of soft puffs or bright specks, moved here and drawn as one set of points. */
export class Puffs {
  readonly points: THREE.Points;
  private p: Float32Array; private v: Float32Array; private life: Float32Array; private look: Float32Array;
  private pos: THREE.BufferAttribute; private data: THREE.BufferAttribute; private col: THREE.BufferAttribute;
  private next = 0;
  private live = 0;
  readonly px = { value: 900 };

  constructor(private n: number, tex: THREE.Texture | null, fog: { near: number; far: number; color: THREE.Color }) {
    this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 4); this.life = new Float32Array(n * 2); this.look = new Float32Array(n * 3);
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(this.p, 3); this.data = new THREE.BufferAttribute(new Float32Array(n * 3), 3); this.col = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    g.setAttribute('position', this.pos); g.setAttribute('data', this.data); g.setAttribute('tint', this.col);
    for (const a of [this.pos, this.data, this.col]) a.setUsage(THREE.DynamicDrawUsage);
    this.fogU = { fogC: { value: new THREE.Color() }, fogR: { value: new THREE.Vector2() } };
    this.fogOf = () => { this.fogU.fogC.value.copy(fog.color).convertLinearToSRGB(); this.fogU.fogR.value.set(fog.near, fog.far); };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, blending: tex ? THREE.NormalBlending : THREE.AdditiveBlending,
      uniforms: { map: { value: tex }, px: this.px, ...this.fogU },
      vertexShader: 'attribute vec3 data, tint; varying vec3 c; varying float a, r, z; uniform float px; void main() { vec4 v = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * v; z = -v.z; gl_PointSize = min(data.x * px / max(z, 0.2), 512.0); a = data.y * smoothstep(0.25, 1.1, z); r = data.z; c = tint; }',
      fragmentShader: tex
        ? 'uniform sampler2D map; uniform vec3 fogC; uniform vec2 fogR; varying vec3 c; varying float a, r, z; void main() { vec2 p = gl_PointCoord - 0.5; p = mat2(cos(r), -sin(r), sin(r), cos(r)) * p + 0.5; if (a <= 0.0) discard; gl_FragColor = vec4(mix(c, fogC, smoothstep(fogR.x, fogR.y, z)), a * texture2D(map, p).a); }'
        : 'varying vec3 c; varying float a; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(c * a * smoothstep(0.5, 0.1, d), 1.0); }',
    }));
    this.points.frustumCulled = false; this.points.renderOrder = 12;
  }
  private fogU: { fogC: { value: THREE.Color }; fogR: { value: THREE.Vector2 } };
  private fogOf: () => void;

  /** A puff from (x, y, z) moving at (vx, vy, vz) m/s, growing from size a to b over its life, at a peak opacity. `fall`: m/s² down. */
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, secs: number, a: number, b: number, alpha: number, color: [number, number, number], fall = 0) {
    const i = this.next; this.next = (i + 1) % this.n;
    this.p.set([x, y, z], i * 3); this.v.set([vx, vy, vz, fall], i * 4); this.life.set([0, secs], i * 2); this.look.set([a, b, alpha], i * 3);
    (this.col.array as Float32Array).set(color, i * 3);
    (this.data.array as Float32Array)[i * 3 + 2] = Math.random() * 6;
    this.live = Math.max(this.live, secs);
    this.col.needsUpdate = true;
  }
  update(dt: number, windX: number) {
    this.points.visible = this.live > 0;
    if (this.live <= 0) return;
    this.live -= dt; this.fogOf();
    const d = this.data.array as Float32Array;
    for (let i = 0; i < this.n; i++) {
      const end = this.life[i * 2 + 1];
      if (!end) continue;
      const t = (this.life[i * 2] += dt) / end;
      if (t >= 1) { this.life[i * 2 + 1] = 0; d[i * 3 + 1] = 0; continue; }
      this.v[i * 4 + 1] -= this.v[i * 4 + 3] * dt;
      this.p[i * 3] += (this.v[i * 4] - windX * Math.min(1, t * 1.6)) * dt; this.p[i * 3 + 1] += this.v[i * 4 + 1] * dt; this.p[i * 3 + 2] += this.v[i * 4 + 2] * dt;
      d[i * 3] = this.look[i * 3] + (this.look[i * 3 + 1] - this.look[i * 3]) * Math.sqrt(t);
      d[i * 3 + 1] = this.look[i * 3 + 2] * Math.min(1, t * 9) * (1 - t);
    }
    this.pos.needsUpdate = this.data.needsUpdate = true;
  }
  dispose() { this.points.geometry.dispose(); (this.points.material as THREE.Material).dispose(); }
}

const flameGeo = new THREE.PlaneGeometry(1, 1, 1, 6).translate(0, 0.5, 0);
/** A fire's flames: cards that turn to face you, licked into shape by moving noise. */
export class Flame {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  constructor(seed: number) {
    this.mesh = new THREE.Mesh(flameGeo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide,
      uniforms: { uTime: U.time, uWind: U.wind, size: { value: new THREE.Vector2(1, 1) }, seed: { value: seed }, k: { value: 1 } },
      vertexShader: `uniform vec2 size; uniform float uWind, uTime, seed; varying vec2 q;
        void main() {
          q = vec2(uv.x * 2.0 - 1.0, uv.y);
          vec4 o = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0); vec3 f = cameraPosition - o.xyz; f.y = 0.0; f = normalize(f); vec3 r = vec3(f.z, 0.0, -f.x);
          vec3 p = o.xyz + r * position.x * size.x + vec3(0.0, position.y * size.y, 0.0) + f * 0.12;
          p.x -= position.y * position.y * size.y * uWind * (0.5 + 0.2 * sin(uTime * 6.0 + seed));
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `varying vec2 q; uniform float uTime, seed, k;
        float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          float t = uTime * 1.9 + seed * 13.0, y = q.y;
          float n = n2(vec2(q.x * 2.4 + seed, y * 2.6 - t * 1.5)) * 0.62 + n2(vec2(q.x * 5.5 - seed, y * 5.4 - t * 2.5)) * 0.38;
          float x = q.x + (n - 0.5) * 0.85 * y;
          float w = mix(0.62, 0.08, pow(y, 0.75)) * (1.0 + 0.25 * sin(x * 9.0 + seed));
          float body = smoothstep(w, w * 0.25, abs(x)) * smoothstep(1.0, 0.45, y + (n - 0.5) * 0.9) * smoothstep(0.0, 0.07, y);
          float hot = body * (1.15 - y * 0.95) * (0.55 + n * 0.9);
          vec3 c = mix(vec3(0.85, 0.13, 0.01), vec3(1.0, 0.52, 0.07), smoothstep(0.12, 0.5, hot)); c = mix(c, vec3(1.0, 0.88, 0.5), smoothstep(0.5, 0.95, hot));
          gl_FragColor = vec4(c * smoothstep(0.03, 0.34, hot) * k, 1.0);
        }`,
    }));
    this.mesh.renderOrder = 11; this.mesh.frustumCulled = false;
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
