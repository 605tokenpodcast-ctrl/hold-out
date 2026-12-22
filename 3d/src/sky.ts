/**
 * The sky and the light it gives: a dome with the sun, moon, stars, clouds and northern lights, the
 * sun (or moon) as the one shadow-casting light, the haze that hides the distance, and the snow and
 * rain blowing past. Every hour, season and kind of weather comes from the game's own clock.
 */
import * as THREE from 'three';
import type { Game } from '../../src/sim/game';
import { darkness, dayOf, goldenLight, hourOf, snowCover, sunTimes, type Weather } from '../../src/sim/climate';
import { sunPos } from '../../src/game/sun-shadow';
import { moonAge, moonHigh, moonlight, nightLevel, LUNAR } from '../../src/game/night-sky';
import { skySigns, weatherBlend } from '../../src/game/weather-look';
import { rimeAt } from '../../src/game/cold-look';
import { U, clamp, ease, mix } from './kit';
import { pace } from './pace';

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
export function airNow(g: Game): Air {
  const day = dayOf(g.s.minute), b = weatherBlend(g.s.seed, day, hourOf(g.s.minute), g.sky), p = AIR[b.a], q = AIR[b.b];
  return { grey: mix(p.grey, q.grey, b.t), white: mix(p.white, q.white, b.t), see: mix(p.see, q.see, b.t), snow: mix(p.snow, q.snow, b.t), rain: mix(p.rain, q.rain, b.t), wind: mix(p.wind, q.wind, b.t) };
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
/** How high each of the three far ridges stands, all the way round. */
function ridgePicture(): THREE.DataTexture {
  const n = 4096, out = new Uint16Array(n * 4);
  for (let i = 0; i < n; i++) {
    const a = (i + 0.5) / n * Math.PI * 2, x = Math.cos(a), y = Math.sin(a);
    for (let k = 0; k < 3; k++) {
      let s = 0, amp = 0.5, px = x * (2.3 + k * 0.7) + 7 * k + 3, py = y * (2.3 + k * 0.7) + 7 * k + 3;
      for (let o = 0; o < 5; o++) { s += amp * n2(px, py); px = px * 2.03 + 17.1; py = py * 2.03 + 17.1; amp /= 2; }
      out[i * 4 + k] = THREE.DataUtils.toHalfFloat(0.012 + 0.046 * k + (0.05 + 0.055 * k) * s + 0.01 * n2(x * (26 - 6 * k) + k * 9, y * (26 - 6 * k) + k * 9) + (k ? 0 : 0.006 * n2(x * 150, y * 150)));
    }
  }
  return picture(out, n, 1, THREE.RGBAFormat);
}

const FLAKES = 5200, DROPS = 1500, BOX = 26, DRIFT = 700, DBOX = 22;

export class Sky {
  readonly group = new THREE.Group();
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
  readonly falling = new THREE.Group();
  private flakes: THREE.Points;
  private drops: THREE.LineSegments;
  /** #137: snow blown low along the ground in wind, streaks moving with it. */
  private drifting: THREE.LineSegments;
  private dru = { uTime: U.time, eye: U.eye, me: U.me, amount: { value: 0 }, flow: { value: 0 }, col: { value: new THREE.Vector3(1, 1, 1) } };
  private du = {
    uTime: U.time, zen: { value: new THREE.Vector3() }, hor: { value: new THREE.Vector3() }, glow: { value: new THREE.Vector3() }, glowK: { value: 0 },
    sunDir: { value: new THREE.Vector3(0, -1, 0) }, sunK: { value: 0 }, moonDir: { value: new THREE.Vector3(0, -1, 0) }, moonAge: { value: 0 }, moonK: { value: 0 },
    stars: { value: 0 }, aurora: { value: 0 }, cloud: { value: 0 }, cloudCol: { value: new THREE.Vector3() }, halo: { value: 0 }, wind: { value: 0 }, haze: U.glow, hazeK: U.glowK, hills: { value: 1 }, white: { value: 0 }, fog3: { value: null as THREE.Texture | null }, ridges: { value: null as THREE.Texture | null },
  };
  private pu = {
    uTime: U.time, eye: U.eye, amount: { value: 0 }, blow: { value: new THREE.Vector3() }, col: { value: new THREE.Vector3(1, 1, 1) }, size: { value: 1 }, drift: { value: new THREE.Vector3() },
  };
  private auroraNow = 0;
  /** #140: moonlight on the water tonight, 0..1. */
  moonSheen = 0;

  constructor(private g: Game) {
    this.du.fog3.value = noisePicture(); this.du.ridges.value = ridgePicture();
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(900, 40, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false, uniforms: this.du,
      vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww; }', // as far as can be, and drawn last: only where nothing stands before it
      fragmentShader: `
        varying vec3 d; uniform float uTime, glowK, sunK, moonAge, moonK, stars, aurora, cloud, halo, wind, hazeK, hills, white;
        uniform vec3 zen, hor, glow, sunDir, moonDir, cloudCol, haze;
        float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        // Five layers of noise out of a picture of three.
        uniform sampler2D fog3, ridges;
        float fbm(vec2 p) { return texture2D(fog3, p / 32.0).r + texture2D(fog3, p * 0.2505 + 0.37).r * 0.125; }
        void main() {
          vec3 v = normalize(d); float up = max(v.y, 0.0);
          vec3 c = mix(hor, zen, pow(smoothstep(0.0, 0.75, up + 0.02), 0.62));
          float s = max(dot(v, sunDir), 0.0);
          // Low sun: a warm band along the horizon on its side.
          float side = pow(max(0.0, dot(normalize(v.xz + 1e-5), normalize(sunDir.xz + 1e-5))) , 2.0);
          c = mix(c, glow, glowK * (0.25 + 0.75 * side) * exp(-up * 5.0));
          // Stars, thinning toward the haze.
          if (stars > 0.01) {
            vec2 q = v.xz / (0.35 + up) * 60.0; vec2 cell = floor(q); float r = h(cell);
            float pt = smoothstep(0.35, 0.0, length(fract(q) - 0.5 - (vec2(h(cell + 3.1), h(cell + 7.7)) - 0.5) * 0.6));
            c += stars * step(0.93, r) * pt * (0.35 + 0.65 * h(cell + 11.0)) * (0.75 + 0.25 * sin(uTime * 2.0 + r * 90.0)) * smoothstep(0.03, 0.3, up);
          }
          // Northern lights: slow curtains to the north.
          if (aurora > 0.01) {
            vec2 a = v.xz / (0.18 + up); float w = fbm(vec2(a.x * 0.9 + uTime * 0.03, uTime * 0.02)) * 2.2;
            float band = exp(-pow((a.y + 2.4 + w * 0.9) * 0.85, 2.0)) + 0.6 * exp(-pow((a.y + 4.6 - w * 0.8) * 0.6, 2.0));
            float ray = 0.55 + 0.45 * n2(vec2(a.x * 9.0 + w * 3.0, uTime * 0.35));
            c += aurora * band * ray * mix(vec3(0.10, 0.85, 0.42), vec3(0.48, 0.22, 0.70), smoothstep(0.35, 0.9, up)) * smoothstep(0.02, 0.2, up);
          }
          float cl = 0.0;
          if (cloud > 0.01 && up > 0.0) {
            vec2 p = v.xz / (0.12 + up) * 0.75 + vec2(uTime * (0.004 + 0.02 * wind), 0.0);
            float f = fbm(p);
            cl = smoothstep(0.78 - cloud * 0.62, 1.02 - cloud * 0.5, f) * smoothstep(0.0, 0.16, up);
            vec3 cc = cloudCol * (0.84 + 0.3 * smoothstep(0.35, 0.8, fbm(p * 1.7 + 4.0)));
            c = mix(c, cc + glow * glowK * 0.25 * side, cl * 0.92);
          }
          c += vec3(1.0, 0.93, 0.78) * sunK * (smoothstep(0.99955, 0.9998, s) * 1.6 + pow(s, 900.0) * 0.6 + pow(s, 40.0) * 0.16) * (1.0 - cl * 0.85);
          if (halo > 0.01) c += vec3(1.0, 0.95, 0.85) * halo * sunK * 0.4 * exp(-pow((acos(min(s, 1.0)) - 0.384) * 40.0, 2.0));
          float m = dot(v, moonDir);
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
          // Ridge behind ridge of forested hills, each paler than the one before it.
          if (hills > 0.01 && v.y < 0.3) {
            vec2 dir = normalize(v.xz); vec3 tops = texture2D(ridges, vec2(atan(dir.y, dir.x) / 6.2831853, 0.5)).rgb;
            for (int i = 2; i >= 0; i--) {
              float k = float(i), r = i == 0 ? tops.x : i == 1 ? tops.y : tops.z;
              if (v.y > r + 0.0016) continue;
              float in_ = smoothstep(0.0016, -0.0016, v.y - r);
              vec3 hill = mix(hor * vec3(0.34, 0.44, 0.46), hor * vec3(0.62, 0.71, 0.80), k * 0.5);
              hill = white < 0.01 ? hill : mix(hill, hor * 1.02, white * (0.25 + 0.4 * smoothstep(r - 0.09, r, v.y)) * (0.6 + 0.4 * n2(dir * 60.0 + v.y * 90.0)));
              hill = mix(hill, hor, (0.2 + 0.2 * k) + 0.18 * smoothstep(0.06, 0.0, v.y));
              c = mix(c, hill, in_ * hills);
            }
          }
          c = mix(c, haze, hz * 0.8);
          gl_FragColor = vec4(c, 1.0);
        }`,
    }));
    this.dome.renderOrder = 10; this.dome.frustumCulled = false;

    const r = (n: number, k: number) => Float32Array.from({ length: n }, () => Math.random() * k);
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.BufferAttribute(r(FLAKES * 3, BOX), 3));
    fg.setAttribute('seed', new THREE.BufferAttribute(r(FLAKES, 1), 1));
    this.flakes = new THREE.Points(fg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, uniforms: this.pu,
      vertexShader: `attribute float seed; uniform float uTime, amount, size; uniform vec3 eye, drift; varying float a;
        void main() {
          vec3 p = position + drift * (0.7 + 0.6 * seed) + vec3(sin(uTime * 1.3 + seed * 40.0), 0.0, cos(uTime * 1.1 + seed * 60.0)) * 0.35;
          p = mod(p - eye, ${BOX}.0) - ${BOX / 2}.0 + eye;
          vec4 v = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v;
          float z = -v.z; gl_PointSize = clamp(size * (0.55 + seed) / max(z, 0.4), 1.0, size * 0.35);
          a = (fract(seed * 7.3) < amount ? 1.0 : 0.0) * smoothstep(0.5, 1.6, z) * smoothstep(${BOX / 2}.0, 8.0, z);
          if (a <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: 'uniform vec3 col; varying float a; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(col, a * 0.85 * smoothstep(0.5, 0.18, d)); }',
    }));
    const base = r(DROPS * 3, BOX), seed = r(DROPS, 1), pos = new Float32Array(DROPS * 6), sd = new Float32Array(DROPS * 2), end = new Float32Array(DROPS * 2);
    for (let i = 0; i < DROPS; i++) for (let k = 0; k < 2; k++) { pos.set(base.subarray(i * 3, i * 3 + 3), (i * 2 + k) * 3); sd[i * 2 + k] = seed[i]; end[i * 2 + k] = k; }
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); dg.setAttribute('seed', new THREE.BufferAttribute(sd, 1)); dg.setAttribute('end', new THREE.BufferAttribute(end, 1));
    this.drops = new THREE.LineSegments(dg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, uniforms: this.pu,
      vertexShader: `attribute float seed, end; uniform float uTime, amount; uniform vec3 eye, blow; varying float a;
        void main() {
          vec3 p = mod(position + blow * uTime * (0.9 + 0.2 * seed) - eye, ${BOX}.0) - ${BOX / 2}.0 + eye;
          p += normalize(blow) * end * 0.5;
          vec4 v = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; a = (seed < amount ? 1.0 : 0.0) * smoothstep(13.0, 5.0, -v.z) * smoothstep(0.4, 1.5, -v.z);
        }`,
      fragmentShader: 'uniform vec3 col; varying float a; void main() { gl_FragColor = vec4(col, a * 0.30); }',
    }));
    this.flakes.frustumCulled = this.drops.frustumCulled = false;
    this.flakes.renderOrder = this.drops.renderOrder = 20;
    {
      const b = r(DRIFT * 3, 1), p = new Float32Array(DRIFT * 6), e = new Float32Array(DRIFT * 2);
      for (let i = 0; i < DRIFT; i++) for (let k = 0; k < 2; k++) { p.set(b.subarray(i * 3, i * 3 + 3), (i * 2 + k) * 3); e[i * 2 + k] = k; }
      const gg = new THREE.BufferGeometry();
      gg.setAttribute('position', new THREE.BufferAttribute(p, 3)); gg.setAttribute('end', new THREE.BufferAttribute(e, 1));
      // Each streak runs west with the wind (it blows from the east) a hand or two above the snow, wavering, and fades in and out.
      this.drifting = new THREE.LineSegments(gg, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, toneMapped: false, uniforms: this.dru,
        vertexShader: `attribute float end; uniform float uTime, amount, flow; uniform vec3 eye, me; varying float a;
          void main() {
            float sd = position.y, life = fract(uTime * (0.35 + 0.3 * sd) + sd * 9.0);
            vec3 p = vec3(position.x * ${DBOX}.0, 0.0, position.z * ${DBOX}.0);
            p.x -= uTime * flow * (5.0 + 3.0 * sd);
            p.xz = mod(p.xz - me.xz, ${DBOX}.0) - ${DBOX / 2}.0 + me.xz;
            p.y = me.y - 1.05 + 0.04 + 0.45 * sd * sd + 0.08 * sin(uTime * 3.0 + sd * 30.0 + p.x);
            p.x -= end * (0.6 + 0.9 * sd) * flow; p.z += end * 0.12 * sin(sd * 17.0);
            vec4 v = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v;
            float z = -v.z, near = distance(p.xz, me.xz);
            a = (fract(sd * 13.7) < amount ? 1.0 : 0.0) * sin(life * 3.14159) * smoothstep(0.6, 2.0, z) * smoothstep(${DBOX / 2}.0, 4.0, near);
          }`,
        fragmentShader: 'uniform vec3 col; varying float a; void main() { gl_FragColor = vec4(col, a * 0.42); }',
      }));
      this.drifting.frustumCulled = false; this.drifting.renderOrder = 20;
    }

    this.sun.castShadow = true;
    const sh = this.sun.shadow;
    sh.mapSize.set(2048, 2048); sh.bias = -0.0006; sh.normalBias = 0.06;
    Object.assign(sh.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 150 });
    this.falling.add(this.flakes, this.drops, this.drifting);
    this.group.add(this.dome, this.falling, this.sun, this.sun.target, this.hemi);
  }

  /** Which way the sun stands (map: x east, z south). */
  private dirOf(az: number, elev: number, out: THREE.Vector3) { return out.set(-Math.sin(az) * Math.cos(elev), Math.sin(elev), Math.cos(az) * Math.cos(elev)); }
  private v = new THREE.Vector3();

  /** `me`: your feet. `open`: how open to the wind it is here, 0..1. `far`: metres the forest is drawn to. */
  update(dt: number, me: THREE.Vector3, cam: THREE.PerspectiveCamera, open: number, far: number) {
    const g = this.g, day = dayOf(g.s.minute), hour = hourOf(g.s.minute), season = g.season, w = airNow(g);
    this.air = w;
    const dark = this.dark = darkness(day, hour), snow = snowCover(season), gold = goldenLight(day, hour) * (1 - w.grey * 0.85);
    U.snow.value = clamp(snow + (w.snow > 0.3 && snow < 0.15 ? 0.12 : 0)); U.rime.value = rimeAt(g.s.seed, day, hour, g.sky);
    U.wind.value = w.wind * (0.45 + 0.75 * open);
    const signs = skySigns(g.s.seed, day, hour, g.sky);
    const moonL = moonlight(g.s.seed, day, hour), night = nightLevel(moonL, w.grey, snow);
    // #136: how far the sun has climbed today (0 at rise and set, 1 at noon). A low sun on a clear day means long
    // shadows and warm light: gold-pink in the morning, orange in the evening; noon is whiter and cooler.
    const { rise: r0, set: s0 } = sunTimes(day), up = hour > r0 && hour < s0, f = clamp((hour - r0) / (s0 - r0)), am = f < 0.5;
    const low = up ? (1 - ease(0.2, 0.95, Math.sin(Math.PI * f))) * (1 - w.grey * 0.9) : 0;

    // Colours of the sky itself (as shown on screen).
    let zen = lerp3([0.20, 0.40, 0.68], [0.56, 0.61, 0.66], w.grey), hor = lerp3([0.68, 0.79, 0.88], [0.70, 0.74, 0.775], w.grey);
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
    const see = Math.min(far, w.see * (1 - 0.3 * (w.white > 0.5 ? open : 0)));
    this.fog.far = see; this.fog.near = w.white > 0.4 ? 2 : see * 0.22;

    const du = this.du;
    du.zen.value.set(...zen); du.hor.value.set(...hor);
    du.glow.value.set(signs.duskCol[0] / 255, signs.duskCol[1] / 255 * 0.85, signs.duskCol[2] / 255 * 0.72);
    du.glowK.value = clamp(gold * 0.65 + twi * 1.0) * (1 - w.grey * 0.75) * clamp(signs.dusk, 0.3, 1.4);
    U.glow.value.copy(du.glow.value).lerp(new THREE.Vector3(1, 0.93, 0.8), 0.35); U.glowK.value = du.glowK.value * 0.75;
    du.hills.value = clamp((w.see - 45) / 90); du.white.value = U.snow.value;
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
    du.aurora.value = this.auroraNow * 0.75 * k;
    du.cloud.value = clamp(w.grey * 1.0 + 0.24); du.halo.value = signs.halo; du.wind.value = w.wind;
    const cc = lerp3(lerp3([0.95, 0.95, 0.96], [0.66, 0.69, 0.73], w.grey), lerp3([0.03, 0.035, 0.055], [0.13, 0.16, 0.22], night), k);
    du.cloudCol.value.set(...lerp3(cc, goldHor, gold * 0.3));
    this.dome.position.copy(cam.position);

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
    U.sky.value.copy(this.hemi.color).multiplyScalar(this.hemi.intensity * 0.32);

    // What's falling.
    const blowK = w.wind * (0.6 + 0.6 * open), pu = this.pu;
    pu.amount.value = Math.max(w.snow, w.rain * 0.8) * (0.7 + 0.3 * open);
    this.flakes.visible = w.snow > 0.02; this.drops.visible = w.rain > 0.02;
    // Low blowing snow: wind over lying snow (or a blizzard), out in the open, not on the lowest detail steps.
    const gust = clamp((blowK - 0.45) / 0.6) * ease(0.3, 0.6, snow) + w.white * 0.7 * open;
    this.dru.amount.value = clamp(gust) * (pace.level <= 4 ? 1 : 0); this.dru.flow.value = 0.6 + blowK * 0.9;
    this.drifting.visible = this.dru.amount.value > 0.03;
    pu.blow.value.set(-1.5 - blowK * 5, -13, 0.8);
    pu.drift.value.x -= dt * (0.5 + blowK * 11); pu.drift.value.y -= dt * (1.0 + blowK * 1.6); pu.drift.value.z += dt * blowK * 1.6;
    const bright = mix(0.97, mix(0.14, 0.45, night), k); pu.col.value.set(bright, bright, bright * 1.03); this.dru.col.value.copy(pu.col.value);
    pu.size.value = 62 * this.px;
  }
  /** Direction and colour of the main light, for the water's glitter. */
  readonly toSun = new THREE.Vector3(0, 1, 0);
  readonly sunCol = new THREE.Color(0, 0, 0);
  private wu(dir: THREE.Vector3, L: THREE.DirectionalLight) { U.sun.value.copy(dir); U.sunCol.value.copy(L.color).multiplyScalar(L.intensity / 3); this.toSun.copy(dir); this.sunCol.copy(L.color).multiplyScalar(L.intensity / 3); }

  /** Points are sized in device pixels. */
  setSize(h: number, dpr: number) { this.px = h * dpr / 900; }
  private px = 1;

  dispose() {
    for (const o of [this.dome, this.flakes, this.drops, this.drifting]) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
    this.sun.dispose(); this.du.fog3.value?.dispose(); this.du.ridges.value?.dispose();
  }
}
