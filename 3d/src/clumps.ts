/** Snow that drops off the spruce boughs (#262): now and then, in wind or as it slides off in the thaw, a clump lets go, falls and bursts into powder. Looks only. */
import * as THREE from 'three';
import { boughTips, type Hang } from './drips';
import { clamp, ease, patch, roughen } from './kit';

/** Most lumps in the air at once, and how fast they fall. */
const MOST = 5, G = 9.8;

/**
 * Seconds from one clump to the next, over all the spruce near you, or null for none. `snow`: how much lies; `shed`: how much of the boughs' has
 * gone in the thaw, and `shedding` how fast it's going, 0..1; `wind`: how hard it blows in the trees.
 */
export function clumpGap(snow: number, shed: number, wind: number, shedding: number): number | null {
  const k = ease(0.35, 0.8, snow) * (1 - shed) * (0.26 * ease(0.26, 0.85, wind) + 0.13 * clamp(shedding));
  return k > 0.004 ? 1 / k : null;
}
/** Where a clump may lie on a spruce's boughs, low and high. */
export const clumpTips = (pos: Parameters<typeof boughTips>[0]): Hang[] => [[1.3, 2.2], [2.2, 3.4], [3.4, 5.5]].flatMap(([a, b]) => boughTips(pos, a, b, 20));

interface Lump { x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; ground: number; /** where it meets a bough lower down */ hit: number; a: number; b: number; spin: number }
export class Clumps {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>;
  private lumps: Lump[] = []; private wait = 2; private t = 0;
  private m = new THREE.Matrix4(); private e = new THREE.Euler(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private s = new THREE.Vector3();
  /** `floor`: how high the ground is there, in metres. `dust`: powder to puff up at a place, `big` 0..1. */
  constructor(private floor: (x: number, z: number) => number, private dust: (x: number, y: number, z: number, big: number) => void) {
    const g = new THREE.SphereGeometry(1, 8, 6); roughen(g, 0.35, 5);
    this.mesh = new THREE.InstancedMesh(g, patch(new THREE.MeshLambertMaterial({ color: '#dfe8f2' }), { key: 'clump' }), MOST);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.visible = false;
  }

  /** Lets one go off a bough now. */
  let(h: Hang) {
    const ground = this.floor(h.x, h.z), high = h.y - ground; if (this.lumps.length >= MOST - 1 || high < 0.8) return;
    this.lumps.push({ x: h.x, y: h.y, z: h.z, vx: -0.15 * Math.random(), vy: 0, vz: (Math.random() - 0.5) * 0.2, size: 0.085 + Math.random() * 0.07, ground, hit: Math.random() < 0.6 ? h.y - Math.min(high * 0.5, 0.45 + Math.random() * 0.8) : -1e9, a: Math.random() * 6, b: Math.random() * 6, spin: (Math.random() < 0.5 ? -1 : 1) * (3 + Math.random() * 4) });
    this.dust(h.x, h.y, h.z, 0.35);
  }
  /** `gap`: clumpGap. `from` picks a bough near you, if there is one. */
  update(dt: number, gap: number | null, from: () => Hang | null) {
    // They come on the gusts, several close together and then none for a while.
    this.t += dt;
    if (gap !== null && (this.wait = Math.min(this.wait, gap * 1.6) - dt * Math.max(0.15, 0.9 + Math.sin(this.t * 0.9) + 0.6 * Math.sin(this.t * 2.3 + 1))) <= 0) {
      this.wait = gap * (0.5 + Math.random());
      const h = this.lumps.length < MOST - 1 ? from() : null; if (h) this.let(h);
    }
    const on: Lump[] = [];
    for (const l of this.lumps) {
      l.vy -= G * dt; l.x += l.vx * dt; l.y += l.vy * dt; l.z += l.vz * dt; l.a += l.spin * dt; l.b += l.spin * 0.6 * dt;
      if (l.y <= l.ground) { this.dust(l.x, l.ground, l.z, Math.min(1, l.size / 0.14)); continue; }
      if (l.y <= l.hit) { // it breaks on a bough: the rest goes on in smaller pieces
        this.dust(l.x, l.y, l.z, 0.6); l.hit = -1e9; l.vy *= 0.25; l.size *= 0.72;
        const go = () => (Math.random() - 0.5) * 0.9; l.vx = go(); l.vz = go();
        if (this.lumps.length + on.length < MOST) on.push({ ...l, vx: go(), vz: go(), size: l.size * 0.75, spin: -l.spin });
      }
      on.push(l);
    }
    this.lumps = on.slice(0, MOST);
    this.mesh.count = this.lumps.length; this.mesh.visible = this.lumps.length > 0;
    this.lumps.forEach((l, i) => this.mesh.setMatrixAt(i, this.m.compose(this.p.set(l.x, l.y, l.z), this.q.setFromEuler(this.e.set(l.a, l.b, 0)), this.s.set(l.size, l.size * 0.7, l.size * 0.85))));
    if (this.lumps.length) this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}
