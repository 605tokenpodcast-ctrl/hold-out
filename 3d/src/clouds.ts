/**
 * The clouds. They have a shape in all three directions: a layer of the air some way up is full or empty of cloud from place to place (`MODEL`), and the light in it is worked
 * out by going along each line of sight, asking at every step how much cloud there is and how much of the sun comes through what lies between (`MARCH`). So they hide one another and
 * the mountains, have flat grey undersides and bright heads, glow at the edges before the sun, are lit from below as it sets, drift on the wind and change as they go.
 *
 * That's far too much work to do for every dot of every picture. But clouds are a kilometre up and more: you can't walk round them. So the whole sky is worked out once in a second or two, a
 * strip a frame, as a picture of the half ball overhead (a `Key`), and what's shown is the last two, each moved on by as far as the wind has blown since it was begun, the older one
 * fading into the newer. The cost is the same small one every frame, and the same clouds can throw their shadows on the land (`shade`, for sunshade.ts and the mountains in sky.ts).
 *
 * How they're made: Schneider and Vos, "The Real-time Volumetric Cloudscapes of Horizon Zero Dawn" (2015), for shapes out of two noises; Wrenninge, Kulla and Lundqvist,
 * "Oz: The Great and Volumetric" (2013), for light that's scattered many times; Hillaire, "Physically Based Sky, Atmosphere and Cloud Rendering in Frostbite" (2016). The noises and the high ice clouds are made by ../art/clouds.py.
 */
import * as THREE from 'three';
import type { Weather } from '../../src/sim/climate';
import { hashXY } from '../../src/game/art/noise';
import { photo } from './photos';
import { once } from './paint';
import { NEAR, SHADE, WIDE } from './sunshade';

/**
 * The clouds of a time: how high their undersides are and how deep they are (metres), how much of the sky they take (0 none, 1 and over all of it), whether they're heaps (0) or a sheet (1), how wide a heap
 * is (metres), how ragged, how thick to look through (per metre), and how much high ice cloud there is over them, 0..1.
 */
export interface Kind { base: number; deep: number; cover: number; even: number; size: number; ragged: number; dense: number; high: number }
const K = (base: number, deep: number, cover: number, even: number, size: number, ragged: number, dense: number, high: number): Kind => ({ base, deep, cover, even, size, ragged, dense, high });
export const blended = (a: Kind, b: Kind, t: number): Kind => { const o = { ...a }; for (const k of Object.keys(o) as (keyof Kind)[]) o[k] += (b[k] - o[k]) * t; return o; };

/** The clouds of a day: high wisps, small heaps or next to nothing when it's clear, big or broken ones on the wind, a whole ceiling otherwise. */
export function cloudsFor(seed: number, day: number, w: Weather): Kind {
  const h = hashXY(day, 77, seed) / 4294967296, r = hashXY(day, 78, seed) / 4294967296;
  if (w === 'clear') return h < 0.36 ? K(1700, 450, 0, 0, 1000, 0.6, 0.05, 0.5 + r * 0.5) : h < 0.84 ? K(1300 + 500 * r, 520 + 300 * r, 0.30 + 0.14 * r, 0, 850 + 450 * r, 0.6, 0.05, 0.35 * r) : K(1700, 450, 0.18, 0, 900, 0.6, 0.05, 0.25 * r);
  if (w === 'wind') return h < 0.55 ? K(1250, 1200 + 500 * r, 0.50 + 0.08 * r, 0, 1900, 0.60, 0.045, 0.3 * r) : K(1450, 520, 0.70 + 0.08 * r, 0.6, 1400, 0.5, 0.03, 0.2);
  if (w === 'overcast') return K(1150, 900, 1.15 + 0.1 * r, 1, 3600, 0.70, 0.0078, 0);
  return w === 'rain' ? K(850, 1100, 1.15, 1, 3000, 0.60, 0.011, 0) : K(700, 900, 1.15, 1, 2800, 0.50, 0.010, 0);
}
/** Small heaps come with the warmth of the day and are mostly gone by night. */
export const grown = (hour: number, noon = 14) => { const x = 1 - Math.abs(((hour - noon + 36) % 24) - 12) / 12, t = Math.min(1, Math.max(0, (x - 0.35) / 0.4)); return 0.55 + 0.45 * t * t * (3 - 2 * t); };

const SIDE = 128;
/** The two noises, one in each colour: soft lumps, which say where there are clouds, and heads of cauliflower, which shape them. Without the picture, plain lumps made here. */
function shapes(): THREE.Data3DTexture {
  const im = photo('cloud'), n = im ? SIDE : 32, out = new Uint8Array(n * n * n * 2);
  if (im) {
    // In the picture they're cut in slices, sixteen in a row and eight rows of each.
    const c = document.createElement('canvas'); c.width = 16 * n; c.height = 16 * n; const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, 16 * n, 16 * n).data;
    for (let k = 0; k < 2; k++) for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let i = 0, from = (((k * 8 + (z >> 4)) * n + y) * 16 * n + (z & 15) * n) * 4, to = (z * n + y) * n * 2 + k; i < n; i++, from += 4, to += 2) out[to] = d[from];
  } else {
    const at = (m: number, k: number, x: number, y: number, z: number) => hashXY(x % m + (y % m) * 64, z % m + k * 64, 9) / 4294967296, e = (t: number) => t * t * (3 - 2 * t);
    for (let k = 0; k < 2; k++) for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let v = 0; for (const [m, w] of [[4, 0.65], [8, 0.35]]) { const f = m / n, a = x * f, b = y * f, c = z * f, i = Math.floor(a), j = Math.floor(b), l = Math.floor(c); for (let q = 0; q < 8; q++) v += w * at(m, k, i + (q & 1), j + (q >> 1 & 1), l + (q >> 2)) * (q & 1 ? e(a - i) : 1 - e(a - i)) * (q & 2 ? e(b - j) : 1 - e(b - j)) * (q & 4 ? e(c - l) : 1 - e(c - l)); }
      out[((z * n + y) * n + x) * 2 + k] = 255 * Math.min(1, Math.max(0, (v - 0.5) * 1.8 + 0.5));
    }
  }
  const t = new THREE.Data3DTexture(out, n, n, n); t.format = THREE.RGFormat; t.unpackAlignment = 1; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
/** The high ice clouds, seen from under. */
function streaks(): THREE.Texture {
  const im = photo('cirrus'), t = im ? new THREE.Texture(im) : new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = im ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.generateMipmaps = !!im; t.anisotropy = 4; t.needsUpdate = true; return t;
}
export const cloudShapes = () => photo('cloud') ? once('cloud', shapes) : shapes();

/** The earth's half width, m: a flat layer of cloud comes down to the skyline some way off. */
const EARTH = 6371000;
/** How far off clouds are looked for, m. */
const FAR = 60000;
/** Where the clouds are. `p`: metres from the middle of the map (x, z) and over the lake (y). */
export const MODEL = `
  uniform highp sampler3D shape; uniform vec4 kindA, kindB; uniform vec3 blown; uniform vec2 aged; // (kindA: base, deep, cover, even; kindB: size, ragged, dense; blown: how far the wind has taken them, in noises, and how much one is to a metre; aged: how far they've changed)
  float part(float x, float a, float b) { return clamp((x - a) / (b - a), 0.0, 1.0); }
  float height(vec3 p) { return p.y + dot(p.xz, p.xz) / ${(2 * EARTH).toFixed(1)}; }
  float reach(float up, float h) { return h * 2.0 / (up + sqrt(up * up + h * ${(2 / EARTH).toExponential(6)})); }
  /** How much cloud there is somewhere, 0..1. \`high\`: its height; \`lod\`: how coarsely to look; \`fine\`: with its small shapes. */
  float cloud(vec3 p, float high, float lod, bool fine) {
    float h = (high - kindA.x) / kindA.y; if (h < 0.0 || h > 1.0) return 0.0;
    // Where they stand: heaps, more of them in some parts of the sky than in others.
    vec2 u = p.xz * blown.z - blown.xy; float a = textureLod(shape, vec3(u.x, 0.13 + aged.x, u.y), lod).r; vec2 q = mat2(0.8, -0.6, 0.6, 0.8) * u * 0.29 + 0.37; float b = textureLod(shape, vec3(q.x, 0.61 + aged.x * 0.4, q.y), lod).r;
    float here = part(a * 0.62 + b * 0.52 - 0.07, 1.0 - kindA.z, 1.0 - kindA.z + mix(0.42, 0.75, kindA.w)); if (here <= 0.0) return 0.0;
    // A heap is flat below and domed above, tallest in its middle; a sheet hangs lower here and there.
    float heap = min(here * 1.15 - pow(h, 1.35), 0.55), sheet = 0.62 * smoothstep(0.0, 0.5, here) * (1.0 - smoothstep(0.55, 1.0, h)) * smoothstep(0.0, 0.35, h - 0.45 * (1.0 - b)), d = mix(heap, sheet, kindA.w); if (d <= 0.0) return 0.0;
    // Its heads, each of smaller ones, always rising and turning over; it leans a little on the wind.
    vec3 n = vec3(u.x * 4.0 + h * 0.12, high / kindB.x - aged.y, u.y * 4.0); float big = textureLod(shape, n * 0.5, lod).g, off = 1.0 - big;
    if (fine) {
      float small = 1.0 - textureLod(shape, vec3(n.x + 0.3, n.y - aged.y * 1.5, n.z) * 1.9 + big * 0.05, lod).g; off = off * 0.70 + 0.30 * small;
      if (lod < 0.5) off += (0.5 - textureLod(shape, vec3(n.x, n.y - aged.y * 2.5, n.z + 0.7) * 6.3 + small * 0.08, lod * 2.0).g) * 0.20 * (1.0 - lod * 2.0);
    }
    d -= off * kindB.y * mix(0.42, 1.0, smoothstep(0.0, 0.25, h)); d += max(kindA.z - 1.0, 0.0) * 1.3 * smoothstep(0.1, 0.35, h) * (1.0 - smoothstep(0.55, 0.9, h)); // (more than over all of it: thick enough to have no holes)
    return smoothstep(0.0, fine ? 0.13 : 0.32, d) * smoothstep(0.0, mix(0.09, 0.02, kindA.w), h - 0.10 * off * (1.0 - kindA.w)) * mix(0.55, 1.0, h);
  }`;

/**
 * What comes to the eye from one way: the sun's light off the clouds (x), the sky's (y), how much of what's behind they hide (z) and how far off they are, km (w), the first two and the last
 * times the third. `sun` comes to 1 for a white wall square to it, and the sky's for one in the open.
 */
const MARCH = `
  uniform vec3 sun; uniform vec2 from; uniform float steps;
  float toSun(vec3 p, float lod, float n) { // (n, 0..1: how far along each stretch to look, another for every step: that, and the far ones' softer edges, or they'd show as rings)
    float sum = 0.0, s = kindA.y * 0.045 + 14.0, at = 0.0;
    for (int i = 0; i < 7; i++) { vec3 q = p + sun * (at + s * (0.3 + 0.4 * n)); sum += cloud(q, height(q), lod + float(i) * 0.45, i < 3) * s; at += s; s *= 1.62; }
    return sum * kindB.z;
  }
  float onward(float c, float g) { float k = 1.0 + g * g - 2.0 * g * c; return (1.0 - g * g) / (k * sqrt(k)); } // (Henyey and Greenstein's share of the light that goes on this way, 1 if it went every way alike)
  vec4 march(vec3 v, float start) {
    float t = reach(v.y, kindA.x), end = min(reach(v.y, kindA.x + kindA.y), ${FAR.toFixed(1)}); if (t > end || kindA.z < 0.03) return vec4(0.0);
    float left = 1.0, c = dot(v, sun), wide = max((end - t) / steps, 35.0); vec4 got = vec4(0.0);
    // Light that has been turned aside once goes mostly on; more than once, deeper and every way.
    vec3 way = vec3(mix(onward(c, 0.78), onward(c, -0.18), 0.45) * 0.62, mix(onward(c, 0.40), onward(c, -0.10), 0.5) * 0.46, mix(onward(c, 0.18), 1.0, 0.5) * 0.34);
    t += wide * start;
    for (int i = 0; i < 220; i++) {
      if (t > end || left < 0.012) break;
      vec3 p = v * t; float high = height(p), lod = clamp(log2(t / 9000.0), 0.0, 3.0), on = min(wide, max(22.0, t * 0.006)); p.xz += from;
      float d = cloud(p, high, lod, true); if (d > 0.0) {
        on *= 0.8; float thick = d * kindB.z, n = fract(start + float(i) * 0.618034), od = toSun(p, lod, n), h = (high - kindA.x) / kindA.y, through = exp(-thick * on), w = left * (1.0 - through);
        float lit = dot(way, exp(-od * vec3(1.0, 0.30, 0.075))) * mix(1.0 - 0.35 * exp(-thick * 60.0), 1.0, 0.5 + 0.5 * c);
        float u1 = kindA.y * (0.10 + 0.12 * n), u2 = kindA.y * (0.32 + 0.16 * n), over = cloud(p + vec3(0.0, u1, 0.0), high + u1, lod + 1.0, false) + cloud(p + vec3(0.0, u2, 0.0), high + u2, lod + 2.0, false);
        got += w * vec4(lit, mix(mix(0.52, 0.30, kindA.w), 1.0, exp(-over * kindB.z * kindA.y * mix(0.05, 0.10, kindA.w))) * mix(0.72, 1.0, h), 1.0, t * 0.001); left *= through;
      }
      t += on;
    }
    return got;
  }`;

/** What the sky's shaders share: the last two pictures of the clouds and how far they've blown since each, how the clouds' light looks on screen, and the high ice clouds. */
export const SKY = {
  cloudA: { value: null as THREE.Texture | null }, cloudB: { value: null as THREE.Texture | null }, cloudT: { value: 0 }, cloudGo: { value: new THREE.Vector4() }, cloudMid: { value: 1500 },
  cloudTone: { value: null as THREE.Texture | null }, cloudAir: { value: 45 },
  cirrus: { value: null as THREE.Texture | null }, cirrusAt: { value: new THREE.Vector3() }, cirrusCol: { value: new THREE.Vector3(1, 1, 1) },
};
/** The clouds' light on screen is looked up by the roots of the sun's and the sky's shares. */
const TONE_W = 24, TONE_H = 16, MOST = [4, 1.6];

/** For shaders: `clouds(v)`, their colour on screen (rgb) and how much they hide (a), \`v\` the way there; and \`shadeOf\`. */
export const CLOUDS = `
  uniform sampler2D cloudA, cloudB, cloudTone, cirrus; uniform float cloudT, cloudMid, cloudAir; uniform vec4 cloudGo; uniform vec3 cirrusAt, cirrusCol;
  vec2 skySpot(vec3 v) { return vec2(atan(v.z, v.x) / 6.2831853, sqrt(max(v.y, 0.0))); }
  // Where this bit of cloud was when the picture was begun: as far off as what's seen there now.
  vec4 cloudWas(sampler2D key, vec3 v, vec2 go) {
    vec4 c = textureLod(key, skySpot(v), 0.0); if (go == vec2(0.0)) return c;
    float up = max(v.y, 0.0), d = c.z > 0.05 ? c.w / c.z * 1000.0 : cloudMid * 2.0 / (up + sqrt(up * up + cloudMid * ${(2 / EARTH).toExponential(6)})); vec3 w = v * d; w.xz -= go; return textureLod(key, skySpot(normalize(w)), 0.0);
  }
  vec4 cloudLight(vec3 v) { vec4 a = cloudWas(cloudA, v, cloudGo.xy); return cloudT > 0.0 ? mix(a, cloudWas(cloudB, v, cloudGo.zw), cloudT) : a; }
  // Ice clouds, five miles up: too thin to have sides.
  float iceCloud(vec3 v) {
    if (cirrusAt.z <= 0.0 || v.y < 0.02) return 0.0; vec2 p = v.xz / (v.y + 0.08) * 0.21;
    float a = texture2D(cirrus, p + cirrusAt.xy).r, b = texture2D(cirrus, mat2(0.94, 0.34, -0.34, 0.94) * p * 0.43 + cirrusAt.xy * 0.43 + 0.4).r;
    return cirrusAt.z * clamp(a * (0.45 + 1.1 * b) + b * 0.35, 0.0, 1.0) * smoothstep(0.03, 0.22, v.y);
  }
  vec4 cloudShown(vec4 k) { if (k.z < 0.004) return vec4(0.0); vec2 l = sqrt(clamp(k.xy / k.z / vec2(${MOST.map((v) => v.toFixed(2)).join(', ')}), 0.0, 1.0)) * vec2(${((TONE_W - 1) / TONE_W).toFixed(6)}, ${((TONE_H - 1) / TONE_H).toFixed(6)}) + vec2(${(0.5 / TONE_W).toFixed(6)}, ${(0.5 / TONE_H).toFixed(6)}); return vec4(textureLod(cloudTone, l, 0.0).rgb, min(k.z, 1.0) * exp(-k.w / k.z / cloudAir)); }
  // The two together, laid one over the other. (And how far off the nearer is, km.)
  float gCloudKm = 999.0;
  vec4 clouds(vec3 v) { vec4 k = cloudLight(v), c = cloudShown(k); if (k.z > 0.004) gCloudKm = k.w / k.z; float i = iceCloud(v) * (1.0 - c.a), a = c.a + i; return a > 0.0 ? vec4((c.rgb * c.a + cirrusCol * i) / a, a) : vec4(0.0); }`;

/** A picture of the whole sky's clouds: along is the way round (atan(z, x)), up the root of the height. And how they were when it was begun. */
interface Key { rt: THREE.WebGLRenderTarget; x: number; z: number }
/**
 * How many dots a picture of the sky has, in how many strips it's drawn, and how many steps are taken through the cloud, by the pace step. From the third step on
 * (where phones begin) a picture is spread over some four times as many frames as on the first two: a strip for each frame took a quarter of all the drawing there,
 * and between two pictures the clouds are moved on by the wind all the same.
 */
export const SIZES = [[3072, 768, 72, 96], [2048, 512, 64, 96], [2048, 512, 400, 80], [1024, 256, 320, 72], [1024, 256, 320, 64], [1024, 256, 400, 56], [768, 192, 400, 48]] as const;
/** The quick one a run starts with, and after time has jumped. */
const QUICK = [512, 128] as const;
const FLAT = 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** For the lake's painted mirror: the clouds in few dots, read back. */
export const FEW = [256, 48] as const;
const SHADES = 64;

export class CloudSky {
  private shape = cloudShapes(); private high = streaks();
  private older: Key | null = null; private newer: Key | null = null; private next: Key | null = null; private spare: THREE.WebGLRenderTarget | null = null; private strip = 0; private want: readonly number[] = SIZES[1]; private sizeOf: readonly number[] = SIZES[1];
  /** How far the newer picture had come in when the next was begun over again. */
  private shown = 0;
  private went = new THREE.Vector2(); private minute = NaN; private frames = 0; private shadeAt = new THREE.Vector2(); private stale = true; private mid = 160;
  private live = { shape: { value: this.shape as THREE.Texture }, kindA: { value: new THREE.Vector4() }, kindB: { value: new THREE.Vector4() }, blown: { value: new THREE.Vector3() }, aged: { value: new THREE.Vector2() }, sun: { value: new THREE.Vector3(0, 1, 0) }, from: { value: new THREE.Vector2() } };
  private then = { shape: this.live.shape, kindA: { value: new THREE.Vector4() }, kindB: { value: new THREE.Vector4() }, blown: { value: new THREE.Vector3() }, aged: { value: new THREE.Vector2() }, sun: { value: new THREE.Vector3(0, 1, 0) }, from: { value: new THREE.Vector2() }, steps: { value: 96 }, size: { value: new THREE.Vector2() }, turn: { value: 0 } };
  private pass = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string) => new THREE.ShaderMaterial({ uniforms, vertexShader: FLAT, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false });
  private draw = this.pass(this.then, `${MODEL} ${MARCH} uniform vec2 size; uniform float turn;
    void main() {
      vec2 at = gl_FragCoord.xy / size; float a = at.x * 6.2831853, up = at.y * at.y, flat1 = sqrt(1.0 - up * up);
      gl_FragColor = march(vec3(cos(a) * flat1, up, sin(a) * flat1), fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * turn, vec2(0.06711056, 0.00583715)))));
    }`);
  private cast = this.pass(this.live, `${MODEL} uniform vec3 sun;
    float past(vec2 p, float lod) { float sum = 0.0, s = kindA.y / 10.0; if (kindA.z < 0.03) return 1.0; vec2 way = sun.xz / sun.y; for (int i = 0; i < 10; i++) { float h = kindA.x + s * (float(i) + 0.5); sum += cloud(vec3(p.x + way.x * h, h, p.y + way.y * h), h, lod, lod < 2.0); } return exp(-sum * s / sun.y * kindB.z); }
    void main() { vec2 at = gl_FragCoord.xy / ${SHADES.toFixed(1)} - 0.5; gl_FragColor = vec4(past(at * ${NEAR.toFixed(1)}, 1.0), past(at * ${WIDE.toFixed(1)}, 3.0), 0.0, 1.0); }`);
  private look = this.pass({ ...SKY }, `${CLOUDS} void main() { vec2 at = gl_FragCoord.xy / vec2(${FEW.map((v) => v.toFixed(1)).join(', ')}); float a = at.x * 6.2831853, up = at.y * at.y, flat1 = sqrt(1.0 - up * up); gl_FragColor = clouds(vec3(cos(a) * flat1, up, sin(a) * flat1)); }`);
  private tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), this.draw);
  private scene = new THREE.Scene(); private cam = new THREE.Camera();
  private shadeRt = new THREE.WebGLRenderTarget(SHADES, SHADES, { depthBuffer: false, generateMipmaps: false }); private fewRt = new THREE.WebGLRenderTarget(FEW[0], FEW[1], { depthBuffer: false, generateMipmaps: false });
  /** The clouds in few dots as they're shown, and their shadows, for the sums done here. */
  readonly few = new Uint8Array(FEW[0] * FEW[1] * 4); private shades = new Uint8Array(SHADES * SHADES * 4).fill(255); private shadesAt = new THREE.Vector2(); private reading = false; private dead = false;
  private tone = new Uint16Array(TONE_W * TONE_H * 4); private toneTex = new THREE.DataTexture(this.tone, TONE_W, TONE_H, THREE.RGBAFormat, THREE.HalfFloatType);
  /** How much of the land lies in the clouds' shadows, and how much of the sun gets to you, 0..1. */
  dapple = 0; open = 1;

  constructor() {
    this.tri.frustumCulled = false; this.scene.add(this.tri); SKY.cirrus.value = this.high; SHADE.pic.value = this.shadeRt.texture;
    this.toneTex.magFilter = this.toneTex.minFilter = THREE.LinearFilter; SKY.cloudTone.value = this.toneTex; SKY.cirrusAt.value.set(Math.random(), Math.random(), 0);
    this.live.blown.value.set(Math.random() * 8, Math.random() * 8, 1 / 4000); this.live.aged.value.set(Math.random(), Math.random());
  }
  /** Has the shaders made, which the graphics get on with by themselves while the rest of the world is put together: waited for at first sight, it's half a second on a good computer. */
  ask(r: THREE.WebGLRenderer) { const was = r.getRenderTarget(); r.setRenderTarget(this.shadeRt); for (const m of [this.draw, this.cast, this.look]) { this.tri.material = m; r.compile(this.scene, this.cam); } r.setRenderTarget(was); }
  /** Works out what each share of the sun's and the sky's light looks like on screen: \`of(sun, sky)\`. */
  paint(of: (sun: number, sky: number) => readonly number[]) {
    for (let j = 0; j < TONE_H; j++) for (let i = 0; i < TONE_W; i++) { const c = of(MOST[0] * (i / (TONE_W - 1)) ** 2, MOST[1] * (j / (TONE_H - 1)) ** 2), o = (j * TONE_W + i) * 4; for (let k = 0; k < 3; k++) this.tone[o + k] = THREE.DataUtils.toHalfFloat(c[k]); }
    this.toneTex.needsUpdate = true;
  }
  /**
   * A frame's worth of work. \`k\`: the clouds there are; \`wind\`: how hard it blows, 0..1; \`sun\`: the way to what lights them; \`me\`: where you are (m); \`mid\`: the middle of the map; \`level\`: the pace step.
   */
  update(r: THREE.WebGLRenderer, dt: number, k: Kind, wind: number, sun: THREE.Vector3, me: THREE.Vector3, mid: number, minute: number, level: number) {
    const L = this.live, since = minute - this.minute, jumped = !(since >= 0 && since < 25); this.minute = minute; this.mid = mid;
    // They keep to your own time and not the game's, or they'd race; when it goes by faster (at work, asleep), so do they, somewhat.
    const fast = dt > 0 && !jumped ? Math.min(6, Math.max(1, Math.sqrt(since / dt / 1.4))) : 1, on = Math.min(dt, 0.25) * fast, s = 1 / (4 * k.size), go = on * (7 + 26 * wind);
    this.went.x -= go; this.went.y -= go * 0.32; L.blown.value.set(L.blown.value.x - go * s, L.blown.value.y - go * 0.32 * s, s); L.aged.value.x += on * 0.0011; L.aged.value.y += on * 0.0045;
    L.kindA.value.set(k.base, k.deep, k.cover, k.even); L.kindB.value.set(k.size, k.ragged, k.dense, 0); L.sun.value.copy(sun); if (sun.y < 0) L.sun.value.y = Math.max(sun.y, -0.025); L.sun.value.normalize(); L.from.value.set(me.x - mid, me.z - mid);
    SKY.cirrusAt.value.set(SKY.cirrusAt.value.x + on * 0.0006, SKY.cirrusAt.value.y + on * 0.00018, k.high); SKY.cloudMid.value = k.base + k.deep * 0.35;
    this.want = SIZES[level] ?? SIZES[6]; // (a picture that's begun is finished as it was begun)
    if (jumped || this.stale || !this.newer) this.whole(r, QUICK); else this.more(r, fast > 2 && this.sizeOf[2] > 100 ? 2 : 1); // (two strips while the clock runs, or the morning would come to last evening's sky)
    const { older: a, newer: b } = this; SKY.cloudGo.value.set(this.went.x - a!.x, this.went.y - a!.z, this.went.x - b!.x, this.went.y - b!.z);
    SKY.cloudT.value = a === b ? 0 : this.shown + (1 - this.shown) * this.strip / this.sizeOf[2];
    if (this.frames++ % (level < 3 ? 3 : 16) === 0) this.shadow(r);
    SHADE.go.value.set((this.shadeAt.x - this.went.x) / NEAR, (this.shadeAt.y - this.went.y) / NEAR);
    const open = this.sunAt(me.x - mid, me.z - mid); this.open += (open - this.open) * Math.min(1, on * 1.5); if (jumped) this.open = open;
  }
  /** The whole of a new picture at once, which takes a moment: a small one, or (for those who take pictures of the game) one of full size. */
  whole(r: THREE.WebGLRenderer, size: readonly number[] = this.want) {
    this.drop(); this.shown = 0; this.older = this.newer = this.begin(size[0], size[1]); this.run(r, this.draw, this.older.rt); this.stale = false; this.show(); this.shadow(r); this.read(r, true);
  }
  /** How things are now, for a new picture to keep to till it's done. */
  private begin(w: number, h: number): Key {
    const T = this.then, L = this.live; for (const k of ['kindA', 'kindB', 'blown', 'aged', 'sun', 'from'] as const) (T[k].value as THREE.Vector4).copy(L[k].value as THREE.Vector4);
    T.size.value.set(w, h); T.steps.value = this.want[3]; T.turn.value = (T.turn.value + 1) % 64; this.strip = 0;
    let rt = this.spare; this.spare = null; if (rt && (rt.width !== w || rt.height !== h)) { rt.dispose(); rt = null; }
    if (!rt) { rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); rt.texture.wrapS = THREE.RepeatWrapping; }
    return { rt, x: this.went.x, z: this.went.y };
  }
  /** One more strip of the next picture. When that's done it's the newer, and the older one, faded away by now, is there to draw in again. */
  private more(r: THREE.WebGLRenderer, by: number) {
    // A device that has just stepped down is short of time now: the big picture it had begun would go on costing it what it did for seconds more, and it would step down again for that.
    if (this.next && this.want[0] < this.sizeOf[0]) { this.shown += (1 - this.shown) * this.strip / this.sizeOf[2]; this.next.rt.dispose(); this.next = null; }
    if (!this.next) { const [w, h, n, k] = this.want; this.sizeOf = this.older === this.newer && n > 100 ? [w, h, Math.round(n / 4), k] : this.want; } // (sooner while only the quick one is there to see)
    const [w, h, many] = this.sizeOf, q = this.next ??= this.begin(w, h), from = Math.floor(w * this.strip / many), to = Math.floor(w * Math.min(many, this.strip + by) / many);
    q.rt.scissorTest = true; q.rt.scissor.set(from, 0, to - from, h); this.run(r, this.draw, q.rt); q.rt.scissorTest = false;
    if ((this.strip += by) < many) return;
    if (this.older !== this.newer) this.spare = this.older!.rt; this.older = this.newer; this.newer = q; this.next = null; this.strip = this.shown = 0; this.show(); this.read(r);
  }
  private show() { SKY.cloudA.value = this.older!.rt.texture; SKY.cloudB.value = this.newer!.rt.texture; }
  private drop() { for (const rt of new Set([this.older?.rt, this.newer?.rt, this.next?.rt, this.spare])) rt?.dispose(); this.older = this.newer = this.next = this.spare = null; }
  private shadow(r: THREE.WebGLRenderer) { const y = this.live.sun.value.y; this.live.sun.value.y = Math.max(y, 0.1); this.run(r, this.cast, this.shadeRt); this.live.sun.value.y = y; this.shadeAt.copy(this.went); }
  private run(r: THREE.WebGLRenderer, m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget) { const was = r.getRenderTarget(), auto = r.autoClear; r.autoClear = false; this.tri.material = m; r.setRenderTarget(to); r.render(this.scene, this.cam); r.setRenderTarget(was); r.autoClear = auto; }
  /** Fetches the small pictures, without waiting for them unless it must. */
  /** Set while a picture is only gone through for its shaders: what would be read back isn't there, and the page would wait for the card. */
  blind = false;
  private read(r: THREE.WebGLRenderer, now = false) {
    if (this.reading && !now || this.blind) return; this.run(r, this.look, this.fewRt); const at = this.shadeAt.clone();
    if (now) { r.readRenderTargetPixels(this.fewRt, 0, 0, FEW[0], FEW[1], this.few); r.readRenderTargetPixels(this.shadeRt, 0, 0, SHADES, SHADES, this.shades); this.shadesAt.copy(at); this.count(); return; }
    this.reading = true; const b = new Uint8Array(this.shades.length), f = new Uint8Array(this.few.length);
    void Promise.all([r.readRenderTargetPixelsAsync(this.fewRt, 0, 0, FEW[0], FEW[1], f), r.readRenderTargetPixelsAsync(this.shadeRt, 0, 0, SHADES, SHADES, b)]).then(() => { if (this.dead) return; this.few.set(f); this.shades.set(b); this.shadesAt.copy(at); this.count(); }).catch(() => { /* the graphics were lost: the next will do */ }).finally(() => { this.reading = false; });
  }
  private count() { let n = 0; for (let i = 1; i < this.shades.length; i += 4) n += this.shades[i]; this.dapple = 1 - n / (SHADES * SHADES) / 255; }
  /** How much of the sun gets by the clouds to a spot, metres from the middle of the map. */
  private sunAt(x: number, z: number) {
    const at = (v: number) => Math.min(SHADES - 1.001, Math.max(0, (v / NEAR + 0.5) * SHADES - 0.5)), a = at(x - this.went.x + this.shadesAt.x), b = at(z - this.went.y + this.shadesAt.y), i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, q = (m: number, n: number) => this.shades[(n * SHADES + m) * 4];
    return ((q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v) / 255;
  }
  /** The graphics were lost and are back: what was drawn is gone. */
  again() { this.stale = true; }
  dispose() {
    this.dead = true; this.drop(); this.shadeRt.dispose(); this.fewRt.dispose(); this.shape.dispose(); this.high.dispose(); this.toneTex.dispose();
    for (const m of [this.draw, this.cast, this.look]) m.dispose(); this.tri.geometry.dispose(); for (const u of [SKY.cloudA, SKY.cloudB, SKY.cloudTone, SKY.cirrus, SHADE.pic]) u.value = null;
  }
}
