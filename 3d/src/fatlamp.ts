/**
 * The fat lamp (#273): a flat stone with a hollow pecked in it, white tallow and a twist of moss for a wick (the rules' `lamp`, ../../src/sim/country.ts). Once you
 * own one it stands by your bed, and while it burns it has a small flame that hardly stirs and lights its own corner of the room. Looks only: it warms nothing.
 */
import * as THREE from 'three';
import type { Game } from '../../src/sim/game';
import { lampLit } from '../../src/sim/country';
import { GLOWING } from './fx';
import { U, trs, type Build, type Grain } from './kit';
import { bent } from './things';

type V = [number, number, number];
/** Whether you have one, and whether it's burning. */
export const lampOwned = (g: Game) => g.count('lamp') > 0;
export const lampBurns = (g: Game) => lampOwned(g) && lampLit(g);

/** Where it stands in each room: on the end of a piece of log this high and half this wide across, by the bed, with its wick turned `turn` from the room's right: where your hand comes to as you squat to light it. A debris hut has no height to spare. */
export interface LampSpot { at: V; high: number; wide: number; turn: number }
export const LAMP_AT: Record<'cabin' | 'aframe' | 'debris', LampSpot> = {
  cabin: { at: [0.55, 0, -1.6], high: 0.3, wide: 0.2, turn: -1.2 }, aframe: { at: [-1.02, 0, -0.3], high: 0.28, wide: 0.17, turn: -0.5 }, debris: { at: [-0.5, 0, -0.27], high: 0.1, wide: 0.15, turn: -0.4 },
};
/** Its light: gold where a fire's is orange, how strong, how far it goes, how fast it thins out, and how far over the flame and out into the room it comes from (any nearer, the stone and the wall by it burn out to white, and what it stands on is black). */
export const LAMP = { color: 0xffbe74, power: 4.4, reach: 7.5, decay: 1.45, over: 0.24, out: 0.1 } as const;
/** From the middle of the stone's foot to the end of the wick, before it's turned. */
const WICK: V = [0.056, 0.068, 0];

/** The stone, the tallow and the moss, on their piece of log. `wood`: bark, with rings at its ends. `stuff`: what the rest is made of. */
export function fatLamp(b: Build, wood: Grain, stuff: THREE.Material, { at: [x, y, z], high, wide, turn }: LampSpot) {
  b.log(wood, [x, y - 0.03, z], [x + 0.004, y + high, z - 0.003], wide, new THREE.Color(0.85, 0.66, 0.48), wide * 0.96, 14);
  const m = trs([x, y + high - 0.002, z], [0, turn, 0]);
  /** Turned, then knocked out of round: it was picked up, not made. */
  const stone = (pts: [number, number][], color: string) => {
    const g = new THREE.LatheGeometry(pts.map(([a, c]) => new THREE.Vector2(a, c)), 22), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.07 * Math.sin(a * 2 + 0.6) + 0.04 * Math.sin(a * 3 + 2) + 0.025 * Math.sin(a * 7); p.setXYZ(i, p.getX(i) * k * 1.08, p.getY(i) * (1 + 0.1 * Math.sin(a + 1)), p.getZ(i) * k * 0.94); }
    g.computeVertexNormals(); b.add(stuff, g, color, m);
  };
  stone([[0, 0], [0.084, 0], [0.104, 0.012], [0.11, 0.028], [0.102, 0.043], [0.088, 0.049], [0.077, 0.045], [0.068, 0.034], [0, 0.03]], '#302d29');
  stone([[0.076, 0.0395], [0.055, 0.0435], [0.03, 0.042], [0, 0.0425]], '#93876a');
  bent(b, stuff, [[-0.03, 0.042, 0.012], [0.012, 0.05, -0.004], [0.044, 0.055, 0.002], WICK], [0.009, 0.0125, 0.011, 0.006], '#4b4a2b', m, 9, 6);
  b.add(stuff, new THREE.SphereGeometry(0.0085, 7, 5), '#15110d', trs([WICK[0] - 0.002, WICK[1] - 0.003, WICK[2]]).premultiply(m));
}
/** Where the flame stands on a lamp that stands there. */
export const wickAt = ({ at: [x, y, z], high, turn }: LampSpot) => new THREE.Vector3(...WICK).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn).add(new THREE.Vector3(x, y + high, z));

/** Half the width of what the flame and the glow about it are drawn on, and how high the flame is, metres. */
const HALO = 0.5, HIGH = 0.112;
/**
 * The flame and the soft glow about it, on one card turned to you. It's drawn by itself and not with the hearth's film of burning gas, which never
 * stands still. `draft`, `blow`: how the air moves in here, as for the hearth's flames.
 */
export const wickMat = (draft: { value: number }, blow: THREE.Vector2) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, toneMapped: false, ...GLOWING, uniforms: { uTime: U.time, uWind: draft, blow: { value: blow }, k: { value: 0 }, haze: { value: 0 } },
  vertexShader: `uniform vec2 blow; uniform float uWind, uTime, k; varying vec2 q; varying float tall, lean;
    void main() {
      vec3 o = modelMatrix[3].xyz, f = normalize(cameraPosition - o), r = normalize(vec3(f.z, 0.0, -f.x)), u = cross(f, r);
      q = position.xy * ${(HALO * 2).toFixed(3)}; tall = max(u.y, 0.25); // seen from above it's short
      lean = dot(vec3(blow.x, 0.0, blow.y), r) * uWind * (0.5 + 0.08 * sin(uTime * 3.1)) + 0.03 * sin(uTime * 0.9);
      gl_Position = k > 0.004 ? projectionMatrix * viewMatrix * vec4(o + f * 0.05 + r * q.x + u * q.y, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
    }`,
  fragmentShader: `uniform float uTime, k, haze; varying vec2 q; varying float tall, lean;
    void main() {
      float y = q.y / tall, high = ${HIGH.toFixed(3)} * (0.35 + 0.65 * k) * (1.0 + 0.035 * sin(uTime * 2.3) + 0.02 * sin(uTime * 5.9 + 1.0)), t = clamp(y / high, 0.0, 1.0), x = q.x - lean * y * (0.4 + 0.6 * t);
      // Broad low down and drawn out to a point; clear and bluish at the wick, palest in its middle, gold at its edges.
      float wide = 0.056 * sqrt(t) * pow(1.0 - t, 0.85), deep = wide > 0.0 ? 1.0 - abs(x) / max(wide, 1e-4) : 0.0, body = smoothstep(0.0, 0.4, deep) * smoothstep(0.0, 0.06, t);
      vec3 c = mix(vec3(1.0, 0.56, 0.14), vec3(1.0, 0.88, 0.55), smoothstep(0.1, 0.75, deep) * smoothstep(1.0, 0.55, t)); c = mix(vec3(0.5, 0.3, 0.24), c, smoothstep(0.02, 0.3, t + 0.12 * deep));
      float d = length(vec2(q.x, q.y - 0.055 * tall)), out1 = clamp(1.0 - d / ${(HALO - 0.05).toFixed(3)}, 0.0, 1.0), halo = (0.42 * exp(-d * d * 190.0) + (0.25 + 0.22 * haze) * exp(-d * 8.0)) * out1 * out1 * k;
      float grain = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0 * step(0.004, halo); // or so soft a glow falls into rings
      body *= min(1.0, k * 2.0); gl_FragColor = vec4(mix(vec3(1.0, 0.6, 0.24) * halo + grain, c, body), body * 0.92);
    }`,
});
/** One lamp's flame. */
export class LampFlame {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  constructor(mat: THREE.ShaderMaterial, at: THREE.Vector3) { this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); this.mesh.position.copy(at); this.mesh.frustumCulled = false; this.mesh.renderOrder = 13; }
  /** `k`: how well it burns, 0..1; at 0 nothing of it is drawn, but it's never taken out of the room: its shader has to be there when it's lit. `haze`: how thick the air is, 0..1, which wears its light. */
  set(k: number, haze: number) { const u = this.mesh.material.uniforms; u.k.value = k; u.haze.value = haze; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.removeFromParent(); }
}
/** How bright it is from one moment to the next, about 1: a flame out of the wind, fed by fat, that only breathes. */
export const steady = (t: number, draft: number) => 1 + (0.008 + 0.03 * draft) * (Math.sin(t * 2.3) + 0.6 * Math.sin(t * 5.9 + 1));
