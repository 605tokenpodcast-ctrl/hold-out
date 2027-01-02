/**
 * Soft shade where things meet the ground (#168): under feet, paws, trunks, stones and walls. It's there whatever the
 * light, so nothing looks afloat under cloud, in falling snow, or on a device that draws no shadows.
 * One mesh for what stands still, worked out again only when that changes, and a small one for what moves.
 */
import * as THREE from 'three';
import { CUT, S, U } from './kit';
import { DOWN, asks } from './snowmap';

/** A patch of shade: its middle (metres), half its length and width, the way its length points (radians, as an object's own turn), how dark (0..1), and how high its owner is off the ground. */
export interface Patch { x: number; z: number; long: number; wide: number; turn: number; dark: number; up?: number }
/** Metres off the ground at which nothing's left of it. */
export const LIFT = 0.55;
/** How dark a patch is with its owner `up` metres off the ground. */
export const pressed = (p: Patch) => p.dark * Math.max(0, 1 - Math.max(0, p.up ?? 0) / LIFT);

/** Metres between the corners of the ground's triangles (land.ts, buildGround). */
const CELL = S / 2;
/** Metres it lies over the ground: any higher, and what's sunk into the ground wears it as a band round its foot. */
export const OVER = 0.004;
/** Patches laid over the ground, cut from the very triangles it's drawn with, so neither can poke through the other. */
class Sheet {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private pos: THREE.BufferAttribute; private at: THREE.BufferAttribute; private n = 0;
  constructor(mat: THREE.ShaderMaterial, private max: number) {
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(max * 18), 3); this.at = new THREE.BufferAttribute(new Float32Array(max * 18), 3);
    for (const a of [this.pos, this.at]) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos); g.setAttribute('at', this.at);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
  }
  clear() { this.n = 0; }
  add(p: Patch, floor: (x: number, z: number) => number, finer: (x: number, z: number) => number) {
    const dark = pressed(p);
    if (dark < 0.02) return;
    const c = Math.cos(p.turn), s = Math.sin(p.turn), rx = Math.hypot(p.wide * c, p.long * s), rz = Math.hypot(p.wide * s, p.long * c), P = this.pos.array as Float32Array, A = this.at.array as Float32Array;
    const cell = (x0: number, z0: number, size: number) => {
      if (this.n >= this.max) return;
      let o = this.n++ * 18;
      for (const [a, b] of CORNERS) {
        const x = x0 + a * size, z = z0 + b * size, dx = x - p.x, dz = z - p.z;
        P[o] = x; P[o + 1] = floor(x, z) + OVER; P[o + 2] = z; A[o] = (dx * c - dz * s) / p.wide; A[o + 1] = (dx * s + dz * c) / p.long; A[o + 2] = dark; o += 3;
      }
    };
    for (let z = Math.floor((p.z - rz) / CELL) * CELL; z < p.z + rz; z += CELL) for (let x = Math.floor((p.x - rx) / CELL) * CELL; x < p.x + rx; x += CELL) {
      const cuts = finer(x, z), FINE = CELL / cuts; if (!cuts) { cell(x, z, CELL); continue; }
      for (let j = 0; j < cuts; j++) for (let i = 0; i < cuts; i++) { const u = x + i * FINE, v = z + j * FINE; if (u < p.x + rx && u + FINE > p.x - rx && v < p.z + rz && v + FINE > p.z - rz) cell(u, v, FINE); }
    }
  }
  done() {
    this.mesh.geometry.setDrawRange(0, this.n * 6); this.mesh.visible = this.n > 0;
    for (const a of [this.pos, this.at]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 18); a.needsUpdate = true; }
  }
}
/** The corners of a cell's two triangles, split the way the ground's are. */
const CORNERS = [[0, 0], [0, 1], [1, 0], [1, 0], [0, 1], [1, 1]];

export class Contact {
  readonly group = new THREE.Group();
  private mat: THREE.ShaderMaterial; private still: Sheet; private moving: Sheet;
  private key = ''; private ground: (x: number, z: number) => number; private finer: (x: number, z: number) => number;

  /** `floor`: the ground's height at a place in tiles. `finer`: into how many its squares are cut each way there, if they are: where moose have trodden it (yard3d.ts), along a shore and a creek (banks.ts). */
  constructor(floor: (x: number, y: number) => number, private fog: THREE.Fog, finer: (x: number, y: number) => number = () => 0) {
    this.ground = (x, z) => floor(x / S, z / S); this.finer = (x, z) => finer(x / S, z / S);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, uniforms: { fogR: { value: new THREE.Vector2(10, 200) }, uEye: U.eye, uMe: U.me, uCut: U.cut, ...asks },
      // (Where snow's banked up by a wall it lies on that: `finer` has it cut small enough there. What's finer still, the lip round a post, would stand out through it, so there it counts as a little nearer to the eye. And where there's a hollow in such a bank it's gone: its brink is too sharp to lie on, and would be a white lip on it. That has its own shade, pressed.ts.)
      vertexShader: DOWN + 'attribute vec3 at; varying vec3 q; varying vec3 w; varying float z; void main() { q = at; w = position; float h = pressed(w.xz, 0.1); w.y += max(h, 0.0); vec2 stir = textureLod(uDown, vec3((w.xz - uWinFar.xy) / uWinFar.z, 1.0), 4.0).rg; vec2 near = textureLod(uDown, vec3((w.xz - uWinFar.xy) / uWinFar.z, 1.0), 5.4).rg; q.z *= 1.0 - uHere.z * smoothstep(0.001, 0.006, near.x) * smoothstep(0.01, 0.035, near.y); vec4 v = viewMatrix * vec4(w, 1.0); z = -v.z; gl_Position = projectionMatrix * v; vec4 c = projectionMatrix * vec4(v.xyz * (1.0 - min(0.5, 0.07 * uHere.z * smoothstep(0.0, 0.003, stir.x + stir.y) / length(v.xyz))), 1.0); gl_Position.z = c.z / c.w * gl_Position.w; }',
      // What the camera looks through fades out (#138), and its shade goes with it.
      // Darkest under the thing and gone well before the edge; blue-brown rather than black, as shade is.
      fragmentShader: 'varying vec3 q; varying vec3 w; varying float z; uniform vec2 fogR; uniform vec3 uEye, uMe; uniform float uCut; void main() { vec3 p = w + vec3(0.0, 0.5, 0.0), r = uMe - uEye; float t = clamp(dot(p - uEye, r) / dot(r, r), 0.0, 1.0), way = mix(smoothstep(' + CUT.wide.path[0].toFixed(2) + ', ' + CUT.wide.path[1].toFixed(2) + ', distance(p, uEye + r * t)), 1.0, smoothstep(0.86, 0.985, t)); way = mix(1.0, min(way, smoothstep(' + CUT.wide.eye[0].toFixed(2) + ', ' + CUT.wide.eye[1].toFixed(2) + ', distance(p, uEye))), step(0.5, uCut)); float d = 1.0 - min(1.0, length(q.xy)), k = way * q.z * d * d * (3.0 - 2.0 * d) * (1.0 - smoothstep(fogR.x, fogR.y, z)) * smoothstep(46.0, 30.0, z); gl_FragColor = vec4(1.0 - k * vec3(1.0, 0.97, 0.9), 1.0); }',
    });
    this.still = new Sheet(this.mat, 9000); this.moving = new Sheet(this.mat, 900);
    this.group.add(this.still.mesh, this.moving.mesh);
  }
  /** What stands still: asked for again only when `key` changes. */
  stand(key: string, all: () => Iterable<Patch>) {
    if (key === this.key) return;
    this.key = key; this.still.clear();
    for (const p of all()) this.still.add(p, this.ground, this.finer);
    this.still.done();
  }
  /** What moves, every frame. */
  move(all: Iterable<Patch>) {
    this.mat.uniforms.fogR.value.set(this.fog.near, this.fog.far);
    this.moving.clear();
    for (const p of all) this.moving.add(p, this.ground, this.finer);
    this.moving.done();
  }
  dispose() { for (const s of [this.still, this.moving]) s.mesh.geometry.dispose(); this.mat.dispose(); }
}
