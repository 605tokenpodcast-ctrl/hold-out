/**
 * The sky and the light it gives: a dome with the sun, moon, Milky Way and clouds (stars and northern
 * lights are in night.ts), the sun (or moon) as the one shadow-casting light, and the haze and morning
 * mist (snow and rain are in falling.ts). Every hour, season and kind of weather comes from the game's own clock.
 */
import * as THREE from 'three';
import type { Game } from '../../src/sim/game';
import { darkness, dayOf, goldenLight, hourOf, iceState, snowCover, sunTimes, type Weather } from '../../src/sim/climate';
import { sunPos } from '../../src/game/sun-shadow';
import { moonAge, moonHigh, moonlight, nightLevel, LUNAR } from '../../src/game/night-sky';
import { skySigns, weatherBlend } from '../../src/game/weather-look';
import { rimeAt } from '../../src/game/cold-look';
import { U, clamp, ease, mix } from './kit';
import { pace } from './pace';
import { Falling } from './falling';
import { NightLights } from './night';
import { photo } from './photos';

type RGB = [number, number, number];
const lerp3 = (a: RGB, b: RGB, t: number): RGB => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** What each weather does to the sky: how grey, how far you see (metres), what falls, how hard it blows. */
interface Air { grey: number; white: number; see: number; snow: number; rain: number; wind: number }
export const AIR: Record<Weather, Air> = {
  clear: { grey: 0.08, white: 0, see: 190, snow: 0, rain: 0, wind: 0.14 },
  wind: { grey: 0.32, white: 0, see: 170, snow: 0, rain: 0, wind: 0.75 },
  overcast: { grey: 0.92, white: 0, see: 135, snow: 0, rain: 0, wind: 0.2 },
  rain: { grey: 1, white: 0, see: 80, snow: 0, rain: 1, wind: 0.35 },
  snow: { grey: 1, white: 0.45, see: 52, snow: 0.5, rain: 0, wind: 0.3 },
  blizzard: { grey: 1, white: 1, see: 21, snow: 1, rain: 0, wind: 1 },
};
export function airNow(g: Game, minute = g.s.minute): Air {
  const day = dayOf(minute), b = weatherBlend(g.s.seed, day, hourOf(minute), g.sky), p = AIR[b.a], q = AIR[b.b];
  return { grey: mix(p.grey, q.grey, b.t), white: mix(p.white, q.white, b.t), see: mix(p.see, q.see, b.t), snow: mix(p.snow, q.snow, b.t), rain: mix(p.rain, q.rain, b.t), wind: mix(p.wind, q.wind, b.t) };
}

/** How sharply the far mountains stand out, 0..1: on clear and windy days, not under a grey sky or at night. */
export const crispAt = (grey: number, dark: number) => clamp((0.88 - grey) / 0.5) * (1 - clamp(dark));

/** How wet rain has left things, 0..1: soaked within the hour, dry some five hours after it stops, sooner in wind. Worked out from the clock, so it's the same after a reload. */
export function dampNow(g: Game): number {
  const dry = 300 - 140 * airNow(g).wind; let wet = 0;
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
/** The sine of the angle the top edge of the mountains' picture stands at (../art/sky.py's TOP). */
const TOP = 0.24;
/** The mountains round the lake (../art/sky.py): which way each slope faces (r east, g south), its height (b, 1500 m) and how far off it is (a). Its five bands lie one above another in the file. */
function rangePicture(): { look: THREE.DataTexture; tops: Float32Array | null } {
  const im = photo('range'), w = im?.naturalWidth ?? 1, h = (im?.naturalHeight ?? 5) / 5, out = new Uint8Array(w * h * 4).fill(128);
  let tops: Float32Array | null = null;
  if (im) {
    const c = document.createElement('canvas'); c.width = w; c.height = h * 5;
    const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, w, h * 5).data;
    // Along the rows, as they lie in memory: down the columns takes several times as long. The fifth band is the skyline, finer than a pixel: how much of each column isn't sky.
    const land = new Float32Array(w);
    for (let k = 0; k < 5; k++) for (let j = 0; j < h; j++) {
      let from = (k * h + j) * w * 4, to = (h - 1 - j) * w * 4 + k;
      if (k < 4) for (let i = 0; i < w; i++, from += 4, to += 4) out[to] = d[from];
      else for (let i = 0; i < w; i++, from += 4) land[i] += 1 - d[from] / 255;
    }
    tops = land.map((v) => v / h * TOP);
  }
  const look = new THREE.DataTexture(out, w, h); look.wrapS = THREE.RepeatWrapping; look.magFilter = THREE.LinearFilter; look.needsUpdate = true;
  // Smaller copies for soft screens, or the gullies flicker as you turn; and squeezed ones, since the picture is finer up and down than along.
  look.minFilter = THREE.LinearMipmapLinearFilter; look.generateMipmaps = true; look.anisotropy = 4;
  return { look, tops };
}
/** How high the near wooded hills (r) and the mountains behind them (g) stand, all the way round. */
function ridgePicture(tops: Float32Array | null): THREE.DataTexture {
  const n = 4096, out = new Uint16Array(n * 4);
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

/** How fast the mist thins with height, per metre (kit.ts has the same sum for the land). */
const THIN = 0.42;

/** The galaxy's axes among the stars, as columns: to its heart, along its plane, and out of it. */
const GALAXY = new THREE.Matrix3(-0.0549, 0.4941, -0.8677, -0.8734, -0.4448, -0.1981, -0.4838, 0.7470, 0.4560);
const GREEN = new THREE.Color(0.10, 0.62, 0.34);

/** How thick the mist lies on the low ground and the lake: most round sunrise after a still night, more on some days than others, and a little in rain. */
export function mistAt(g: Pick<Game, 's' | 'season'>, day: number, hour: number, w: Air): number {
  const { rise } = sunTimes(day), some = fr(Math.sin((g.s.seed % 9973) * 0.37 + day * 12.9898) * 43758.5453);
  const morning = ease(rise - 3, rise - 0.3, hour) * (1 - ease(rise + 1, rise + 3.2, hour)) * (1 - ease(0.2, 0.5, w.wind)) * (1 - clamp(w.snow * 3 + w.rain));
  const m = morning * ease(0.25, 0.85, some) * (iceState(g.season) === 'solid' ? 0.35 : 1) + w.rain * 0.16;
  return m < 0.01 ? 0 : m * 0.05;
}

/** #165: how much of the northern lights, and of the light they give, comes through the weather. */
export const lightsShow = (w: Pick<Air, 'grey'>) => 1 - ease(0.2, 0.85, w.grey);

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
  private night: NightLights;
  private du = {
    uTime: U.time, zen: { value: new THREE.Vector3() }, hor: { value: new THREE.Vector3() }, glow: { value: new THREE.Vector3() }, glowK: { value: 0 },
    sunDir: { value: new THREE.Vector3(0, -1, 0) }, sunK: { value: 0 }, moonDir: { value: new THREE.Vector3(0, -1, 0) }, moonAge: { value: 0 }, moonK: { value: 0 },
    stars: { value: 0 }, aurora: { value: 0 }, cloud: { value: 0 }, cloudCol: { value: new THREE.Vector3() }, halo: { value: 0 }, wind: { value: 0 }, haze: U.glow, hazeK: U.glowK, hills: { value: 1 }, crisp: { value: 0 }, veil: { value: 0 }, mist: U.mist, eye: U.eye, milk: { value: new THREE.Matrix3() }, white: { value: 0 }, fog3: { value: null as THREE.Texture | null }, ridges: { value: null as THREE.Texture | null }, range: { value: null as THREE.Texture | null }, light: U.sun, lightCol: U.sunCol,
  };
  private auroraNow = 0;
  /** Snow blowing low along the ground, 0..1. */
  blow = 0;
  /** #140: moonlight on the water tonight, 0..1. */
  moonSheen = 0;

  constructor(private g: Game) {
    this.du.fog3.value = noisePicture(); const far = rangePicture(); this.du.range.value = far.look; this.du.ridges.value = ridgePicture(far.tops);
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(900, 40, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false, uniforms: this.du,
      vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww; }', // as far as can be, and drawn last: only where nothing stands before it
      fragmentShader: `
        varying vec3 d; uniform float uTime, glowK, sunK, moonAge, moonK, stars, aurora, cloud, halo, wind, hazeK, hills, crisp, white, veil, mist;
        uniform vec3 zen, hor, glow, sunDir, moonDir, cloudCol, haze, eye, light, lightCol; uniform mat3 milk;
        float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        // Five layers of noise out of a picture of three.
        uniform sampler2D fog3, ridges, range;
        float fbm(vec2 p) { return texture2D(fog3, p / 32.0).r + texture2D(fog3, p * 0.2505 + 0.37).r * 0.125; }
        void main() {
          vec3 v = normalize(d), vx = dFdx(v), vy = dFdy(v); float up = max(v.y, 0.0);
          vec3 c = mix(hor, zen, pow(smoothstep(0.0, 0.75, up + 0.02), 0.62));
          float s = max(dot(v, sunDir), 0.0);
          // Low sun: a warm band along the horizon on its side.
          float side = pow(max(0.0, dot(normalize(v.xz + 1e-5), normalize(sunDir.xz + 1e-5))) , 2.0);
          c = mix(c, glow, glowK * (0.25 + 0.75 * side) * exp(-up * 5.0));
          // The Milky Way, with its dark lanes; the stars themselves are points (night.ts).
          if (stars > 0.01) {
            vec3 g = v * milk; float b2 = g.z * g.z; // along the galaxy's own axes: z out of its plane, x to its heart
            float n = fbm(g.xy * 3.2 + g.z * 5.0 + 9.0), lane = smoothstep(0.42, 0.66, fbm(g.xy * 5.5 + vec2(g.z * 11.0, 4.0))) * exp(-b2 * 90.0);
            c += stars * vec3(0.25, 0.265, 0.32) * exp(-b2 * 15.0) * (0.25 + 1.1 * n) * (0.75 + 0.35 * g.x) * (1.0 - 0.75 * lane) * smoothstep(0.03, 0.4, up);
          }
          // The northern lights' glow on the air under their curtains.
          if (aurora > 0.01) c += aurora * vec3(0.03, 0.20, 0.11) * max(0.0, 0.35 - v.z) * exp(-pow((up - 0.24) * 3.2, 2.0));
          float cl = 0.0, m = dot(v, moonDir);
          if (cloud > 0.01 && up > 0.0) {
            vec2 p = v.xz / (0.12 + up) * 0.75 + vec2(uTime * (0.004 + 0.02 * wind), 0.0);
            // Light coming through the thin of the cloud, round the sun and the moon.
            float through = pow(s, 7.0) * sunK * 0.9 + pow(max(m, 0.0), 22.0) * moonK * 0.32;
            // High up, thin combed ice cloud that catches it first.
            vec2 hp = v.xz / (0.2 + up); float wisp = texture2D(fog3, vec2(hp.x * 0.020 + hp.y * 0.012 + uTime * 0.0001, hp.y * 0.085 - hp.x * 0.022)).r * 0.6 + texture2D(fog3, vec2(hp.x * 0.05, hp.y * 0.24 - hp.x * 0.06)).r * 0.4;
            wisp = smoothstep(0.40, 0.72, wisp) * smoothstep(0.03, 0.3, up) * 0.55 * (1.0 - smoothstep(0.35, 0.9, cloud));
            c = mix(c, cloudCol * 1.02 + glow * (through * 0.5 + glowK * 0.35 * side), wisp);
            float f = fbm(p);
            cl = smoothstep(0.78 - cloud * 0.62, 1.02 - cloud * 0.5, f) * smoothstep(0.0, 0.16, up);
            // Lit on the side toward the sun, darker through the thick of them.
            float thick = fbm(p * 1.7 + 4.0), lit = clamp((f - fbm(p + sunDir.xz * 0.22)) * 2.4, -0.16, 0.24);
            vec3 cc = cloudCol * (1.02 - 0.26 * smoothstep(0.3, 0.8, thick) * smoothstep(0.1, 0.9, cl) + lit);
            cc += mix(vec3(1.0, 0.96, 0.9), glow, glowK) * through * (0.10 + 0.9 * cl * (1.0 - cl) * 2.0) * (1.0 - 0.8 * smoothstep(0.5, 1.0, cloud));
            c = mix(c, cc + glow * glowK * (0.25 * side + max(lit, 0.0)), cl * 0.92);
          }
          c += vec3(1.0, 0.93, 0.78) * sunK * (smoothstep(0.99955, 0.9998, s) * 1.6 + pow(s, 900.0) * 0.6 + pow(s, 40.0) * 0.16) * (1.0 - cl * 0.85);
          if (halo > 0.01) c += vec3(1.0, 0.95, 0.85) * halo * sunK * 0.4 * exp(-pow((acos(min(s, 1.0)) - 0.384) * 40.0, 2.0));
          if (moonK > 0.01 && m > 0.9) {
            vec3 mx = normalize(cross(moonDir, vec3(0.0, 1.0, 0.0))), my = cross(mx, moonDir);
            vec2 p = vec2(dot(v, mx), dot(v, my)) / 0.026; float r = length(p);
            float ph = moonAge * 6.28318, zz = sqrt(max(0.0, 1.0 - r * r));
            float lit = smoothstep(-0.05, 0.12, dot(vec3(p, zz), vec3(sin(ph), 0.0, -cos(ph))));
            float disc = smoothstep(1.0, 0.94, r);
            c = mix(c, vec3(0.93, 0.95, 0.98) * (0.8 + 0.25 * n2(p * 2.4)) * lit + c * 0.8 * (1.0 - lit), disc * moonK * (1.0 - cl * 0.8));
            c += vec3(0.5, 0.6, 0.8) * moonK * pow(max(m, 0.0), 260.0) * 0.35;
            c += vec3(0.8, 0.85, 1.0) * halo * moonK * 0.12 * exp(-pow((acos(min(m, 1.0)) - 0.384) * 40.0, 2.0));
          }
          float hz = pow(s, 5.0) * hazeK * exp(-up * 6.0);
          // Real mountains (../art/sky.py) behind a near row of wooded hills, lit by whatever lights the land.
          if (hills > 0.01 && v.y < 0.25) {
            vec2 dir = normalize(v.xz); float at = atan(dir.y, dir.x) / 6.2831853; vec2 tops = texture2D(ridges, vec2(at, 0.5)).rg;
            float on = smoothstep(0.0012, -0.0012, v.y - tops.y);
            if (on > 0.0) {
              // How far a pixel reaches in the picture, worked out from the turn itself: 'at' jumps where the circle closes, which would draw a line up the peaks.
              float turn = 6.2831853 * length(v.xz);
              vec4 q = textureGrad(range, vec2(at, max(v.y, 0.0) / ${TOP}), vec2((dir.x * vx.z - dir.y * vx.x) / turn, vx.y / ${TOP}), vec2((dir.x * vy.z - dir.y * vy.x) / turn, vy.y / ${TOP})); vec2 e = (q.rg - 0.5) * 2.0;
              float lit = max(dot(vec3(e.x, sqrt(max(0.0, 1.0 - dot(e, e))), e.y), light), 0.0), high = q.b, off = q.a * q.a, steep = smoothstep(0.56, 0.74, length(e));
              // In clear air (crisp) they stand out as landmarks: light from the side the sun is on rakes across them, and steep faces are bare, dark rock that sheds its snow.
              vec2 aside = vec2(-dir.y, dir.x); float rake = dot(e, aside) * clamp(dot(light.xz, aside) * 2.5, -1.0, 1.0);
              float sunny = mix(smoothstep(0.0, 0.75, lit), smoothstep(-0.4, 0.25, lit - 0.45 * light.y - 0.58 + 0.8 * rake), crisp);
              // Trees to 500 m or so, then bare rock; snow lies on the tops from the start and comes down as winter does.
              vec3 hill = mix(vec3(0.36, 0.46, 0.46), vec3(0.60, 0.62, 0.64), smoothstep(0.26, 0.44, high)) * mix(vec3(1.0), vec3(0.88, 0.90, 0.94) - 0.22 * steep, crisp);
              float line = mix(0.70, 0.02, smoothstep(0.0, 0.55, white)), snow = smoothstep(line, line + 0.14, high + 0.10 * (0.5 - lit)) * (1.0 - 0.7 * crisp * steep);
              hill = mix(hill, vec3(0.98, 1.01, 1.04), snow * mix(0.62, 1.0, smoothstep(0.24, 0.42, high)));
              float bright = max(lightCol.r, max(lightCol.g, lightCol.b));
              hill *= hor * mix(vec3(1.0), mix(mix(vec3(0.66, 0.71, 0.80), vec3(0.42, 0.51, 0.68), crisp), 1.10 * mix(vec3(1.0), lightCol / max(bright, 0.001), 0.6), sunny), min(1.0, bright * 1.6));
              c = mix(c, mix(hill, hor, 1.0 - mix(0.80 * exp(-off * 1.5), 0.88 * exp(-off), crisp)), on * hills);
            }
            on = smoothstep(0.0016, -0.0016, v.y - tops.x);
            if (on > 0.0) {
              vec3 hill = hor * vec3(0.50, 0.60, 0.65);
              hill = white < 0.01 ? hill : mix(hill, hor * 1.02, white * (0.25 + 0.4 * smoothstep(tops.x - 0.09, tops.x, v.y)) * (0.6 + 0.4 * n2(dir * 60.0 + v.y * 90.0)));
              c = mix(c, mix(hill, hor, 0.2 + 0.18 * smoothstep(0.06, 0.0, v.y)), on * hills);
            }
          }
          // Falling snow and rain hide the sky as they hide the land; so does mist, looking along it.
          if (veil > 0.004) c = mix(c, hor, 1.0 - exp(-veil / max(up, 0.02)));
          if (mist > 0.0) c = mix(c, hor * 1.05, 1.0 - exp(-mist * exp(-eye.y * ${THIN}) / (${THIN} * max(up, 0.004))));
          c = mix(c, haze, hz * 0.8);
          gl_FragColor = vec4(c, 1.0);
        }`,
    }));
    this.dome.renderOrder = 10; this.dome.frustumCulled = false;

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

  /** `me`: your feet. `open`: how open to the wind it is here, 0..1. `far`: metres the forest is drawn to. */
  update(dt: number, me: THREE.Vector3, cam: THREE.PerspectiveCamera, open: number, far: number) {
    const g = this.g, day = dayOf(g.s.minute), hour = hourOf(g.s.minute), season = g.season, w = airNow(g);
    this.air = w;
    const dark = this.dark = darkness(day, hour), snow = snowCover(season), gold = goldenLight(day, hour) * (1 - w.grey * 0.85);
    U.snow.value = clamp(snow + (w.snow > 0.3 && snow < 0.15 ? 0.12 : 0)); if (Math.abs(g.s.minute - this.dampAt) >= 5) { this.dampAt = g.s.minute; this.damp = dampNow(g); }
    U.damp.value = this.damp;
    U.rime.value = rimeAt(g.s.seed, day, hour, g.sky);
    U.wind.value = w.wind * (0.45 + 0.75 * open);
    const signs = skySigns(g.s.seed, day, hour, g.sky);
    const moonL = moonlight(g.s.seed, day, hour), night = nightLevel(moonL, w.grey, snow);
    // #136: how far the sun has climbed today (0 at rise and set, 1 at noon). A low sun on a clear day means long
    // shadows and warm light: gold-pink in the morning, orange in the evening; noon is whiter and cooler.
    const { rise: r0, set: s0 } = sunTimes(day), up = hour > r0 && hour < s0, f = clamp((hour - r0) / (s0 - r0)), am = f < 0.5;
    const low = up ? (1 - ease(0.2, 0.95, Math.sin(Math.PI * f))) * (1 - w.grey * 0.9) : 0;

    // Colours of the sky itself (as shown on screen).
    let zen = lerp3([0.20, 0.40, 0.68], [0.56, 0.61, 0.66], w.grey), hor = lerp3([0.71, 0.795, 0.865], [0.70, 0.74, 0.775], w.grey);
    const winter = clamp((season - 10) / 25);
    zen = lerp3(zen, [0.38, 0.54, 0.74], winter * 0.4 * (1 - w.grey)); hor = lerp3(hor, [0.84, 0.89, 0.94], winter * 0.45);
    zen = lerp3(zen, [0.78, 0.81, 0.85], w.white * 0.8); hor = lerp3(hor, [0.80, 0.83, 0.87], w.white * 0.8);
    const goldHor: RGB = [0.94, 0.77, 0.56];
    hor = lerp3(hor, goldHor, gold * 0.55); zen = lerp3(zen, [0.36, 0.44, 0.62], gold * 0.35);
    // #136: a low sun tints the sky too: rose and cool gold in the morning, orange going violet in the evening.
    hor = lerp3(hor, am ? [0.92, 0.80, 0.74] : [0.96, 0.74, 0.52], low * 0.35); zen = lerp3(zen, am ? [0.40, 0.50, 0.70] : [0.38, 0.40, 0.60], low * 0.25);
    const nz: RGB = lerp3([0.012, 0.018, 0.042], [0.07, 0.105, 0.20], night), nh: RGB = lerp3([0.03, 0.04, 0.07], [0.17, 0.22, 0.33], night);
    const k = ease(0, 1, dark);
    const twi = Math.sin(clamp(dark) * Math.PI) * (1 - w.grey * 0.8);
    zen = lerp3(zen, nz, k); hor = lerp3(hor, nh, k); hor = lerp3(hor, [0.55, 0.42, 0.50], twi * 0.4);
    this.horizon.setRGB(...hor, THREE.SRGBColorSpace); this.zenith.setRGB(...zen, THREE.SRGBColorSpace);
    this.fog.color.copy(this.horizon);
    // A blizzard comes in waves: a wall of white, then for a moment the trees again.
    const t = U.time.value, wave = w.white * (0.5 * Math.sin(t * 0.31) + 0.3 * Math.sin(t * 0.83 + 1) + 0.2 * Math.sin(t * 1.9));
    const see = Math.min(far, w.see * (1 - 0.3 * (w.white > 0.5 ? open : 0)) * (1 + 0.38 * wave));
    this.lost = w.see * (1 + 0.38 * w.white) + 4;
    this.fog.far = see; this.fog.near = w.white > 0.4 ? 2 : see * 0.22;
    // In clear air the furthest trees keep a little of their own colour. Where trees stop short of the skyline, the haze has to hide that.
    U.haze.value = far > 88 || this.lost < far ? mix(0.87, 1, clamp((110 - w.see) / 40)) : 0.97;
    U.mist.value = mistAt(g, day, hour, w);

    const du = this.du;
    du.zen.value.set(...zen); du.hor.value.set(...hor);
    du.glow.value.set(signs.duskCol[0] / 255, signs.duskCol[1] / 255 * 0.85, signs.duskCol[2] / 255 * 0.72);
    du.glowK.value = clamp(gold * 0.65 + twi * 1.0) * (1 - w.grey * 0.75) * clamp(signs.dusk, 0.3, 1.4);
    U.glow.value.copy(du.glow.value).lerp(new THREE.Vector3(1, 0.93, 0.8), 0.35); U.glowK.value = du.glowK.value * 0.75;
    du.veil.value = 560 / (w.see * w.see) * (1 + 0.5 * wave) - 0.0155; du.hills.value = clamp((w.see - 45) / 90); du.white.value = U.snow.value; du.crisp.value = crispAt(w.grey, dark);
    const sun = sunPos(day, hour);
    if (sun) { this.dirOf(sun.az, sun.elev, du.sunDir.value); du.sunK.value = (1 - w.grey * 0.93) * ease(0, 0.05, sun.elev); }
    else { const { rise } = sunTimes(day); this.dirOf(hour < rise || hour < 6 ? -1.35 : 1.35, -0.06, du.sunDir.value); du.sunK.value = 0; }
    const age = moonAge(g.s.seed, day, hour), high = moonHigh(age, hour), transit = (12 + age / LUNAR * 24) % 24, off = ((hour - transit + 36) % 24) - 12;
    this.dirOf(off / 12 * Math.PI, high * 0.95 - 0.02, du.moonDir.value);
    this.moonSheen = high > 0 ? clamp(k * moonL * (1 - w.grey * 0.95) * ease(0, 0.25, high) * 1.6) : 0;
    du.moonAge.value = age / LUNAR; du.moonK.value = high > 0 ? k * (1 - w.grey * 0.9) + (1 - k) * 0.25 * (1 - w.grey) : 0;
    du.stars.value = ease(0.5, 1, dark) * (1 - w.grey) * (1 - 0.6 * moonL);
    const au = g.s.sighting?.kind === 'aurora' && g.s.minute < g.s.sighting.until ? 1 : 0;
    this.auroraNow += (au - this.auroraNow) * Math.min(1, dt * 0.5);
    du.aurora.value = this.auroraNow * 0.75 * k * lightsShow(w);
    this.night.update(day, hour, this.px, pace.level > 3); du.milk.value.copy(this.night.turn).multiply(GALAXY);
    du.cloud.value = clamp(w.grey * 1.0 + 0.24); du.halo.value = signs.halo; du.wind.value = w.wind;
    const cc = lerp3(lerp3([0.95, 0.95, 0.96], [0.66, 0.69, 0.73], w.grey), lerp3([0.03, 0.035, 0.055], [0.13, 0.16, 0.22], night), k);
    du.cloudCol.value.set(...lerp3(cc, goldHor, gold * 0.3));
    this.dome.position.copy(cam.position);
    const green = du.aurora.value * (0.75 + 0.25 * Math.sin(t * 0.13) * Math.sin(t * 0.31));

    // Light on the land: the sun by day, the moon by night.
    const dir = this.v, L = this.sun;
    if (sun && dark < 0.95) {
      dir.copy(du.sunDir.value); dir.y = Math.max(dir.y, 0.06); dir.normalize();
      const warm = Math.max(gold, low * 0.75);
      L.color.setRGB(mix(0.97, 1, warm), mix(0.97, am ? 0.78 : 0.66, warm), mix(0.98, am ? 0.6 : 0.38, warm));
      L.intensity = 4.1 * (1 - w.grey * 0.94) * ease(0, 0.09, sun.elev) * mix(1, 0.8, warm);
    } else {
      dir.copy(du.moonDir.value); dir.y = Math.max(dir.y, 0.25); dir.normalize();
      L.color.setRGB(0.55, 0.68, 1); L.intensity = 0.85 * moonL * (1 - w.grey * 0.9) * k;
    }
    this.wu(dir, L);
    // Shadows follow you in whole steps, so their edges don't crawl.
    const step = 60 / this.sun.shadow.mapSize.x * 16, x = Math.round(me.x / step) * step, z = Math.round(me.z / step) * step;
    L.target.position.set(x, me.y, z); L.position.copy(L.target.position).addScaledVector(dir, 75);
    const day3 = lerp3([0.62, 0.74, 0.95], [0.86, 0.91, 1.0], w.grey), nig3: RGB = [0.36, 0.47, 0.82], sky3 = lerp3(day3, nig3, k);
    this.hemi.color.setRGB(...lerp3(sky3, [1.0, 0.82, 0.64], gold * 0.35));
    const gr = lerp3([0.40, 0.36, 0.28], [0.72, 0.76, 0.84], U.snow.value);
    this.hemi.groundColor.setRGB(gr[0] * mix(1, 0.4, k), gr[1] * mix(1, 0.5, k), gr[2] * mix(1, 0.85, k));
    this.hemi.intensity = mix(mix(1.15, 2.2, w.grey) * mix(1, 0.8, winter) * mix(1, 0.7, low), mix(0.13, 0.62, night), k);
    // The northern lights on the snow and the water.
    this.hemi.color.lerp(GREEN, green * 0.6); this.hemi.intensity += green * 0.3; this.horizon.lerp(GREEN, green * 0.02); this.zenith.lerp(GREEN, green * 0.05);
    U.sky.value.copy(this.hemi.color).multiplyScalar(this.hemi.intensity * 0.32);

    // What's falling.
    const blowK = w.wind * (0.6 + 0.6 * open), lots = 0.7 + 0.3 * open;
    // Low blowing snow: wind over lying snow (or a blizzard), out in the open, not on the lowest detail steps.
    const gust = clamp((blowK - 0.45) / 0.6) * ease(0.3, 0.6, snow) + ease(0.5, 1, w.white) * 0.7 * open;
    this.blow = clamp(gust) * (pace.level <= 4 ? 1 : 0);
    this.coming.update(dt, Math.pow(w.snow, 0.7) * lots, w.rain * 0.8 * lots, this.blow, blowK, pace.level);
    const bright = mix(0.97, mix(0.14, 0.45, night), k); this.near.col.value.set(bright, bright, bright * 1.03);
  }
  /** Direction and colour of the main light, for the water's glitter. */
  readonly toSun = new THREE.Vector3(0, 1, 0);
  readonly sunCol = new THREE.Color(0, 0, 0);
  private wu(dir: THREE.Vector3, L: THREE.DirectionalLight) { U.sun.value.copy(dir); U.sunCol.value.copy(L.color).multiplyScalar(L.intensity / 3); this.toSun.copy(dir); this.sunCol.copy(L.color).multiplyScalar(L.intensity / 3); }

  /** Points are sized in device pixels. */
  setSize(h: number, dpr: number, metre: number) { this.px = Math.max(0.55, h * dpr / 900); this.near.px.value = metre; }
  private px = 1;

  dispose() {
    this.dome.geometry.dispose(); this.dome.material.dispose(); this.night.dispose(); this.coming.dispose();
    this.sun.dispose(); this.du.fog3.value?.dispose(); this.du.ridges.value?.dispose(); this.du.range.value?.dispose();
  }
}
