/**
 * The sky and the light it gives: a dome with the sun, moon, Milky Way and clouds (stars and northern
 * lights are in night.ts), the sun (or moon) as the one shadow-casting light, and the haze and morning
 * mist (snow and rain are in falling.ts). Every hour, season and kind of weather comes from the game's own clock.
 */
import * as THREE from 'three';
import type { Game } from '../../src/sim/game';
import { darkness, dayOf, hourOf, iceState, snowCover, sunSunk, sunTimes, type Weather } from '../../src/sim/climate';
import { sunPos } from '../../src/game/sun-shadow';
import { moonAge, moonHigh, moonlight, nightLevel, LUNAR } from '../../src/game/night-sky';
import { skySigns, weatherBlend } from '../../src/game/weather-look';
import { rimeAt } from '../../src/game/cold-look';
import { glazeNow, hardSky, meltNow, shedNow } from '../../src/game/winter-look';
import { HEAVY, U, clamp, ease, mix } from './kit';
import { pace } from './pace';
import { Falling, glitterAt } from './falling';
import { GALAXY, NightLights } from './night';
import { SPARING } from './models';
import { photo } from './photos';
import { once } from './paint';
import { airAt, emptyHour, plainAir, sunHeight, theAir, type Hour } from './air';
import { shown, type RGB } from './tone';
import { AIRED, O } from './frame';
import { blended, CLOUDS, cloudShapes, cloudsFor, CloudSky, FEW, grown, SKY } from './clouds';
import { SHADE, WIDE } from './sunshade';

const lerp3 = (a: RGB, b: RGB, t: number): RGB => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** What each weather does to the sky: how grey, how far you see (metres), what falls, how hard it blows. */
export interface Air { grey: number; white: number; see: number; snow: number; rain: number; wind: number }
export const AIR: Record<Weather, Air> = {
  clear: { grey: 0.08, white: 0, see: 190, snow: 0, rain: 0, wind: 0.14 },
  wind: { grey: 0.32, white: 0, see: 170, snow: 0, rain: 0, wind: 0.75 },
  overcast: { grey: 0.92, white: 0, see: 172, snow: 0, rain: 0, wind: 0.2 },
  rain: { grey: 1, white: 0, see: 80, snow: 0, rain: 1, wind: 0.35 },
  snow: { grey: 1, white: 0.45, see: 52, snow: 0.5, rain: 0, wind: 0.3 },
  blizzard: { grey: 1, white: 1, see: 21, snow: 1, rain: 0, wind: 1 },
};
export function airNow(g: Game, minute = g.s.minute): Air {
  const day = dayOf(minute), b = weatherBlend(g.s.seed, day, hourOf(minute), g.sky), p = AIR[b.a], q = AIR[b.b], still = 1 - 0.9 * hardSky(g.s.seed, day, hourOf(minute), g.sky); // not a breath of air in a cold spell
  return { grey: mix(p.grey, q.grey, b.t), white: mix(p.white, q.white, b.t), see: mix(p.see, q.see, b.t), snow: mix(p.snow, q.snow, b.t), rain: mix(p.rain, q.rain, b.t), wind: mix(p.wind, q.wind, b.t) * still };
}

/** #277: how much of a blizzard it is, 0..1: none in ordinary snow, so nothing below changes that. */
export const stormOf = (w: Pick<Air, 'white'>) => clamp((w.white - AIR.snow.white) / (1 - AIR.snow.white));
/** It comes in waves: how hard it's gusting at `t` seconds, from 0 in a lull, when the near trees come back, to 1, when they nearly go. */
export const gustAt = (t: number) => clamp(0.5 - 0.25 * Math.sin(t * 0.31) - 0.15 * Math.sin(t * 0.83 + 1) - 0.1 * Math.sin(t * 1.9));
/**
 * Where its haze starts and has hidden everything, metres from an eye `back` metres behind you. At the worst of a gust that still leaves what's within
 * some eight metres of you to be made out, so it goes by where you are, not the eye. `open`: how open to the wind it is, 0..1.
 */
export function drivenHaze(gust: number, open: number, back: number): { near: number; far: number } {
  const off = Math.max(0, back - 4.5); return { near: 4 + off, far: mix(28.5 - open, 18 - open, gust) + off };
}
/** And how much sooner it has hidden what stands over your head (kit.ts, U.storm). */
export const topsGo = (gust: number) => mix(0.35, 1.1, gust);
/** How dark it is one way beside level with you and down the wind: the shaders' `heavy` (kit.ts). */
const heavy = (storm: number, x: number, y: number) => 1 - storm * (0.36 * ease(0, 0.65, y) + 0.13 * ease(-0.1, 1, x));

/** How sharply the far mountains stand out, 0..1: on clear and windy days, not under a grey sky or at night. */
export const crispAt = (grey: number, dark: number) => clamp((0.88 - grey) / 0.5) * (1 - clamp(dark));

/** How wet rain has left things, 0..1: soaked within the hour, dry some five hours after it stops, sooner in wind; and in deep winter's thaw everything runs with water. Worked out from the clock, so it's the same after a reload. */
export function dampNow(g: Game): number {
  const dry = 300 - 140 * airNow(g).wind; let wet = 0.8 * meltNow(g.s.seed, dayOf(g.s.minute), hourOf(g.s.minute), g.sky);
  for (let ago = 0; ago < dry; ago += 20) if (g.s.minute >= ago) wet = Math.max(wet, ease(0.05, 0.6, airNow(g, g.s.minute - ago).rain) * (1 - ago / dry));
  return wet;
}

/** The sky shader's own noise, for what's worked out once instead of at every point of every frame. */
const fr = (v: number) => v - Math.floor(v);
const h2 = (x: number, y: number) => { let a = fr(x * 123.34), b = fr(y * 456.21); const d = a * (a + 45.32) + b * (b + 45.32); a += d; b += d; return fr(a * b); };
const n2 = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), u = ease(0, 1, x - i), v = ease(0, 1, y - j); return mix(mix(h2(i, j), h2(i + 1, j), u), mix(h2(i, j + 1), h2(i + 1, j + 1), u), v); };
function picture(data: Uint16Array<ArrayBuffer>, w: number, h: number, format: THREE.PixelFormat): THREE.DataTexture {
  const t = new THREE.DataTexture(data, w, h, format, THREE.HalfFloatType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
/** Three layers of soft noise that repeat every 32 steps, for the clouds and the northern lights. */
function noisePicture(): THREE.DataTexture {
  const n = 512, out = new Float32Array(n * n);
  for (const [cells, k] of [[32, 0.5], [64, 0.25], [128, 0.125]]) {
    const size = n / cells, grid = new Float32Array(cells * cells);
    for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) grid[j * cells + i] = h2(i + cells, j + 3);
    for (let y = 0; y < n; y++) {
      const j = Math.floor(y / size), v = ease(0, 1, y / size - j), a = j * cells, b = (j + 1) % cells * cells;
      for (let x = 0; x < n; x++) { const i = Math.floor(x / size), e = (i + 1) % cells, u = ease(0, 1, x / size - i); out[y * n + x] += k * mix(mix(grid[a + i], grid[a + e], u), mix(grid[b + i], grid[b + e], u), v); }
    }
  }
  return picture(Uint16Array.from(out, (v) => THREE.DataUtils.toHalfFloat(v)), n, n, THREE.RedFormat);
}
/** The mountains' picture (../art/mountains.py): the sine of the angle its top edge stands at, and how far off the furthest land in it is, in km. */
const TOP = 0.21, FAR = 46;
/**
 * The mountains round the lake, in two pictures: `look`, how light the ground is in late fall (r) and under deep snow (g), how far off
 * it is (b) and where spruces stand (a); and `lie`, how far each slope faces to the right (r) and toward you (g), and when in the day
 * the sun reaches it (b) and leaves it (a). In the file they're six bands one above another, the last of four smaller ones.
 */
function rangePicture(im?: HTMLImageElement): { look: THREE.DataTexture; lie: THREE.DataTexture; tops: Float32Array | null } {
  const least = SPARING ? 2 : 1, w = (im?.naturalWidth ?? least) / least, h = (im?.naturalHeight ?? 6 * least) / 6 / least, look = new Uint8Array(w * h * 4).fill(128), lie = new Uint8Array(w * h * 4).fill(128);
  let tops: Float32Array | null = null;
  if (im) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true })!;
    const band = (sx: number, sy: number, sw: number, sh: number, to: Uint8Array, k: number) => {
      x.drawImage(im, sx * least, sy * least, sw * least, sh * least, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data;
      for (let j = 0, from = 0; j < h; j++) for (let i = 0, o = (h - 1 - j) * w * 4 + k; i < w; i++, from += 4, o += 4) to[o] = d[from];
    };
    [[look, 0], [look, 1], [lie, 0], [lie, 1], [look, 2]].forEach(([to, k], n) => band(0, n * h, w, h, to as Uint8Array, k as number));
    ([[look, 3], [lie, 2], [lie, 3]] as const).forEach(([to, k], n) => band(n % 2 * w / 2, 5 * h + (n >> 1) * h / 2, w / 2, h / 2, to, k));
    // The sky is white in the band of distances. Where it starts, finer than a pixel, is the skyline; the land's own distance is then carried on up past it.
    tops = new Float32Array(w);
    for (let i = 0; i < w; i++) {
      let j = h - 1; while (j > 2 && look[(j * w + i) * 4 + 2] > 226) j--;
      const land = look[(Math.max(0, j - 2) * w + i) * 4 + 2]; let up = j - 1;
      for (let k = j - 1; k < j + 3; k++) up += clamp((255 - look[(Math.min(k, h - 1) * w + i) * 4 + 2]) / (255 - land));
      tops[i] = up / h * TOP;
      for (let k = Math.max(0, j - 1); k < h; k++) look[(k * w + i) * 4 + 2] = land;
    }
  }
  const made = (d: Uint8Array<ArrayBuffer>) => {
    const t = new THREE.DataTexture(d, w, h); t.wrapS = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    // Smaller copies for soft screens, or the gullies flicker as you turn.
    t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; return t;
  };
  return { look: made(look), lie: made(lie), tops };
}
/** How high the near wooded hills (r) and the mountains behind them (g) stand, all the way round. */
function ridgePicture(tops: Float32Array | null): THREE.DataTexture {
  const n = tops?.length ?? 4096, out = new Uint16Array(n * 4);
  for (let i = 0; i < n; i++) {
    const a = (i + 0.5) / n * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), hill = (k: number) => {
      let s = 0, amp = 0.5, px = x * (2.3 + k * 0.7) + 7 * k + 3, py = y * (2.3 + k * 0.7) + 7 * k + 3;
      for (let o = 0; o < 5; o++) { s += amp * n2(px, py); px = px * 2.03 + 17.1; py = py * 2.03 + 17.1; amp /= 2; }
      return 0.012 + 0.046 * k + (0.05 + 0.055 * k) * s + 0.01 * n2(x * (26 - 6 * k) + k * 9, y * (26 - 6 * k) + k * 9) + (k ? 0 : 0.006 * n2(x * 150, y * 150));
    };
    const at = tops ? (i + 0.5) / n * tops.length - 0.5 + tops.length : 0, j = Math.floor(at);
    out[i * 4] = THREE.DataUtils.toHalfFloat(hill(0));
    out[i * 4 + 1] = THREE.DataUtils.toHalfFloat(tops ? mix(tops[j % tops.length], tops[(j + 1) % tops.length], at - j) : hill(1));
  }
  return picture(out, n, 1, THREE.RGBAFormat);
}

const GREEN = new THREE.Color(0.10, 0.62, 0.34);

/** How thick the mist lies on the low ground and the lake: most round sunrise after a still night, more on some days than others, and a little in rain; and all day in deep winter's thaw, off the cold snow. */
export function mistAt(g: Pick<Game, 's' | 'season' | 'sky'>, day: number, hour: number, w: Air): number {
  const { rise } = sunTimes(day), some = fr(Math.sin((g.s.seed % 9973) * 0.37 + day * 12.9898) * 43758.5453);
  const morning = ease(rise - 3, rise - 0.3, hour) * (1 - ease(rise + 1, rise + 3.2, hour)) * (1 - ease(0.2, 0.5, w.wind)) * (1 - clamp(w.snow * 3 + w.rain));
  const m = morning * ease(0.25, 0.85, some) * (iceState(g.season) === 'solid' ? 0.35 : 1) + w.rain * 0.16 + 0.2 * meltNow(g.s.seed, day, hour, g.sky);
  return m < 0.01 ? 0 : m * 0.05;
}

/** Mock suns either side of the sun, 0..1, in the ice hanging in the air of a cold spell: brightest while it's low, and only in a clear sky. */
export const dogsAt = (hard: number, grey: number, deg: number) => clamp(hard * (1 - ease(0.15, 0.6, grey)) * ease(-0.3, 2, deg) * (1 - 0.8 * ease(16, 36, deg)));

/** #165: how much of the northern lights, and of the light they give, comes through the weather. */
export const lightsShow = (w: Pick<Air, 'grey'>) => 1 - ease(0.2, 0.85, w.grey);

/** The picture of the clear sky's colours: steps round from the sun, and steps up. */
const AIR_W = 24, AIR_H = 24;
/** The sun's full light, as the scene's lamps count it; how much of the sky's gets in among the trees beside what level ground gets; and the exposure the sky's drawn for (World3D sets the land's). */
const SUN = 4.6, FILL = 3.3, SHOT = 2.35;
/** How bright the open sky's light reads beside noon's, by the sun's height in degrees: eyes and cameras open up as it sinks, but not all the way. */
const EYES: [number, number][] = [[-14, 0.004], [-10, 0.04], [-8, 0.15], [-6, 0.38], [-3, 0.74], [0, 0.86], [3, 0.92], [8, 1], [30, 1]];
export function openAt(deg: number): number { let i = 0; while (i < EYES.length - 2 && EYES[i + 1][0] < deg) i++; const [a, x] = EYES[i], [b, y] = EYES[i + 1]; return mix(x, y, clamp((deg - a) / (b - a))); }
const lum = (c: readonly number[]) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;

/** A height in a strip of sky: the sine of its angle and the cosine, where that is in the air's picture, how far apart the rows are there, and how much glow there is that low. */
interface Row { up: number; flat: number; q: number; v: number; step: number; low: number }
/** `n` of them, evenly by the root of the height. */
export const rowsOf = (n: number): Row[] => Array.from({ length: n }, (_, j) => { const y = j / (n - 1), up = y * y, at = y * (AIR_H - 1), q = Math.min(AIR_H - 2, Math.floor(at)); return { up, flat: Math.sqrt(1 - up * up), q, v: at - q, step: (2 * j + 1) / (n - 1) ** 2, low: Math.exp(-6 * up) }; });

const noises = () => once('noise', noisePicture);
const ranges = () => { const im = photo('range'), all = () => { const r = rangePicture(im); return { ...r, ridges: ridgePicture(r.tops) }; }; return im ? once('range', all) : all(); };
/** What the sky works out at the start of a run, for `paintAhead` to do before one. */
export const SKY_AHEAD = [noises, ranges, cloudShapes];

export class Sky {
  readonly group = new THREE.Group();
  /** Metres off at which falling snow or rain hides everything, even in its clearest moments. */
  lost = 999;
  readonly fog = new THREE.Fog(0xffffff, 10, 200);
  readonly sun = new THREE.DirectionalLight(0xffffff, 1);
  readonly hemi = new THREE.HemisphereLight(0xffffff, 0x777777, 1);
  /** 0 full day .. 1 darkest night; and how bright the scene is overall, for the fires and the lamp. */
  dark = 0;
  air: Air = AIR.clear;
  /** Haze and sky colour at the horizon, for the water. */
  readonly horizon = new THREE.Color();
  readonly zenith = new THREE.Color();
  private dome: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private coming = new Falling();
  readonly falling = this.coming.group;
  /** Where the headlamp and the nearest fire are, for what falls through their light. */
  readonly near = this.coming.u;
  /** The colours smoke has where the sun falls on it and where it doesn't, how much of its light comes straight from the sun, which way that is, and how dark it is out. */
  readonly smoke = { lit: new THREE.Vector3(), dim: new THREE.Vector3(), sun: 0, to: new THREE.Vector3(), dark: 0 };
  /** How high the ground is at a place (metres), for rain to splash on. */
  set floor(f: (x: number, z: number) => number) { this.coming.floor = f; }
  private night: NightLights;
  private du = {
    uTime: U.time, hor: { value: new THREE.Vector3() }, glow: { value: new THREE.Vector3() },
    sunDir: { value: new THREE.Vector3(0, -1, 0) }, sunK: { value: 0 }, moonDir: { value: new THREE.Vector3(0, -1, 0) }, moonAge: { value: 0 }, moonLit: { value: 0 }, moonK: { value: 0 },
    stars: { value: 0 }, aurora: { value: 0 }, halo: { value: 0 },
    /** Mock suns: how bright, and where the left one and the right one stand. */
    uStorm: U.storm, gust: { value: 0 }, dogs: { value: 0 }, dogA: { value: new THREE.Vector3(0, -1, 0) }, dogB: { value: new THREE.Vector3(0, -1, 0) },
    /** The clear sky's colours, by how far round from the sun and how high; the bearing of the sun; the clouds and their shadows (clouds.ts); and how cloud looks lit and unlit. */
    air: { value: null as THREE.Texture | null }, sunAt: { value: 0 }, ...SKY, shade: SHADE.pic, lit: { value: new THREE.Vector3() }, dim: { value: new THREE.Vector3() }, far: { value: new THREE.Vector3() }, haze: U.glow, hazeK: U.glowK, hills: { value: 1 }, crisp: { value: 0 }, veil: { value: 0 }, mist: U.mist, eye: U.eye, milk: { value: new THREE.Matrix3() }, white: { value: 0 }, fog3: { value: null as THREE.Texture | null }, ridges: { value: null as THREE.Texture | null }, range: { value: null as THREE.Texture | null }, lie: { value: null as THREE.Texture | null }, light: U.sun, lightCol: U.sunCol, sky: U.sky, shine: U.shine,
    /** For the mountains: how far through its daily way the sun is (and whether it's the sun), how thick the haze is a km, how high the clouds hang (metres), and how much of the sun broken cloud keeps off here and there. */
    going: { value: new THREE.Vector2() }, thick: { value: 0.03 }, base: { value: 4000 }, patchy: { value: 0 },
  };
  private auroraNow = 0;
  /** Snow blowing low along the ground, 0..1. */
  blow = 0;
  /** #277: how much of a blizzard it is, 0..1, and how hard it's gusting. */
  storm = 0; gust = 0;
  /** #140: moonlight on the water tonight, 0..1. */
  moonSheen = 0;

  constructor(private g: Game) {
    const far = ranges(); this.du.fog3.value = noises(); this.du.range.value = far.look; this.du.lie.value = far.lie; this.du.ridges.value = far.ridges;
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(900, 40, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false, uniforms: Object.assign(this.du, { uOcc: O.occ, uOccWas: O.was, uOccPx: O.px, uAirK: O.airK, uAirTint: O.tint }),
      vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww; }', // as far as can be, and drawn last: only where nothing stands before it
      fragmentShader: `
        varying vec3 d; uniform float uTime, sunK, moonAge, moonLit, moonK, stars, aurora, halo, dogs, hazeK, hills, crisp, white, veil, mist, shine, thick, base, patchy, gust; ${HEAVY} ${AIRED}
        uniform vec3 hor, glow, sunDir, moonDir, lit, dim, far, haze, eye, light, lightCol, sky, dogA, dogB; uniform vec2 going; uniform float sunAt; uniform mat3 milk;
        #include <tonemapping_pars_fragment>
        float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        // Five layers of noise out of a picture of three.
        uniform sampler2D fog3, ridges, range, lie, air, shade; ${CLOUDS}
        float fbm(vec2 p) { return texture2D(fog3, p / 32.0).r + texture2D(fog3, p * 0.2505 + 0.37).r * 0.125; }
        void main() {
          vec3 v = normalize(d), vx = dFdx(v), vy = dFdy(v); float up = max(v.y, 0.0), s = max(dot(v, sunDir), 0.0);
          vec2 dir = normalize(v.xz + 1e-5); float at = atan(dir.y, dir.x);
          // The colours of the air (air.ts), kept from the picture's outer half-pixels.
          vec3 c = texture2D(air, vec2(abs(mod(at - sunAt + 3.14159265, 6.2831853) - 3.14159265) * ${((AIR_W - 1) / AIR_W / Math.PI).toFixed(6)} + ${(0.5 / AIR_W).toFixed(6)}, sqrt(up) * ${((AIR_H - 1) / AIR_H).toFixed(6)} + ${(0.5 / AIR_H).toFixed(6)})).rgb, clear = c;
          // The Milky Way, with its dark lanes; the stars themselves are points (night.ts).
          if (stars > 0.01) {
            vec3 g = v * milk; float b2 = g.z * g.z; // along the galaxy's own axes: z out of its plane, x to its heart
            float n = fbm(g.xy * 3.2 + g.z * 5.0 + 9.0), lane = smoothstep(0.42, 0.66, fbm(g.xy * 5.5 + vec2(g.z * 11.0, 4.0))) * exp(-b2 * 90.0);
            c += stars * vec3(0.55, 0.54, 0.60) * (exp(-b2 * 40.0) * 0.75 + exp(-b2 * 9.0) * 0.25) * (0.12 + 1.5 * n * n) * (0.7 + 0.4 * g.x) * (1.0 - 0.85 * lane) * smoothstep(0.03, 0.4, up);
          }
          // The northern lights' glow on the air under their curtains.
          if (aurora > 0.01) c += aurora * vec3(0.03, 0.20, 0.11) * max(0.0, 0.35 - v.z) * exp(-pow((up - 0.24) * 3.2, 2.0));
          float m = dot(v, moonDir); vec4 cloud = clouds(v); float cl = cloud.a;
          if (cl > 0.004) {
            // The moon shines through the thin of them, all round it.
            c = mix(c, cloud.rgb + glow * pow(max(m, 0.0), 22.0) * moonK * moonLit * 0.25, cl);
          }
          c += glow * sunK * (smoothstep(0.99955, 0.9998, s) * 1.6 + pow(s, 900.0) * 0.6 + pow(s, 60.0) * 0.12) * (1.0 - cl * 0.97);
          if (halo > 0.01) c += vec3(1.0, 0.95, 0.85) * halo * sunK * 0.4 * exp(-pow((acos(min(s, 1.0)) - 0.384) * 40.0, 2.0));
          // Mock suns: red on the side toward the sun, white and drawn out beyond it; the ring they stand on; and a pillar of light over the sun.
          if (dogs > 0.01 && s > 0.8) {
            float ring = acos(min(s, 1.0)) - 0.384, o = 0.0;
            vec3 a = v - dogA, b = v - dogB; float at2 = min(dot(a, a), dot(b, b)), tall = v.y - dogA.y, q = exp(-tall * tall * 900.0);
            o = q * (ring < 0.0 ? exp(-ring * ring * 9000.0) : exp(-ring * 15.0)) * smoothstep(0.05, 0.0, at2);
            float flank = length(v.xz - sunDir.xz * dot(v.xz, sunDir.xz) / max(dot(sunDir.xz, sunDir.xz), 1e-4)), over = v.y - sunDir.y;
            c += sunK * dogs * (mix(vec3(1.0, 0.46, 0.22), vec3(1.0, 0.97, 0.90), smoothstep(-0.012, 0.016, ring)) * (o * 0.62 + 0.10 * exp(-ring * ring * 5000.0)) + glow * 0.30 * exp(-flank * flank * 6000.0) * exp(-abs(over) * (over > 0.0 ? 9.0 : 16.0))) * (1.0 - cl * 0.8);
          }
          if (moonK > 0.01 && m > 0.9) {
            vec3 mx = normalize(cross(moonDir, vec3(0.0, 1.0, 0.0))), my = cross(mx, moonDir);
            vec2 p = vec2(dot(v, mx), dot(v, my)) / 0.026; float r = length(p);
            float ph = moonAge * 6.28318, zz = sqrt(max(0.0, 1.0 - r * r));
            float shine = smoothstep(-0.05, 0.12, dot(vec3(p, zz), vec3(sin(ph), 0.0, -cos(ph))));
            float disc = smoothstep(1.0, 0.94, r);
            // Its dark side is the sky's own colour, but for a little light off the earth when it's thin and the night is dark.
            c = mix(c, max(c, vec3(0.93, 0.95, 0.98) * (0.8 + 0.25 * n2(p * 2.4))), shine * disc * moonK * (1.0 - cl * 0.8));
            c += vec3(0.5, 0.6, 0.8) * moonK * (moonLit * 0.35 * pow(max(m, 0.0), 260.0) + 0.05 * (1.0 - moonLit) * stars * disc * (1.0 - shine));
            c += vec3(0.8, 0.85, 1.0) * halo * moonK * moonLit * 0.12 * exp(-pow((acos(min(m, 1.0)) - 0.384) * 40.0, 2.0));
          }
          float hz = hazeK > 0.0 ? pow(s, 5.0) * hazeK * exp(-up * 6.0) : 0.0;
          // Real mountains (../art/mountains.py) behind a near row of wooded hills, in the light the land has, through as much air as lies between.
          if (v.y < ${(TOP + 0.01).toFixed(2)}) {
            at /= 6.2831853; vec2 tops = texture2D(ridges, vec2(at, 0.5)).rg;
            float on = smoothstep(0.0008, -0.0008, v.y - tops.y) * hills;
            if (on > 0.0 && v.y > tops.x - 0.002) {
              // How far a pixel reaches in the picture, worked out from the turn itself: 'at' jumps where the circle closes, which would draw a line up the peaks.
              float turn = 6.2831853 * length(v.xz); vec2 uv = vec2(at, max(v.y, 0.0) / ${TOP}), ux = vec2((dir.x * vx.z - dir.y * vx.x) / turn, vx.y / ${TOP}), uy = vec2((dir.x * vy.z - dir.y * vy.x) / turn, vy.y / ${TOP});
              vec4 q = textureGrad(range, uv, ux, uy), p = textureGrad(lie, uv, ux, uy);
              float km = q.b * q.b * ${(FAR / 0.64).toFixed(3)}, high = (v.y / sqrt(1.0 - v.y * v.y) * km * 1000.0 + 6.0 + km * km * 0.0676) / 1.25;
              float side = p.r * 2.0 - 1.0, upright = sqrt(max(0.0, 1.0 - side * side - p.g * p.g));
              float face = max(dot(vec3(-dir.y * side - dir.x * p.g, upright, dir.x * side - dir.y * p.g), light), 0.0);
              float sunny = mix(1.0, smoothstep(p.b - 0.035, p.b + 0.035, going.x) * smoothstep(p.a + 0.035, p.a - 0.035, going.x), going.y);
              // Late fall: dark spruce, brown brush, russet tundra, pale rock. Then snow, on the tops from the start, lying longest where the sun is least, coming down as winter does.
              float g = q.r * q.r * 0.24; vec3 land = g * 1.7 * mix(mix(vec3(1.34, 0.95, 0.46), vec3(1.00, 1.01, 0.92), smoothstep(0.045, 0.115, g + 0.05 * smoothstep(450.0, 1000.0, high))), vec3(0.88, 1.17, 0.52), q.a);
              float line = mix(830.0, -600.0, pow(white, 0.65)), deep = q.g * q.g, snow = smoothstep(line - 90.0, line + 130.0, high + 420.0 * (0.5 - max(p.a - p.b, 0.0)) + 900.0 * (deep - 0.62));
              land = mix(land, deep * mix(vec3(0.95, 1.0, 0.86), vec3(0.96, 0.98, 1.0), smoothstep(0.15, 0.6, deep)), snow);
              if (shine > 0.5 && patchy > 0.0) {
                sunny *= 1.0 - patchy * (1.0 - textureLod(shade, dir * km * ${(1000 / WIDE).toFixed(6)} + 0.5, 0.0).g); // the shadows of the clouds
              }
              land *= (lightCol * 0.955 * face * sunny + sky * (0.6 + 0.4 * upright)) * (0.55 + 0.45 * going.y) * (1.0 + 0.35 * snow);
              // The haze is thickest low down, takes blue out of what's behind it soonest, and shines with the light of the sky there.
              float x = max(high, 20.0) / 900.0; vec3 through = exp(-km * (1.0 - exp(-x)) / x * (thick + vec3(0.0058, 0.0135, 0.0331)));
              vec3 shown = mix(pow(clear, vec3(2.2)), AgXToneMapping(land), through);
              vec3 slope = pow(shown, vec3(0.4545));
              // Under a grey sky the cloud comes down over the tops, ragged and lower on one mountain than the next, and banks of it lie along their sides.
              float hung = smoothstep(2600.0, 1200.0, base);
              if (hung > 0.0) {
                vec2 w = vec2(at, v.y); float slow = uTime * 0.00012;
                float a = texture2D(fog3, w * vec2(2.0, 0.75) + vec2(slow, 0.0)).r - 0.44, b = texture2D(fog3, w * vec2(7.0, 2.6) + vec2(slow * 2.0 + 0.3, 0.0)).r - 0.44, e = texture2D(fog3, w * vec2(23.0, 9.0) + vec2(slow * 3.0, 0.6)).r - 0.44;
                float rag = a + 0.5 * b + 0.28 * e, there = texture2D(fog3, vec2(at, 0.21)).r - 0.44;
                float top = smoothstep(-0.10, 0.16, (v.y / tops.y - 0.64 - 1.9 * there) * 0.8 + (high - base) / 4000.0 + rag * 0.95);
                float side2 = (v.y / tops.y - 0.44 + 0.7 * there + 0.5 * a) / 0.15, bank = exp(-side2 * side2) * smoothstep(-0.02, 0.18, texture2D(fog3, vec2(at * 2.0 + slow, 0.77)).r - 0.40 + rag * 0.75);
                float light2 = clamp(0.66 + 1.5 * (b + 0.44 - texture2D(fog3, (w + vec2(0.0, 0.012)) * vec2(7.0, 2.6) + vec2(slow * 2.0 + 0.3, 0.0)).r) + 0.8 * a, 0.0, 1.0);
                slope = mix(slope, mix(cl > 0.02 ? cloud.rgb * (0.90 + 0.20 * light2) : mix(dim, lit, light2), c, smoothstep(tops.y - 0.022, tops.y, v.y)), hung * max(top, bank * 0.96));
              }
              // What cloud there is between you and a mountain hides it: a low one sits on its shoulder.
              slope = mix(slope, c, cl * smoothstep(1.15, 0.85, gCloudKm / km));
              c = mix(c, slope, on);
            }
            on = smoothstep(0.0016, -0.0016, v.y - tops.x);
            if (on > 0.0) {
              vec3 hill = far * (0.94 + 0.12 * n2(dir * 60.0 + v.y * 90.0));
              hill = mix(hill, hor * 1.02, white * 0.22 * smoothstep(tops.x - 0.05, tops.x, v.y));
              c = mix(c, mix(hill, far, smoothstep(0.03, 0.0, v.y)), on);
            }
          }
          // Falling snow and rain hide the sky as they hide the land; so does mist, looking along it.
          if (veil > 0.004) c = mix(c, hor, 1.0 - exp(-veil / max(up, 0.02)));
          if (mist > 0.0) c = mix(c, hor * 1.02, 1.0 - exp(-mist * (shine > 0.5 ? 0.3 * log(1.0 + exp(min((1.2 - eye.y) / 0.3, 60.0))) + exp(-eye.y * 0.22) * 0.9 : exp(-eye.y * 0.42) * 1.7) / max(up, 0.004)));
          c = mix(c, haze, hz * 0.8);
          // #277: a blizzard's sky hangs low and dark overhead and toward the wind, and high up the murk of it tears past, away from where it blows from.
          if (uStorm.x > 0.0) {
            float from = acos(clamp(v.x, -1.0, 1.0)), round = atan(v.z, v.y); vec2 p = vec2(round * 0.34, from * 0.13);
            float blown = texture2D(fog3, p - vec2(0.0, uTime * 0.045)).r + 0.6 * texture2D(fog3, p * vec2(2.9, 2.3) + vec2(0.31, -uTime * 0.14)).r - 0.7;
            c *= heavy(v) * (1.0 + uStorm.x * (0.14 + 0.16 * gust) * blown * smoothstep(0.12, 0.6, up) * smoothstep(0.1, 0.45, sin(from)));
          }
          gl_FragColor = vec4(aired(c, eye + v * 900.0, eye), 1.0);
        }`,
    }));
    this.dome.renderOrder = 10; this.dome.frustumCulled = false;

    this.airPic = picture(new Uint16Array(AIR_W * AIR_H * 4).fill(THREE.DataUtils.toHalfFloat(1)), AIR_W, AIR_H, THREE.RGBAFormat); this.airPic.wrapS = this.airPic.wrapT = THREE.ClampToEdgeWrapping; this.du.air.value = this.airPic;
    this.night = new NightLights(this.du);

    this.sun.castShadow = true;
    const sh = this.sun.shadow;
    sh.mapSize.set(2048, 2048); sh.bias = -0.0006; sh.normalBias = 0.06;
    Object.assign(sh.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 150 });
    this.group.add(this.dome, this.night.group, this.falling, this.sun, this.sun.target, this.hemi);
  }

  /** Which way the sun stands (map: x east, z south). */
  private dirOf(az: number, elev: number, out: THREE.Vector3) { return out.set(-Math.sin(az) * Math.cos(elev), Math.sin(elev), Math.cos(az) * Math.cos(elev)); }
  private v = new THREE.Vector3(); private dampAt = -1e9; private damp = 0;

  /** `me`: your feet. `open`: how open to the wind it is here, 0..1. */
  update(dt: number, me: THREE.Vector3, cam: THREE.PerspectiveCamera, open: number) {
    const g = this.g, day = dayOf(g.s.minute), hour = hourOf(g.s.minute), season = g.season, w = airNow(g), storm = this.storm = stormOf(w), gust = this.gust = this.du.gust.value = storm && gustAt(U.time.value);
    U.storm.value.set(storm, storm && topsGo(gust));
    this.air = w;
    const dark = this.dark = darkness(day, hour), snow = snowCover(season);
    U.snow.value = clamp(snow + (w.snow > 0.3 && snow < 0.15 ? 0.12 : 0)); if (Math.abs(g.s.minute - this.dampAt) >= 5) { this.dampAt = g.s.minute; this.damp = dampNow(g); }
    U.damp.value = this.damp;
    const hard = hardSky(g.s.seed, day, hour, g.sky);
    U.thaw.value = meltNow(g.s.seed, day, hour, g.sky); U.glaze.value = glazeNow(g.s.seed, day, hour, g.sky); U.shed.value = shedNow(g.s.seed, day, hour, g.sky);
    U.rime.value = rimeAt(g.s.seed, day, hour, g.sky);
    U.wind.value = w.wind * (0.45 + 0.75 * open);
    const signs = skySigns(g.s.seed, day, hour, g.sky);
    const moonL = moonlight(g.s.seed, day, hour), night = nightLevel(moonL, w.grey, snow);
    const { rise: r0, set: s0 } = sunTimes(day);

    // #136: a low sun on a clear day means long shadows and warm light, noon whiter and cooler: that comes of the air it shines through.
    // The sun's height, day and night, and the light of a clear sky then; the eye takes some of the colour of the light for white.
    const sun = sunPos(day, hour), winter = clamp((season - 10) / 25), turn = sunSunk(day), at = sunHeight(sun, hour, r0, s0, 30 - 18 * turn, (78 - 30 * turn) * Math.PI / 180), deg = this.deg = at.deg; this.clear = 1 - w.grey;
    const A = this.air0, H = airAt(A, deg, this.hour), open1 = openAt(deg), all = [0, 1, 2].map((i) => H.sun[i] * Math.max(0, Math.sin(deg * Math.PI / 180)) + H.sky[i]), wb = all.map((v) => mix(1, lum(all) / Math.max(v, 1e-9), 0.45)) as RGB;
    const gain = SUN * open1 * 0.0553 / Math.max(lum(H.sky), 1e-9), tint = (c: readonly number[], k: number): RGB => [c[0] * wb[0] * gain * k, c[1] * wb[1] * gain * k, c[2] * wb[2] * gain * k];
    // Under cloud: a plain pale grey, as bright as the hour allows; and the night's own colours.
    let gz = lerp3([0.64, 0.68, 0.72], [0.80, 0.83, 0.87], w.white * 0.8), gh = lerp3(lerp3([0.79, 0.82, 0.845], [0.87, 0.91, 0.95], winter * 0.3), [0.80, 0.83, 0.87], w.white * 0.8);
    const plain = clamp((w.grey - w.rain * 0.5 - w.white) / 0.9); gz = lerp3(gz, [0.80, 0.825, 0.855], plain); gh = lerp3(gh, [0.885, 0.90, 0.915], plain); // dry cloud is bright: the palest thing there is but snow
    if (storm) { gz = lerp3(gz, [0.52, 0.555, 0.60], storm); gh = lerp3(gh, [0.625, 0.655, 0.695], storm); } // so much snow in the air lets less light down through it
    const dusky = open1 ** 0.6; gz = [gz[0] * dusky, gz[1] * dusky, gz[2] * mix(1, dusky, 0.9)]; gh = [gh[0] * dusky, gh[1] * dusky, gh[2] * mix(1, dusky, 0.9)];
    let nz: RGB = lerp3([0.012, 0.018, 0.042], [0.07, 0.105, 0.20], night), nh: RGB = lerp3([0.03, 0.04, 0.07], [0.17, 0.22, 0.33], night); if (storm) { nz = lerp3(nz, [0.012, 0.015, 0.024], storm * 0.6); nh = lerp3(nh, [nh[0] * 0.8, nh[1] * 0.78, nh[2] * 0.76], storm); }
    const k = ease(0, 1, dark), late = 1 - ease(-12, -4, deg), grey = ease(0.35, 0.95, w.grey);
    // #59: what tomorrow brings shows in the colour of the sunset.
    const omen = signs.duskCol.map((v, i) => v / [255, 168, 120][i]), omenK = ease(12, 0, deg) * ease(0, 0.4, signs.k), flare = mix(1, clamp(signs.dusk, 0.3, 1.4), omenK);
    this.paint(H, tint, SHOT * mix(1.2, 1.3, ease(3, 14, deg)), grey, gz, gh, late, nz, nh, omen, omenK, flare, hard);
    const hor = this.low.away, zen = this.low.top, warm = this.low.toward, du = this.du;
    this.horizon.setRGB(...hor, THREE.SRGBColorSpace); this.zenith.setRGB(...zen, THREE.SRGBColorSpace);
    // A blizzard comes in waves: a wall of white, then for a moment the trees again.
    const t = U.time.value, wave = w.white * (0.5 * Math.sin(t * 0.31) + 0.3 * Math.sin(t * 0.83 + 1) + 0.2 * Math.sin(t * 1.9));
    const see = Math.min(560, w.see * (1 + 2 * ease(135, 190, w.see)) * (1 - 0.3 * (w.white > 0.5 ? open : 0)) * (1 + 0.38 * wave));
    this.lost = w.see * (1 + 0.38 * w.white) + 4;
    this.fog.far = see; this.fog.near = w.white > 0.4 ? 2 : see * (see > 200 ? 0.24 : mix(0.22, 0.34, 1 - w.grey));
    if (storm) { const back = cam.position.distanceTo(me), h = drivenHaze(gust, open, back); this.fog.far = mix(this.fog.far, h.far, storm); this.fog.near = mix(this.fog.near, h.near, storm); this.lost = mix(this.lost, drivenHaze(0, 0, back).far + 3.5, storm); }
    // The far shore fades into the wooded hills behind it, not into the sky: dark and blue in clear air, paler under snow, gone when snow or rain hides them.
    const hills = clamp((w.see - 45) / 90), wood = lerp3(lerp3([0.34, 0.44, 0.47], lerp3([0.52, 0.60, 0.64], [0.36, 0.43, 0.45], plain), w.grey), [0.66, 0.73, 0.80], U.snow.value * 0.75 * (1 - 0.5 * U.shed.value)), dist = lerp3(hor, [hor[0] * wood[0], hor[1] * wood[1], hor[2] * wood[2]], hills);
    du.far.value.set(...dist); this.fog.color.setRGB(...dist, THREE.SRGBColorSpace); 
    // Mist takes its light from the whole sky, so at dawn and dusk it's paler and greyer than the air behind it.
    const top = this.low.top, whole = lerp3(hor, top, 0.45), pale = lum(whole) * 1.12, half = 0.55 * ease(9, 1, deg) * ease(-14, -7, deg); U.air.value.set(...lerp3(hor, [pale * 0.97, pale, pale * 1.05], half));
    // In clear air the furthest trees keep a little of their own colour.
    U.haze.value = mix(0.87, 1, clamp((110 - w.see) / 40));
    U.mist.value = mistAt(g, day, hour, w);

    du.hor.value.set(...hor); du.glow.value.set(...warm);
    U.glow.value.copy(du.glow.value); U.glowK.value = 0.7 * (1 - w.grey) * ease(-7, -2, deg) * (1 - ease(4, 10, deg)); // none by day, when it would cost every pixel a sum
    const air = Math.max(0, (190 / w.see) ** 2 * (1 + 0.5 * wave) - 1); du.veil.value = 0.0155 * air * (1 + 0.7 * air); /* (what hides a wood hides the sky over it too, sooner than it hides what's overhead: or trees just lost in the snow stand white against a darker sky) */ if (storm) du.veil.value = mix(du.veil.value, 1.0 + 0.9 * gust, storm); du.hills.value = hills; du.white.value = U.snow.value; du.crisp.value = crispAt(w.grey, dark);
    du.thick.value = 0.03 * (190 / w.see) ** 3.2; du.base.value = mix(4000, 900, ease(0.7, 0.95, w.grey)); du.patchy.value = 0.8 * (1 - ease(0.4, 0.9, w.grey));
    this.dirOf(at.az, deg * Math.PI / 180, du.sunDir.value); du.sunAt.value = Math.atan2(Math.cos(at.az), -Math.sin(at.az)); du.sunK.value = sun ? (1 - w.grey * 0.93) * ease(0, 0.05, sun.elev) : 0;
    du.going.value.set(0.5 + at.az / (78 - 30 * turn) * 90 / Math.PI, sun && dark < 0.95 ? 1 : 0);
    const age = moonAge(g.s.seed, day, hour), high = moonHigh(age, hour), full = 0.5 - 0.5 * Math.cos(age / LUNAR * Math.PI * 2), transit = (12 + age / LUNAR * 24) % 24, off = ((hour - transit + 36) % 24) - 12;
    this.dirOf(off / 12 * Math.PI, high * 0.95 - 0.02, du.moonDir.value);
    this.moonSheen = high > 0 ? clamp(k * moonL * (1 - w.grey * 0.95) * ease(0, 0.25, high) * 1.6) : 0;
    du.moonAge.value = age / LUNAR; du.moonLit.value = full; du.moonK.value = high > 0 ? k * (1 - w.grey * 0.9) + (1 - k) * 0.25 * (1 - w.grey) : 0;
    du.stars.value = ease(0.6, 1, dark) * ease(-4.5, -9, deg) * (1 - w.grey) * (1 - 0.6 * moonL);
    const au = g.s.sighting?.kind === 'aurora' && g.s.minute < g.s.sighting.until ? 1 : 0;
    this.auroraNow += (au - this.auroraNow) * Math.min(1, dt * 0.5);
    du.aurora.value = this.auroraNow * 0.75 * k * lightsShow(w);
    this.night.update(day, hour, this.px, pace.level > 3); du.milk.value.copy(this.night.turn).multiply(GALAXY);
    du.halo.value = signs.halo;
    const dogs = du.dogs.value = sun ? dogsAt(hard, w.grey, deg) : 0;
    if (dogs > 0) { // 22 degrees off, as high as the sun is: further round the higher that is
      const D = du.sunDir.value, f = Math.max(0.05, D.x * D.x + D.z * D.z), by = Math.acos(clamp((Math.cos(0.384) - D.y * D.y) / f, -1, 1)), c = Math.cos(by), n = Math.sin(by);
      du.dogA.value.set(D.x * c - D.z * n, D.y, D.x * n + D.z * c); du.dogB.value.set(D.x * c + D.z * n, D.y, D.z * c - D.x * n);
    }
    // The clouds: today's and, round midnight, tomorrow's. High up they catch the sun a while before and after the land does.
    const b2 = weatherBlend(g.s.seed, day, hour, g.sky), same = b2.a === b2.b, ca = cloudsFor(g.s.seed, same ? day : hour >= 23 ? day : day - 1, b2.a), kind = this.kind = same ? ca : blended(ca, cloudsFor(g.s.seed, hour >= 23 ? day + 1 : day, b2.b), b2.t); if (kind.even < 0.3) kind.cover *= grown(hour);
    const S = airAt(A, deg + 1.3, this.hour2).sun, body = (sunny: number, sky: number) => shown(tint([0, 1, 2].map((i) => (S[i] * sunny + H.sky[i] * sky) / Math.PI), 1), SHOT);
    const pale1 = lum(H.sky), inside = (sunny: number, sky: number) => shown(tint([0, 1, 2].map((i) => (S[i] * sunny + mix(H.sky[i], pale1, mix(0.65, 0.1, ease(14, 3, deg))) * sky * mix(1, 1.5, ease(14, 3, deg))) / Math.PI), 1), SHOT); // (light that has been about in a cloud for long has lost some of its blue, and the ground throws its own up at it; but under a low sun the side of it that lies in the shade is blue)
    const nc = lerp3([0.03, 0.035, 0.055], [0.13, 0.16, 0.22], night), thick = clamp(w.grey * 1.6 - 0.75);
    du.lit.value.set(...lerp3(lerp3(body(0.48, 1.4), lerp3(gh, gz, 0.3).map((v) => Math.min(1, v * 1.12)) as RGB, thick), nc, late)); du.dim.value.set(...lerp3(lerp3(body(0.10, 1.7), lerp3(gz, gh, 0.3).map((v) => v * mix(0.60, 0.78, plain)) as RGB, thick), nc.map((v) => v * 0.6) as RGB, late));
    // How so much of the sun's light and so much of the sky's look in a cloud: by day by the air's own sums; under a grey sky as pale as that is; by night as the moon has it.
    const toneKey = [deg * 8, w.grey * 60, late * 60, night * 60, dusky * 80, storm * 40, plain * 40].map(Math.round).join(); if (toneKey !== this.toned) {
      this.toned = toneKey; const gl = du.lit.value.toArray(), gd = du.dim.value.toArray().map((c) => c * 0.84) as RGB;
      this.clouds.paint((sunny, sky) => { const v = clamp((sunny * 0.70 + sky * 0.5 - 0.38) / 0.85); return lerp3(thick < 1 && late < 1 ? inside(sunny * 0.8, sky * 1.25) : gz, lerp3(gd, gl, v), Math.max(thick, late)); });
    }
    const top5 = airAt(A, deg + 2.2, this.hour2); SKY.cirrusCol.value.set(...lerp3(shown(tint([0, 1, 2].map((i) => (top5.sun[i] * mix(0.45, 0.8, ease(2, 14, deg)) + H.sky[i] * 1.4) / Math.PI), 1), SHOT), nc, late));
    this.dome.position.copy(cam.position);
    const sm = this.smoke; sm.lit.copy(du.lit.value).multiplyScalar(0.96); sm.dim.copy(du.dim.value).lerp(U.air.value, 0.5); sm.sun = du.sunK.value; sm.to.copy(du.sunDir.value); sm.dark = dark;
    const green = du.aurora.value * (0.75 + 0.25 * Math.sin(t * 0.13) * Math.sin(t * 0.31));

    // Light on the land: the sun by day, the moon by night.
    const dir = this.v, L = this.sun;
    if (sun && dark < 0.95) {
      dir.copy(du.sunDir.value); dir.y = Math.max(dir.y, 0.06); dir.normalize();
      let c = tint(H.sun, 1); if (U.snow.value > 0) c = lerp3(c, [lum(c), lum(c), lum(c)], 0.4 * U.snow.value * ease(3, 9, deg)); // an eye (and a camera) takes sunlit snow for white, unless the sun's going down
      const top = Math.max(...c, 1e-6);
      L.color.setRGB(c[0] / top, c[1] / top, c[2] / top); L.intensity = top * (1 - w.grey * 0.94) * ease(0, 0.03, sun.elev);
    } else {
      dir.copy(du.moonDir.value); dir.y = Math.max(dir.y, 0.25); dir.normalize();
      L.color.setRGB(0.55, 0.68, 1); L.intensity = 0.85 * moonL * (1 - w.grey * 0.9) * k;
    }
    this.wu(dir, L);
    // Shadows follow you in whole steps, so their edges don't crawl.
    const step = 60 / this.sun.shadow.mapSize.x * 16, x = Math.round(me.x / step) * step, z = Math.round(me.z / step) * step;
    L.target.position.set(x, me.y, z); L.position.copy(L.target.position).addScaledVector(dir, 75);
    // The rest comes from the whole sky, and off the ground, which snow makes a second sky of.
    const low = ease(15, 5, deg), blue = tint(H.sky, FILL), fill = lerp3(lerp3(blue, [lum(blue), lum(blue), lum(blue)], mix(0.48, 0.12, Math.max(ease(3, -4, deg), 0.6 * low))), [0.86 * 2.1 * open1, 0.91 * 2.1 * open1, 1.0 * 2.1 * open1], w.grey * 0.95), fk = Math.max(...fill, 1e-6), nig3: RGB = [0.45, 0.55, 0.82];
    const dayK = fk * mix(1, 1.05, U.snow.value) * (1 - ease(-7, -11, deg)), nightK = mix(0.21, 0.62, night) * k;
    this.hemi.intensity = Math.max(dayK, nightK, 0.7 * (dayK + nightK)); this.hemi.color.setRGB(...lerp3([fill[0] / fk, fill[1] / fk, fill[2] / fk].map((v) => mix(v, lum(fill) / fk, 0.35 * U.snow.value * (1 - 0.7 * low))) as RGB, nig3, nightK / (dayK + nightK))); // with snow about, the eye takes some of the blue of its shade for white; but not when the sun is low and gold, for beside that the shade is bluest
    const beam = L.intensity * (sun && dark < 0.95 ? Math.max(0.05, Math.sin(sun.elev)) * 0.35 : dir.y * 0.8 * U.snow.value), /* (the moon's too: snow under it lights whoever stands on it from below) */ gr = lerp3([0.22, 0.20, 0.15].map((v) => v * mix(1, 0.4, w.grey)) as RGB, [0.72, 0.76, 0.84], U.snow.value), thrown = (i: number, sc: number) => gr[i] * (this.hemi.color.toArray()[i] + sc * beam / Math.max(this.hemi.intensity, 0.05));
    this.hemi.groundColor.setRGB(thrown(0, L.color.r) * mix(1, 0.8, k), thrown(1, L.color.g) * mix(1, 0.9, k), thrown(2, L.color.b));
    if (storm) this.hemi.intensity *= 1 - storm * mix(0.27, 0.12, k);
    // The northern lights on the snow and the water.
    this.hemi.color.lerp(GREEN, green * 0.6); this.hemi.intensity += green * 0.3; this.horizon.lerp(GREEN, green * 0.02); this.zenith.lerp(GREEN, green * 0.05);
    U.sky.value.copy(this.hemi.color).multiplyScalar(this.hemi.intensity * 0.32);
    this.peaks = shown(lerp3([0.11, 0.095, 0.07], [0.62, 0.65, 0.68], 0.12 + 0.88 * U.snow.value).map((v, i) => v * (U.sunCol.value.toArray()[i] * 0.45 + U.sky.value.toArray()[i] * 0.8)), SHOT);

    // What's falling.
    const blowK = w.wind * (0.6 + 0.6 * open), lots = 0.7 + 0.3 * open;
    // Low blowing snow: wind over lying snow (or a blizzard), out in the open, not on the lowest detail steps.
    const lift = clamp((blowK - 0.45) / 0.6) * ease(0.3, 0.6, snow) + ease(0.5, 1, w.white) * 0.7 * open;
    this.blow = clamp(lift) * (pace.level <= 4 ? 1 : 0);
    this.coming.update(dt, Math.pow(w.snow, 0.7) * lots, w.rain * 0.8 * lots, this.blow, blowK, pace.level, glitterAt(hard * (1 - w.grey), k, moonL), storm, gust);
    const bright = mix(0.97, mix(0.14, 0.45, night), k); this.near.col.value.set(bright * mix(1, 0.72, k), bright * mix(1, 0.92, k), bright * mix(1.03, 1.22, k));
    if (storm) { const C = this.near.col.value, c = C.toArray(); C.set(...lerp3(c, c.map((v, i) => Math.max(v * mix(0.95, 1.6, k), hor[i] * 1.36 + 0.03)) as RGB, storm)); } // a blizzard's catches what light there is
    // By night a flake is as bright as the snow it falls on, for the same sky lights both: any darker and it comes down like soot.
    if (k > 0) { const C = this.near.col.value, s = U.sky.value.toArray(), m = U.sunCol.value.toArray(), lit = shown([0, 1, 2].map((i) => 0.86 * s[i] + 0.45 * m[i]), this.shot, k); C.set(Math.max(C.x, mix(C.x, lit[0], k)), Math.max(C.y, mix(C.y, lit[1], k)), Math.max(C.z, mix(C.z, lit[2], k))); }
  }
  /** The exposure the last picture was taken at (World3D.ts). */
  shot = 2;
  /** Direction and colour of the main light, for the water's glitter. */
  readonly toSun = new THREE.Vector3(0, 1, 0);
  readonly sunCol = new THREE.Color(0, 0, 0);
  private wu(dir: THREE.Vector3, L: THREE.DirectionalLight) { U.sun.value.copy(dir); U.sunCol.value.copy(L.color).multiplyScalar(L.intensity / 3); this.toSun.copy(dir); this.sunCol.copy(L.color).multiplyScalar(L.intensity / 3); }

  /** The clouds (clouds.ts), and what kind they are just now. */
  readonly clouds = new CloudSky(); private kind = cloudsFor(1, 1, 'clear'); private toned = '';
  /** A frame's work on them, after `update`. `mid`: the middle of the map, metres. They're lit by the sun till it's well down, then by the moon. */
  cloudy(r: THREE.WebGLRenderer, dt: number, me: THREE.Vector3, mid: number) { this.clouds.update(r, dt, this.kind, this.air.wind, this.deg > -7 ? this.du.sunDir.value : this.du.moonDir.value, me, mid, this.g.s.minute, pace.level); }
  /** How high the sun is, in degrees, below the horizon too. */
  deg = 0;
  /** How little cloud there is, 0..1. */
  clear = 1;
  private air0 = theAir() ?? plainAir(); private hour: Hour = emptyHour(this.air0); private hour2: Hour = emptyHour(this.air0);
  private airPic: THREE.DataTexture; private airNow = new Float32Array(AIR_W * AIR_H * 3); private painted = '';
  /** Colours on screen low in the sky away from the sun, low toward it, and high up. */
  private low = { away: [0, 0, 0] as RGB, toward: [0, 0, 0] as RGB, top: [0, 0, 0] as RGB };
  /** Works out the sky's colours on screen, when they've changed enough to see. */
  private paint(H: Hour, tint: (c: readonly number[], k: number) => RGB, shot: number, grey: number, gz: RGB, gh: RGB, late: number, nz: RGB, nh: RGB, omen: number[], omenK: number, flare: number, hard: number) {
    const key = [this.deg * 12, grey * 60, late * 80, gz[0] * 150, gh[0] * 150, nz[2] * 300, nh[2] * 300, omenK * 40, flare * 40, hard * 25].map(Math.round).join(); if (key === this.painted) return; this.painted = key;
    const A = this.air0, data = this.airPic.image.data as Uint16Array, half = THREE.DataUtils.toHalfFloat, from = [0, 0, 0], at = (i: number, j: number, k: number) => H.look[(j * A.turns + i) * 3 + k], L = this.low, day = ease(4, 14, this.deg), fire = ease(7, 1, this.deg) * ease(-8, -3, this.deg);
    for (const c of [L.away, L.toward, L.top]) c.fill(0);
    for (let j = 0; j < AIR_H; j++) for (let i = 0; i < AIR_W; i++) {
      const x = i / (AIR_W - 1) * (A.turns - 1), y = j / (AIR_H - 1) * (A.ups - 1), p = Math.min(A.turns - 2, Math.floor(x)), q = Math.min(A.ups - 2, Math.floor(y)), u = x - p, v = y - q, up = (j / (AIR_H - 1)) ** 2, side = Math.max(0, 1 - i / (AIR_W - 1) * 1.6) * Math.exp(-up * 5), pale = 0.4 * Math.exp(-up * 7) * (1 - side) * ease(0, 5, this.deg), blue = ease(11, -4, this.deg) * (1 - 0.75 * side);
      for (let k = 0; k < 3; k++) from[k] = mix(mix(at(p, q, k), at(p + 1, q, k), u), mix(at(p, q + 1, k), at(p + 1, q + 1, k), u), v) * mix(1, omen[k], side * omenK) * mix(1, flare, side);
      // Haze takes some colour out of the air low down; and at dusk the sky overhead is bluer to the eye than the sums say.
      const l = lum(from); for (let k = 0; k < 3; k++) from[k] = mix(from[k], l * [0.90, 0.99, 1.16][k], pale) * mix(1, [0.62, 0.92, 1.35][k], blue);
      // In a cold spell it's hard and pale: the ice in the air takes the depth out of the blue, most of all low down.
      // By day it's a deep clear blue, as it is so far north; the film would wash that out, so it's given back beforehand.
      if (day > 0) { const m = lum(from); for (let k = 0; k < 3; k++) from[k] = Math.max(0, m + (from[k] - m) * (1 - 0.12 * day * hard)); }
      if (hard > 0) { const h2 = hard * (0.34 + 0.34 * Math.exp(-up * 3)) * (1 - 0.7 * side), l2 = lum(from) * (1 + 0.35 * hard * up); for (let k = 0; k < 3; k++) from[k] = mix(from[k], l2 * [0.86, 1.0, 1.2][k], h2); }
      // Round a sun on the skyline the colours are deep, not washed out: gold low down, rose above it.
      if (fire > 0 && side > 0) { const m = lum(from), f = fire * side; for (let k = 0; k < 3; k++) from[k] = Math.max(0, m + (from[k] - m) * (1 + 0.55 * f)) * mix(1, [1.22, 0.93, 0.72][k], f); }
      const c = lerp3(lerp3(grey < 1 ? shown(tint(from, 1), shot) : gz, lerp3(gh, gz, ease(0, 0.7, up)), grey), lerp3(nh, nz, ease(0, 0.6, up)), late), o = (j * AIR_W + i) * 4;
      for (let k = 0; k < 3; k++) { data[o + k] = half(c[k]); this.airNow[(j * AIR_W + i) * 3 + k] = c[k]; }
      const add = (to: RGB, w: number) => { for (let k = 0; k < 3; k++) to[k] += c[k] * w; };
      if (j === 6 && i >= AIR_W / 2) add(L.away, 2 / AIR_W); if (j === 5 && i < 3) add(L.toward, 1 / 3); if (j === 20) add(L.top, 1 / AIR_W);
    }
    this.airPic.needsUpdate = true;
  }

  /**
   * The sky one way (`at`, atan(z, x)) as the dome shows it, in as many colours (rgba) as there are `rows`, from the skyline up: for the lake to
   * show (shore.ts). These are the dome's own sums, but for the finest of them.
   */
  strip(at: number, rows: Row[], out: Uint8Array, o: number) {
    const du = this.du, air = this.airNow, TAU = Math.PI * 2, part = (v: number) => v - Math.floor(v), turn = part((at - du.sunAt.value) / TAU + 0.5), round = Math.abs(turn - 0.5) * 2 * (AIR_W - 1), i = Math.min(AIR_W - 2, Math.floor(round)), u = round - i;
    const tops = du.ridges.value!.image as { data: Uint16Array; width: number }, r = Math.floor(part(at / TAU) * tops.width) * 4, hill = THREE.DataUtils.fromHalfFloat(tops.data[r]), peak = THREE.DataUtils.fromHalfFloat(tops.data[r + 1]);
    const [hor, far, glow, haze] = [du.hor, du.far, du.glow, du.haze].map((q) => q.value.toArray()), sun = du.sunDir.value, side = Math.cos(at) * sun.x + Math.sin(at) * sun.z, hazy = U.glowK.value * 0.8, thick = du.veil.value, hung = ease(2600, 1200, du.base.value); // (cloud over the tops, taken evenly)
    const few = this.clouds.few, col = Math.floor(part(at / TAU) * FEW[0]) * 4;
    for (const { up, flat, q, v, step, low } of rows) {
      const cl = Math.min(FEW[1] - 1, Math.floor(Math.sqrt(up) * FEW[1])) * FEW[0] * 4 + col, much = few[cl + 3] / 255; const s = Math.max(0, side * flat + sun.y * up), warm = s > 0.9 ? du.sunK.value * 0.12 * s ** 60 * (1 - much * 0.85) : 0, near = hazy > 0 ? s ** 5 * hazy * low : 0, veil = thick > 0.004 ? 1 - Math.exp(-thick / Math.max(up, 0.02)) : 0;
      const gloom = this.storm ? heavy(this.storm, Math.cos(at) * flat, up) : 1;
      const on = clamp((peak - up) / step + 0.5) * du.hills.value * (1 - hung * ease(0.45, 0.95, up / Math.max(peak, 1e-3))), wood = clamp((hill - up) / step + 0.5) * du.hills.value, e = (q * AIR_W + i) * 3, f = e + AIR_W * 3;
      for (let k = 0; k < 3; k++) {
        const p = air[e + k], g = air[f + k], y = p + (air[e + k + 3] - p) * u, z = g + (air[f + k + 3] - g) * u; let c = y + (z - y) * v;
        c += (few[cl + k] / 255 - c) * much; c += glow[k] * warm; c += (this.peaks[k] * 0.65 + hor[k] * 0.35 - c) * on; c += (far[k] - c) * wood; c += (hor[k] - c) * veil; out[o + k] = 255 * Math.min(1, (c + (haze[k] - c) * near) * gloom);
      }
      out[o + 3] = 255; o += 4;
    }
  }
  /** The mountains' colour on screen, taken all together. */
  private peaks: RGB = [0, 0, 0];

  /** Points are sized in device pixels. */
  setSize(h: number, dpr: number, metre: number) { this.px = Math.max(0.55, h * dpr / 900); this.near.px.value = metre; }
  private px = 1;

  dispose() {
    this.dome.geometry.dispose(); this.dome.material.dispose(); this.night.dispose(); this.coming.dispose();
    this.sun.dispose(); this.du.fog3.value?.dispose(); this.du.ridges.value?.dispose(); this.du.range.value?.dispose(); this.du.lie.value?.dispose(); this.airPic.dispose(); this.clouds.dispose();
  }
}
