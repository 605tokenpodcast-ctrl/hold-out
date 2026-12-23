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
export const killReady = (kind: string, stage: number) => { const k = kind === 'moose' ? 'moose' : 'deer'; return beastsReady(k, leftOf(k, stage)); };

/** The stain under it, soaked in and trodden about: laid over the lie of the ground, thinning out to nothing in runs and splashes. */
function stain(x: number, z: number, wide: number, turn: number, seed: number, floor: (x: number, y: number) => number): THREE.Mesh {
  const g = new THREE.PlaneGeometry(2, 2, 14, 14).rotateX(-Math.PI / 2), p = g.attributes.position, uv = g.attributes.uv, c = Math.cos(turn), s = Math.sin(turn);
  for (let i = 0; i < p.count; i++) { const u = p.getX(i), v = p.getZ(i), px = x + (u * c + v * s) * wide, pz = z + (v * c - u * s) * wide * 1.25; uv.setXY(i, u, v); p.setXYZ(i, px, floor(px / S, pz / S) + 0.018, pz); }
  g.computeVertexNormals();
  const m = patch(new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), {
    key: 'stain', uniforms: { uSeed: { value: seed } }, vpars: 'varying vec2 vAt;', vmain: 'vAt = uv;', shine: { wet: 0.3 },
    pars: 'varying vec2 vAt; uniform float uSeed;',
    color: `vec2 q = vAt * 2.2 + uSeed; float rough = vnoise(q * 1.6) * 0.5 + vnoise(q * 4.3) * 0.3 + vnoise(q * 11.0) * 0.2, d = length(vAt);
      float body = 1.0 - smoothstep(0.1, 0.42, d - 0.24 + (0.5 - rough) * 1.1), drops = smoothstep(0.73, 0.8, vnoise(q * 9.0)) * (1.0 - smoothstep(0.55, 0.95, d)), a = max(body, drops * 0.8);
      diffuseColor.rgb = mix(vec3(0.115, 0.012, 0.010), vec3(0.036, 0.007, 0.006), smoothstep(0.35, 0.75, rough) * body);
      // It melts into snow, and shows pink where it's thin; on the ground it soaks in and goes brown.
      diffuseColor.rgb = mix(diffuseColor.rgb * vec3(0.55, 0.9, 0.9), mix(vec3(0.42, 0.13, 0.12), diffuseColor.rgb * 1.5, smoothstep(0.25, 0.85, a)), smoothstep(0.25, 0.75, uSnow));
      diffuseColor.a = a * mix(0.72, 0.9, smoothstep(0.25, 0.75, uSnow));`,
  });
  const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.renderOrder = 1; return o;
}

export class Kill {
  readonly group = new THREE.Group();
  private beast: { fur(): void; dispose(): void } | null = null; private blood: THREE.Mesh | null = null;
  /** `x`, `y`: its tile. It lies with the slope it's on. */
  constructor(kind: Game, stage: number, x: number, y: number, floor: (x: number, y: number) => number) {
    if (!beastsReady()) return; // the camp is built again when it comes
    const big = kind === 'moose', as = leftOf(kind, stage), turn = x * 1.7 + y + 0.4, r = rand(x * 512 + y), cx = x + 0.5, cy = y + 0.5, far = (big ? 0.8 : 0.5) / S, at = new THREE.Vector3(cx * S, floor(cx, cy), cy * S);
    const slope = new THREE.Vector3((floor(cx - far, cy) - floor(cx + far, cy)) / (2 * far * S), 1, (floor(cx, cy - far) - floor(cx, cy + far)) / (2 * far * S)).normalize(), lies = new THREE.Quaternion().setFromUnitVectors(UP, slope).multiply(new THREE.Quaternion().setFromAxisAngle(UP, turn));
    const left = as && killReady(kind, stage) ? remains(kind, as) : null;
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
