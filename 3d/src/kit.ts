/**
 * Building blocks for the 3D look: the shared shader patch every world material goes through
 * (world position, wind, snow, and the see-through cutaway round the player), and a small mesh
 * builder that merges logs, boxes and blobs into one mesh per material.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Metres per map tile. */
export const S = 2;

/** Values every patched material reads, set once a frame by the world. */
export const U = {
  time: { value: 0 },
  /** How hard things sway, 0..1. */
  wind: { value: 0.2 },
  /** Snow lying on the ground and on things, 0..1. */
  snow: { value: 0 },
  /** Hoarfrost on the trees, 0..1. */
  rime: { value: 0 },
  /** The camera and the player's chest, for the cutaway. */
  eye: { value: new THREE.Vector3() },
  me: { value: new THREE.Vector3() },
  /** 1 while the cutaway is on (off for baked pictures and inside). */
  cut: { value: 1 },
};

export interface Patch {
  /** Sways in the wind: metres at the top per metre squared of height. */
  sway?: number;
  /** Takes snow on its upper faces. */
  snow?: boolean;
  /** How much of it holds, 0..1 (boughs shed some and show green). */
  hold?: number;
  /** Goes see-through between the camera and the player. */
  cut?: boolean;
  /** Uses the geometry's own normals on both faces (foliage cards). */
  soft?: boolean;
  /** Extra code after the diffuse colour is known (vWP: world position, vN: world normal). */
  color?: string;
  pars?: string;
  uniforms?: Record<string, THREE.IUniform>;
  /** Extra light added at the end. */
  glow?: string;
  key: string;
}

export function patch<M extends THREE.Material>(mat: M, p: Patch): M {
  mat.customProgramCacheKey = () => p.key + (p.sway ?? 0);
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTime: U.time, uWind: U.wind, uSnow: U.snow, uRime: U.rime, uEye: U.eye, uMe: U.me, uCut: U.cut }, p.uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN; uniform float uTime; uniform float uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${p.sway ? `{
          float ph = 0.0;
          #ifdef USE_INSTANCING
            ph = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.45;
          #endif
          float hh = max(0.0, transformed.y);
          float gust = sin(uTime * 1.5 + ph) + 0.5 * sin(uTime * 3.7 + ph * 1.7 + transformed.x);
          transformed.x -= (gust * 0.5 + 0.6) * uWind * hh * hh * ${p.sway.toFixed(5)};
          transformed.z += gust * uWind * hh * hh * ${(p.sway * 0.35).toFixed(5)};
        }` : ''}
        {
          vec4 wpp = vec4(transformed, 1.0); vec3 wnn = normal;
          #ifdef USE_INSTANCING
            wpp = instanceMatrix * wpp; wnn = mat3(instanceMatrix) * wnn;
          #endif
          vWP = (modelMatrix * wpp).xyz; vWN = normalize(mat3(modelMatrix) * wnn);
        }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWP; varying vec3 vWN; uniform float uTime; uniform float uSnow; uniform float uRime; uniform vec3 uEye; uniform vec3 uMe; uniform float uCut;
        float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
        float dither(vec2 p) { return fract(52.9829189 * fract(dot(floor(p), vec2(0.06711056, 0.00583715)))); }
        ${p.pars ?? ''}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        ${p.cut ? `if (uCut > 0.5) {
          vec3 ab = uMe - uEye; float L = length(ab); float t = clamp(dot(vWP - uEye, ab) / (L * L), 0.0, 1.0);
          float d = distance(vWP, uEye + ab * t);
          float open = t < 0.985 ? 1.0 - smoothstep(0.75, 1.8, d) : 0.0;
          open = max(open, 1.0 - smoothstep(0.7, 2.0, distance(vWP, uEye)));
          if (open * 0.96 > dither(gl_FragCoord.xy)) discard;
        }` : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${p.snow ? `{
          float up = smoothstep(0.15, 0.75, normalize(vWN).y + (vnoise(vWP.xz * 2.3 + vWP.y) - 0.5) * 0.5);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.91, 0.97), up * smoothstep(0.25, 0.75, uSnow) * ${(0.95 * (p.hold ?? 1)).toFixed(3)});
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.87, 0.95), uRime * ${(0.55 * (p.hold ?? 1)).toFixed(3)});
        }` : ''}
        ${p.color ?? ''}`);
    if (p.soft) {
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    }
    if (p.glow) sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `${p.glow}\n#include <opaque_fragment>`);
  };
  return mat;
}

const Y = new THREE.Vector3(0, 1, 0);
type V = [number, number, number];
const v3 = (a: V) => new THREE.Vector3(...a);

/** Collects shapes by material and merges them, colours and all, into one mesh each. */
export class Build {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();

  add(mat: THREE.Material, geo: THREE.BufferGeometry, color: THREE.ColorRepresentation = 0xffffff, m?: THREE.Matrix4): this {
    const g = geo.index ? geo : geo.clone();
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
    if (m) g.applyMatrix4(m);
    const n = g.attributes.position.count, c = new THREE.Color(color);
    if (!g.attributes.color) {
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    const list = this.parts.get(mat);
    if (list) list.push(g); else this.parts.set(mat, [g]);
    return this;
  }

  /** A log (tapered cylinder) from a to b. */
  log(mat: THREE.Material, a: V, b: V, r: number, color: THREE.ColorRepresentation = 0xffffff, r2 = r, sides = 7): this {
    const A = v3(a), B = v3(b), d = B.clone().sub(A), len = d.length();
    const g = new THREE.CylinderGeometry(r2, r, len, sides, 1);
    const uv = g.attributes.uv; // bark runs along the log at one scale
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * len * 0.6);
    const m = new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(Y, d.normalize()), new THREE.Vector3(1, 1, 1));
    return this.add(mat, g, color, m);
  }
  box(mat: THREE.Material, at: V, size: V, color: THREE.ColorRepresentation = 0xffffff, rot: V = [0, 0, 0]): this {
    return this.add(mat, new THREE.BoxGeometry(...size), color, trs(at, rot));
  }
  /** A ball, squashed to size (radii); lump roughens it into a stone or a heap. */
  ball(mat: THREE.Material, at: V, size: V, color: THREE.ColorRepresentation = 0xffffff, rot: V = [0, 0, 0], detail = 10, lump = 0, seed = 1): this {
    const g = new THREE.SphereGeometry(1, detail, Math.max(5, Math.round(detail * 0.7)));
    if (lump) roughen(g, lump, seed);
    return this.add(mat, g, color, trs(at, rot, size));
  }
  /** A flat card from its foot, `w` wide and `h` long, for boughs, leaves and cloth. */
  card(mat: THREE.Material, at: V, w: number, h: number, color: THREE.ColorRepresentation = 0xffffff, rot: V = [0, 0, 0]): this {
    return this.add(mat, new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0), color, trs(at, rot));
  }
  group(cast = true, receive = true): THREE.Group {
    const out = new THREE.Group();
    for (const [mat, list] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list)!, mat);
      mesh.castShadow = cast; mesh.receiveShadow = receive;
      out.add(mesh);
    }
    return out;
  }
  /** The merged geometry for one material (for instancing). */
  geo(mat: THREE.Material): THREE.BufferGeometry { return mergeGeometries(this.parts.get(mat)!)!; }
}

export function trs(at: V, rot: V = [0, 0, 0], size: V = [1, 1, 1]): THREE.Matrix4 {
  return new THREE.Matrix4().compose(v3(at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, 'YXZ')), v3(size));
}

/** Pushes a ball's surface in and out by a smooth, seam-free wobble, and works out its normals again. */
export function roughen(g: THREE.BufferGeometry, k: number, seed: number) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const f = 1 + k * (Math.sin(x * 3.1 + seed) * Math.cos(z * 2.7 + seed * 1.7) + 0.6 * Math.sin(y * 4.3 + x * 2.1 + seed * 2.3) + 0.35 * Math.sin(z * 7.1 + y * 5.3 + seed));
    p.setXYZ(i, x * f, y * f, z * f);
  }
  g.computeVertexNormals();
}

/** Frees everything under an object that was built for it alone (shared materials stay). */
export function dispose(o: THREE.Object3D) {
  o.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
  o.removeFromParent();
}

/** A small seeded stream, 0..1, for looks only. */
export function rand(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const ease = (a: number, b: number, v: number) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
