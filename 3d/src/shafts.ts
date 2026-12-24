/**
 * Shafts of sun between the trees: damp air lit where a low sun gets past the crowns. Each is one soft card along the sun's
 * way, laid where a line to the sun really does pass close by a tree and clear of the rest, so they stand between the shadows.
 * Looks only. There are none under cloud, out in the open, with the sun high, or on devices short of time.
 */
import * as THREE from 'three';
import { U, ease } from './kit';

export interface Trunk { x: number; z: number; /** How tall it stands and how wide its crown is at the bottom (metres). */ h: number; r: number }
const MOST = 48, CELL = 2.8, AROUND = 8;
const fr = (v: number) => v - Math.floor(v);
/** Where they're looked for: from you outward, so if there are more than enough it's the far ones that go. */
const SPOTS: [number, number][] = [];
for (let j = -AROUND; j <= AROUND; j++) for (let i = -AROUND; i <= AROUND; i++) if (Math.hypot(i, j) <= AROUND) SPOTS.push([i, j]);
SPOTS.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));

/** How strongly shafts show: by the sun's height (degrees), how clear the sky is, how open the ground, how thick the mist and how damp it is, all 0..1 but the first. */
export function shaftsShow(deg: number, clear: number, open: number, mist: number, damp: number): number {
  return ease(1.5, 6, deg) * (1 - ease(17, 27, deg)) * ease(0.35, 0.9, clear) * (1 - ease(0.45, 0.85, open)) * Math.min(1, 0.3 + mist * 30 + damp * 0.5);
}

const beside: Trunk[] = [];
/** Whether a line from a spot on the ground toward the sun gets past the trees, and close enough by one to be cut out by it. */
export function getsThrough(x: number, z: number, to: { x: number; y: number; z: number }, trees: readonly Trunk[]): boolean {
  // Nearly all of them stand nowhere near it: one look at each tells, before the way is walked metre by metre.
  const flat = Math.max(1e-9, to.x * to.x + to.z * to.z); beside.length = 0;
  for (const t of trees) {
    const a = t.x - x, b = t.z - z, d = Math.min(30, Math.max(0, (a * to.x + b * to.z) / flat)), off = (a - to.x * d) ** 2 + (b - to.z * d) ** 2;
    if (off < (t.r * 0.5 + 1.11) ** 2) beside.push(t);
  }
  let near = false;
  for (let d = 1; d < 30 && d * to.y < 9; d++) {
    const y = d * to.y, qx = x + to.x * d, qz = z + to.z * d;
    for (const t of beside) {
      if (y > t.h) continue;
      const gap = Math.hypot(qx - t.x, qz - t.z) - t.r * (1 - y / t.h) * 0.5;
      if (gap < 0) return false;
      if (gap < 1.1) near = true;
    }
  }
  return near;
}

export class Shafts {
  private at = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
  private u = { uTime: U.time, eye: U.eye, me: U.me, way: { value: new THREE.Vector3(0, 1, 0) }, col: { value: new THREE.Vector3() } };
  private key = '';
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;

  constructor(private trees: () => Iterable<Trunk>, private floor: (x: number, z: number) => number) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('at', this.at); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneMinusDstColorFactor, blendDst: THREE.OneFactor,
      vertexShader: `attribute vec4 at; uniform vec3 eye, me, way; varying vec2 q; varying float k, seed;
        void main() {
          seed = at.w; float len = min(9.0 / max(way.y, 0.05), 30.0) * (0.75 + 0.25 * fract(seed * 7.7)), wide = 0.5 + 1.1 * fract(seed * 3.3);
          vec3 p = at.xyz + way * position.y * len, to = p - eye; float d = length(to), along = abs(dot(to / d, way));
          p += normalize(cross(way, to)) * position.x * wide; q = position.xy;
          // Damp air throws light onward: strongest looking toward the sun, a trace with it at your back. End on, or right by your face, a card would show for what it is.
          float onward = max(0.0, dot(to / d, way));
          k = (0.10 + 0.90 * onward * onward) * smoothstep(1.5, 5.0, d) * (1.0 - smoothstep(15.0, 23.0, distance(at.xz, me.xz))) * (1.0 - smoothstep(0.965, 0.998, along));
          gl_Position = k > 0.003 ? projectionMatrix * viewMatrix * vec4(p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: `uniform vec3 col; uniform float uTime; varying vec2 q; varying float k, seed;
        void main() {
          float edge = 1.0 - q.x * q.x, x = q.x * 5.0 + seed * 40.0;
          float leaves = 0.62 + 0.24 * sin(x + uTime * 0.13) + 0.14 * sin(x * 2.7 - uTime * 0.21), ends = smoothstep(0.0, 0.18, q.y) * (1.0 - smoothstep(0.5, 1.0, q.y));
          gl_FragColor = vec4(col * k * edge * edge * leaves * ends, 1.0);
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 19; this.mesh.visible = false;
  }

  /** `show`: how strongly (shaftsShow). `light`: the colour a low sun has on screen, 0..1. */
  update(show: number, light: THREE.Vector3) {
    const v = this.mesh.visible = show > 0.02; if (!v) return;
    this.u.col.value.copy(light).multiplyScalar(0.8 * show); this.u.way.value.copy(U.sun.value);
    const me = U.me.value, w = U.sun.value, cx = Math.round(me.x / CELL), cz = Math.round(me.z / CELL), key = `${cx}|${cz}|${Math.round(w.x * 25)}|${Math.round(w.z * 25)}|${Math.round(w.y * 25)}`;
    if (key === this.key) return;
    this.key = key; if (w.y < 0.02) { this.mesh.geometry.instanceCount = 0; return; }
    const close = [...this.trees()].filter((t) => Math.hypot(t.x - me.x, t.z - me.z) < CELL * AROUND + 14); let n = 0;
    for (const [i, j] of SPOTS) {
      if (n >= MOST) break;
      const a = cx + i, b = cz + j, s1 = fr(Math.sin(a * 127.1 + b * 311.7) * 43758.5453), s2 = fr(s1 * 97.13), x = (a + s1 - 0.5) * CELL, z = (b + s2 - 0.5) * CELL;
      if (getsThrough(x, z, w, close)) this.at.setXYZW(n++, x, this.floor(x, z) - 0.3, z, fr(s1 * 31.7));
    }
    this.mesh.geometry.instanceCount = n; this.at.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
