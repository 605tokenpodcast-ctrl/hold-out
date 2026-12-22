/**
 * Soft shade where things meet the ground (#168): under feet, paws, trunks, stones and walls. It's there whatever the
 * light, so nothing looks afloat under cloud, in falling snow, or on a device that draws no shadows.
 * One mesh for what stands still, worked out again only when that changes, and a small one for what moves.
 */
import * as THREE from 'three';
import { CUT, S, U } from './kit';

/** A patch of shade: its middle (metres), half its length and width, the way its length points (radians, as an object's own turn), how dark (0..1), and how high its owner is off the ground. */
export interface Patch { x: number; z: number; long: number; wide: number; turn: number; dark: number; up?: number }
/** Metres off the ground at which nothing's left of it. */
export const LIFT = 0.55;
/** How dark a patch is with its owner `up` metres off the ground. */
export const pressed = (p: Patch) => p.dark * Math.max(0, 1 - Math.max(0, p.up ?? 0) / LIFT);

/** Patches laid over the ground, each a grid of `cells` squares a side that follows it. */
class Sheet {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private pos: THREE.BufferAttribute; private at: THREE.BufferAttribute; private n = 0;
  constructor(mat: THREE.ShaderMaterial, private max: number, private cells: number) {
    const k = cells + 1, g = new THREE.BufferGeometry(), index: number[] = [];
    this.pos = new THREE.BufferAttribute(new Float32Array(max * k * k * 3), 3); this.at = new THREE.BufferAttribute(new Float32Array(max * k * k * 4), 4);
    for (const a of [this.pos, this.at]) a.setUsage(THREE.DynamicDrawUsage);
    for (let p = 0; p < max; p++) for (let i = 0; i < cells; i++) for (let j = 0; j < cells; j++) { const a = p * k * k + i * k + j; index.push(a, a + 1, a + k, a + 1, a + k + 1, a + k); }
    g.setAttribute('position', this.pos); g.setAttribute('at', this.at); g.setIndex(index);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
  }
  clear() { this.n = 0; }
  add(p: Patch, floor: (x: number, z: number) => number) {
    const dark = pressed(p), k = this.cells + 1;
    if (dark < 0.02 || this.n >= this.max) return;
    const P = this.pos.array as Float32Array, A = this.at.array as Float32Array, c = Math.cos(p.turn), s = Math.sin(p.turn);
    let o = this.n++ * k * k * 3, e = o / 3 * 4;
    for (let i = 0; i < k; i++) for (let j = 0; j < k; j++, o += 3, e += 4) {
      const u = i / this.cells * 2 - 1, v = j / this.cells * 2 - 1, a = u * p.wide, b = v * p.long, x = p.x + a * c + b * s, z = p.z - a * s + b * c;
      P[o] = x; P[o + 1] = floor(x, z) + 0.015; P[o + 2] = z; A[e] = u; A[e + 1] = v; A[e + 2] = dark; A[e + 3] = Math.min(p.long, p.wide) * 0.28;
    }
  }
  done() {
    const k = this.cells + 1, g = this.mesh.geometry;
    g.setDrawRange(0, this.n * this.cells * this.cells * 6); this.mesh.visible = this.n > 0;
    for (const a of [this.pos, this.at]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * k * k * a.itemSize); a.needsUpdate = true; }
  }
}

export class Contact {
  readonly group = new THREE.Group();
  private mat: THREE.ShaderMaterial; private still: Sheet; private moving: Sheet;
  private key = ''; private ground: (x: number, z: number) => number;

  /** `floor`: the ground's height at a place in tiles. */
  constructor(floor: (x: number, y: number) => number, private fog: THREE.Fog) {
    this.ground = (x, z) => floor(x / S, z / S);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, uniforms: { fogR: { value: new THREE.Vector2(10, 200) }, uEye: U.eye, uMe: U.me, uCut: U.cut },
      // The ground between a patch's corners can stand a little proud of it and would cut it off in a straight line, so it's
      // measured as if it lay somewhat nearer the eye (`at.w`, by its size).
      vertexShader: 'attribute vec4 at; varying vec3 q; varying vec3 w; varying float z; void main() { q = at.xyz; w = position; vec4 v = viewMatrix * vec4(position, 1.0); z = -v.z; gl_Position = projectionMatrix * v; vec4 n = projectionMatrix * vec4(v.xyz * (1.0 - min(0.5, at.w / length(v.xyz))), 1.0); gl_Position.z = n.z / n.w * gl_Position.w; }',
      // What the camera looks through fades out (#138), and its shade goes with it.
      // Darkest under the thing and gone well before the edge; blue-brown rather than black, as shade is.
      fragmentShader: 'varying vec3 q; varying vec3 w; varying float z; uniform vec2 fogR; uniform vec3 uEye, uMe; uniform float uCut; void main() { vec3 p = w + vec3(0.0, 0.5, 0.0), r = uMe - uEye; float t = clamp(dot(p - uEye, r) / dot(r, r), 0.0, 1.0), way = t < 0.9 ? smoothstep(' + CUT.wide.path[0].toFixed(2) + ', ' + CUT.wide.path[1].toFixed(2) + ', distance(p, uEye + r * t)) : 1.0; way = mix(1.0, min(way, smoothstep(' + CUT.wide.eye[0].toFixed(2) + ', ' + CUT.wide.eye[1].toFixed(2) + ', distance(p, uEye))), step(0.5, uCut)); float d = 1.0 - min(1.0, length(q.xy)), k = way * q.z * d * d * (3.0 - 2.0 * d) * (1.0 - smoothstep(fogR.x, fogR.y, z)) * smoothstep(46.0, 30.0, z); gl_FragColor = vec4(1.0 - k * vec3(1.0, 0.97, 0.9), 1.0); }',
    });
    this.still = new Sheet(this.mat, 260, 6); this.moving = new Sheet(this.mat, 24, 2);
    this.group.add(this.still.mesh, this.moving.mesh);
  }
  /** What stands still: asked for again only when `key` changes. */
  stand(key: string, all: () => Iterable<Patch>) {
    if (key === this.key) return;
    this.key = key; this.still.clear();
    for (const p of all()) this.still.add(p, this.ground);
    this.still.done();
  }
  /** What moves, every frame. */
  move(all: Iterable<Patch>) {
    this.mat.uniforms.fogR.value.set(this.fog.near, this.fog.far);
    this.moving.clear();
    for (const p of all) this.moving.add(p, this.ground);
    this.moving.done();
  }
  dispose() { for (const s of [this.still, this.moving]) s.mesh.geometry.dispose(); this.mat.dispose(); }
}
