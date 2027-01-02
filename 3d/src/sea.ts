/**
 * The lake's own waves. Wind raises waves of every size at once, each running at the speed its size has in deep water, and how many there are of each is known from waves measured at sea
 * and on lakes (JONSWAP, Hasselmann and others 1973): that is what's added up here, some two thousand of them in each of three sizes, into pictures of how the water slopes, how far
 * it's shoved about and where its crests break. The lake is drawn with a net of corners that those move (`SEA_V`), lit by their slopes (`SEA`), and things afloat ride on them (`heightAt`).
 *
 * They run west, for every wind here comes from the east, and they've as far to grow as there's open water to the east of a place (`reach`): next to none under a sheltered shore, and the
 * most on the far side. What goes through the water (wake.ts) has waves of its own, laid over these in the same texture.
 *
 * The adding up is done on the graphics chip in two goes, first along one side of the picture and then the other (`ROWS`, `SUMS`), which comes to far fewer sums than wave by wave.
 * Looks only. For the pace's first three steps, and open water: otherwise the lake is a plane with painted ripples, as it always was.
 */
import * as THREE from 'three';
import { S, clamp, ease, rand } from './kit';
import type { Relief } from './land';
import { Wake, WAKE } from './wake';

const G = 9.81, TAU = Math.PI * 2;
/** How many metres across each of the three pictures is before it comes round again, and the longest and shortest waves it has (metres). */
export const SIZES = [47, 11.3, 2.9] as const, BANDS = [[47, 1.47], [1.47, 0.353], [0.353, 0.09]] as const;
/** So many waves each way: this many across the wind, and half of that along it (none run against it). */
const ACROSS = 64, ALONG = 32;
/** All of it comes round again after so many seconds. */
const ROUND = 256;
/** How far the wind has to blow over open water for the biggest waves it has here (metres on the map; the map is a country drawn small, and waves like these take ten times that), and how far that really is. */
const OPEN = 110, FETCH = 6000;
/** The wind over the lake, metres a second at ten metres up, by the weather's own 0..1: a clear day's breath 1.6, a windy day's 9, a blizzard's 12. */
export const knots = (wind: number) => 11.8 * wind;

/** How many turns a second (radians) a wave makes that goes round so often a metre (radians): deep water, and for the smallest the water's skin. */
export const turns = (k: number) => Math.sqrt(G * k + 7.4e-5 * k ** 3);
/** How much of the surface's ups and downs (m2) lies in the waves about one that goes (kx, kz) over the map, for each bit of kx and kz. `u`: the wind, m/s. */
export function raised(kx: number, kz: number, u: number): number {
  const k = Math.hypot(kx, kz), c = -kx / k; if (u < 0.3 || c <= 0) return 0;
  const w = Math.sqrt(G * k), peak = 22 * (G * G / (u * FETCH)) ** (1 / 3), a = 0.076 * (u * u / (FETCH * G)) ** 0.22, s = w < peak ? 0.07 : 0.09;
  const sharp = 3.3 ** Math.exp(-((w - peak) ** 2) / (2 * s * s * peak * peak)), E = a * G * G / w ** 5 * Math.exp(-1.25 * (peak / w) ** 4) * sharp;
  // The long ones run with the wind, the short ones more every which way.
  const close = w < peak * 1.3 ? 4 : 2, fan = close === 4 ? 1.1641 : 0.63662; // (each adds up to one all the way round: cos^8 and cos^2... over half a turn)
  return E * (G / (2 * w)) / k * (close === 4 ? c ** 8 : c * c) * fan;
}
/** A light air hardly lifts the water at all. */
export const roused = (u: number) => ease(0.4, 5, u);

/** How big the waves come at each corner of the relief's grid beside those on open water, 0..1: by how far the wind has blown over water to get there, from the east, and a little from either side. */
export function reach(R: Pick<Relief, 'grid' | 'n'>): Float32Array {
  const { grid, n } = R, m = grid.length / n, f = new Float32Array(grid.length), step = S / 2;
  for (let i = n - 1; i >= 0; i--) for (let j = 0; j < m; j++) {
    const k = j * n + i; if (grid[k] > -0.05) continue; // land
    if (i === n - 1) { f[k] = OPEN; continue; } // (the lake goes on over the edge of the map)
    const at = (d: number) => f[clamp(j + d, 0, m - 1) * n + i + 1];
    f[k] = Math.min(OPEN, step + (at(-2) + 2 * at(-1) + 2 * at(0) + 2 * at(1) + at(2)) / 8);
  }
  for (let k = 0; k < f.length; k++) f[k] = Math.sqrt(f[k] / OPEN);
  return f;
}

/** Which water is a pond: 1 there and on the land nearest it, 0 at the lake (the one that goes on over the edge of the map, or is as big), at the corners of the land's squares. */
export function ponds({ grid, n }: Pick<Relief, 'grid' | 'n'>): Float32Array {
  const m = grid.length / n, out = new Float32Array(grid.length).fill(-1), all: number[] = [], wet = (k: number) => grid[k] <= -0.05;
  const round = (k: number, f: (q: number) => void) => { const i = k % n, j = (k - i) / n; if (i) f(k - 1); if (i < n - 1) f(k + 1); if (j) f(k - n); if (j < m - 1) f(k + n); };
  for (let s = 0; s < grid.length; s++) {
    if (out[s] >= 0 || !wet(s)) continue; const body = [s]; let edge = false; out[s] = 0;
    for (let a = 0; a < body.length; a++) { const k = body[a], i = k % n; edge ||= i === 0 || i === n - 1 || k < n || k >= n * (m - 1); round(k, (q) => { if (out[q] < 0 && wet(q)) { out[q] = 0; body.push(q); } }); }
    const is = edge ? 0 : ease(6000, 3600, body.length); for (const k of body) { out[k] = is; all.push(k); } // (four corners to a tile)
  }
  for (let a = 0; a < all.length; a++) round(all[a], (q) => { if (out[q] < 0) { out[q] = out[all[a]]; all.push(q); } }); // the land goes by the water it's nearest to, so nothing blends over the water itself
  return out.map((v) => Math.max(0, v));
}

/** For the shaders of the lake: the pictures, whether they're on (x), how many steps their sides have (y), and what the smallest of ripples add to the roughness (z); and where the wakes lie (x, z), how far across that is, and how much of them shows. */
export const SEA_U = { uSea: { value: null as THREE.Texture | null }, uSeaIs: { value: new THREE.Vector4() }, uWake: WAKE };
const f = (x: number) => x.toFixed(4);
const SHARED = `uniform highp sampler2DArray uSea; uniform vec4 uSeaIs, uWake; varying vec2 vSea;
  // How high the water can stand over its level where it's so deep: waves break when they're as high as half of that, and the last of them run a little way up the stones.
  float stands(float depth) { return 0.5 * max(depth, 0.0) + 0.032 * smoothstep(-0.13, 0.02, depth) + 0.002; }
  // (Skim ice along the shore, before the freeze, holds them down.)
  float held(float depth, float skim) { return 1.0 - 0.85 * skim * smoothstep(1.3, 0.3, depth); }
  float waked(vec2 p) { vec2 d = abs(p - uWake.xy) / uWake.z; return uWake.w * (1.0 - smoothstep(0.38, 0.48, max(d.x, d.y))); }`;
/** For the corners: where the net is moved to. */
export const SEA_V = {
  pars: `${SHARED} uniform sampler2D uDepth; uniform vec2 uSize; uniform float uCreek, uSkim;`,
  main: `if (uSeaIs.x > 0.5 && uCreek < 0.5) {
      vec3 mid = modelMatrix[3].xyz; vec2 p = clamp(mid.xz + wpp.xz, vec2(-200.0), uSize + 200.0), uv = p / uSize; vSea = p;
      vec4 q = texture2D(uDepth, uv); float depth = uv == clamp(uv, 0.0, 1.0) ? (q.r * 255.0 - 32.0) / 255.0 * 4.0 : 3.0, apart = length(wpp.xz) * uSeaIs.w, H = stands(depth), big = q.b * held(depth, uSkim);
      vec4 d = textureLod(uSea, vec3(p / ${f(SIZES[0])}, 3.0), log2(max(apart * uSeaIs.y / ${f(SIZES[0])}, 1.0))); float y = d.y * big;
      float k = uWake.w > 0.0 ? waked(p) : 0.0; if (k > 0.0) y += k * textureLod(uSea, vec3(p / uWake.z, 4.0), log2(max(apart * uSeaIs.y / uWake.z, 1.0))).a;
      wpp.xyz = vec3(p - mid.xz + d.xz * big * smoothstep(0.05, 0.7, depth), H * tanh(y / H)).xzy; transformed = wpp.xyz;
    }`,
};
/** For the pixels: gives the slopes (`r`, turned over as the lake's shader has them), and sets how rough what's too small to see makes it, how high it stands, and its foam. */
export const SEA = {
  pars: `${SHARED}
    vec4 sea(float which, vec2 p, float size) { return texture(uSea, vec3(p / size, which)); }`,
  main: `float foamy = 0.0, white = 0.0, high = 0.0, curl = 0.0;
          if (waves) {
            // Three sizes of them, the smaller two turned a little so that they don't come round together. A gust ruffles the small ones at once; the big ones take the whole lake to grow.
            vec2 p = vSea; float big = texture2D(uDepth, uv).b * held(depth, uSkim), H = stands(depth), lane = mix(0.25 + 1.5 * gust, 0.6 + 0.8 * gust, uSkyWind), by = smoothstep(-0.05, 0.2, depth) * 0.75 + 0.25;
            vec4 d = sea(3.0, p, ${f(SIZES[0])}), s0 = sea(0.0, p, ${f(SIZES[0])}), s1 = sea(1.0, A * p, ${f(SIZES[1])}), s2 = sea(2.0, B * p, ${f(SIZES[2])}); s1.xy = s1.xy * A; s2.xy = s2.xy * B;
            vec3 k = vec3(big, sqrt(big) * lane * by, sqrt(sqrt(big)) * lane * by); high = d.y * k.x; float t = tanh(high / H); k.x *= 1.0 - t * t;
            curl = s0.z * k.x; r = -(s0.xy * k.x / max(1.0 - 0.8 * curl, 0.5) + s1.xy * k.y / max(1.0 - 0.6 * s1.z * k.y, 0.5) + s2.xy * k.z);
            vec3 left = max(vec3(s0.a - dot(s0.xy, s0.xy), s1.a - dot(s1.xy, s1.xy), s2.a - dot(s2.xy, s2.xy)), 0.0); wBlur = dot(left, k * k) * 0.5 + uSeaIs.z * k.z * k.z;
            foamy = d.a * smoothstep(0.3, 0.75, big) * smoothstep(0.35, 1.2, depth);
            // Where it's too shallow for a wave it breaks: a white line along the crest, all the way in.
            foamy = max(foamy, smoothstep(0.55, 1.0, t) * smoothstep(0.02, 0.07, high) * smoothstep(1.1, 0.35, depth) * smoothstep(-0.06, 0.02, depth) * 0.9);
            float w = uWake.w > 0.0 ? waked(p) : 0.0;
            if (w > 0.0) { vec4 v = sea(4.0, p, uWake.z); r -= v.xy * w * (0.3 + 0.7 * smoothstep(0.0, 0.3, depth)); foamy = max(foamy, v.z * w); high += v.a * w; }
            wBlur = sqrt(wBlur);
            // Just broken, foam is all white; then it opens into a net, whose strands thin till they're gone. It goes to and fro with the water it lies on.
            vec3 n = vec3(texture2D(uRipple, p * 0.53 + 0.3).b, texture2D(uRipple, B * p * 1.37).b, texture2D(uRipple, A * p * 4.1).b); float net = 1.0 - abs(dot(n, vec3(0.9, 0.7, 0.5)) - 1.05) * 2.0;
            white = smoothstep(0.0, 0.95, foamy * 1.5 - 0.75 + 0.65 * net * smoothstep(0.0, 0.35, foamy)) * (0.55 + 0.5 * n.z);
          }`,
};

const FULL = 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** First along one side. For every row of the picture and every wave's way along the other side: how high those waves together stand there, how they lean that way, how they bunch, and how far they shove. */
const ROWS = `layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1; layout(location = 2) out vec4 o2; uniform highp sampler2D waves; uniform float now, side; uniform vec3 sizes;
  void main() {
    ivec2 q = ivec2(gl_FragCoord.xy); float L = sizes[q.x / ${ALONG}], z = (float(q.y) + 0.5) / side; o0 = o1 = o2 = vec4(0.0);
    for (int j = 0; j < ${ACROSS}; j++) {
      vec4 s = texelFetch(waves, ivec2(q.x, j), 0); if (s.w <= 0.0) continue; float n = float(j - ${ACROSS / 2}), a = ${f(TAU)} * (fract(n * z) - fract(s.z * now)), kz = n * ${f(TAU)} / L;
      vec2 e = vec2(cos(a), sin(a)), h = vec2(s.x * e.x - s.y * e.y, s.x * e.y + s.y * e.x); o0 += vec4(h, kz * h); o1 += vec4(s.w * h, h / s.w); o2.xy += kz / s.w * h;
    }
  }`;
/** And then along the other: the slopes east and south, how the crests bunch, and the slopes' square (so the smaller copies know how rough what they've lost was); or (`shove`) how far it's moved, and the foam. */
const SUMS = `layout(location = 0) out vec4 o0; uniform highp sampler2D r0, r1, r2; uniform highp sampler2D froth; uniform float side, size; uniform int from; uniform bool shove;
  void main() {
    ivec2 q = ivec2(gl_FragCoord.xy); float x = gl_FragCoord.x / side; vec3 s = vec3(0.0);
    for (int i = 0; i < ${ALONG}; i++) {
      float n = float(i - ${ALONG}), a = ${f(TAU)} * fract(n * x), kx = n * ${f(TAU)} / size; vec2 e = vec2(cos(a), sin(a)); ivec2 at = ivec2(from + i, q.y); vec4 b = texelFetch(r1, at, 0);
      // (re: a * e; im: i * a * e)
      if (shove) { vec4 a0 = texelFetch(r0, at, 0), c = texelFetch(r2, at, 0); s += vec3(-kx * (b.z * e.y + b.w * e.x), a0.x * e.x - a0.y * e.y, -(c.x * e.y + c.y * e.x)); }
      else { vec4 a0 = texelFetch(r0, at, 0); s += vec3(-kx * (a0.x * e.y + a0.y * e.x), -(a0.z * e.y + a0.w * e.x), b.x * e.x - b.y * e.y); }
    }
    o0 = shove ? vec4(s, texelFetch(froth, q, 0).r) : vec4(s, dot(s.xy, s.xy));
  }`;
/** Foam, kept from one picture to the next: on the big waves' crests where they bunch till they break, drifting off behind with the wind and going; and what craft have churned up (wake.ts, a picture of its own in the same one). */
const FROTH = `layout(location = 0) out vec4 o0; uniform highp sampler2DArray sea; uniform highp sampler2D was; uniform float side, past, fresh, size; uniform vec4 churn[4]; uniform int churns;
  void main() {
    vec2 at = gl_FragCoord.xy / side; vec2 old = fresh > 0.5 ? vec2(0.0) : vec2(textureLod(was, at + vec2(0.25 * past / ${f(SIZES[0])}, 0.0), 0.0).r, 0.0);
    // (What's churned up spreads as it swirls about.)
    if (fresh < 0.5) { vec2 e = vec2(1.0 / side, 0.0); float g = textureLod(was, at, 0.0).g; old.y = mix(g, 0.25 * (textureLod(was, at + e.xy, 0.0).g + textureLod(was, at - e.xy, 0.0).g + textureLod(was, at + e.yx, 0.0).g + textureLod(was, at - e.yx, 0.0).g), min(1.4 * past * side * side / (size * size), 0.8)); }
    float crest = textureLod(sea, vec3(at, 0.0), 0.0).z; float c = max(old.x * exp(-past * 0.9) - past * 0.04, smoothstep(0.23, 0.38, crest)), w = max(old.y * exp(-past * 0.28) - past * 0.02, 0.0);
    for (int i = 0; i < churns; i++) { vec2 d = (fract(at - churn[i].xy / size + 0.5) - 0.5) * size; w = max(w, churn[i].w * exp(-dot(d, d) / (churn[i].z * churn[i].z))); }
    o0 = vec4(c, w, 0.0, 1.0);
  }`;
const shader = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader: FULL, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
const dots = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter } as const;

/** One of the big waves, as things afloat feel it. */
interface Big { kx: number; kz: number; a: number; at: number; w: number }
/** How finely the pictures and the net are made, by the pace step: steps a side, rings and spokes. */
const FINE = [[256, 250, 288], [256, 220, 256], [128, 150, 176]] as const;
/** The net's innermost ring, and its outermost (metres). */
const NEAR = 0.5, FAR = 900;

export class Sea {
  readonly wake = new Wake();
  on = false;
  /** How far the skim ice has got, 0..1 (`uSkim` in land.ts). */
  skim = 0;
  /** The net, its middle under the eye: rings of corners, each a little further off than the last. Nearest first, so a crest hides what's behind it. */
  net: THREE.BufferGeometry | null = null;
  private step = -1; private able: boolean | null = null; private side = 256; private fresh = true; private wind = -1; private since = 9; private clock = 0;
  private pic: THREE.WebGLArrayRenderTarget | null = null; private rows: THREE.WebGLRenderTarget | null = null; private froth: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget] | null = null;
  private chance: Float32Array; private of = new Float32Array(ALONG * 3 * ACROSS * 4); private waves = new THREE.DataTexture(this.of, ALONG * 3, ACROSS, THREE.RGBAFormat, THREE.FloatType); private big: Big[] = [];
  private uRows = { waves: { value: this.waves }, now: { value: 0 }, side: { value: 256 }, sizes: { value: new THREE.Vector3(...SIZES) } };
  private uSums = { r0: { value: null as THREE.Texture | null }, r1: { value: null as THREE.Texture | null }, r2: { value: null as THREE.Texture | null }, froth: { value: null as THREE.Texture | null }, side: this.uRows.side, size: { value: 1 }, from: { value: 0 }, shove: { value: false } };
  private uFroth = { sea: { value: null as THREE.Texture | null }, was: { value: null as THREE.Texture | null }, side: this.uRows.side, past: { value: 0 }, fresh: { value: 1 }, size: { value: 1 }, churn: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, churns: { value: 0 } };
  private passes = [shader(this.uRows, ROWS), shader(this.uSums, SUMS), shader(this.uFroth, FROTH)] as const;
  private tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), this.passes[0] as THREE.ShaderMaterial);
  private scene = new THREE.Scene(); private cam = new THREE.Camera();

  constructor(seed: number, private reach: Float32Array, private relief: Relief) {
    this.tri.frustumCulled = false; this.scene.add(this.tri);
    const r = rand(seed ^ 0x5ea); // each wave's own share of chance, which it keeps
    this.chance = Float32Array.from({ length: this.of.length / 2 }, () => Math.sqrt(-2 * Math.log(1 - r() * 0.9999)) * Math.cos(TAU * r()));
  }

  /** For the step of the pace (pace.ts) it's drawn at, and the lake open or not. True if that has turned it on or off. */
  set(r: THREE.WebGLRenderer, level: number, fast: boolean, open: boolean): boolean {
    this.able ??= r.extensions.has('EXT_color_buffer_float'); const step = !this.able || fast || level > 2 || !open ? -1 : level; if (step === this.step) return false;
    const was = this.on; this.step = step; this.on = step >= 0; this.drop();
    if (this.on) {
      const [n, rings, spokes] = FINE[step]; this.side = this.uRows.side.value = n; this.fresh = true; this.net = net(rings, spokes);
      this.pic = new THREE.WebGLArrayRenderTarget(n, n, 5, { ...dots, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 });
      this.rows = new THREE.WebGLRenderTarget(ALONG * 3, n, { ...dots, count: 3 });
      this.froth = [0, 1].map(() => new THREE.WebGLRenderTarget(n, n, { ...dots, format: THREE.RGFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping })) as [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
      SEA_U.uSea.value = this.pic.texture; SEA_U.uSeaIs.value.set(1, n, 0, Math.max(Math.log(FAR / NEAR) / rings, TAU / spokes)); this.wind = -1;
    } else { SEA_U.uSeaIs.value.x = 0; SEA_U.uSea.value = null; this.wake.still(); }
    return was !== this.on;
  }
  private drop() { this.net?.dispose(); this.net = null; this.pic?.dispose(); this.pic = null; this.rows?.dispose(); this.rows = null; for (const t of this.froth ?? []) t.dispose(); this.froth = null; }

  /** How big each wave is in so much wind. */
  private raise(wind: number) {
    this.wind = wind; this.since = 0; const u = knots(wind), k0 = roused(u), { of, chance } = this, big: Big[] = []; let fine = 0;
    for (let c = 0; c < 3; c++) {
      const d = TAU / SIZES[c], [long, short] = BANDS[c];
      for (let j = 0; j < ACROSS; j++) for (let i = 0; i < ALONG; i++) {
        const o = (j * ALONG * 3 + c * ALONG + i) * 4, kx = (i - ALONG) * d, kz = (j - ACROSS / 2) * d, k = Math.hypot(kx, kz), here = k >= TAU / long - 1e-6 && k < TAU / short, a = here ? k0 * Math.sqrt(raised(kx, kz, u)) * d : 0;
        // (Each comes round a whole number of times in ROUND seconds.)
        const w = Math.round(turns(k) * ROUND / TAU), x = a * chance[o / 2], y = a * chance[o / 2 + 1]; of[o] = x; of[o + 1] = y; of[o + 2] = w; of[o + 3] = here ? k : 0;
        if (!c && here) big.push({ kx, kz, a: Math.hypot(x, y), at: Math.atan2(y, x), w: w * TAU / ROUND });
      }
    }
    // What's shorter than the shortest here still roughens it: about as much for each doubling as the last of those did, down to where the water's skin smooths them out.
    for (const s of [0.07, 0.045, 0.028, 0.018]) fine += k0 * k0 * 0.5 * 0.0011 * u * (s > 0.03 ? 1 : 0.5);
    SEA_U.uSeaIs.value.z = fine * 0.5; this.waves.needsUpdate = true; this.big = big.sort((p, q) => q.a - p.a).slice(0, 120);
  }

  /** Nothing has been drawn of it yet. */
  get raw() { return this.fresh; }
  /** A frame's worth. `time`: U.time; `wind`: the weather's own, 0..1. */
  update(r: THREE.WebGLRenderer, dt: number, time: number, wind: number) {
    if (!this.on) return;
    this.since += dt; if (this.wind < 0 || Math.abs(wind - this.wind) > 0.004 && this.since > 0.2) this.raise(wind);
    this.clock = time % ROUND; const was = r.getRenderTarget(), auto = r.autoClear, { rows, pic } = this, [a, b] = this.froth!, U = this.uSums; r.autoClear = false;
    this.uRows.now.value = this.clock / ROUND; this.run(r, 0, rows!);
    U.r0.value = rows!.textures[0]; U.r1.value = rows!.textures[1]; U.r2.value = rows!.textures[2];
    pic!.texture.generateMipmaps = this.fresh; // (only once all of it is drawn; but the first time, three.js makes room for the smaller copies by this)
    const wake = this.wake.update(r, dt, this.side);
    U.shove.value = false; for (let c = 0; c < 3; c++) { U.size.value = SIZES[c]; U.from.value = c * ALONG; this.run(r, 1, pic!, c); pic!.texture.generateMipmaps = false; }
    const F = this.uFroth; F.sea.value = pic!.texture; F.was.value = a.texture; F.past.value = Math.min(dt, 0.1); F.fresh.value = this.fresh ? 1 : 0; F.size.value = WAKE.value.z || 1; F.churns.value = this.wake.churned(F.churn.value); this.run(r, 2, b); this.froth = [b, a];
    if (wake) this.wake.draw(r, pic!, 4, b.texture);
    U.shove.value = true; U.size.value = SIZES[0]; U.from.value = 0; U.froth.value = b.texture; pic!.texture.generateMipmaps = true; this.run(r, 1, pic!, 3);
    this.fresh = false; r.setRenderTarget(was); r.autoClear = auto;
  }
  private run(r: THREE.WebGLRenderer, which: 0 | 1 | 2, to: THREE.WebGLRenderTarget, layer = 0) { this.tri.material = this.passes[which]; r.setRenderTarget(to, layer); r.render(this.scene, this.cam); }

  /** How high the lake stands at a place (metres, over the map) beside its level: the big waves, without what goes through them. */
  heightAt(x: number, z: number): number {
    if (!this.on) return 0;
    const R = this.relief, i = clamp(Math.round(x / S * 2), 0, R.n - 1), j = clamp(Math.round(z / S * 2), 0, this.reach.length / R.n - 1), g = this.reach[j * R.n + i], depth = -R.grid[j * R.n + i]; if (!g) return 0;
    let y = 0; for (const b of this.big) y += b.a * Math.cos(b.kx * x + b.kz * z + b.at - b.w * this.clock);
    const H = 0.5 * Math.max(depth, 0) + 0.034; return H * Math.tanh(y * g * (1 - 0.85 * this.skim * (1 - ease(0.3, 1.3, depth))) / H);
  }
  /** Has the shaders made, which the graphics get on with by themselves while the rest of the world is put together. */
  ask(r: THREE.WebGLRenderer) {
    if (!r.extensions.has('EXT_color_buffer_float')) return;
    const was = r.getRenderTarget(), t = new THREE.WebGLRenderTarget(1, 1, dots); r.setRenderTarget(t); for (const m of this.passes) { this.tri.material = m; r.compile(this.scene, this.cam); } this.wake.ask(r); r.setRenderTarget(was); t.dispose();
  }
  /** The graphics card has forgotten what was drawn. */
  again() { this.fresh = true; this.wind = -1; this.wake.still(); }
  dispose() { if (this.pic && SEA_U.uSea.value === this.pic.texture) { SEA_U.uSea.value = null; SEA_U.uSeaIs.value.x = 0; } this.on = false; this.drop(); this.wake.dispose(); for (const m of this.passes) m.dispose(); this.tri.geometry.dispose(); this.waves.dispose(); }
}

function net(rings: number, spokes: number): THREE.BufferGeometry {
  const pos = new Float32Array((rings * spokes + 1) * 3), up = new Float32Array(pos.length), ix = new Uint32Array((rings - 1) * spokes * 6 + spokes * 3); let o = 0;
  for (let i = 0; i < rings; i++) { const r = NEAR * (FAR / NEAR) ** (i / (rings - 1)); for (let j = 0; j < spokes; j++) { const a = (j + (i & 1) * 0.5) / spokes * TAU, k = (1 + i * spokes + j) * 3; pos[k] = Math.cos(a) * r; pos[k + 2] = Math.sin(a) * r; } }
  for (let k = 1; k < up.length; k += 3) up[k] = 1;
  for (let j = 0; j < spokes; j++) { ix[o++] = 0; ix[o++] = 1 + (j + 1) % spokes; ix[o++] = 1 + j; }
  for (let i = 0; i < rings - 1; i++) for (let j = 0; j < spokes; j++) {
    const n = (j + 1) % spokes, a = 1 + i * spokes + j, b = 1 + i * spokes + n, c = a + spokes, d = b + spokes;
    if (i & 1) { ix.set([a, b, d, a, d, c], o); } else ix.set([a, b, c, b, d, c], o); o += 6;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(up, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), FAR + 2); return g;
}
