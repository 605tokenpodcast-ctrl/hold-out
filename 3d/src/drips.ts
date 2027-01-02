/** Meltwater in a warm spell (#207): now and then a drop swells at the tip of a bough or the lip of a shelter's roof, lets go and falls. */
import * as THREE from 'three';
import { thawing } from '../../src/game/room-look';
import { FLEET, clamp, mix } from './kit';

/** Where a drop hangs before it falls, in metres. */
export interface Hang { x: number; y: number; z: number }
/** Seconds a drop swells before it lets go; how fast it falls after that; the seconds of its fall the eye runs together; and most drops at once. */
const SWELL = 0.7, G = 9.8, BLUR = 0.022, MOST = 12;

/** Seconds from one drop to the next, over everything near you: closer together the warmer it is, and null when nothing's melting. */
export const dripGap = (airF: number, snowCover: number): number | null => (thawing(airF, snowCover) ? mix(1.5, 0.65, clamp((airF - 33) / 9)) : null);

/** The lowest, furthest-out tips of a tree's boughs, one for each way round it, from its corners between `lo` and `hi` metres up. */
export function boughTips(pos: { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number }, lo = 0.9, hi = 2.1, ways = 24): Hang[] {
  const best: (Hang & { d: number })[] = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (y < lo || y > hi) continue;
    const k = Math.floor((Math.atan2(z, x) / (Math.PI * 2) + 0.5) * ways) % ways, d = Math.hypot(x, z);
    if (!best[k] || d > best[k].d) best[k] = { x, y, z, d };
  }
  return best.filter(Boolean).map(({ x, y, z }) => ({ x, y, z }));
}

export class Drips {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** Pixels a metre covers a metre away, and how light it is out. */
  readonly u = { px: { value: 900 }, light: { value: 1 } };
  readonly drops: (Hang & { ground: number; t: number })[] = [];
  private wait = 0;
  private pos = new THREE.BufferAttribute(new Float32Array(MOST * 3), 3);
  private look = new THREE.BufferAttribute(new Float32Array(MOST * 2), 2);

  /** `floor`: how high the ground is there, in metres. `landed`: a drop has come down. */
  constructor(private floor: (x: number, z: number) => number, private landed: (x: number, y: number, z: number) => void) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', this.pos); g.setAttribute('look', this.look); g.setDrawRange(0, 0);
    for (const a of [this.pos, this.look]) a.setUsage(THREE.DynamicDrawUsage);
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      ...FLEET, transparent: true, depthWrite: false, toneMapped: false, uniforms: this.u,
      // look: how wide the bead is and how long it's drawn out, in metres.
      vertexShader: `attribute vec2 look; uniform float px; varying float slim, a;
        void main() {
          vec4 v = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * v; float z = max(-v.z, 0.2), wide = max(look.x * px / z, 3.0);
          gl_PointSize = clamp(look.y * px / z, wide, 160.0); slim = gl_PointSize / wide; a = smoothstep(0.4, 1.2, z);
        }`,
      // Bright where the sky shows through it and dark round the rim, so it's seen on snow and on needles.
      fragmentShader: `uniform float light; varying float slim, a;
        void main() {
          vec2 p = (gl_PointCoord - 0.5) * vec2(2.0 * slim, 2.0); float d = length(p); if (d > 1.0) discard;
          gl_FragColor = vec4(mix(vec3(0.88, 0.93, 0.97), vec3(0.3, 0.36, 0.42), smoothstep(0.35, 0.95, length(p + vec2(0.12, 0.1)))) * light, a * 0.9 * smoothstep(1.0, 0.7, d));
        }`,
    }));
    this.points.frustumCulled = false; this.points.visible = false; this.points.renderOrder = 12;
  }

  /** `gap`: seconds between drops (dripGap), or null for no more of them. `from` picks somewhere wet, if there's anywhere near. */
  update(dt: number, gap: number | null, from: () => Hang | null) {
    if (gap === null) this.wait = 0.4; // the first comes soon after it starts
    else if ((this.wait -= dt) <= 0) {
      this.wait = gap * (0.45 + Math.random() * 1.1);
      const h = this.drops.length < MOST ? from() : null, ground = h ? this.floor(h.x, h.z) : 0;
      if (h && h.y > ground + 0.3) this.drops.push({ x: h.x, y: h.y, z: h.z, ground, t: 0 });
    }
    let n = 0;
    for (const d of this.drops) {
      d.t += dt;
      const t = d.t - SWELL, y = d.y - (t > 0 ? G * t * t / 2 : 0);
      if (y <= d.ground) { this.landed(d.x, d.ground, d.z); continue; }
      const wide = 0.03 * (t > 0 ? 1 : 0.3 + 0.7 * d.t / SWELL);
      this.pos.setXYZ(n, d.x, y, d.z); this.look.setXY(n, wide, wide + (t > 0 ? G * t * BLUR : 0)); this.drops[n++] = d;
    }
    this.drops.length = n;
    this.points.visible = n > 0; this.points.geometry.setDrawRange(0, n);
    if (n) this.pos.needsUpdate = this.look.needsUpdate = true;
  }
  dispose() { this.points.geometry.dispose(); this.points.material.dispose(); }
}
