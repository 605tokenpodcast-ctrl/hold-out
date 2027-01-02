/**
 * A moose or a deer that's down: the animal itself on its side, then opened to the ribs, then little but bones (../art/blender/kill_forms.py),
 * lying in its blood.
 */
import * as THREE from 'three';
import { Creature, beastsReady, LIES, remains, type Left } from './beasts';
import { S, patch, rand } from './kit';

type Game = 'moose' | 'deer';
const leftOf = (kind: Game, stage: number) => (stage ? `${kind}${stage > 1 ? 'bare' : 'cut'}` as Left : undefined);
/** Whether it can be drawn as it is now (asking sends for it). `stage`: 0 whole, 1 cut into, 2 little left. */
/** Whether its hide has been taken (#295); one that was down before the rules knew of it keeps its coat. */
export const flayed = (c: { whole?: boolean; hide?: boolean; at?: number }) => !c.whole && !c.hide && c.at !== undefined;
export const killReady = (kind: string, stage: number) => { const k = kind === 'moose' ? 'moose' : 'deer'; return beastsReady(k, leftOf(k, stage)); };

/** The stain under it, soaked in and trodden about: laid over the lie of the ground, thinning out to nothing in runs and splashes. */
export function stain(x: number, z: number, wide: number, turn: number, seed: number, floor: (x: number, y: number) => number, how: { /** Trampled round about it, as where one was dressed (#295). */ trod?: number; /** 0 fresh, 1 all but covered over. */ old?: number } = {}): THREE.Mesh {
  const fine = how.trod ? 26 : 14, g = new THREE.PlaneGeometry(2, 2, fine, fine).rotateX(-Math.PI / 2), p = g.attributes.position, uv = g.attributes.uv, c = Math.cos(turn), s = Math.sin(turn);
  for (let i = 0; i < p.count; i++) { const u = p.getX(i), v = p.getZ(i), px = x + (u * c + v * s) * wide, pz = z + (v * c - u * s) * wide * 1.25; uv.setXY(i, u, v); p.setXYZ(i, px, floor(px / S, pz / S) + (how.trod ? 0.03 : 0.018), pz); }
  g.computeVertexNormals();
  const m = stainMat(seed, how.trod, how.old), o = new THREE.Mesh(g, m); o.receiveShadow = true; o.renderOrder = 1; return o;
}
/** Its material, for drawing ahead too. */
export const stainMat = (seed = 0, trod = 0, old = 0) => patch(new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), {
    key: 'stain', uniforms: { uSeed: { value: seed }, uTrod: { value: trod }, uOld: { value: old } }, vpars: 'varying vec2 vAt;', vmain: 'vAt = uv;', shine: { wet: 0.3 },
    pars: 'varying vec2 vAt; uniform float uSeed, uTrod, uOld;',
    color: `vec2 q = vAt * 2.2 + uSeed, q1 = mat2(0.8, -0.6, 0.6, 0.8) * q, q2 = mat2(0.8, -0.6, 0.6, 0.8) * q1, q3 = mat2(0.8, -0.6, 0.6, 0.8) * q2; // (each finer one turned, or it comes out in squares)
      float rough = vnoise(q * 1.6) * 0.5 + vnoise(q1 * 4.3) * 0.3 + vnoise(q2 * 11.0) * 0.2, d = length(vAt);
      float grit = vnoise(q1 * 23.0) * 0.5 + vnoise(q3 * 53.0) * 0.3 + vnoise(q2 * 127.0) * 0.2, body = (1.0 - smoothstep(0.1, 0.36, d - 0.2 + 0.2 * uTrod + (0.5 - rough) * 1.1 + (0.5 - grit) * 0.34)) * (0.72 + 0.28 * smoothstep(0.35, 0.6, grit));
      // Drips no bigger than a coin, a few here and there.
      float drops = smoothstep(0.77, 0.82, vnoise(q3 * 19.0) * 0.8 + vnoise(q * 2.7 + 9.0) * 0.2) * (1.0 - 0.45 * uTrod) * (1.0 - smoothstep(0.5, 0.95, d)), a = max(body, drops * 0.75) * (1.0 - smoothstep(0.84, 0.99, d));
      diffuseColor.rgb = mix(vec3(0.115, 0.012, 0.010), vec3(0.036, 0.007, 0.006), smoothstep(0.35, 0.75, rough) * body) * (1.0 - 0.35 * uTrod);
      // It melts into snow, and shows pink where it's thin; on the ground it soaks in and goes brown.
      diffuseColor.rgb = mix(diffuseColor.rgb * vec3(0.55, 0.9, 0.9), mix(vec3(0.42, 0.13, 0.12), diffuseColor.rgb * 1.5, smoothstep(0.25, 0.85, a)), smoothstep(0.25, 0.75, uSnow));
      diffuseColor.a = a * mix(0.72, 0.9, smoothstep(0.25, 0.75, uSnow)) * (1.0 - 0.75 * uOld);
      // Hair pulled out of the hide, in tufts lying about it.
      { vec2 h = vec2(q.x + 0.10 * vnoise(q * 2.1), q.y + 0.10 * vnoise(q.yx * 2.3 + 5.0)); float strand = vnoise(vec2(h.x * 88.0, h.y * 9.0)), wisp = mix(smoothstep(0.42, 0.72, strand), 0.4, smoothstep(3.5, 9.0, distance(vWP, uEye)));
        float lock_ = smoothstep(0.62, 0.86, vnoise(q * vec2(9.0, 5.5) + 3.7) * 0.8 + vnoise(q * 23.0) * 0.2) * wisp * smoothstep(0.1, 0.3, d) * (1.0 - smoothstep(0.5, 0.9, d)) * (1.0 - uTrod) * (1.0 - uOld);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.052, 0.040, 0.031) * (0.6 + 0.9 * strand), min(1.0, lock_ * 2.0)); diffuseColor.a = max(diffuseColor.a, lock_ * 0.85); }
      // Where you knelt and trod about it: dirtied hollows the size of a boot, tinged with what was on them.
      if (uTrod > 0.5) {
        vec2 c = vAt * 5.2 + uSeed; c.x += floor(c.y) * 0.5; float n = h21(floor(c)); vec2 f = fract(c) - 0.5 - (vec2(n, fract(n * 7.3)) - 0.5) * 0.4; float w = n * 6.283, lit = 0.0; f = vec2(f.x * cos(w) - f.y * sin(w), f.x * sin(w) + f.y * cos(w));
        lit = (1.0 - smoothstep(0.17, 0.30, length(f * vec2(1.75, 0.85)) + (rough - 0.5) * 0.12)) * step(0.22, n) * (1.0 - smoothstep(0.6, 0.98, d)) * (1.0 - uOld) * (1.0 - a);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.07, 0.045, 0.035), mix(vec3(0.33, 0.31, 0.33), vec3(0.34, 0.15, 0.13), smoothstep(0.85, 0.25, d) * 0.8), smoothstep(0.25, 0.75, uSnow)), lit / max(lit + diffuseColor.a, 0.001)); diffuseColor.a = max(diffuseColor.a, lit * 0.8);
      }`,
  });

export class Kill {
  readonly group = new THREE.Group();
  private beast: { fur(): void; dispose(): void } | null = null; private blood: THREE.Mesh | null = null;
  /** `x`, `y`: its tile. It lies with the slope it's on. `bare`: its hide is off. */
  constructor(kind: Game, stage: number, x: number, y: number, floor: (x: number, y: number) => number, bare = false) {
    if (!beastsReady()) return; // the camp is built again when it comes
    const big = kind === 'moose', as = leftOf(kind, stage), turn = x * 1.7 + y + 0.4, r = rand(x * 512 + y), cx = x + 0.5, cy = y + 0.5, far = (big ? 0.8 : 0.5) / S, at = new THREE.Vector3(cx * S, floor(cx, cy), cy * S);
    const slope = new THREE.Vector3((floor(cx - far, cy) - floor(cx + far, cy)) / (2 * far * S), 1, (floor(cx, cy - far) - floor(cx, cy + far)) / (2 * far * S)).normalize(), lies = new THREE.Quaternion().setFromUnitVectors(UP, slope).multiply(new THREE.Quaternion().setFromAxisAngle(UP, turn));
    const left = as && killReady(kind, stage) ? remains(kind, as, bare && stage === 1) : null;
    if (left) { left.root.position.copy(at); left.root.quaternion.copy(lies); this.beast = left; this.group.add(left.root); left.fur(); }
    else {
      const m = this.beast = new Creature(kind), R = m.root, L = LIES[kind]; m.lay();
      R.quaternion.copy(lies).multiply(new THREE.Quaternion().setFromAxisAngle(BACK, Math.PI / 2)); R.position.copy(at).add(new THREE.Vector3(L.back, L.up, 0).applyQuaternion(lies)); m.fur(); this.group.add(R);
    }
    if (stage) { this.blood = stain(cx * S, cy * S, big ? 1.75 : 1.05, turn, r() * 40, floor); this.group.add(this.blood); }
  }
  /** Draws as much of its coat as the pace allows (`Creature.fur`). */
  fur() { this.beast?.fur(); }
  /** The animal's shape is shared, so it stays. */
  dispose() { this.group.removeFromParent(); this.beast?.dispose(); if (this.blood) { this.blood.geometry.dispose(); (this.blood.material as THREE.Material).dispose(); } }
}
const UP = new THREE.Vector3(0, 1, 0), BACK = new THREE.Vector3(0, 0, 1);
