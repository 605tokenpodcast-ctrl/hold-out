/**
 * What lies about a camp or is set in the ice, built in Blender (../art/blender/camp_forms.py, ice/): bedding, food hung up, a hide,
 * laid stone and the snow shelter. All but the snow share one picture. They come once a run is under way; until then, or if they
 * can't, callers draw their own.
 */
import * as THREE from 'three';
import { Build, STEEL, patch } from './kit';
import { loadModel, model, picture, relief } from './models';
import { RIMED } from './rime';

export type Gear = Bedding | 'snowshoe' | 'fishraw' | 'joint' | 'hide' | 'hearth' | 'chimney' | Larder;
/**
 * Food put by (../art/blender/larder): bags of cloth tied at the neck, each slumped its own way; a strip of dried meat over a pole, and three of them side by side
 * (`jerky`); a broad slice of fresh meat over a cord; a salmon split, scored and hung by its tail. They lie on the camp's picture (most of it on one plain spot, with their colours in their corners), so its stuff draws them.
 */
export type Larder = 'sack' | 'sack2' | 'sack3' | 'strip' | `jerky${1 | 2 | 3}` | `split${1 | 2 | 3}` | `slice${1 | 2 | 3}`;
/** What you sleep in, on a picture of its own (../art/blender/bedding; `CampMats.gear.beds` draws it), each on the top of the bed at y = 0: a mummy bag lying empty, a wool blanket over that, or over the bed alone (`low`), and a foam pad. */
export type Bedding = 'bag' | 'blanket' | 'blanketlow' | 'pad';
const BEDS = /^(bag|blanket|pad|robe)/;
const LARDER = /^(sack|strip|slice|jerky|split)/;
export const loadGear = () => Promise.all([loadModel('camp'), loadModel('larder'), loadModel('bedding')]);
export const gearReady = () => !!model('camp') && !!model('larder') && !!model('bedding');
/** How a robe of hides lies over the bed, with the bag under it or not: where a place on it is, across (0..1) and down from its head, over the top of the bed. */
export function robeLies(low: boolean): (u: number, v: number) => [number, number, number] {
  const p = copy('bedding', low ? 'robelow' : 'robe').attributes.position, W = 15, H = p.count / W - 1;
  return (u, v) => { const x = Math.min(1, Math.max(0, u)) * (W - 1), y = Math.min(1, Math.max(0, v)) * H, i = Math.min(W - 2, Math.floor(x)), j = Math.min(H - 1, Math.floor(y)), a = x - i, b = y - j, at = (k: number) => (1 - b) * ((1 - a) * p.getComponent(j * W + i, k) + a * p.getComponent(j * W + i + 1, k)) + b * ((1 - a) * p.getComponent(j * W + W + i, k) + a * p.getComponent(j * W + W + i + 1, k)); return [at(0), at(1), at(2)]; };
}
/** What's drawn up over you as you lie down, a net for each moment of it (./spread.ts): x, y, z of every place. */
let net: Float32Array | null = null; export const bedNet = () => net ??= copy('bedding', 'drawn').attributes.position.array as Float32Array;

/** Dried fish is a browner orange than its flesh was, and dried meat a dark red brown that still shows its grain. */
const DRIED: [RegExp, [number, number, number]][] = [[/^split/, [0.94, 1.32, 1.3]], [/^(jerky|strip)/, [1.5, 1.45, 1.35]]];
/** One of them in its own size (metres), a copy to merge with others. Food put by brings its own colours, so what it's tinted with goes here (`Build.add` leaves colours that are there alone). */
export function gear(name: Gear, tint?: THREE.ColorRepresentation) {
  const put = LARDER.test(name), g = copy(put ? 'larder' : BEDS.test(name) ? 'bedding' : 'camp', name), a = g.attributes.color; if (!put || !a) return g;
  const c = new THREE.Color(tint ?? 0xffffff), [r, n, b] = DRIED.find(([what]) => what.test(name))?.[1] ?? [1, 1, 1];
  for (let i = 0; i < a.count; i++) a.setXYZ(i, Math.min(1, a.getX(i) * c.r * r), Math.min(1, a.getY(i) * c.g * n), Math.min(1, a.getZ(i) * c.b * b)); return g;
}
function copy(from: 'camp' | 'bedding' | 'larder' | 'tools' | 'fishing' | 'stores' | 'roofs' | 'wood' | 'handtools' | 'cabinfront' | 'lodge', name: string): THREE.BufferGeometry {
  const g = model(from)!.groups.get(name)!, out = new THREE.BufferGeometry();
  for (const [n, a] of Object.entries(g.attributes)) { const v = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) v[i * a.itemSize + k] = a.getComponent(i, k); out.setAttribute(n, new THREE.BufferAttribute(v, a.itemSize)); }
  out.setIndex([...g.parts[0].index[0]]);
  return out;
}
/**
 * The hand tools (handle toward -z from the fist, edge down; ../art/blender/tools), and the cord round two poles that cross, one along x and one along y. They come with the first
 * pictures, or not at all. And the bow in its parts, since it bends: its grip (its top toward -z, the string toward +y), a limb's inner and outer length from their feet, and half a metre of string. And the quiver, its foot at the origin;
 * and what you cook in: the pot with its lid on and its wire lying down, the same carried by its wire with no lid (`potup`), the iron pan with its handle to +x, and the mug about its middle.
 */
export type Tool = 'axe' | 'hatchet' | 'knife' | 'saw' | 'lash' | 'bowgrip' | 'bowlimb' | 'bowtip' | 'bowstring' | 'quiver' | 'pot' | 'potup' | 'pan' | 'mug';
export const toolsReady = () => !!model('tools');
/** How a limb of the bow leans back: its inner and its outer length strung (so its tips stand where the string runs straight past the grip), and how much further drawn right back (so the string stays as long as it is). */
export const BENT = [0.3, 0.42, 0.16, 0.4] as const;
export const tool = (name: Tool) => copy('tools', name);
/** More for the hand, on the tools' picture: the ice chisel, the rod with its reel and line, a poker, the stick you carve (`whittle`) and the radio. Each lies in the hand as people.ts holds it. */
export type Held = 'chisel' | 'rod' | 'stick' | 'whittle' | 'radio';
export const heldReady = () => !!model('handtools') && toolsReady();
export const held = (name: Held) => copy('handtools', name);
/** What the tools are drawn with. `cut`: it gives way when it's between you and the eye. */
export const toolMat = (key: string, cut = false) => patch(new THREE.MeshLambertMaterial({ vertexColors: true, map: picture('tools'), ...relief('tools_n') }), { key, cut, shine: { gloss: `0.12 + 0.7 * ${STEEL}`, metal: STEEL } });
/**
 * What's set in the ice (../art/blender/ice): the slush heaped round a chopped hole, its water open or skinned over, a tip-up's crossed sticks and its arm
 * with the flag down (`set`) or `up`, a gill net in open water and one under the ice, and the weed on it, a bit more at a time.
 */
export type OnIce = 'rim' | 'water' | 'skin' | 'sticks' | 'set' | 'up' | 'net' | 'netice' | 'weed1' | 'weed2' | 'weed3';
export const iceReady = () => !!model('fishing');
/** Where the bark is on its picture, from the top. */
const BARK = [0.627, 0.825] as const;
/** One of them, its bark darker than it's painted: in the sun it came out as pale as if it were peeled. */
export function onIce(name: OnIce): THREE.BufferGeometry {
  const g = copy('fishing', name), uv = g.attributes.uv, col = new Float32Array(uv.count * 3).fill(1);
  for (let i = 0; i < uv.count; i++) if (uv.getY(i) > BARK[0] && uv.getY(i) < BARK[1]) col.set([0.5, 0.46, 0.42], i * 3);
  return g.setAttribute('color', new THREE.BufferAttribute(col, 3));
}
/**
 * What's put up about camp (../art/blender/camp): the meat rack; the food cache, its legs and ladder (`low`) apart from what they hold up (`top`); the snare with
 * its loop of wire or of cord, set or with a hare gone off with it; and the snow on each of the cairns in cairns.json. Its wood, wire and snow are the camp's own; its
 * lashings (`cord`) and flag are on the picture of what's set in the ice, so it's there only with that.
 */
export type Raised = 'rack' | 'rackcord' | 'cachelow' | 'cachelowcord' | 'cachetop' | 'cachetopcord' | 'snare' | 'snarecord' | 'snarebough' | 'wire' | 'wirelost' | 'noose' | 'nooselost' | 'bait' | `cairnsnow${1 | 2 | 3}`;
export const raisedReady = () => !!model('stores') && iceReady();
export const raised = (name: Raised) => copy('stores', name);
/**
 * What's laid on the shelters (../art/blender/boughs), in the space `shelter` builds them in (camp.ts): loose spruce boughs over an A-frame's roof (`aframemore` have slipped
 * off once it's worn) and a cabin's, and the poles that hold the A-frame's down; a debris hut's heap of leaves and earth with its way in, and the boughs, sticks and dead
 * bracken over it; a bed of boughs, 1.5 m by 1.9; and a snow shelter's heap. The boughs are on the trees' picture and the bracken on the plants', so they're there only with those.
 */
export type Laid = 'aframe' | 'aframemore' | 'aframepoles' | 'debris' | 'debrisboughs' | 'debrissticks' | 'debrisleaves' | 'debrispokes' | 'debrisbrush' | 'debrisproud' | 'bed' | 'snowheap' | 'coals' | 'brand1' | 'brand2' | 'ashbed';
export const laidReady = () => !!model('roofs') && !!model('spruce') && !!model('flora');
export const laid = (name: Laid) => copy('roofs', name);
/** Firewood (../art/blender/wood), on the camp's own timber: round, split once and split twice, each running along z about its own middle; the block it's split on, the chips round that, and a heap of dead sticks, all standing on the ground. How it's laid: firewood.ts. */
export type Cut = 'round1' | 'round2' | 'half1' | 'half2' | 'quarter1' | 'quarter2' | 'quarter3' | 'block' | 'chips' | 'kindling';
export const cutReady = () => !!model('wood');
export const cut = (name: Cut) => copy('wood', name);
/**
 * A finished cabin's front (../art/blender/cabinfront), in the space `shelter` builds it in (camp.ts): the frame and sill of its doorway and its window with bars and
 * shutters (`front`), the window's `pane`; the `door`, its hinge at the middle of its own space; and what daylight from the doorway shows of the `room` behind it. The
 * `_plain` parts are painted, the rest is the camp's own timber; the `floor` is earth, and flat.
 */
export type Front = 'front' | 'front_plain' | 'pane' | 'door' | 'door_plain' | 'room' | 'room_plain' | 'floor';
export const frontReady = () => !!model('cabinfront');
export const front = (name: Front) => copy('cabinfront', name);
/** The beavers' lodge (../art/blender/lodge): its heap of mud, and its sticks, which ./lodge.ts lays on it. */
export const lodgeReady = () => !!model('lodge');
export const lodged = (name: 'lodgeheap' | `lodgestick${0 | 1 | 2 | 3 | 4}`) => copy('lodge', name);
/** All of those, soon after a run starts, so they're there before the first of them is built. */
export const loadRaised = () => Promise.all([loadModel('fishing'), loadModel('stores'), loadModel('roofs'), loadModel('wood'), loadModel('handtools'), loadModel('cabinfront'), loadModel('lodge')]);
/** How wide its hole is across half (metres). */
export const HOLE = 0.24;
/** Its flag, weed and netting are single sheets. Snow lies on the sticks alone (their bark's place on the picture): what the ice has of it is painted. */
export const iceMats = () => {
  const o = () => ({ vertexColors: true, map: picture('fishing'), ...relief('fishing_n') });
  return {
    set: patch(new THREE.MeshLambertMaterial({ ...o(), side: THREE.DoubleSide }), { key: 'ice-set', snow: true, lie: [0.62, 1], hold: `0.8 * step(${BARK[0]}, vMapUv.y) * step(vMapUv.y, ${BARK[1]})`, cut: true, shine: { wet: 0.6 } }),
    water: patch(new THREE.MeshLambertMaterial(o()), { key: 'ice-water', cut: true, shine: { gloss: '0.9' } }),
  };
};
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
/** The blackest of the chimney's stones are crusted with tar (#298), and that shines: the fire winks in every lump of it. */
const TAR = `
      #if NUM_POINT_LIGHTS > 0
        if (vColor.r < 0.009) { vec3 to = normalize(vViewPosition), way = pointLights[0].position + vViewPosition; float far = length(way), wink = max(0.0, dot(normal, normalize(way / far + to))); wink *= wink; wink *= wink; wink *= wink; outgoingLight += min(pointLights[0].color.r / (1.0 + far * far), 5.0) * vec3(1.0, 0.56, 0.27) * (0.012 * wink + 0.1 * wink * wink * wink * wink) * smoothstep(0.009, 0.0045, vColor.r); }
      #endif`;
/** `cool`: everything as it is; `stone`: the same, with a rock's own pits and specks close to, from its photo. (A fire's own ring, ash and coals: firebed.ts.) */
export function gearMats(rock: THREE.Texture) {
  const on = (pics: THREE.MeshLambertMaterialParameters) => new THREE.MeshLambertMaterial({ vertexColors: true, ...pics }), mat = () => on({ map: picture('camp'), ...relief('camp_n') }), cool = { key: 'gear', snow: true, lie: [0.5, 0.95] as [number, number], hold: 0.85, cut: true, shine: { wet: 0.7 } };
  const pits = { uniforms: { uStone: { value: rock } }, pars: 'uniform sampler2D uStone;', color: `{
        vec3 an = abs(normalize(vWN)); an /= an.x + an.y + an.z;
        float t = dot(texture2D(uStone, vWP.zy * 1.7).rgb * an.x + texture2D(uStone, vWP.xz * 1.7).rgb * an.y + texture2D(uStone, vWP.xy * 1.7).rgb * an.z, vec3(0.333));
        diffuseColor.rgb *= 0.25 + t * t * 3.2;
        // River stones are greys and tans: on their photographs, under a blue sky, they came out a patchwork of blue and brick.
        float grey = dot(diffuseColor.rgb, vec3(0.30, 0.50, 0.20)); diffuseColor.rgb = mix(vec3(grey), diffuseColor.rgb, 0.55) * vec3(1.07, 1.0, 0.90);
      }` };
  return {
    cool: patch(mat(), cool),
    /** Bedding: the same, on its own picture. */
    beds: patch(on({ map: picture('bedding'), ...relief('bedding_n'), normalScale: new THREE.Vector2(0.55, -0.55) }), cool),
    /** Food hung up or set down: rimed when it's frozen (#294). */
    food: patch(mat(), { key: 'gear-food', snow: true, lie: [0.5, 0.95], hold: 0.85, cut: true, shine: { wet: 0.7 }, ...RIMED }),
    // Only the cabin's: no snow stays where the smoke comes out and has blackened it.
    stone: patch(mat(), { key: 'gear-stone', snow: true, lie: [0.5, 0.95], hold: '0.85 * smoothstep(0.05, 0.2, vColor.r)', cut: true, shine: { wet: 0.8, grain: 0.007 }, ...pits, glow: TAR }),
  };
}
