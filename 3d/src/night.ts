/**
 * The night sky's lights: the real stars, turning about the pole through the night and the season, and the
 * northern lights, drawn as folded curtains. Both are drawn after the sky's dome and only where nothing
 * stands before it. The stars are the naked-eye ones from the Hipparcos catalogue (../art/CREDITS.md).
 */
import * as THREE from 'three';
import file from './art/stars.bin?url';
import { CLOUDS } from './clouds';
import { U, rand } from './kit';
import { packed } from './packed';

/** How far north the lake lies, radians: the pole star stands this high. */
const LAT = 58 * Math.PI / 180;
/** Days from the September equinox, when the stars' day starts at midnight, to the run's first day. */
const START = 2;

/** Turns a direction among the stars (x: right ascension 0h, z: the pole) into one in the world (x east, y up, z south). */
export function skyTurn(day: number, hour: number, out: THREE.Matrix3): THREE.Matrix3 {
  const a = ((day - 1 + START) / 365.25 + hour / 24 * 1.0027379) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), sl = Math.sin(LAT), cl = Math.cos(LAT);
  return out.set(-s, c, 0, cl * c, cl * s, sl, sl * c, sl * s, -cl);
}

export interface Star { dir: [number, number, number]; mag: number; bv: number }
/** Reads the packed list (written by ../art/sky.py), brightest first. */
export function unpackStars(b: Uint8Array): Star[] {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  return Array.from({ length: Math.floor(b.byteLength / 6) }, (_, i) => {
    const ra = v.getUint16(i * 6, true) / 65536 * Math.PI * 2, dec = v.getInt16(i * 6 + 2, true) / 32767 * Math.PI / 2;
    return { dir: [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)], mag: b[i * 6 + 4] / 28 - 2, bv: b[i * 6 + 5] / 90 - 0.5 };
  });
}
let stars: Star[] | null = null, coming: Promise<void> | null = null;
/** Fetches the list, once. Never rejects: without it the sky has a scatter of made-up stars. */
export function loadStars(): Promise<void> {
  return coming ??= packed(file).then((b) => { stars = unpackStars(b); }).catch(() => { coming = null; });
}
function madeUp(): Star[] {
  return Array.from({ length: 2600 }, (_, i) => {
    const z = 1 - 1.5 * ((i * 0.61803) % 1), a = i * i * 0.7391, r = Math.sqrt(Math.max(0, 1 - z * z));
    return { dir: [Math.cos(a) * r, Math.sin(a) * r, z], mag: 6 - 5 * ((i * 0.7548) % 1) ** 4, bv: (i * 0.5698) % 1.4 };
  });
}

/** The galaxy's axes among the stars, as columns: to its heart, along its plane, and out of it. */
export const GALAXY = new THREE.Matrix3(-0.0549, 0.4941, -0.8677, -0.8734, -0.4448, -0.1981, -0.4838, 0.7470, 0.4560);
/** The stars just past what the eye picks out one by one, thick along the Milky Way: what gives it its grain. */
function dust(): Star[] {
  const r = rand(23), v = new THREE.Vector3();
  return Array.from({ length: 4200 }, (_, i) => {
    const l = r() * Math.PI * 2, b = (r() + r() + r() - 1.5) * (i % 4 ? 0.24 : 1.1);
    v.set(Math.cos(l) * Math.cos(b), Math.sin(l) * Math.cos(b), Math.sin(b)).applyMatrix3(GALAXY);
    return { dir: [v.x, v.y, v.z], mag: 6.2 + r() * 1.1, bv: r() * 1.2 };
  });
}

type Uniforms = Record<string, THREE.IUniform>;
/** What the dome's shader and these share: where the hills' tops are, and how thick the cloud is somewhere. */
const COVER = `
  uniform sampler2D ridges, fog3; uniform float uTime, veil; ${CLOUDS}
  float ridge(vec3 v) { vec2 d = normalize(v.xz + 1e-5); vec2 t = texture2D(ridges, vec2(atan(d.y, d.x) / 6.2831853, 0.5)).rg; return max(t.x, t.y); }
  // The dome's own clouds (clouds.ts), and what's falling between.
  float clear(vec3 v) { return (1.0 - 0.95 * clouds(atan(v.z, v.x), max(v.y, 0.0)).x) * exp(-max(veil, 0.0) / max(v.y, 0.02));
  }`;

export class NightLights {
  readonly group = new THREE.Group();
  readonly turn = new THREE.Matrix3();
  private points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private curtains: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private px = { value: 1 };

  /** `sky`: the dome's own uniforms. */
  constructor(private sky: Uniforms) {
    const list = [...stars ?? madeUp(), ...dust()], g = new THREE.BufferGeometry(), look = new Float32Array(list.length * 4);
    list.forEach((s, i) => {
      // Blue-white through white to orange, much paler than the figures say: that's how eyes see them.
      const t = Math.min(1, Math.max(0, (s.bv + 0.2) / 1.8));
      look.set([0.72 + 0.28 * Math.min(1, t * 2), 0.82 + 0.14 * Math.sin(Math.PI * Math.min(1, t * 1.2)), 1 - 0.36 * Math.max(0, t - 0.3) / 0.7, s.mag], i * 4);
    });
    g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap((s) => s.dir), 3));
    g.setAttribute('look', new THREE.BufferAttribute(look, 4));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
      uniforms: { ...sky, turn: { value: this.turn }, px: this.px },
      vertexShader: `attribute vec4 look; uniform mat3 turn; uniform float px, stars, aurora, moonK; uniform vec3 moonDir; varying vec3 c; ${COVER}
        void main() {
          vec3 v = turn * position; float k = clamp((6.3 - look.w) / 7.0, 0.0, 1.0), a = 0.0;
          if (v.y > 0.02) {
            a = stars * smoothstep(0.02, 0.28, v.y) * smoothstep(-0.001, 0.003, v.y - ridge(v)) * clear(v);
            a *= 1.0 - moonK * smoothstep(0.93, 0.9996, dot(v, moonDir));
            // The low ones flicker most.
            a *= 1.0 + 0.34 * (1.0 - 0.7 * v.y) * sin(uTime * (3.0 + fract(look.w * 7.7) * 5.0) + position.x * 900.0);
          }
          // Each magnitude is two and a half times as much light; the eye squeezes that, but the bright ones still stand well out.
          float size = (1.7 + 0.5 * k + 5.0 * k * k * k * k) * px; a *= 0.6 * exp2((6.0 - look.w) * 0.62) / (1.0 + 2.5 * k * k * k) * min(1.0, size * size / 3.0);
          c = look.rgb * a; gl_PointSize = max(size, 1.9);
          gl_Position = a > 0.01 ? (projectionMatrix * vec4(mat3(viewMatrix) * v * 100.0, 1.0)).xyww : vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: 'varying vec3 c; void main() { gl_FragColor = vec4(c * smoothstep(0.62, 0.15, length(gl_PointCoord - 0.5)), 1.0); }',
    }));

    // Three curtains, one behind another to the north, each a long strip that folds back on itself.
    const n = 190, rows = [0, 0.05, 0.3, 1], pos: number[] = [], idx: number[] = [];
    for (let k = 0; k < 3; k++) for (let i = 0; i <= n; i++) for (let j = 0; j < rows.length; j++) {
      const at = pos.length / 3; pos.push(i / n, rows[j], k);
      if (i < n && j < rows.length - 1) idx.push(at, at + rows.length, at + 1, at + 1, at + rows.length, at + rows.length + 1);
    }
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cg.setIndex(idx);
    this.curtains = new THREE.Mesh(cg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { ...sky },
      vertexShader: `varying vec3 q, v; uniform float uTime;
        void main() {
          q = position; float s = q.x, k = q.z, t = uTime, a = s * 10.0 + k * 2.3;
          vec3 p = vec3((s - 0.5) * (22.0 + 7.0 * k), 0.0, -(4.4 + 3.1 * k));
          p.x += 0.72 * sin(a * 1.7 + t * 0.050 + k) + 0.13 * sin(a * 4.3 - t * 0.09);
          p.z += 1.2 * cos(a * 1.2 - t * 0.043) + 0.42 * cos(a * 4.1 - t * 0.08 + k) + 2.2 * (s - 0.5) * (s - 0.5) * 4.0;
          p.y = 1.55 + 0.30 * k + 0.22 * sin(a * 0.8 + t * 0.03) + q.y * (3.4 + 0.9 * sin(a * 0.6 - t * 0.037 + k * 1.7));
          v = p; gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * p * 20.0, 1.0)).xyww;
        }`,
      fragmentShader: `varying vec3 q, v; uniform float aurora; ${COVER}
        void main() {
          float s = q.x + q.z * 0.37, t = uTime;
          // Slow surges along the curtain, and the rays standing in it.
          float surge = smoothstep(0.26, 0.62, texture2D(fog3, vec2(s * 0.35 - t * 0.0035, q.z * 0.31 + t * 0.0012)).r);
          float ray = texture2D(fog3, vec2(s * 1.6 + t * 0.003, q.z * 0.17 + t * 0.004)).r / 0.875, fine = texture2D(fog3, vec2(s * 5.1 - t * 0.006, 0.6 + t * 0.007)).r / 0.875;
          float r = smoothstep(0.22, 0.8, ray * 0.65 + fine * 0.35), y = q.y + (r - 0.5) * 0.035;
          float glow = smoothstep(0.0, 0.045, y) * exp(-y * mix(6.5, 2.6, r)) * (0.30 + 0.95 * r) * (0.18 + surge) * smoothstep(0.0, 0.12, q.x) * smoothstep(1.0, 0.88, q.x) * smoothstep(1.0, 0.7, q.y);
          vec3 c = mix(vec3(0.16, 0.95, 0.46), vec3(0.42, 0.22, 0.78), smoothstep(0.16, 0.62, q.y));
          c += vec3(0.75, 0.05, 0.40) * smoothstep(0.075, 0.02, y) * surge * r; // the pink hem of a strong one
          vec3 d = normalize(v);
          gl_FragColor = vec4(c * glow * aurora * (1.0 - 0.22 * q.z) * smoothstep(-0.002, 0.004, d.y - ridge(d)) * clear(d), 1.0);
        }`,
    }));
    for (const o of [this.points, this.curtains]) { o.frustumCulled = false; o.renderOrder = 11; }
    this.group.add(this.points, this.curtains);
  }

  /** `few`: leave out the faintest, on slower devices. */
  update(day: number, hour: number, px: number, few: boolean) {
    skyTurn(day, hour, this.turn); this.px.value = px; this.points.geometry.setDrawRange(0, few ? 2600 : Infinity);
    this.points.visible = this.sky.stars.value > 0.01; this.curtains.visible = this.sky.aurora.value > 0.01;
  }
  dispose() { for (const o of [this.points, this.curtains]) { o.geometry.dispose(); o.material.dispose(); } }
}
