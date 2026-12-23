/**
 * What lies about a camp, built in Blender (../art/blender/camp_forms.py): the fire's ring and coals, bedding, food hung up, a hide,
 * laid stone and the snow shelter. All but the snow share one picture. They come once a run is under way; until then, or if they
 * can't, callers draw their own.
 */
import * as THREE from 'three';
import { patch } from './kit';
import { loadModel, model, picture } from './models';

export type Gear = 'ring' | 'coals' | 'brand' | 'bag' | 'blanket' | 'pad' | 'sack' | 'snowshoe' | 'fishdry' | 'strip' | 'strip2' | 'fishraw' | 'joint' | 'hide' | 'hearth' | 'chimney' | 'quinzhee';
export const loadGear = () => loadModel('camp');
export const gearReady = () => !!model('camp');

/** One of them in its own size (metres), a copy to merge with others. */
export function gear(name: Gear): THREE.BufferGeometry {
  const g = model('camp')!.groups.get(name)!, out = new THREE.BufferGeometry();
  for (const [n, a] of Object.entries(g.attributes)) { const v = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) v[i * a.itemSize + k] = a.getComponent(i, k); out.setAttribute(n, new THREE.BufferAttribute(v, a.itemSize)); }
  out.setIndex([...g.parts[0].index[0]]);
  return out;
}
/** Turns a thing that stands `high` metres either side of its middle so that it reaches from a to b. */
export function between(a: THREE.Vector3, b: THREE.Vector3, high: number, thick = 1): THREE.Matrix4 {
  const d = b.clone().sub(a), len = d.length();
  return new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(thick, len / 2 / high, thick));
}
/** `cool`: everything as it is; `hot`: charcoal, alight wherever its cracks are painted orange. */
export function gearMats() {
  const mat = () => new THREE.MeshLambertMaterial({ vertexColors: true, map: picture('camp'), normalMap: picture('camp_n') });
  return {
    cool: patch(mat(), { key: 'gear', snow: true, lie: [0.5, 0.95], hold: 0.85, cut: true, shine: { wet: 0.7 } }),
    hot: patch(mat(), { key: 'gear-hot', cut: true, color: 'float ember = smoothstep(0.03, 0.16, diffuseColor.r - diffuseColor.b * 1.6); diffuseColor.rgb *= 0.3;', glow: '{ float f = 0.35 + 0.65 * vnoise(vWP.xz * 13.0 + vec2(uTime * 0.5, vWP.y * 11.0 - uTime * 0.3)); outgoingLight += vec3(3.0, 0.62, 0.07) * ember * f; }' }),
  };
}
