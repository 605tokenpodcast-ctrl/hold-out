/** Things made of air and light: flames, smoke, sparks, breath and spray, and the prints left in the snow. */
import * as THREE from 'three';
import { hash2 } from '../../src/sim/rng';
import { S, U } from './kit';
import { IN_SHADE } from './shade';
import { INTO, LEFT_FLAT, P, intoSnow, type Bearing } from './snowmap';
import { PRINT_DEEP, PRINT_LEVEL, PRINT_WIDE, PRINTS, type PrintCell, type Textures } from './paint';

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
      transparent: true, depthWrite: false, toneMapped: false, ...(tex ? {} : { ...GLOWING, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }), // (an ember flies: kit.ts FLEET)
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
    this.points.frustumCulled = false; this.points.renderOrder = tex ? 12 : 14; // embers over smoke and flames alike, or a thick smoke puts them out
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

/**
 * How `smoke` is laid out (../art/fire/smokefilm.py): ages side by side, each so many points across; age n is `first * e^(n * step)` seconds. How tall it is in
 * seconds: the fire's smoke goes up 2.9 times as fast as the film's did. Its curls grow as it rises, so older smoke takes the last age, slower and slower (`slow` times half as fast).
 */
const SMOKE = { ages: 8, across: 64, first: 0.05, step: 0.446, secs: 32 / 2.9, slow: 3 } as const;
/**
 * Somewhere smoke comes from. `thick`: 0..1; `wide`: beside a camp fire's; `last`: seconds before it's thinned to nothing; `fire`: how strongly
 * flames below it light it, 0..1; `fresh`: just lit, so there's no column standing over it yet. `lift`: how fast it climbs, beside a camp fire's (1);
 * `black`: how sooty it is, 0..1.
 */
export interface Vent { id: number; at: THREE.Vector3; thick: number; wide: number; last: number; fire: number; fresh?: boolean; lift?: number; black?: number }
/** The bits of air one column is drawn through, and how many columns there can be. */
const BITS = 34, COLUMNS = 3;
class Trail {
  p = new Float32Array(BITS * 3); born = new Float64Array(BITS).fill(-1e9); k = new Float32Array(BITS);
  /** The newest bit; when the next leaves; when the first did; and whether it still smokes. */
  head = 0; next = 0; from = 0; seen = true;
  constructor(public v: Vent) {}
}
/**
 * The smoke over fires and chimneys. Each column is one ribbon through the bits of air that left the fire one after another, so it leans, winds
 * and shears as the wind carries them apart, and never comes to pieces. What's on it is a film of smoke worked out from the air's own motion
 * (../art/fire/): each bit keeps its place in it and grows older there. Its light is worked out as it's drawn: day falls on all of it, the
 * fire's glow only on the lowest few metres, and above them at night it's as dark as the sky.
 */
export class Smoke {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private trails = new Map<number, Trail>(); private t = 0;
  private pos = new THREE.BufferAttribute(new Float32Array(COLUMNS * (BITS + 1) * 6), 3); private data = new THREE.BufferAttribute(new Float32Array(COLUMNS * (BITS + 1) * 8), 4); private look = new THREE.BufferAttribute(new Float32Array(COLUMNS * (BITS + 1) * 8), 4);
  private u = { fogC: { value: new THREE.Color() }, fogR: { value: new THREE.Vector2() }, lit: { value: new THREE.Vector3(1, 1, 1) }, dim: { value: new THREE.Vector3(1, 1, 1) } };
  constructor(film: THREE.Texture, private fog: { near: number; far: number; color: THREE.Color }) {
    const g = new THREE.BufferGeometry(), idx: number[] = [];
    for (const a of [this.pos, this.data, this.look]) a.setUsage(THREE.DynamicDrawUsage);
    for (let c = 0; c < COLUMNS; c++) for (let i = 0; i < BITS; i++) { const a = (c * (BITS + 1) + i) * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    g.setAttribute('position', this.pos); g.setAttribute('data', this.data); g.setAttribute('look', this.look); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, uniforms: { film: { value: film }, ...this.u },
      // data: which side of the ribbon times how wide it is there, how wide, its place in the film (rounds of its slowest), and how old. look: how thick, how much firelight, which side the sun's on, and how sooty.
      vertexShader: `attribute vec4 data, look; varying vec4 d, l; varying float z;
        void main() { vec4 v = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * v; d = data; l = look; z = -v.z; }`,
      fragmentShader: `uniform sampler2D film; uniform vec3 fogC, lit, dim; uniform vec2 fogR; varying vec4 d, l; varying float z;
        float at(float n, float u, vec2 ux, vec2 uy) { float fast = exp2(clamp(${SMOKE.ages - 1 + SMOKE.slow}.0 - n, 0.0, ${SMOKE.slow}.0)); return textureGrad(film, vec2((min(n, ${SMOKE.ages - 1}.0) + 0.5 + u * 0.484) / ${SMOKE.ages}.0, d.z * fast + 0.37 * n), ux * vec2(1.0, fast), uy * vec2(1.0, fast)).r; }
        void main() {
          float u = clamp(d.x / d.y, -1.0, 1.0), n = log(max(d.w, 0.01) / ${SMOKE.first}) / ${SMOKE.step}; n = clamp(min(n, ${SMOKE.ages - 1}.0 + (n - ${SMOKE.ages - 1}.0) * 0.6), 0.0, ${(SMOKE.ages - 1 + SMOKE.slow - 0.001).toFixed(3)}); float i = floor(n);
          vec2 ux = vec2(dFdx(u) * ${(0.484 / SMOKE.ages).toFixed(4)}, dFdx(d.z)), uy = vec2(dFdy(u) * ${(0.484 / SMOKE.ages).toFixed(4)}, dFdy(d.z));
          float s = mix(at(i, u, ux, uy), at(i + 1.0, u, ux, uy), n - i); s *= s * l.x * (1.0 - u * u * u * u);
          float a = (1.0 - exp(-s)) * smoothstep(0.4, 2.0, z); if (a < 0.004) discard;
          // Thin smoke is bluish, thick smoke whiter; near the flames both are the colour of the fire.
          vec3 c = mix(dim, lit, 0.5 + 0.5 * l.z * u) * mix(vec3(0.90, 0.97, 1.05), vec3(1.0), min(s, 1.0)) * mix(vec3(1.0), vec3(0.20, 0.18, 0.165), l.w) + vec3(0.95, 0.44, 0.15) * l.y;
          gl_FragColor = vec4(mix(min(c, vec3(1.0)), fogC, smoothstep(fogR.x, fogR.y, z)), a);
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 12;
  }
  /** Moves every bit of a column on by `dt` seconds. `wind`: m/s toward the west. */
  private step(q: Trail, dt: number, wind: number) {
    const T = this.t, at = q.v.at, lift = q.v.lift ?? 1;
    for (; q.next <= T; q.next += 0.5) { q.head = (q.head + 1) % BITS; q.born[q.head] = q.next; q.k[q.head] = q.seen ? q.v.thick * Math.min(1, (q.next - q.from) / 1.5) : 0; q.p.set([at.x, at.y, at.z], q.head * 3); }
    for (let i = 0; i < BITS; i++) {
      const age = T - q.born[i]; if (age > 20) continue;
      // Warm air slows as it draws in cold. The wind takes hold of it within a second or so, harder above the ground; and all of it winds from side to side.
      const o = i * 3, h = q.p[o + 1] - at.y, w = Math.min(1, age * 0.8), sway = 0.34 * Math.min(1, age / 2.5);
      q.p[o] += dt * (-wind * w * (0.55 + 0.45 * Math.min(1, h / 8)) + sway * (Math.sin(h * 0.42 - T * 0.55) + 0.6 * Math.sin(h * 0.95 - T * 1.15 + 2)));
      q.p[o + 1] += dt * 2.05 * q.v.wide ** 0.35 * (age + 0.3) ** -0.25 * lift;
      q.p[o + 2] += dt * sway * (Math.cos(h * 0.37 - T * 0.47 + 1) + 0.5 * Math.sin(h * 1.1 - T * 0.9));
    }
  }
  /** `wind`: m/s toward the west. `light`: the smoke's colours where the sun falls on it and where it doesn't, how much of its light comes straight from the sun, which way that is, and how dark it is out. */
  update(dt: number, wind: number, vents: Vent[], cam: THREE.Vector3, light: { lit: THREE.Vector3; dim: THREE.Vector3; sun: number; to: THREE.Vector3; dark: number }) {
    this.t += dt; for (const q of this.trails.values()) q.seen = false;
    for (const v of vents) {
      let q = this.trails.get(v.id);
      if (!q) {
        if (this.trails.size >= COLUMNS) continue;
        this.trails.set(v.id, q = new Trail(v)); const now = this.t; q.next = q.from = now;
        // One that was burning before you came has its column up already.
        if (!v.fresh) { this.t = q.next = q.from = now - v.last - 2; for (; this.t < now - 0.05; this.step(q, 0.1, wind)) this.t += 0.1; this.t = now; }
      }
      q.v = v; q.seen = true;
    }
    let n = 0; const P = this.pos.array as Float32Array, D = this.data.array as Float32Array, L = this.look.array as Float32Array;
    for (const [id, q] of this.trails) {
      this.step(q, dt, wind);
      const { at, wide, last, fire, thick, black = 0, lift = 1 } = q.v, reach = lift < 0.95 ? 4 : 1 /* slow smoke bends over sharply: taken further each way it doesn't fold */, base = n * (BITS + 1), round = SMOKE.secs * 2 ** SMOKE.slow, loop = Math.floor(this.t / round) * round, born = (j: number) => j ? q.born[(q.head - j + 1 + BITS) % BITS] : this.t, spot = (j: number) => (q.head - j + 1 + BITS) % BITS * 3; let alive = q.seen;
      const x = (j: number, k: number) => j ? q.p[spot(j) + k] : at.getComponent(k);
      for (let j = 0; j <= BITS; j++) {
        const i = base + j, age = this.t - born(j), a = Math.max(0, j - reach);
        // Past the end of the column every bit lies on the last one, so there's nothing there to draw.
        if (age > last) { for (let o = i * 2; o < i * 2 + 2; o++) { P.copyWithin(o * 3, o * 3 - 6, o * 3 - 3); D.copyWithin(o * 4, o * 4 - 8, o * 4 - 4); L[o * 4] = 0; } continue; }
        let b = j; while (b < BITS && b < j + reach && this.t - born(b + 1) <= last) b++; const px = x(j, 0), py = x(j, 1), pz = x(j, 2), h = Math.max(0, py - at.y);
        // Square to both the way it goes and the way you look at it.
        const tx = x(a, 0) - x(b, 0), ty = x(a, 1) - x(b, 1) + 1e-4, tz = x(a, 2) - x(b, 2), vx = cam.x - px, vy = cam.y - py, vz = cam.z - pz;
        let sx = ty * vz - tz * vy, sy = tz * vx - tx * vz, sz = tx * vy - ty * vx; const l = Math.hypot(sx, sy, sz) || 1; sx /= l; sy /= l; sz /= l;
        const r = wide * (0.22 + 0.52 * age ** 0.68), long = Math.hypot(tx, ty, tz) / Math.max(0.05, born(a) - born(b)), gone = Math.min(1, Math.max(0, (last - age) / (last * 0.55)));
        const k = (j ? q.k[spot(j) / 3] : q.seen ? thick : 0) * Math.min(1, age / 0.35) * gone * gone * (3 - 2 * gone) * 2.5 * (0.5 * wide / Math.max(r, 0.5 * wide)) ** 0.7 / Math.max(0.6, long / 1.6) ** 0.5; if (k > 0 && j) alive = true;
        const glow = fire * light.dark * 0.8 / (1 + (h * h + (px - at.x) ** 2 + (pz - at.z) ** 2) * 1.6), side = light.sun * (sx * light.to.x + sy * light.to.y + sz * light.to.z);
        for (const e of [-1, 1]) { const o = i * 2 + (e + 1) / 2; P[o * 3] = px + sx * r * e; P[o * 3 + 1] = py + sy * r * e; P[o * 3 + 2] = pz + sz * r * e; D[o * 4] = r * e; D[o * 4 + 1] = r; D[o * 4 + 2] = (born(j) - loop) / round; D[o * 4 + 3] = age; L[o * 4] = k; L[o * 4 + 1] = glow; L[o * 4 + 2] = side; L[o * 4 + 3] = black; }
      }
      if (alive) n++; else this.trails.delete(id);
    }
    this.mesh.visible = n > 0; if (!n) return;
    this.mesh.geometry.setDrawRange(0, n * BITS * 6); this.pos.needsUpdate = this.data.needsUpdate = this.look.needsUpdate = true;
    this.u.fogC.value.copy(this.fog.color).convertLinearToSRGB(); this.u.fogR.value.set(this.fog.near, this.fog.far); this.u.lit.value.copy(light.lit); this.u.dim.value.copy(light.dim);
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

/** Light that also covers some of what's behind it. Only adding its light turns a flame to plain white in front of snow or a bright sky. */
export const GLOWING = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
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
  /** `wind`: how hard the air blows on it, and `blow`: which way that goes, over x and z. Left out, it stands out of doors. */
  constructor(seed: number, film: THREE.Texture | null = null, wind: { value: number } = U.wind, blow = new THREE.Vector2(-1, 0)) {
    this.mesh = new THREE.Mesh(flameGeo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, ...GLOWING,
      uniforms: { uTime: U.time, uWind: wind, blow: { value: blow }, size: { value: new THREE.Vector2(1, 1) }, seed: { value: seed % 97 }, k: { value: 1 }, dull: { value: 0 }, film: { value: film } },
      vertexShader: `uniform vec2 size, blow; uniform float uWind, uTime, seed; varying vec2 q;
        void main() {
          q = vec2(uv.x * 2.0 - 1.0, uv.y);
          vec4 o = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0); vec3 f = cameraPosition - o.xyz; f.y = 0.0; f = normalize(f); vec3 r = vec3(f.z, 0.0, -f.x);
          vec3 p = o.xyz + r * position.x * size.x + vec3(0.0, position.y * size.y, 0.0) + f * 0.12;
          p.xz += blow * (position.y * position.y * size.y * uWind * (0.5 + 0.2 * sin(uTime * 6.0 + seed)));
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: film ? `varying vec2 q; uniform sampler2D film; uniform float uTime, seed, k, dull;
        const vec2 N = vec2(${FILM.across}.0, ${FILM.down}.0);
        float cell(float n) { vec2 c = vec2(mod(n, N.x), N.y - 1.0 - floor(n / N.x)); return texture2D(film, (c + clamp(vec2(q.x * (mod(floor(seed), 2.0) * 2.0 - 1.0) * 0.5 + 0.5, q.y), vec2(0.01), vec2(0.99))) / N).r; }
        void main() {
          float t = mod(uTime * ${FILM.rate}.0 + seed * 17.0, N.x * N.y), n = floor(t), e = mix(cell(n), cell(mod(n + 1.0, N.x * N.y)), t - n); e *= e * 3.2 * smoothstep(-0.02, 0.17, q.y); // (thin where it leaves the wood, so the coals show through it)
          // Off green wood there's less of it: holes open and close in it, and what's left is a dim red.
          if (dull > 0.0) e = max(0.0, e * (1.0 - 0.25 * dull) - dull * 0.42 * smoothstep(-0.35, 0.5, sin(q.x * 3.7 + uTime * 1.7 + seed) * sin(q.y * 5.3 - uTime * 3.1 + seed * 1.7) + 0.4 * sin(q.x * 8.0 - uTime * 2.3)));
          if (e < 0.004) discard;
          // Photographed by the lake at dusk a wood fire is nearly white at its heart, yellow round that, and orange and then red only out at its thin edges, which you see through.
          vec3 c = (1.0 - exp(-e * vec3(3.4, 0.72, 0.05) - e * e * vec3(3.0, 3.6, 1.5))) * vec3(1.0 - 0.18 * dull, 1.0 - 0.3 * dull, 1.0 - 0.3 * dull); float a = 0.85 - 0.85 * exp(-e * 1.5);
          gl_FragColor = vec4(c * k, a * k);
        }` : `varying vec2 q; uniform float uTime, seed, k, dull;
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
          float a = smoothstep(0.0, 0.2, f - 0.12 * dull) * k * (1.0 - 0.3 * dull);
          gl_FragColor = vec4(c * a, a * 0.8);
        }`,
    }));
    this.mesh.renderOrder = 13; this.mesh.frustumCulled = false;
  }
  /** How wide and tall it is (metres) and how bright; `dull`: how poorly it burns, 0..1 (burning.ts). */
  set(w: number, h: number, k: number, dull = 0) { const u = this.mesh.material.uniforms; (u.size.value as THREE.Vector2).set(w, h); u.k.value = k; u.dull.value = dull; this.mesh.visible = k > 0.01; }
  dispose() { this.mesh.material.dispose(); this.mesh.removeFromParent(); }
}

export type PrintKind = keyof typeof PRINTS;
/** The light on a place on the ground and the way it falls in there, for what's pressed into it. Wants `world` and `at` (the corner, over the map and as the camera has it), the ground's own `up` over the map, and `r`, `d`, `n` (right, back and up) and `mid` as the camera has them; gives `beam`, `shade` and `q`, and `l` and `soft`. */
export const LIGHT_IN = {
  pars: `
  #include <common>
  #include <lights_pars_begin>
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    struct DirectionalLightShadow { float shadowIntensity; float shadowBias; float shadowNormalBias; float shadowRadius; vec2 shadowMapSize; };
    uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
    uniform sampler2DShadow directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
    uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
  #endif
  #if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
    struct SpotLightShadow { float shadowIntensity; float shadowBias; float shadowNormalBias; float shadowRadius; vec2 shadowMapSize; };
    uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
    uniform sampler2DShadow spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
    uniform mat4 spotLightMatrix[ NUM_SPOT_LIGHT_SHADOWS ];
    ${IN_SHADE}
  #endif
  uniform float expo; varying vec3 beam, shade, q;
  vec3 most, rest, way; float top;
  void take( vec3 light, vec3 dir, vec3 n ) { light *= max( dot( n, dir ), 0.0 ); float t = max( light.r, light.b ); if ( t > top ) { rest += most; most = light; way = dir; top = t; } else rest += light; }`,
  /** `white`: how light the ground is, 0..1. */
  main: (white: string) => `
    float open = 1.0;
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
      if ( directionalLightShadows[ 0 ].shadowIntensity > 0.0 ) {
        vec3 s = ( directionalShadowMatrix[ 0 ] * vec4( world.xyz + up * directionalLightShadows[ 0 ].shadowNormalBias, 1.0 ) ).xyz;
        if ( all( greaterThan( s, vec3( 0.0 ) ) ) && all( lessThan( s, vec3( 1.0 ) ) ) ) open = texture( directionalShadowMap[ 0 ], vec3( s.xy, s.z + directionalLightShadows[ 0 ].shadowBias ) );
      }
    #endif
    vec2 dim = vec2( 1.0 ); // what gets here of the nearest fire's light, and of the headlamp's (shade.ts)
    #if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
      if ( spotLightShadows[ 0 ].shadowIntensity > 0.0 ) {
        vec4 to = spotLightMatrix[ 0 ] * vec4( world.xyz + up * 0.03, 1.0 ), s = inShade( to ); float gets = 1.0 - spotLightShadows[ 0 ].shadowIntensity * s.w * ( 1.0 - texture( spotShadowMap[ 0 ], s.xyz ) );
        if ( to.w > 2.5 ) dim.y = gets; else dim.x = gets;
      }
    #endif
    // The strongest light throws the shadows (the sun, a fire, the headlamp); all the others are taken to come from everywhere, like the sky's.
    most = vec3( 0.0 ); rest = ambientLightColor; way = n; top = 0.0; float soft = 0.08; // and how soft their edges are: a flame is wide
    #if NUM_HEMI_LIGHTS > 0
      rest += getHemisphereLightIrradiance( hemisphereLights[ 0 ], n );
    #endif
    #if NUM_DIR_LIGHTS > 0
      take( directionalLights[ 0 ].color * open, directionalLights[ 0 ].direction, n );
    #endif
    #if NUM_POINT_LIGHTS > 0 || NUM_SPOT_LIGHTS > 0
      IncidentLight b;
    #endif
    #if NUM_POINT_LIGHTS > 0
      for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) { getPointLightInfo( pointLights[ i ], mid, b ); float t = top; take( i == 0 ? b.color * dim.x : b.color, b.direction, n ); if ( top > t ) soft = 0.2; }
    #endif
    #if NUM_SPOT_LIGHTS > 0
      for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) { getSpotLightInfo( spotLights[ i ], mid, b ); take( b.color * dim.y, b.direction, n ); }
    #endif
    vec3 all3 = max( most + rest, vec3( 1e-4 ) ), l = vec3( dot( way, r ), dot( way, d ), max( dot( way, n ), 0.05 ) );
    beam = l / l.z; shade = rest / all3; q = 0.317 * pow( all3 * ${white} * expo * RECIPROCAL_PI, vec3( -0.84 ) );`,
  /** In the fragment: how light it is down in there against the snow round it (`lit`), from how much of the sky (`sky`) and the light (`sun`) falls there, and how `deep` it is, 0 down to -1. `bare`: it's not snow, 0..1. */
  shown: (deep: string, bare: string) => `
    // Snow throws the light about inside, a little bluer the deeper it went.
    vec3 lit = shade * ( sky / ( 1.0 - 0.3 * ( 1.0 - sky ) ) ) + ( 1.0 - shade ) * ( sun + 0.18 * ( 1.0 - sky ) );
    lit *= 1.0 + ( fine > 0.5 ? vec3( 0.84, 0.71, 0.46 ) : vec3( 0.90, 0.77, 0.50 ) ) * clamp( ${deep}, -0.85, 0.0 ) * ( 1.0 - 0.65 * ${bare} );  // seen flat, on slow devices, its floor has to say how deep it is
    lit += ( fine > 0.5 ? vec3( 0.12, 0.16, 0.24 ) : vec3( 0.20, 0.25, 0.34 ) ) * max( 1.0 - lit, 0.0 );            // but never black: light soaks through the snow round it, blue by the time it comes out
    lit = ( 1.0 + q ) / ( 1.0 + q * pow( max( lit, 0.02 ), vec3( -0.84 ) ) );                // as the film shows it (tone.ts), against the snow round it`,
};
/** A print's place, right way round, with the light on it worked out once a corner; how it falls in is looked up in the two pictures of the prints' heights (paint.ts). */
const PRINT_VERT = `${LIGHT_IN.pars}
  ${LEFT_FLAT} attribute vec4 cell, how; attribute vec2 lift; attribute vec4 press;
  varying vec2 u; varying float bare; varying vec3 c, eye; varying vec4 side, k;
  void main() {
    // The print's own right, heel and up, and its middle, as the camera has them.
    vec3 r = normalize( mat3( viewMatrix ) * instanceMatrix[ 0 ].xyz ) * sign( cell.z ), d = normalize( mat3( viewMatrix ) * instanceMatrix[ 2 ].xyz ), n = normalize( mat3( viewMatrix ) * instanceMatrix[ 1 ].xyz ), mid = ( viewMatrix * instanceMatrix[ 3 ] ).xyz, up = normalize( instanceMatrix[ 1 ].xyz );
    vec4 world = instanceMatrix * vec4( position + vec3( 0.0, dot( lift, max( vec2( - position.z, position.z ), 0.0 ) ) * 2.0, 0.0 ), 1.0 ), at = viewMatrix * world;
    ${LIGHT_IN.main('how.z')}
    // Which of the four skylines the light comes over, and how high it stands there, on the pictures' scale.
    vec2 s = l.xy * l.xy / max( dot( l.xy, l.xy ), 1e-6 ); side = vec4( step( 0.0, l.x ) * s.x, step( l.x, 0.0 ) * s.x, step( l.y, 0.0 ) * s.y, step( 0.0, l.y ) * s.y );
    float t = l.z / max( length( l.xy ), 1e-4 ) / how.x;
    k = vec4( how.x, how.y * smoothstep( 34.0, 14.0, -at.z ), t / ( 1.0 + t ), soft );
    eye = vec3( dot( -at.xyz, r ), dot( -at.xyz, d ), dot( -at.xyz, n ) );
    u = cell.xy + vec2( uv.x, 1.0 - uv.y ) * cell.zw; c = instanceColor; bare = how.w; gl_Position = projectionMatrix * at;
    float still = leftFlat( instanceMatrix[ 3 ].xz, press.x ); k.y *= still; if ( still <= 0.0 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); // it's in the ground itself there
  }`;
const PRINT_FRAG = `
  uniform sampler2D lie, hide; uniform float fine;
  varying vec2 u; varying float bare; varying vec3 c, eye, beam, shade, q; varying vec4 side, k;
  #define HIGH( p ) ( textureLod( lie, p, lod ).b * ${(255 / PRINT_LEVEL).toFixed(4)} - 1.0 )
  void main() {
    vec4 a, h;
    if ( fine > 0.5 ) {
      // Looking down into it: follow the line of sight to where it meets the snow, so the near wall hides the floor and the far wall stands up. Not quite as far as it
      // would from low down, where a real print is all but lost: these have to be found and followed.
      vec2 px = dFdx( u ) * ${PRINT_WIDE}.0, py = dFdy( u ) * ${PRINT_WIDE}.0, p = u; float lod = max( 0.0, 0.25 * log2( max( dot( px, px ) * dot( py, py ), 1e-6 ) ) - 0.3 );
      if ( dot( eye, eye ) < 256.0 && HIGH( u ) < -0.02 ) {
        float slant = length( eye.xy ) / max( eye.z, 0.02 ); vec2 run = -eye.xy / max( eye.z, 0.02 ) * min( 1.0, 0.9 / max( slant, 1e-3 ) ) * k.x * ${(PRINT_DEEP / PRINT_WIDE).toFixed(6)}; float dt = min( 0.1, 0.028 / max( length( run ), 1e-4 ) ), t = 0.0;
        for ( int i = 0; i < 10; i ++ ) { t += dt; if ( HIGH( u + run * t ) > -t ) break; }
        for ( int i = 0; i < 6; i ++ ) { dt *= 0.5; t += HIGH( u + run * t ) > -t ? -dt : dt; }
        p = u + run * t;
      }
      a = textureLod( lie, p, lod ); h = textureLod( hide, p, lod + 0.7 );
    } else { a = texture2D( lie, u ); h = texture2D( hide, u ); }
    vec2 n = a.rg * 2.0 - 1.0039; float deep = a.b * ${(255 / PRINT_LEVEL).toFixed(4)} - 1.0;
    n *= k.x / sqrt( max( 1.0 - dot( n, n ), 0.004 ) );                                    // the slope there, at this print's depth
    vec4 t = h / ( 1.004 - h ) * k.x; float sky = dot( 1.0 / ( 1.0 + t * t ), vec4( 0.25 ) );  // how much of the sky it sees
    float edge = dot( h, side ), sun = clamp( dot( vec3( n, 1.0 ), beam ) * inversesqrt( 1.0 + dot( n, n ) ), 0.0, 2.6 ) * smoothstep( edge - k.w, edge + k.w, k.z );
${LIGHT_IN.shown('deep', 'bare')}
    gl_FragColor = vec4( mix( vec3( 1.0 ), c, k.y * smoothstep( 0.04, 0.25 + 0.65 * bare, abs( deep ) ) ) * mix( vec3( 1.0 ), lit, k.y ) * 0.5, 1.0 );
  }`;
/** The same prints drawn from straight above into the picture of how far down the snow went (snowmap.ts): each its own depth, its edges broken as snow breaks, softer the older it is. */
const PRESS_VERT = `${INTO} attribute vec4 cell, press; varying vec2 u, at, per; varying vec4 g, box;
  void main() {
    vec3 w = ( instanceMatrix * vec4( position, 1.0 ) ).xyz; at = w.xz; g = press; u = cell.xy + vec2( uv.x, 1.0 - uv.y ) * cell.zw; box = vec4( uv, length( instanceMatrix[ 0 ].xyz ), length( instanceMatrix[ 2 ].xyz ) ); per = cell.zw / box.zw;
    gl_Position = press.x > 0.0 ? into( w.xz ) : vec4( 2.0, 2.0, 2.0, 1.0 );
  }`;
const PRESS_FRAG = `
  uniform sampler2D lie; varying vec2 u, at, per; varying vec4 g, box;
  float h21( vec2 v ) { v = fract( v * vec2( 123.34, 456.21 ) ); v += dot( v, v + 45.32 ); return fract( v.x * v.y ); }
  float vn( vec2 v ) { vec2 i = floor( v ), f = fract( v ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h21( i ), h21( i + vec2( 1.0, 0.0 ) ), f.x ), mix( h21( i + vec2( 0.0, 1.0 ) ), h21( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }
  void main() {
    // (g: how deep, how old, how loose the snow is.) Its outline wanders by as much as loose snow breaks away. (Deep down in loose snow a boot leaves no tread: each lug would run up the wall as a rib.)
    vec2 o = ( vec2( vn( at * 9.0 ), vn( at * 9.0 + 17.0 ) ) - 0.5 ) * 0.03 * g.z;
    float h = texture2D( lie, u + o * per, max( g.y * 2.6, g.z * ( 1.2 + 1.6 * smoothstep( 0.03, 0.1, g.x ) ) ) ).b * ${(255 / PRINT_LEVEL).toFixed(4)} - 1.0;
    vec2 e = min( box.xy, 1.0 - box.xy ) * box.zw; h *= smoothstep( 0.0, 0.02, min( e.x, e.y ) );
    float down = max( -h, 0.0 ), lump = vn( at * 33.0 + 5.0 ) - 0.5 + 0.5 * ( vn( at * 83.0 ) - 0.5 );
    down -= g.z * smoothstep( 0.7, 1.0, down ) * min( 0.25, 0.022 / g.x ) * ( 0.4 + lump ); // crumbs on its floor
    gl_FragColor = vec4( down * g.x, max( h, 0.0 ) * min( g.x, 0.12 ) * ( 1.0 + g.z * 0.9 * lump ), 0.0, 1.0 );
  }`;
/** Prints on the ground, all in one draw: what's there is made darker or lighter by how the light falls into them. */
export class Marks {
  readonly group = new THREE.Group();
  private mesh: THREE.InstancedMesh; private cell: THREE.InstancedBufferAttribute; private how: THREE.InstancedBufferAttribute;
  /** How much higher the ground is at a long print's tip and heel than its own plane there (metres); a small one lies flat. */
  private lift: THREE.InstancedBufferAttribute;
  /** How far down each goes into the snow itself (metres; 0: it lies flat), how old it is and how loose the snow, 0..1 each; and what draws them there (pressed.ts), if anyone does. */
  private press: THREE.InstancedBufferAttribute; readonly inks: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>; snow: Bearing | null = null;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private q2 = new THREE.Quaternion(); private up = new THREE.Vector3(0, 1, 0); private n = new THREE.Vector3(); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private c = new THREE.Color();

  /** `lumpy`: where the ground is trodden rough (yard3d.ts), and a print lies on the highest of what's under it. */
  constructor(tex: Textures, private height: (x: number, y: number) => number, max = 1500, private lumpy: (x: number, y: number) => boolean = () => false) {
    const geo = new THREE.PlaneGeometry(1, 1, 1, 2).rotateX(-Math.PI / 2), attr = (n = 4) => new THREE.InstancedBufferAttribute(new Float32Array(max * n), n), expo = { value: 1 };
    geo.setAttribute('cell', this.cell = attr()); geo.setAttribute('how', this.how = attr()); geo.setAttribute('lift', this.lift = attr(2)); geo.setAttribute('press', this.press = attr());
    const mat = new THREE.ShaderMaterial({
      lights: true, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor, // twice the colour drawn times what's there: under half darkens, over half lightens
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), lie: { value: tex.prints.lie }, hide: { value: tex.prints.hide }, fine: U.shine, expo, pressHere: P.here }, vertexShader: PRINT_VERT, fragmentShader: PRINT_FRAG,
    });
    const m = this.mesh = new THREE.InstancedMesh(geo, mat, max);
    m.setColorAt(0, this.c); m.count = 0; m.frustumCulled = false; m.renderOrder = 1;
    m.onBeforeRender = (r) => { expo.value = r.toneMappingExposure % 16; };
    this.group.add(m);
    this.inks = new THREE.InstancedMesh(geo, intoSnow({ lie: { value: tex.prints.lie } }, PRESS_VERT, PRESS_FRAG), 0); this.inks.instanceMatrix = m.instanceMatrix;
  }
  /** Where open water stands: nothing leaves a print on that. */
  afloat: ((x: number, y: number) => boolean) | null = null;
  clear() { this.mesh.count = 0; this.snow?.begin(); }
  /** A print at (x, y) tiles, `ang` the way it points (0 = east, clockwise over the map), `len` metres long, `dark` 0..1 how fresh; `left`: a left foot's. `into`: how deep it goes where snow is pushed down for real (metres), and `old`: how far the weather has softened it, 0..1. */
  add(kind: PrintKind, x: number, y: number, ang: number, len: number, dark: number, snow: boolean, left = false, into = 0, old = 0) {
    const m = this.mesh, i = m.count;
    if (i >= m.instanceMatrix.count || this.afloat?.(x, y)) return;
    // No two steps are quite alike: another boot, a little turned, and in deep snow a hole with its walls fallen in.
    let h = this.height(x, y); const e = 0.12, odd = hash2(Math.round(x * 16), Math.round(y * 16)) / 4294967296, deep = snow ? U.snow.value : 0;
    if (kind === 'boot') { ang += left ? -0.1 : 0.1; kind = odd * 1.6 < deep - 0.35 ? 'wade' : odd % 0.02 < 0.01 ? 'boot' : 'boot2'; } // toes out a little
    const { at: [u, v, w, t], long, deep: goes, tell = 0 }: PrintCell = PRINTS[kind], dot = len / long, W = PRINT_WIDE;
    this.n.set((this.height(x - e, y) - this.height(x + e, y)) / (2 * e * S), 1, (this.height(x, y - e) - this.height(x, y + e)) / (2 * e * S)).normalize();
    // The picture's top (−z once laid flat) points along the track.
    this.q.setFromUnitVectors(this.up, this.n).multiply(this.q2.setFromAxisAngle(this.up, -ang - Math.PI / 2 + (kind === 'drag' ? 0 : (odd - 0.5) * 0.16)));
    if (this.lumpy(x, y)) { const n = this.n, r = len * 0.36, at = h; for (let k = 0; k < 6; k++) { const dx = Math.cos(k * 1.047) * r, dz = Math.sin(k * 1.047) * r; h = Math.max(h, Math.min(at + 0.05, this.height(x + dx / S, y + dz / S) + (n.x * dx + n.z * dz) / n.y)); } }
    const N = this.n, end = (k: number) => { const dx = Math.cos(ang) * k, dz = Math.sin(ang) * k; return kind === 'drag' ? (this.height(x + dx / S, y + dz / S) - h + (N.x * dx + N.z * dz) / N.y) * N.y : 0; }; this.lift.setXY(i, end(t * dot / 2), end(-t * dot / 2));
    this.m.compose(this.p.set(x * S, h + (kind === 'drag' ? 0.03 : 0.012), y * S), this.q, this.s.set(w * dot, 1, t * dot));
    m.setMatrixAt(i, this.m);
    this.cell.setXYZW(i, (left ? u + w : u) / W, v / W, (left ? -w : w) / W, t / W);
    this.how.setXYZW(i, goes * long / PRINT_DEEP * (kind === 'scat' ? 1 : (snow ? 0.4 + 0.6 * deep : 0.2) * (0.4 + 0.75 * dark)), Math.min(1, dark * 2.2), snow ? 0.8 : 0.12, snow || kind === 'scat' ? 0 : 1 - 2.4 * tell);
    const down = into > 0.002 && this.snow ? Math.min(into, this.snow.take(x * S, y * S, Math.hypot(w, t) * dot * 0.42)) : 0; this.press.setXYZW(i, down, old, Math.min(1, down * 9), 0);
    m.setColorAt(i, snow ? this.c.setRGB(1 - tell, 1 - tell * 0.8, 1 - tell * 0.45) : kind === 'scat' ? this.c.setRGB(1 - dark * 0.68, 1 - dark * 0.74, 1 - dark * 0.8) : this.c.setRGB(1 - dark * 0.48 - tell * 0.6, 1 - dark * 0.52 - tell * 0.6, 1 - dark * 0.6 - tell * 0.6)); // trodden wet, darkest where the foot went deepest
    m.count++;
  }
  done() { const m = this.mesh; m.visible = m.count > 0; this.inks.count = m.count; for (const a of [m.instanceMatrix, m.instanceColor!, this.cell, this.how, this.lift, this.press]) { a.clearUpdateRanges(); a.addUpdateRange(0, m.count * a.itemSize); a.needsUpdate = true; } }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); this.inks.material.dispose(); }
}
