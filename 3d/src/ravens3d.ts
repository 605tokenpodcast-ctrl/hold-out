/**
 * Ravens over the moose's yard at first light (../../src/game/far-look.ts says when and where): two to four of them circling low over the
 * timber, dropping into it and coming up again. They're how you find the yard, from as far as a hundred metres off and from your own door, so
 * they stay dark against the sky, a little larger than life from far away, and high enough to clear the trees between.
 */
import * as THREE from 'three';
import { hash2 } from '../../src/sim/rng';
import { S, U, clamp, ease, mix } from './kit';
import { facing } from './animals';

const MOST = 4;
/** Seconds from one time it drops into the trees to the next; the parts of that it drops in, stays down and comes up again. */
const ROUND = 46, DROP = [0.74, 0.80, 0.90, 0.97];
/** The least they stand over the skyline (as a slope), and how far down the camera looks when you walk (World3D's `cam.pitch`): they fly over the trees in between, but not out of the top of that picture. */
const OVER = 0.13, LOOKS = 0.2;
/** How much larger than life they look from `far` off (metres): what's left of a raven at a hundred metres is a dot. */
export const larger = (far: number) => mix(1, 2.4, ease(30, 90, far));

/** A raven with its wings out, a metre and a quarter across: how far along a wing each corner is (`wing`, 0 at the body, 1 at the tip, less than 0 on the left). */
function shape(): THREE.BufferGeometry {
  const pos: number[] = [], wing: number[] = [], idx: number[] = [], at = (x: number, y: number, z: number, w = 0) => { pos.push(x, y, z); wing.push(w); return pos.length / 3 - 1; };
  // The body: rings from the bill to the tail, which is a wedge.
  const rings: [number, number, number, number][] = [[-0.37, 0.004, 0.005, -0.012], [-0.3, 0.02, 0.022, 0], [-0.24, 0.04, 0.042, 0.008], [-0.1, 0.062, 0.06, 0], [0.06, 0.05, 0.045, 0.002], [0.17, 0.045, 0.015, 0.008], [0.3, 0.085, 0.006, 0.006], [0.37, 0.02, 0.004, 0.004]], n = 6;
  rings.forEach(([z, wide, high, y], j) => { for (let i = 0; i < n; i++) { const a = i / n * 6.2832; at(Math.cos(a) * wide, y + Math.sin(a) * high, z); if (j) { const p = (j - 1) * n + i, q = (j - 1) * n + (i + 1) % n; idx.push(p, q, p + n, q, q + n, p + n); } } });
  // Each wing by its leading and trailing edge, out to spread fingers at the tip.
  for (const s of [-1, 1]) {
    const edge: [number, number, number][] = [[0.03, -0.13, 0.08], [0.2, -0.19, 0.075], [0.36, -0.17, 0.085], [0.48, -0.115, 0.07]], rows = edge.map(([x, a, b]) => [at(s * x, 0.02, a, s * x / 0.64), at(s * x, 0.015, b, s * x / 0.64)]);
    for (let i = 1; i < rows.length; i++) { const [a, b] = rows[i - 1], [c, d] = rows[i]; idx.push(a, c, b, b, c, d); }
    for (const [x, z, t0, t1] of [[0.6, -0.1, 0, 0.3], [0.64, -0.03, 0.28, 0.55], [0.62, 0.05, 0.55, 0.8], [0.56, 0.11, 0.8, 1]]) {
      const z0 = mix(-0.115, 0.07, t0), z1 = mix(-0.115, 0.07, t1); idx.push(at(s * 0.48, 0.018, z0, s * 0.75), at(s * x, 0.02, z, s * x / 0.64), at(s * 0.48, 0.018, z1, s * 0.75));
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('wing', new THREE.Float32BufferAttribute(wing, 1)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

interface Raven { a: number; r: number; way: number; up: number; at: THREE.Vector3; yaw: number; bank: number; beat: number }

export class Ravens {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private flap: THREE.InstancedBufferAttribute; private all: Raven[] = []; private t = Math.random() * 40; private high = 0; private over: { x: number; y: number } | null = null; private looked = 0;

  /** `crowns`: every tree there is with something on it, and how tall. */
  constructor(private floor: (x: number, y: number) => number, private crowns: () => Iterable<{ x: number; z: number; h: number }>, private fog: THREE.Fog) {
    const g = shape(), u = { fogC: { value: new THREE.Color() }, fogR: { value: new THREE.Vector2() }, uSkyC: U.sky, uSunC: U.sunCol, uSunD: U.sun };
    g.setAttribute('flap', this.flap = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 2), 2));
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, toneMapped: false, uniforms: u,
      // The hand of the wing trails the arm through each stroke, and folds a little on the way up.
      vertexShader: `attribute float wing; attribute vec2 flap; varying vec3 n; varying float z; varying vec3 w;
        void main() {
          float k = abs(wing), s = sin(flap.x), arm = 0.12 + s * flap.y * 0.62, hand = sin(flap.x - 0.85) * flap.y * 0.75 - 0.1, in_ = min(k, 0.55) * 0.64, out_ = max(k - 0.55, 0.0) * 0.64;
          vec3 p = position; if (k > 0.05) { p.x = sign(wing) * (0.02 + cos(arm) * in_ + cos(arm + hand) * out_); p.y += sin(arm) * in_ + sin(arm + hand) * out_; p.z += max(cos(flap.x), 0.0) * flap.y * out_ * 0.6; }
          p.y -= s * flap.y * 0.03;
          vec4 at = instanceMatrix * vec4(p, 1.0), v = viewMatrix * at; w = at.xyz; n = normalize(mat3(instanceMatrix) * normal); z = -v.z; gl_Position = projectionMatrix * v;
        }`,
      // Soot black, with the least of the sky on what's turned up to it. Not lost in the haze as fast as other things are.
      fragmentShader: `uniform vec3 fogC, uSkyC, uSunC, uSunD; uniform vec2 fogR; varying vec3 n, w; varying float z;
        void main() { vec3 d = normalize(n); if (dot(d, cameraPosition - w) < 0.0) d = -d; vec3 c = vec3(0.045, 0.045, 0.052) + sqrt(uSkyC) * 0.10 * (0.55 + 0.45 * d.y) + uSunC * 0.05 * max(dot(d, uSunD), 0.0);
          gl_FragColor = vec4(mix(c, fogC, 0.75 * smoothstep(fogR.x, fogR.y, z * 0.55)), 1.0); }`,
    }), MOST);
    this.mesh.frustumCulled = false; this.mesh.visible = false;
  }

  /** `at`: over where they fly just now (tiles), or null. `day`: how many come goes by it. `cam`: what they're seen from. */
  update(dt: number, at: { x: number; y: number } | null, day: number, cam: THREE.PerspectiveCamera) {
    const me = cam.position;
    if (!at && !this.all.length) return;
    this.t += dt;
    if (at && !this.over) {
      // Up there already when you come upon them; seen from the start of a morning, they come up out of the trees one after another.
      const n = 2 + hash2(day, 0x7a) % 3; this.over = at; this.looked = 0;
      for (let i = this.all.length; i < n; i++) this.all.push({ a: i * 2.2 + (hash2(day, i) % 100) / 50, r: 6.5 + (hash2(day, i + 20) % 100) / 14, way: i % 3 === 1 ? -1 : 1, up: 0, at: new THREE.Vector3(), yaw: 0, bank: 0, beat: i * 2 });
      this.high = 0;
    }
    if (at) this.over = at;
    const P = cam.projectionMatrix.elements; // (the picture is shifted up a little over what's at the bottom of the screen)
    const O = this.over!, ox = O.x * S, oz = O.y * S, far = Math.hypot(ox - me.x, oz - me.z);
    this.looked -= dt; if (this.looked <= 0) { this.looked = 1.5; this.want = this.height(ox, oz, far, me, Math.tan(Math.atan((1 + P[9]) / P[5]) - LOOKS) - 0.045); this.high ||= this.want; }
    this.high += (this.want - this.high) * Math.min(1, dt * 0.35);
    // From afar their round looks flat, so that none of it is hidden behind the trees or out of the top of the picture: they fly it a little lower on the near side.
    const even = 0.85 * ease(35, 70, far), low = this.floor(O.x, O.y) + 6, big = larger(far), M = this.mesh, F = this.flap.array as Float32Array;
    this.all.forEach((b, i) => {
      // Now and then one folds its wings and drops in among the trees, and comes up again further round.
      const p = (this.t / ROUND + i * 0.27) % 1, in_ = ease(DROP[0], DROP[1], p) * (1 - ease(DROP[2], DROP[3], p)), stays = at ? 1 : 0;
      b.up += clamp(stays - b.up, -dt / 4, dt / (3 + i * 2.5));
      const up = ease(0, 1, b.up) * (1 - in_), r = b.r * (0.8 + 0.2 * up) * (1 + 0.18 * Math.sin(this.t * 0.21 + i * 1.7)), v = 7.5 + 1.5 * Math.sin(this.t * 0.33 + i);
      b.a += b.way * v / r * dt * (0.6 + 0.4 * up);
      const cx = ox + Math.sin(i * 2.4 + this.t * 0.04) * 6, cz = oz + Math.cos(i * 1.9 + this.t * 0.05) * 6, x = cx + Math.cos(b.a) * r, z = cz + Math.sin(b.a) * r, y = mix(low, me.y + (this.high - me.y) * mix(1, Math.hypot(x - me.x, z - me.z) / Math.max(far, 1), even) + (i - (this.all.length - 1) / 2) * 1.2 + Math.sin(this.t * 0.4 + i * 2) * 0.9, up);
      const vx = x - b.at.x, vy = y - b.at.y, vz = z - b.at.z, flat = Math.hypot(vx, vz); b.at.set(x, y, z);
      if (flat > 1e-4 && flat < 5) b.yaw = facing(vx, vz);
      const climb = flat > 1e-4 && flat < 5 ? clamp(vy / flat, -1.2, 0.8) : 0; b.bank += (-b.way * 0.45 * up - b.bank) * Math.min(1, dt * 3);
      // Mostly it beats, four strokes a second, with short glides between; hard on the way up, hardly at all as it drops.
      const beats = climb > 0.12 ? 1.1 : climb < -0.3 ? 0.08 : ease(-0.55, -0.2, Math.sin(this.t * 0.9 + i * 2.3)); b.beat += dt * 6.283 * (climb > 0.12 ? 4.6 : 3.7);
      F[i * 2] = b.beat % 6.2832; F[i * 2 + 1] = beats;
      M.setMatrixAt(i, this.m.compose(b.at, this.q.setFromEuler(this.e.set(climb * 0.7, b.yaw, b.bank)), this.s.setScalar(up > 0.02 ? big : 0)));
    });
    if (!at && this.all.every((b) => b.up <= 0)) { this.all.length = 0; this.over = null; }
    M.count = this.all.length; M.visible = M.count > 0; M.instanceMatrix.needsUpdate = true; this.flap.needsUpdate = true;
    const U2 = M.material.uniforms; U2.fogC.value.copy(this.fog.color).convertLinearToSRGB(); U2.fogR.value.set(this.fog.near, this.fog.far);
  }
  private want = 0; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, 'YXZ'); private s = new THREE.Vector3();
  /** How high they circle (metres over the map's zero): over the trees below them, and over those in between as the eye sees them, as far as that leaves them in the picture. */
  private height(x: number, z: number, far: number, me: THREE.Vector3, top: number): number {
    const dx = (x - me.x) / far, dz = (z - me.z) / far; let line = 0, under = this.floor(x / S, z / S) + 10;
    for (const c of this.crowns()) {
      if (Math.hypot(c.x - x, c.z - z) < 18) under = Math.max(under, this.floor(c.x / S, c.z / S) + c.h + 1.5);
      const along = (c.x - me.x) * dx + (c.z - me.z) * dz; if (along < 12 || along > far + 12 || Math.abs((c.z - me.z) * dx - (c.x - me.x) * dz) > 5 + along * 0.07) continue; const up = (this.floor(c.x / S, c.z / S) + c.h - me.y) / along; if (up < top) line = Math.max(line, up);
    }
    return Math.max(under, me.y + far * clamp(line + 0.05, OVER, top));
  }
  /** Where each is (metres), for a check. */
  where() { return this.all.map((b) => b.at.clone()); }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}
