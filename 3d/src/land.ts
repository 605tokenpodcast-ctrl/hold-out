/**
 * The ground and the water: the map's own tiles and land heights (../../src/sim/world.ts) smoothed
 * into hills, shores, creek beds and a lake bed, plus the lake's surface, which skins over, freezes
 * and takes snow with the season.
 */
import * as THREE from 'three';
import { Tile, type World } from '../../src/sim/world';
import { Noise } from '../../src/game/art/noise';
import { S, U, patch, clamp, ease, mix } from './kit';
import type { Textures } from './paint';

const CHUNK = 16;
/** The ground is drawn after what stands on it, so what's hidden costs nothing. */
const GROUND = 5;

export const isLake = (t: number) => t === Tile.Water || t === Tile.Deep;

/** Steps to the nearest tile that passes `is`, up to `max` (8-way). */
function distance(w: number, h: number, is: (i: number) => boolean, max: number): Float32Array {
  const d = new Float32Array(w * h).fill(max);
  for (let i = 0; i < d.length; i++) if (is(i)) d[i] = 0;
  const relax = (i: number, x: number, y: number, dx: number, dy: number, c: number) => {
    const nx = x + dx, ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < w && ny < h) d[i] = Math.min(d[i], d[ny * w + nx] + c);
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; relax(i, x, y, -1, 0, 1); relax(i, x, y, 0, -1, 1); relax(i, x, y, -1, -1, 1.41); relax(i, x, y, 1, -1, 1.41); }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; relax(i, x, y, 1, 0, 1); relax(i, x, y, 0, 1, 1); relax(i, x, y, 1, 1, 1.41); relax(i, x, y, -1, 1, 1.41); }
  return d;
}

/** Height of the land in metres, worked out once per map. Kept free of the renderer so tests can check it. */
export class Relief {
  readonly w: number;
  readonly h: number;
  /** Heights on a half-tile grid, (2w + 1) x (2h + 1); and the creek's surface there. */
  readonly grid: Float32Array;
  readonly creek: Float32Array;
  readonly n: number;
  /** Steps to the nearest lake tile, up to 40. */
  readonly toLake: Float32Array;
  private bed: Float32Array;
  private bank: Float32Array;

  constructor(readonly world: World) {
    const { w, h, tiles } = world;
    this.w = w; this.h = h;
    let a = Float32Array.from({ length: w * h }, (_, i) => (isLake(tiles[i]) ? 0 : world.heights?.[i] ?? 1));
    for (let pass = 0; pass < 3; pass++) a = blur(a, w, h, 2);
    const toLake = this.toLake = distance(w, h, (i) => isLake(tiles[i]), 40), toLand = distance(w, h, (i) => !isLake(tiles[i]), 12);
    const noise = new Noise(world.seed ^ 0x3d);
    this.bed = new Float32Array(w * h); this.bank = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, t = tiles[i];
      if (isLake(t)) { this.bed[i] = this.bank[i] = -0.3 - 0.42 * Math.min(toLand[i], 9); continue; }
      const inland = ease(0.5, 6, toLake[i]);
      const roll = (noise.at(x / 5, y / 5) - 0.5) * 1.5 * inland;
      let v = 0.3 + 0.16 * Math.min(toLake[i], 3) + a[i] * 2.3 * inland + roll;
      if (t === Tile.Rock) v += 0.5 + noise.at(x / 1.7 + 9, y / 1.7) * 1.5;
      if (t === Tile.Bog) v -= 0.12;
      this.bank[i] = Math.max(0.25, v);
      this.bed[i] = t === Tile.Creek ? this.bank[i] - 0.85 : this.bank[i];
    }
    const n = this.n = w * 2 + 1, m = h * 2 + 1;
    this.grid = new Float32Array(n * m); this.creek = new Float32Array(n * m);
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const x = i / 2, y = j / 2, k = j * n + i;
      const bump = (noise.at(x * 0.9 + 31, y * 0.9) - 0.5) * 0.28;
      const v = this.sample(this.bed, x, y);
      this.grid[k] = v + bump * (v > 0.15 ? 1 : 0.3);
      this.creek[k] = this.sample(this.bank, x, y) - 0.38;
    }
  }
  /** Tile-centre values, blended between centres, at a point in tiles. */
  private sample(a: Float32Array, x: number, y: number): number {
    const fx = clamp(x - 0.5, 0, this.w - 1.001), fy = clamp(y - 0.5, 0, this.h - 1.001);
    const x0 = Math.floor(fx), y0 = Math.floor(fy), u = fx - x0, v = fy - y0, w = this.w;
    return mix(mix(a[y0 * w + x0], a[y0 * w + x0 + 1], u), mix(a[(y0 + 1) * w + x0], a[(y0 + 1) * w + x0 + 1], u), v);
  }
  /** The ground's height at a point in tiles (the lake bed under water). */
  at(x: number, y: number): number {
    const fx = clamp(x * 2, 0, this.n - 1.001), fy = clamp(y * 2, 0, this.h * 2 - 0.001);
    const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, g = this.grid, n = this.n, k = j * n + i;
    // The same two triangles the mesh draws, so feet stay on the ground.
    return u + v <= 1 ? g[k] + (g[k + 1] - g[k]) * u + (g[k + n] - g[k]) * v
      : g[k + n + 1] + (g[k + n] - g[k + n + 1]) * (1 - u) + (g[k + 1] - g[k + n + 1]) * (1 - v);
  }
  creekAt(x: number, y: number): number {
    const i = clamp(Math.round(x * 2), 0, this.n - 1), j = clamp(Math.round(y * 2), 0, this.h * 2);
    return this.creek[j * this.n + i];
  }
}

function blur(a: Float32Array, w: number, h: number, r: number): Float32Array<ArrayBuffer> {
  const run = (src: Float32Array, dx: number, dy: number) => {
    const out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0;
      for (let k = -r; k <= r; k++) s += src[clamp(y + dy * k, 0, h - 1) * w + clamp(x + dx * k, 0, w - 1)];
      out[y * w + x] = s / (r * 2 + 1);
    }
    return out;
  };
  return run(run(a, 1, 0), 0, 1);
}

const COL = {
  sand: '#a39271', rock: '#7d7a74', bog: '#5a5230', forest: '#5d5136', creek: '#6b6452', bed: '#5c5a45', deep: '#1d2f33',
  meadow: ['#5f6b36', '#74683f', '#80745a'],
};
/** Which of the four painted covers a tile wears: litter, turf, stone, gravel. */
const COVER: Record<number, 0 | 1 | 2 | 3> = { [Tile.Forest]: 0, [Tile.Meadow]: 1, [Tile.Bog]: 1, [Tile.Rock]: 2, [Tile.Sand]: 3, [Tile.Water]: 3, [Tile.Deep]: 3, [Tile.Creek]: 3 };

export class Land {
  readonly group = new THREE.Group();
  readonly relief: Relief;
  readonly ground: THREE.MeshLambertMaterial;
  private chunks: THREE.Mesh[] = [];
  /** The same chunk with a sixteenth of the triangles, for ground deep in the haze. */
  private coarse: THREE.BufferGeometry[] = []; private fine: THREE.BufferGeometry[] = [];
  private marks: THREE.DataTexture;
  private seasonNow = -1;
  readonly water: THREE.Mesh;
  creeks: THREE.Mesh | null = null;
  /** How deep in the trees' shade each tile is, 0..255. */
  readonly shade: Uint8Array;
  readonly wu = {
    uRipple: { value: null as THREE.Texture | null },
    uDepth: { value: null as THREE.Texture | null },
    uSize: { value: new THREE.Vector2() },
    /** 0 open water, 1 thin ice, 2 solid ice. */
    uIce: { value: 0 },
    uSky: { value: new THREE.Color('#9fb6c8') },
    uZen: { value: new THREE.Color('#4a78a8') },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunCol: { value: new THREE.Color(0, 0, 0) },
    /** #140: how much a moon is lighting the water tonight, 0..1 (none by day, at new moon or under cloud). */
    uMoonK: { value: 0 },
    uMarks: { value: null as THREE.Texture | null },
    uCreek: { value: 0 },
    /** The picture of the far shore in the water, how much it's used, and the screen's size in pixels. */
    uMirror: { value: null as THREE.Texture | null },
    uMirrorK: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
  };

  constructor(private world: World, tex: Textures) {
    const { w, h } = world;
    const R = this.relief = new Relief(world);
    this.shade = new Uint8Array(w * h);
    this.marks = new THREE.DataTexture(new Uint8Array(w * h * 4), w, h);
    this.marks.magFilter = this.marks.minFilter = THREE.LinearFilter;
    this.marks.needsUpdate = true;
    this.ground = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), {
      key: 'ground',
      uniforms: { uGrain: { value: tex.ground }, uLitter: { value: tex.litter }, uTurf: { value: tex.turf }, uStone: { value: tex.stone }, uGravel: { value: tex.gravel }, uMarks: { value: this.marks }, uSize: { value: new THREE.Vector2(w * S, h * S) } },
      vpars: 'attribute vec4 cover; varying vec4 vCover;', vmain: 'vCover = cover;',
      pars: `uniform sampler2D uGrain, uLitter, uTurf, uStone, uGravel, uMarks; uniform vec2 uSize; varying vec4 vCover; float gH; float gK; float gShade;
        vec4 cov(sampler2D t, vec2 p, float w) { return w > 0.01 ? texture2D(t, p) : vec4(0.4, 0.4, 0.4, 0.0); }`,
      color: `{
        float dist = distance(vWP, uEye), far = smoothstep(25.0, 80.0, dist);
        float g1 = texture2D(uGrain, vWP.xz * 0.19).r, g2 = texture2D(uGrain, vWP.zx * 0.047 + 0.3).r;
        vec3 n = normalize(vWN);
        float steep = smoothstep(0.88, 0.7, n.y);
        // Four covers, the one standing higher at each spot winning, so leaves lie on grass and pebbles poke through sand.
        vec2 p = vWP.xz * 0.52, turned = vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8);
        vec4 w = vCover; w.z = max(w.z, steep); w.xyw *= 1.0 - steep;
        vec4 a = cov(uLitter, p, w.x), b = cov(uTurf, turned * 1.1, w.y), c = cov(uStone, turned * 0.62, w.z), d = cov(uGravel, p * 0.9, w.w);
        vec4 hh = w * 1.6 + vec4(a.a, b.a, c.a, d.a) * 0.55 * step(0.01, w); float top = max(max(hh.x, hh.y), max(hh.z, hh.w)) - 0.22;
        w = max(hh - top, 0.0); w /= w.x + w.y + w.z + w.w;
        vec3 t = a.rgb * w.x + b.rgb * w.y + c.rgb * w.z + d.rgb * w.w;
        gH = a.a * w.x + b.a * w.y * 0.8 + c.a * w.z * 1.5 + d.a * w.w;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.16, 0.145), steep * 0.8);
        // The covers are painted round mid grey; broad patches of light and dark keep them from looking tiled.
        diffuseColor.rgb *= mix(vec3(dot(t, vec3(0.33))), t, 0.85) * t * 5.2 * (0.55 + g2 * 0.95);
        // Wet at the water's edge, and dark under it.
        float wet = 1.0 - smoothstep(0.0, 0.3, vWP.y);
        diffuseColor.rgb *= 1.0 - 0.5 * wet;
        vec4 mk = texture2D(uMarks, vWP.xz / uSize);
        gShade = mk.a * smoothstep(0.0, 0.3, vWP.y);
        float cover = 0.0; vec3 snow = vec3(0.0);
        // Snow settles in the hollows first, last on steep and under-the-trees ground.
        if (uSnow >= 0.02) {
        float lie = smoothstep(0.62, 0.3, vnoise(vWP.xz * 0.55) * 0.55 + g1 * 0.45 - (n.y - 0.9) * 1.2);
        cover = smoothstep(0.02, 0.3, uSnow * 1.35 - (1.0 - lie) * 0.35 - gH * 0.18 * (1.0 - far) - gShade * 0.12 - 0.05) * (1.0 - steep * 0.75);
        cover *= smoothstep(-0.06, 0.1, vWP.y);
        cover *= 1.0 - mk.b * 0.55 * (1.0 - smoothstep(0.7, 1.0, uSnow) * 0.6);
        snow = vec3(0.83, 0.885, 0.96) * (0.88 + 0.16 * g2 + 0.10 * (g1 - 0.5));
        // Needles and bark dropped on it under the trees.
        snow = mix(snow, vec3(0.16, 0.13, 0.09), gShade * 0.55 * smoothstep(0.6, 0.85, a.a * step(0.01, vCover.x)) * (1.0 - far));
        snow *= 1.0 - 0.4 * mk.r;
        }
        // #141: trodden ground (round camp, and the routes you walk most) is flattened to bare earth where no snow lies.
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.15, 0.105, 0.065) * (0.8 + 0.35 * g2), smoothstep(0.3, 0.75, mk.b + 0.3 * (g1 - 0.5)) * 0.8 * (1.0 - wet));
        diffuseColor.rgb = mix(diffuseColor.rgb, snow, cover);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.7, 0.75, 0.8), uRime * 0.35 * (1.0 - cover));
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.50, 0.53, 0.56), gShade * (1.0 - 0.35 * cover));
        gH = mix(gH, g1 * 1.1 + g2, cover); gK = (1.0 - smoothstep(7.0, 26.0, dist)) * mix(0.022, 0.03, cover);
      }`,
      // Relief from the covers' own heights, close by.
      bump: `if (gK > 0.001) {
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
        float det = dot(sx, r1); vec3 gr = sign(det) * (dFdx(gH) * r1 + dFdy(gH) * r2) * gK;
        normal = normalize(abs(det) * normal - gr);
      }`,
      // Snow glitters under a low light.
      glow: 'if (uSnow >= 0.4) { float sp = step(0.9975, h21(floor(vWP.xz * 26.0))) * (1.0 - smoothstep(6.0, 22.0, distance(vWP, uEye))); outgoingLight += sp * outgoingLight * (0.5 + 0.5 * sin(uTime * 2.0 + vWP.x * 40.0)) * 1.4; }',
    });
    this.wu.uRipple.value = tex.ripple;
    this.wu.uMarks.value = this.marks;
    this.wu.uSize.value.set(w * S, h * S);
    // The lake's depth, for its colour and its edge.
    const n = R.n, m = h * 2 + 1, dep = new Uint8Array(n * m);
    for (let i = 0; i < n * m; i++) dep[i] = clamp(-R.grid[i] / 4 * 255 + 32, 0, 255);
    const dt = new THREE.DataTexture(dep, n, m, THREE.RedFormat);
    dt.magFilter = dt.minFilter = THREE.LinearFilter; dt.unpackAlignment = 1; dt.needsUpdate = true;
    this.wu.uDepth.value = dt;

    const mat = this.waterMaterial('lake', 0);
    // A few quads a side, so its fog and light don't stretch over one giant triangle.
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(w * S + 400, h * S + 400, 24, 24).rotateX(-Math.PI / 2), mat);
    this.water.position.set(w * S / 2, 0, h * S / 2);
    this.water.receiveShadow = true;
    this.group.add(this.water);
    this.buildCreeks();
    this.buildGround();
    this.buildSkirt();
  }

  private waterMaterial(key: string, creek: number) {
    return patch(new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0x000000, transparent: true }), {
      key, uniforms: { ...this.wu, uSkyWind: U.wind, uCreek: { value: creek } },
      pars: 'uniform sampler2D uRipple, uDepth, uMarks; uniform vec2 uSize; uniform float uIce, uCreek, uSkyWind, uMirrorK, uMoonK; uniform vec3 uSky, uZen, uSunDir, uSunCol; uniform sampler2D uMirror; uniform vec2 uRes; vec3 wN; float wFres; float wOpen; vec3 wGlint;',
      color: `{
        vec2 uv = vWP.xz / uSize;
        float depth = uCreek > 0.5 ? 0.5 : (texture2D(uDepth, uv).r * 255.0 - 32.0) / 255.0 * 4.0;
        if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) depth = 3.0;
        vec2 flow = uCreek > 0.5 ? vec2(0.06, 0.22) : vec2(0.02, 0.012);
        vec2 r1 = texture2D(uRipple, vWP.xz * 0.11 + uTime * flow).rg - 0.5, r2 = texture2D(uRipple, vWP.zx * 0.043 - uTime * flow.yx * 0.6).rg - 0.5;
        float ice = uCreek > 0.5 ? step(1.5, uIce) : step(0.5, uIce);
        vec3 view = normalize(uEye - vWP);
        wOpen = 1.0 - ice;
        // Far off, the ripples blend into a sheen instead of stripes.
        float rough = (0.13 + 0.45 * uSkyWind) / (1.0 + distance(vWP, uEye) * 0.05);
        wN = normalize(vec3((r1.x + r2.x) * rough, 1.0, (r1.y + r2.y) * rough));
        wFres = 0.03 + 0.97 * pow(1.0 - max(0.0, dot(view, wN)), 5.0);
        vec3 shallow = vec3(0.10, 0.20, 0.19), deepc = vec3(0.008, 0.035, 0.055);
        vec3 water = mix(shallow, deepc, smoothstep(0.1, 2.4, depth));
        float edge = 1.0 - smoothstep(0.0, 0.17 + 0.05 * sin(uTime * 0.9 + vWP.x * 0.8 + vWP.z * 0.6), depth);
        water = mix(water, vec3(0.6, 0.66, 0.68), edge * 0.35 * (1.0 - ice));
        float a = mix(0.5, 0.97, smoothstep(0.0, 1.1, depth));
        diffuseColor.rgb = water; diffuseColor.a = a;
        if (ice > 0.5) {
        // Ice: dark glass while it's thin, milky in the shallows, then grey-white under wind-packed snow.
        float n1 = vnoise(vWP.xz * 0.35), n2 = vnoise(vWP.xz * 1.7 + 40.0);
        float crack = smoothstep(0.035, 0.0, abs(vnoise(vWP.xz * 0.22 + 3.0) - 0.5)) + 0.6 * smoothstep(0.03, 0.0, abs(vnoise(vWP.xz * 0.6 + 17.0) - 0.5));
        vec3 thin = mix(vec3(0.30, 0.38, 0.42), vec3(0.025, 0.05, 0.075), smoothstep(0.1, 1.3, depth)) + crack * 0.10;
        vec3 thick = mix(vec3(0.26, 0.37, 0.45), vec3(0.5, 0.6, 0.68), n1) + crack * 0.22;
        float drift = smoothstep(0.30, 0.62, n1 * 0.6 + n2 * 0.25 + (uSnow - 0.55) * 1.1);
        thick = mix(thick, vec3(0.83, 0.885, 0.96) * (0.92 + 0.1 * n2), drift);
        vec4 mk = texture2D(uMarks, uv);
        thick = mix(thick, vec3(0.30, 0.35, 0.34), mk.g * 0.85);
        thick *= 1.0 - 0.22 * mk.r;
        vec3 icec = uIce > 1.5 ? thick : thin;
        diffuseColor.rgb = icec; diffuseColor.a = uIce > 1.5 ? 1.0 : 0.93;
        wFres *= uIce > 1.5 ? 0.18 * (1.0 - drift) : 0.5;
        }
        if (uCreek > 0.5 && ice < 0.5) { diffuseColor.rgb += 0.10 * smoothstep(0.52, 0.8, r1.x + 0.5 + r2.y); diffuseColor.a = 0.82; }
      }`,
      glow: `{
        vec3 view = normalize(uEye - vWP), h = normalize(view + uSunDir);
        // The far shore's trees stand in the water as a dark band.
        vec3 back = reflect(-view, wN); float up = max(back.y, 0.0) + 0.05 * (vnoise(vWP.xz * 0.21) - 0.5);
        vec3 refl = mix(uSky * vec3(0.30, 0.34, 0.31), mix(uSky, uZen, smoothstep(0.05, 0.6, up)), mix(1.0, smoothstep(0.05, 0.17, up), wOpen));
        outgoingLight = mix(outgoingLight, refl, clamp(wFres, 0.0, 1.0) * (1.0 - uMirrorK * step(uCreek, 0.5)));
        wGlint = uSunCol * pow(max(0.0, dot(wN, h)), mix(60.0, 420.0, wOpen)) * mix(0.15, 2.2, wOpen);
        outgoingLight += wGlint;
        // #140: on a moonlit night the open water keeps a faint broad sheen toward the moon, so the shore edge reads.
        if (uMoonK > 0.01) outgoingLight += vec3(0.26, 0.33, 0.46) * uMoonK * (0.22 * clamp(wFres, 0.0, 1.0) + 0.55 * pow(max(0.0, dot(wN, h)), 10.0)) * (uIce > 0.5 ? 0.45 : 1.0);
        diffuseColor.a = max(diffuseColor.a, wFres);
      }`,
      // The real far shore, mirrored, broken up by the ripples.
      last: `if (uMirrorK > 0.01 && uCreek < 0.5) {
        vec2 q = gl_FragCoord.xy / uRes; float near = 1.0 / (1.0 + distance(vWP, uEye) * 0.03);
        q = vec2(1.0 - q.x, q.y) + vec2(wN.x, -abs(wN.z) * 1.6 - abs(wN.x) * 0.5) * 0.22 * near * mix(0.25, 1.0, wOpen);
        vec3 m = texture2D(uMirror, clamp(q, 0.002, 0.998)).rgb;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, m * 0.94 + min(wGlint, vec3(1.0)) * 0.6, clamp(wFres, 0.0, 1.0) * uMirrorK);
      }`,
    });
  }

  /** The creeks' running water, a hand below their banks. */
  private buildCreeks() {
    const { w, h, tiles } = this.world, R = this.relief, pos: number[] = [], idx: number[] = [], seen = new Map<number, number>();
    const vert = (i: number, j: number) => {
      const k = j * R.n + i, old = seen.get(k);
      if (old !== undefined) return old;
      seen.set(k, pos.length / 3); pos.push(i / 2 * S, R.creek[k], j / 2 * S);
      return pos.length / 3 - 1;
    };
    const near = (x: number, y: number) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < w && ny < h && tiles[ny * w + nx] === Tile.Creek) return true; } return false; };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (isLake(tiles[y * w + x]) || !near(x, y)) continue;
      for (let q = 0; q < 4; q++) {
        const i = x * 2 + (q & 1), j = y * 2 + (q >> 1);
        const a = vert(i, j), b = vert(i + 1, j), c = vert(i, j + 1), d = vert(i + 1, j + 1);
        idx.push(a, c, b, b, c, d);
      }
    }
    if (!idx.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setIndex(idx);
    this.creeks = new THREE.Mesh(g, this.waterMaterial('creek', 1));
    this.group.add(this.creeks);
  }

  private buildGround() {
    const R = this.relief, n = R.n, { w, h } = this.world;
    for (let cy = 0; cy < h; cy += CHUNK) for (let cx = 0; cx < w; cx += CHUNK) {
      const m = CHUNK * 2 + 1, pos = new Float32Array(m * m * 3), nor = new Float32Array(m * m * 3), idx: number[] = [];
      for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
        const gi = cx * 2 + i, gj = cy * 2 + j, k = (j * m + i) * 3;
        pos[k] = gi / 2 * S; pos[k + 1] = R.grid[gj * n + gi]; pos[k + 2] = gj / 2 * S;
        const l = R.grid[gj * n + Math.max(0, gi - 1)], r = R.grid[gj * n + Math.min(n - 1, gi + 1)];
        const u = R.grid[Math.max(0, gj - 1) * n + gi], d = R.grid[Math.min(h * 2, gj + 1) * n + gi];
        const nx = l - r, nz = u - d, ny = S, len = Math.hypot(nx, ny, nz);
        nor[k] = nx / len; nor[k + 1] = ny / len; nor[k + 2] = nz / len;
        if (i < m - 1 && j < m - 1) { const a = j * m + i; idx.push(a, a + m, a + 1, a + 1, a + m, a + m + 1); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(m * m * 3), 3));
      g.setAttribute('cover', new THREE.BufferAttribute(new Float32Array(m * m * 4), 4));
      g.setIndex(idx);
      const mesh = new THREE.Mesh(g, this.ground);
      mesh.receiveShadow = true; mesh.renderOrder = GROUND;
      mesh.userData = { cx, cy };
      const far = new THREE.BufferGeometry(), fx: number[] = [], q = 4;
      for (const [k, a] of Object.entries(g.attributes)) far.setAttribute(k, a);
      for (let j = 0; j < m - 1; j += q) for (let i = 0; i < m - 1; i += q) { const a = j * m + i; fx.push(a, a + m * q, a + q, a + q, a + m * q, a + m * q + q); }
      far.setIndex(fx); this.fine.push(g); this.coarse.push(far);
      this.chunks.push(mesh); this.group.add(mesh);
    }
  }

  /** Land past the edge of the map, so the world doesn't stop at a cliff: the rim carried outward and up. */
  private buildSkirt() {
    const { w, h } = this.world, R = this.relief, pos: number[] = [], col: number[] = [], idx: number[] = [];
    const rim: [number, number][] = [];
    for (let x = 0; x < w; x += 2) rim.push([x, 0]);
    for (let y = 0; y < h; y += 2) rim.push([w, y]);
    for (let x = w; x > 0; x -= 2) rim.push([x, h]);
    for (let y = h; y > 0; y -= 2) rim.push([0, y]);
    const c = new THREE.Color(COL.forest), rings = [0, 8, 24, 60];
    rim.forEach(([x, y]) => {
      const dx = x - w / 2, dy = y - h / 2, l = Math.max(Math.abs(dx), Math.abs(dy));
      rings.forEach((d) => {
        const k = 1 + d / l;
        pos.push((w / 2 + dx * k) * S, Math.max(0.6, R.at(x, y)) + d * 0.16 * (1.2 + Math.sin(x * 0.13 + y * 0.17)), (h / 2 + dy * k) * S);
        col.push(c.r, c.g, c.b);
      });
    });
    const q = rings.length, n = rim.length;
    for (let i = 0; i < n; i++) for (let j = 0; j < q - 1; j++) { const a = i * q + j, b = ((i + 1) % n) * q + j; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('cover', new THREE.Float32BufferAttribute(col.flatMap((_, i) => (i % 3 ? [] : [1, 0, 0, 0])), 4));
    g.setIndex(idx); g.computeVertexNormals();
    const skirt = new THREE.Mesh(g, this.ground); skirt.renderOrder = GROUND;
    this.group.add(skirt);
  }

  /** Ground whose every point lies further than `far` metres from here is drawn coarsely: it's all but one colour there. */
  detail(x: number, z: number, far: number) {
    const size = CHUNK * S;
    this.chunks.forEach((c, i) => {
      const { cx, cy } = c.userData as { cx: number; cy: number }, dx = Math.max(cx * S - x, 0, x - cx * S - size), dz = Math.max(cy * S - z, 0, z - cy * S - size);
      c.geometry = Math.hypot(dx, dz) > far ? this.coarse[i] : this.fine[i];
    });
  }

  /** Height of the land past the edge of the map (as buildSkirt lays it), at a point in tiles. */
  beyond(x: number, y: number): number {
    const { w, h } = this.world, dx = x - w / 2, dy = y - h / 2, k = Math.max(1, Math.abs(dx) / (w / 2), Math.abs(dy) / (h / 2));
    const ex = w / 2 + dx / k, ey = h / 2 + dy / k, l = Math.max(Math.abs(ex - w / 2), Math.abs(ey - h / 2));
    return Math.max(0.6, this.relief.at(ex, ey)) + (k - 1) * l * 0.16 * (1.2 + Math.sin(ex * 0.13 + ey * 0.17));
  }

  /** The land's colours for the season: meadows go green, gold, straw. Cheap to call; it works only on a change. */
  setSeason(day: number) {
    const s = day < 4 ? 0 : day < 12 ? 1 : 2;
    if (s === this.seasonNow) return;
    this.seasonNow = s;
    const { w, h, tiles } = this.world, R = this.relief;
    const c = (v: string) => new THREE.Color(v);
    const by: Record<number, THREE.Color> = {
      [Tile.Deep]: c(COL.deep), [Tile.Water]: c(COL.bed), [Tile.Sand]: c(COL.sand), [Tile.Meadow]: c(COL.meadow[s]),
      [Tile.Forest]: c(COL.forest), [Tile.Rock]: c(COL.rock), [Tile.Bog]: c(COL.bog), [Tile.Creek]: c(COL.creek),
    };
    const noise = new Noise(this.world.seed ^ 0x77), m = CHUNK * 2 + 1, litter = c('#7d5a2e');
    for (const ch of this.chunks) {
      const { cx, cy } = ch.userData as { cx: number; cy: number }, a = ch.geometry.attributes.color as THREE.BufferAttribute, p = a.array as Float32Array, cv = ch.geometry.attributes.cover as THREE.BufferAttribute, q = cv.array as Float32Array;
      q.fill(0);
      for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
        // Nudge the point a little, so colours meet along a ragged line instead of the tile grid.
        const x = cx + i / 2, y = cy + j / 2, jx = x + (noise.at(x * 1.3, y * 1.3 + 50) - 0.5) * 1.6, jy = y + (noise.at(x * 1.3 + 90, y * 1.3) - 0.5) * 1.6;
        let r = 0, g = 0, b = 0;
        for (const [ox, oy] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) {
          const t = tiles[clamp(Math.floor(jy + oy), 0, h - 1) * w + clamp(Math.floor(jx + ox), 0, w - 1)], k = by[t];
          q[(j * m + i) * 4 + COVER[t]] += 0.25;
          r += k.r / 4; g += k.g / 4; b += k.b / 4;
        }
        const v = noise.at(x * 0.35 + 7, y * 0.35), f = 0.75 + v * 0.5, l = ease(0.52, 0.75, noise.at(x * 0.6 + 200, y * 0.6)) * (R.at(x, y) > 0.4 ? 0.45 : 0);
        const k = (j * m + i) * 3;
        p[k] = mix(r * f, litter.r, l); p[k + 1] = mix(g * f, litter.g, l); p[k + 2] = mix(b * f, litter.b, l);
      }
      a.needsUpdate = true; cv.needsUpdate = true;
    }
  }

  /** Paths you've packed (r), slush under the snow (g) and trodden camp ground (b), 0..1 per tile. */
  setMarks(fill: (put: (x: number, y: number, c: 0 | 1 | 2, v: number) => void) => void) {
    const d = this.marks.image.data as Uint8Array, w = this.world.w, h = this.world.h;
    for (let i = 0; i < w * h; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 0; d[i * 4 + 3] = this.shade[i]; }
    fill((x, y, c, v) => { if (x >= 0 && y >= 0 && x < w && y < h) { const i = (y * w + x) * 4 + c; d[i] = Math.max(d[i], v * 255); } });
    this.marks.needsUpdate = true;
  }

  setIce(state: 'open' | 'thin' | 'solid') { this.wu.uIce.value = state === 'open' ? 0 : state === 'thin' ? 1 : 2; }

  /** Where feet go at a point (tiles): the ground, or the ice once the lake has frozen. */
  floor(x: number, y: number, frozen: boolean): number {
    const v = this.relief.at(x, y);
    if (!frozen) return v;
    const t = this.world.tiles[clamp(Math.floor(y), 0, this.world.h - 1) * this.world.w + clamp(Math.floor(x), 0, this.world.w - 1)];
    return t === Tile.Creek ? Math.max(v, this.relief.creekAt(x, y)) : Math.max(v, 0.01);
  }

  dispose() {
    this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
    for (const g of [...this.fine, ...this.coarse]) g.dispose();
    this.marks.dispose(); this.wu.uDepth.value?.dispose(); this.ground.dispose();
  }
}
