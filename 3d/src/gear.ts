/**
 * What lies about a camp, built in Blender (../art/blender/camp_forms.py): the fire's ring and coals, bedding, food hung up, a hide,
 * laid stone and the snow shelter. All but the snow share one picture. They come once a run is under way; until then, or if they
 * can't, callers draw their own.
 */
import * as THREE from 'three';
import { FIRE_COLD } from './firemarks';
import { Build, STEEL, patch } from './kit';
import { loadModel, model, picture, relief } from './models';

export type Gear = 'ring' | 'coals' | 'brand' | 'bag' | 'blanket' | 'pad' | 'sack' | 'snowshoe' | 'fishdry' | 'strip' | 'strip2' | 'fishraw' | 'joint' | 'hide' | 'hearth' | 'chimney' | 'quinzhee';
export const loadGear = () => loadModel('camp');
export const gearReady = () => !!model('camp');

/** One of them in its own size (metres), a copy to merge with others. */
export const gear = (name: Gear) => copy('camp', name);
function copy(from: 'camp' | 'tools', name: string): THREE.BufferGeometry {
  const g = model(from)!.groups.get(name)!, out = new THREE.BufferGeometry();
  for (const [n, a] of Object.entries(g.attributes)) { const v = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) v[i * a.itemSize + k] = a.getComponent(i, k); out.setAttribute(n, new THREE.BufferAttribute(v, a.itemSize)); }
  out.setIndex([...g.parts[0].index[0]]);
  return out;
}
/** The hand tools (handle toward -z from the fist, edge down) and the cord round two poles that cross, one along x and one along y. They come with the first pictures, or not at all. */
export type Tool = 'axe' | 'hatchet' | 'knife' | 'saw' | 'lash';
export const toolsReady = () => !!model('tools');
export const tool = (name: Tool) => copy('tools', name);
/** What the tools are drawn with. `cut`: it gives way when it's between you and the eye. */
export const toolMat = (key: string, cut = false) => patch(new THREE.MeshLambertMaterial({ vertexColors: true, map: picture('tools'), ...relief('tools_n') }), { key, cut, shine: { gloss: `0.12 + 0.7 * ${STEEL}`, metal: STEEL } });
/**
 * A pair of snowshoes to walk in (#197), each lying flat with the ball of the foot at its middle, its tip forward (-z) and turned up,
 * and a strap over the toes. Before the made one has come: a bent hoop with bars and lacing.
 */
export function snowshoes(strap: THREE.Material): { group: THREE.Group; mats: THREE.Material[] }[] {
  const made = gearReady();
  return [0, 1].map(() => {
    const b = new Build(), mat = made ? patch(new THREE.MeshLambertMaterial({ vertexColors: true, map: picture('camp'), ...relief('camp_n') }), { key: 'snowshoe', snow: true, lie: [0.6, 1], hold: 0.45, rim: 0.4, shine: { wet: 0.7 } }) : strap;
    if (made) b.add(mat, gear('snowshoe'), 0xffffff, new THREE.Matrix4().makeRotationX(-Math.PI / 2).premultiply(new THREE.Matrix4().makeTranslation(0, 0, SHOE.tail)));
    else {
      b.add(mat, new THREE.TorusGeometry(1, 0.08, 5, 22).rotateX(Math.PI / 2).scale(0.115, 0.115, 0.4).translate(0, 0, SHOE.tail - 0.41), '#96683a');
      for (let z = -0.28; z < SHOE.tail - 0.05; z += 0.075) for (const s of [-1, 1]) b.log(mat, [-0.09 * s, 0, z], [0.09 * s, 0, z + 0.075], 0.0035, '#c9b48a', 0.0035, 4);
    }
    b.add(strap, new THREE.TorusGeometry(0.056, 0.0075, 5, 14, Math.PI).scale(1, 1.25, 2.6).translate(0, 0.004, -0.01), '#4a3323');
    return { group: b.group(), mats: made ? [mat] : [] };
  });
}
/** How far a snowshoe reaches behind the ball of the foot and before it, metres. */
export const SHOE = { tail: 0.47, tip: 0.34 } as const;

/** Turns a thing that stands `high` metres either side of its middle so that it reaches from a to b. */
export function between(a: THREE.Vector3, b: THREE.Vector3, high: number, thick = 1): THREE.Matrix4 {
  const d = b.clone().sub(a), len = d.length();
  return new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(thick, len / 2 / high, thick));
}
/** `cool`: everything as it is; `stone`: the same, with a rock's own pits and specks close to, from its photo; `ring`: that by a burning fire; `hot`: charcoal, alight wherever its cracks are painted orange. */
export function gearMats(rock: THREE.Texture) {
  const mat = () => new THREE.MeshLambertMaterial({ vertexColors: true, map: picture('camp'), ...relief('camp_n') });
  const pits = { uniforms: { uStone: { value: rock } }, pars: 'uniform sampler2D uStone;', color: `{
        vec3 an = abs(normalize(vWN)); an /= an.x + an.y + an.z;
        float t = dot(texture2D(uStone, vWP.zy * 1.7).rgb * an.x + texture2D(uStone, vWP.xz * 1.7).rgb * an.y + texture2D(uStone, vWP.xy * 1.7).rgb * an.z, vec3(0.333));
        diffuseColor.rgb *= 0.25 + t * t * 3.2;
      }` };
  return {
    cool: patch(mat(), { key: 'gear', snow: true, lie: [0.5, 0.95], hold: 0.85, cut: true, shine: { wet: 0.7 } }),
    // Only the cabin's: no snow stays where the smoke comes out and has blackened it.
    stone: patch(mat(), { key: 'gear-stone', snow: true, lie: [0.5, 0.95], hold: '0.85 * smoothstep(0.3, 0.85, vColor.r)', cut: true, shine: { wet: 0.8, grain: 0.007 }, ...pits }),
    /** The ring of a fire that's out, and its ash. */
    cold: patch(mat(), { key: 'gear-cold', cut: true, shine: { wet: 0.8, grain: 0.007 }, uniforms: { ...pits.uniforms, ...FIRE_COLD.uniforms }, pars: pits.pars + FIRE_COLD.pars, color: pits.color + FIRE_COLD.color }),
    /** Stones round a fire that's burning: the lit ground throws some of its light back at their dark sides. No snow lies on them. */
    ring: patch(mat(), { key: 'gear-ring', cut: true, shine: { wet: 0.8, grain: 0.007 }, ...pits, glow: 'outgoingLight += diffuseColor.rgb * vec3(0.3, 0.12, 0.035);' }),
    hot: patch(mat(), { key: 'gear-hot', cut: true, color: 'float ember = smoothstep(0.03, 0.16, diffuseColor.r - diffuseColor.b * 1.6); diffuseColor.rgb *= 0.3;', glow: '{ float f = 0.35 + 0.65 * vnoise(vWP.xz * 13.0 + vec2(uTime * 0.5, vWP.y * 11.0 - uTime * 0.3)); outgoingLight += vec3(3.0, 0.62, 0.07) * ember * f; }' }),
  };
}
