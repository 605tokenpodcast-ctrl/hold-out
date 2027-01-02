/**
 * Everything you build and everything you leave lying about: fires, shelters in their build stages
 * and weathered looks, racks, caches, traps, ice holes, the woodpile, a kill, the beaver lodge. The
 * rules for what shows come from the 2D game's own look helpers, so both games read the same way.
 */
import * as THREE from 'three';
import type { Game } from '../../src/sim/game';
import type { Structure } from '../../src/sim/state';
import { HEARTHS, SHELTER_TYPES } from '../../src/sim/data';
import { darkness, dayOf, hourOf, snowCover } from '../../src/sim/climate';
import { LATE_GAME_DAY, SAG_MEND_FROM } from '../../src/sim/balance';
import { Tile } from '../../src/sim/world';
import { lodgeOf } from '../../src/sim/country';
import { netIced } from '../../src/sim/wildlife';
import { brokenCreek } from '../../src/sim/winter';
import { fireSpot } from '../../src/sim/camp';
import { companion } from '../../src/sim/carving';
import { buildStage, shelterLook, structKey, STAGED, type ShelterLook } from '../../src/game/struct-look';
import { coalStep, fireKey, fireLook, FIRE_SIZE, fireTier } from '../../src/game/fire-look';
import { CACHE_BUNDLES, boneStep, cacheStep, keptFood, rackLoad, stickStep, storeSpots, woodStep } from '../../src/game/camp-stores';
import { CAMP_SEEN, carcassStage, killStage } from '../../src/game/camp-birds';
import { campStock } from '../../src/sim/load';
import { heap, heapsSeen, pileKey, stackSpot } from './carry';
import { hungClothes, hungFar, hungKey, hungNow, hungSteam, hungWisps } from './hung';
import { logsIn } from '../../src/sim/wood';
import { PLACE_KILL, PLACE_LODGE, type TapKind } from '../../src/game/tap';
import { plumeFor } from '../../src/game/plume';
import { shedNow } from '../../src/game/winter-look';
import { Build, S, TIMBER, U, clamp, dispose, ease, hide, homely, mix, patch, rand, trs, type Grain, mossRoll, v3, woodLog } from './kit';
import { facing } from './animals';
import { Kill, flayed, killReady } from './kill';
import { gutsAt, gutsKind } from './guts';
import { strayPlaces } from './quiver';
import { DOORWAY, curtain, frameKey, frameSize, frameState, hangKey, hangs, hideFrame, hung, rawMat, skinMats, swayOf, type Hung, type Kit as SkinKit } from './hides3d';
import { Flame, PUFF, type Puffs, type Vent } from './fx';
import { HOLE, between, cut, cutReady, front, frontReady, gear, gearMats, gearReady, iceMats, iceReady, loadGear, loadRaised, onIce, laid, laidReady, lodged, lodgeReady, raised, raisedReady, tool, toolMat, toolsReady } from './gear';
import { lodgeSnow, lodgeSticks } from './lodge';
import { CLOTH, ownShadowOff } from './cloth';
import PITCHED from './art/tarp.json';
import { Tarps, type Bar, type Tied } from './pitched';
import { pace } from './pace';
import { BODY, CABIN_ROWS, CHIMNEY, HEAPED, hullOf, stepOf, type Hull } from './eye';
import type { Land } from './land';
import type { Patch } from './contact';
import { leaks } from './drafts';
import { seamGlow, seamLight, seamMat } from './seams';
import { fatLamp, LAMP_AT, lampBurns } from './fatlamp';
import { LOADED, chimneySnow, roofSnow, type Load } from './roofsnow';
import { shelf } from './shelf';
import { HearthUse, chimneyStain, sootyChimney } from './soot';
import { steamTone } from './drying';
import { Sap, burnOf, freshLog, greenLogsOf, greenPile, gutter, lie, woodKey } from './burning';
import { ChimneyFire, blackened, chimneySmoke, flueKey } from './chimney';
import { FIRE_COLD, FireMarks, dawnAfter } from './firemarks';
import { PotUse, fireSteam, sootOf, sootyPot } from './pot';
import { GROUND, LAID, rock, rockMat, scan, scanMat, scanned, type Scan } from './scans';
import { freeHeaped, heaped, looseLeaves } from './raked';
import { NARROW, firebed, fireMats, strewn, type FireMats } from './firebed';
import { bent, carvedMan } from './things';
import cairns from './art/cairns.json';
import { blockSpot, gentle, onSlope, stacked } from './firewood';
import { DRY, FADED, needleMat } from './needles';
import { LAPS, LAY as HIGH, LIT, level, plant, rakedMat, roofGrass } from './flora';
import type { Plants } from './plants';
import type { Textures } from './paint';
import { BROKE } from './wading';
import { hewn, seams, stuffed, type Seam } from './hewn';
import { picture, relief } from './models';
import { DEEP, lies, onCloth, openTops, ridges, type Pole } from './ontop';
import { DOWN, asks } from './snowmap';
import { Wells, type Foot as Stood, type Wall } from './wells';

type V = [number, number, number];
/** Something a tap can land on: an upright capsule. */
export interface Target { kind: TapKind; id: number; at: { x: number; y: number }; x: number; y0: number; y1: number; z: number; r: number }
/** Something you can't walk through: a circle on the ground (metres). */
/** `open`: it stands on legs, with daylight under it. */
export interface Solid { x: number; z: number; r: number; open?: boolean }
export interface Glow { x: number; y: number; z: number; color: number; power: number; reach: number; flicker: number }

/**
 * A fire the rules have in an A-frame or cabin: drawn inside (room.ts), not on the ground out here. That's one laid on its floor, and one
 * that burned beside the spot before the walls went up, which the roof now covers: it's the hearth's fire from then on.
 */
export function inHearth(g: Game, st: Structure): boolean {
  const c = g.coverFor(st);
  return !!c && HEARTHS.includes(c.type);
}
/** How near a shelter (tiles) its ring shows in full when you're not in its cover; it's gone two tiles further off. */
const RING_SEEN = 5;
/**
 * Whose ring shows on the ground (#9e): the shelter whose cover you're in, or else the nearest one built, while it's near. Where its middle is and
 * how far out the ring runs (metres: as far as its cover reaches, 2.3 tiles by the rules), and how plainly it shows (1 down to 0 as you walk off).
 */
export function ringOf(g: Game): { x: number; z: number; r: number; show: number } | null {
  const s = g.s; let st = s.exit ? null : g.shelterHere(), away = 0;
  if (!st && !s.exit) { away = RING_SEEN + 2; for (const o of s.structures) { if (!o.built || !SHELTER_TYPES.includes(o.type)) continue; const d = Math.hypot(o.x + 0.5 - s.x, o.y + 0.5 - s.y); if (d < away) { away = d; st = o; } } }
  return st ? { x: (st.x + 0.5) * S, z: (st.y + 0.5) * S, r: 2.3 * S, show: 1 - ease(RING_SEEN, RING_SEEN + 2, away) } : null;
}

/** A new fire: how far in front of you it's laid and the least that will do (metres), and how far from the middle of its tile it may lie: by rights, and where the next tile is clear ground. */
const LAY = { step: 0.95, least: 0.85, own: 0.55, over: 0.9 };
/**
 * Where on its tile a new fire is laid (metres from the middle): a step in front of you, not under your boots. The rules say only which
 * tile it's on, and that's the one you stand on. `p`: where you stand from the tile's middle; `yaw`: which way you face; `free(dx, dy)`:
 * whether the next tile that way is clear ground, which the stones may then lap over; `taken(x, z)`: something stands there already.
 * Straight ahead if there's room, or else as nearly ahead as leaves you clear of it.
 */
export function fireLay(p: { x: number; z: number }, yaw: number, free: (dx: number, dy: number) => boolean, taken: (x: number, z: number) => boolean = () => false): [number, number] {
  if (Math.max(Math.abs(p.x), Math.abs(p.z)) > S / 2 + 0.6) return [0, 0]; // you're not at it: the middle will do
  const edge = (dx: number, dy: number) => (free(dx, dy) ? LAY.over : LAY.own);
  let best: [number, number] = [0, 0], least = Infinity;
  for (let i = 0; i <= 12 && least > 0; i++) for (const side of i % 12 ? [1, -1] : [1]) {
    const a = yaw + side * i * Math.PI / 12;
    let x = clamp(p.x - Math.sin(a) * LAY.step, -edge(-1, 0), edge(1, 0)), z = clamp(p.z - Math.cos(a) * LAY.step, -edge(0, -1), edge(0, 1));
    // Over a corner it would lie on the tile across it as well.
    if (Math.abs(x) > LAY.own && Math.abs(z) > LAY.own && !free(Math.sign(x), Math.sign(z))) { if (Math.abs(x) < Math.abs(z)) x = Math.sign(x) * LAY.own; else z = Math.sign(z) * LAY.own; }
    const cost = Math.max(0, LAY.least - Math.hypot(x - p.x, z - p.z)) * 6 + i / 12 + (taken(x, z) ? 4 : 0);
    if (cost < least) { least = cost; best = [Math.round(x * 100) / 100, Math.round(z * 100) / 100]; }
  }
  return best;
}
/** Those whose fire is outside, before them. */
const OUTSIDE: Structure['type'][] = SHELTER_TYPES.filter((t) => !HEARTHS.includes(t));
/** In front of a shelter you lie in the mouth of, a fire burns this far out from its doorstep; and a fire nearer its walls than `beside`, or further in than `mouth`, would be on them (metres). */
const HEARTHSIDE = { out: 0.95, beside: 0.5, mouth: { leanto: 0.3, debris: 0.35 } as Record<string, number> };
/**
 * Where a fire laid at (x, z), metres from a shelter's doorstep, burns clear of it: there, if it's clear already; or else before its open side, and only
 * if there's no room there beside it or behind. The shelter's body runs (dx, dz) back from there. `free`: whether there's room for a fire.
 * (The rules know a fire's tile and not which way a shelter was put up: a lean-to's fire was on its tarp.)
 */
export function clearOf(type: string, dx: number, dz: number, x: number, z: number, free: (x: number, z: number) => boolean = () => true): [number, number] {
  const B = BODY[type], H = HEARTHSIDE, a = -x * dz + z * dx, b = x * dx + z * dz, side = B.half + 0.2 + H.beside + 0.02; if (Math.abs(a) >= side - 0.02 || b <= -(H.mouth[type] ?? 0.5) || b >= B.far + H.beside) return [x, z];
  let best: [number, number] = [x, z], least = Infinity; const near = Math.min(0.9, Math.abs(a)) * Math.sign(a);
  const at = (p: number, q: number, cost: number) => { const X = dx * q - dz * p, Z = dz * q + dx * p; cost += Math.hypot(X - x, Z - z) * 0.3 + (free(X, Z) ? 0 : 20); if (cost < least) { least = cost; best = [Math.round(X * 100) / 100, Math.round(Z * 100) / 100]; } };
  for (const p of [near, 0, -0.9, 0.9]) at(p, -H.out, 0); for (const k of [1, -1]) for (const q of [0.3, B.near + 1]) at(k * (side + 0.03), q, 3); at(0, B.far + H.beside + 0.1, 6);
  return best;
}
const DIRS: [number, number][] = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
/** The lower edge of a finished shelter's roof, as points along it that water drips from, in the shelter's own metres (see `shelter`). */
export function lipOf(type: string): V[] {
  const { half: w, near, far } = BODY[type] ?? BODY.aframe, z = -near, along = (n: number, at: (t: number) => V) => Array.from({ length: n }, (_, i) => at(i / (n - 1)));
  switch (type) {
    case 'leanto': return along(9, (t) => [w * (t * 2 - 1), 1.7, z - 0.07]); // the hem over its open side
    case 'debris': return [-1, 1].flatMap((s) => [[0.04, 1.1], [0.13, 1.01], [0.2, 0.91]].map(([x, y]): V => [s * x, y - 0.02, z - 0.02])); // the edge of its covering, down each side of the way in
    case 'quinzhee': return along(5, (t) => [0.3 * (t * 2 - 1), 0.82, z + 0.55]); // over the crawl-way in
    case 'cabin': return [-1, 1].flatMap((s) => along(12, (t): V => [s * (w + 0.48), 1.98, z + 0.42 - t * (far - near + 0.84)])); // the ends of its roof poles
    default: return [-1, 1].flatMap((s) => along(5, (t): V => { const k = (1 + t * 4) / 8; return [s * w * k, 2.35 * (1 - k) - 0.03, z + 0.17]; })); // the poles down each side of its mouth
  }
}

export class CampMats {
  readonly bark: Grain; readonly wood: Grain; /** Green logs (#291): the same bark, sawn the other day. */ readonly spruce: Grain; readonly birch: Grain; readonly bough; readonly thatch; readonly eaves; /** A cabin's roof of moss and turf. */ readonly sod; readonly plain; readonly cloth; readonly tarp; readonly hide; readonly duff; readonly earth; readonly snow; readonly heap; readonly cut; readonly void; readonly ember; readonly char: Grain; readonly window; readonly rock; readonly scorch; readonly raw = rawMat(); readonly skins = skinMats(); readonly scan; readonly indoors; readonly all: THREE.Material[];
  /** Firelight through a worn cabin's walls (#254). */
  readonly seam = seamMat();
  private made: ReturnType<typeof gearMats> | null = null;
  /** For the things built in Blender (gear.ts); null until they've come. */
  get gear() { if (!this.made && gearReady()) { this.made = gearMats(this.pit); this.all.push(...Object.values(this.made).map(homely)); } return this.made; }
  private edge: THREE.Material | null = null;
  private pit: THREE.Texture; private pics: Textures;
  /** For the pole lashings and the tools about a shelter, the same way (#204). */
  get tool() { if (!this.edge && toolsReady()) { this.edge = homely(toolMat('c-tools', true)); this.all.push(this.edge); } return this.edge; }
  private chopped: ReturnType<typeof iceMats> | null = null;
  /** And for what's set in the ice, which has the cord and the flag cloth of what's put up about camp too. */
  get ice() { if (!this.chopped && iceReady()) { this.chopped = iceMats(); this.all.push(...Object.values(this.chopped).map(homely)); } return this.chopped; }
  /** The same, once what's put up about camp has come as well. */
  get raised() { return raisedReady() ? this.ice : null; }
  private cover: { boughs: THREE.Material; bracken: THREE.Material; leaves: THREE.Material; heap: THREE.Material; grass: THREE.Material } | null = null;
  /** For the loose boughs on the shelters and the bracken over a debris hut, once their shapes and both their pictures have come. */
  /** What a fire's built of (firebed.ts), once its stones and coals have come. */
  get fire() { if (!this.lit && this.laid && scanned()) { this.lit = fireMats(this.pics); this.all.push(...Object.values(this.lit).map(homely)); } return this.lit; }
  private lit: FireMats | null = null;
  private trunks: THREE.Material | null = null; private timbered: (pics: THREE.MeshLambertMaterialParameters) => THREE.Material;
  /** The logs of a cabin's walls, once their picture has come: all other wood's shader with another picture (./hewn.ts). */
  get logs() { if (!this.trunks && frontReady()) { this.trunks = homely(this.timbered({ map: picture('hewn'), ...relief('hewn_n') })); this.all.push(this.trunks); } return this.trunks; }
  get laid() { if (!this.cover && laidReady()) { this.cover = { boughs: needleMat({ key: 'c-needles', cut: true }, true, true), bracken: rakedMat(), leaves: rakedMat('floor'), grass: roofGrass(), heap: duffMat(this.pics, 'c-heaped', { ...heaped(this.pics.strewn), wet: 0.25 }) }; this.all.push(...Object.values(this.cover).map(homely)); } return this.cover; }
  constructor(tex: Textures) {
    this.pics = tex;
    this.pit = tex.stone;
    const lam = (o: THREE.MeshLambertMaterialParameters, key: string, snow = true, color?: string, hold?: string) => patch(new THREE.MeshLambertMaterial({ vertexColors: true, ...o }), { key, snow, cut: true, color, hold });
    // What's painted nearly black is indoors, where neither snow nor frost gets to it: you see in through a cabin's open door.
    const OUT = 'smoothstep(0.06, 0.13, max(vColor.r, vColor.g))';
    // Bark on and bark off are two strips of one picture, so all the wood in camp is one mesh. Snow only settles on what's nearly level.
    const timbered = (pics: THREE.MeshLambertMaterialParameters) => patch(new THREE.MeshLambertMaterial({ vertexColors: true, ...pics }), { key: 'c-timber', snow: true, color: GREYED + SET(OUT), lie: [0.62, 1], hold: `0.5 * ${OUT}`, cut: true, shine: { wet: 0.6, grain: 0.009 }, uniforms: { uGround: GROUND, ...asks }, vpars: `uniform highp sampler2D uGround; varying float vLow; ${HIGH} ${DOWN}`, vmain: '{ vec3 at = (modelMatrix * wpp).xyz; vLow = at.y - lay(at.xz); if (uHere.z > 0.0 && vLow < 0.4 && uSnow > 0.3) vLow -= pressed(at.xz, 0.012); }', pars: 'varying float vLow; float gFoot = 0.0;', bump: LIT }), timber = timbered({ map: tex.timber, normalMap: tex.timberN }); this.timbered = timbered;
    this.bark = { mat: timber, strip: TIMBER.bark, end: 0, ends: '#a89880' }; this.wood = { mat: timber, strip: TIMBER.wood, end: 1, ends: '#ecd6b2' }; this.spruce = { ...this.bark, end: 1, ends: '#fff0c4' }; this.birch = { ...this.bark, end: 1, ends: '#fff2d8' };
    // Burning wood: charred, with the fire showing in its cracks.
    const char = patch(new THREE.MeshLambertMaterial({ vertexColors: true, map: tex.timber }), { key: 'c-char', cut: true, glow: '{ float k = vnoise(vWP.xz * 34.0 + vWP.y * 21.0) * vnoise(vWP.zx * 11.0 + vWP.y * 9.0 + uTime * 0.35); outgoingLight += vec3(2.6, 0.55, 0.06) * smoothstep(0.34, 0.62, k); }' });
    this.char = { mat: char, strip: TIMBER.wood, end: 1, ends: '#3a332e' };
    this.duff = duffMat(tex, 'c-duff'); this.earth = duffMat(tex, 'c-earth', { snow: false, wet: 0, color: FRAYED }); // earth: under a roof, where neither snow nor rain falls
    this.void = new THREE.MeshBasicMaterial({ vertexColors: true });
    this.bough = patch(new THREE.MeshLambertMaterial({ vertexColors: true, map: tex.bough, alphaTest: 0.42, side: THREE.DoubleSide }), { key: 'c-bough', snow: true, cut: true });
    // Boughs laid close on a roof, row over row: one skin with a picture that tiles, and a ragged strip of tips for its edges (../art/blender/thatch.py). Snow sits on what's uppermost first; none on the side seen from within.
    const lodge = `if (gl_FrontFacing && uSnow > 0.2) { float up = normalize(vWN).y, l = dot(diffuseColor.rgb, vec3(3.0)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.91, 0.97) * (0.72 + 0.4 * min(l * 1.6, 1.0)), 0.96 * smoothstep(0.0, 0.42, uSnow * (1.0 - 0.35 * uShed) * (0.42 + up * 0.5) - 0.7 + min(l * 1.3, 1.0) * 0.55 + (vnoise(vWP.xz * 2.6 + vWP.y * 2.0) - 0.5) * 0.45 + (vnoise(vWP.xz * 11.0 + vWP.y * 9.0) - 0.5) * 0.3)); }`;
    this.thatch = patch(new THREE.MeshLambertMaterial({ vertexColors: true, map: tex.thatch, normalMap: tex.thatchN, side: THREE.DoubleSide }), { key: 'c-thatch', cut: true, color: FADED + lodge, shine: { wet: 0.5 } });
    this.eaves = patch(new THREE.MeshLambertMaterial({ vertexColors: true, map: tex.eaves, alphaTest: 0.45, side: THREE.DoubleSide }), { key: 'c-eaves', cut: true, color: FADED + lodge });
    // Moss and turf laid over a cabin's roof poles, as on the old cabins at Lake Clark: the ground's own pictures of both, from three sides; its cut edges are earth (painted dark).
    this.sod = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { key: 'c-sod', cut: true, shine: { wet: 0.5 }, uniforms: { uMoss: { value: tex.moss }, uTurf: { value: tex.turf } }, pars: 'uniform sampler2D uMoss, uTurf;', color: `{
      vec3 an = abs(normalize(vWN)); an *= an; an /= an.x + an.y + an.z;
      vec3 m = texture2D(uMoss, vWP.zy * 0.9).rgb * an.x + texture2D(uMoss, vWP.xz * 0.9).rgb * an.y + texture2D(uMoss, vWP.xy * 0.9).rgb * an.z, g = texture2D(uTurf, vWP.zy * 0.8).rgb * an.x + texture2D(uTurf, vWP.xz * 0.8).rgb * an.y + texture2D(uTurf, vWP.xy * 0.8).rgb * an.z;
      float k = smoothstep(0.3, 0.62, 0.7 * vnoise(vWP.xz * 1.7 + 4.0) + 0.3 * vnoise(vWP.xz * 6.0));
      diffuseColor.rgb *= mix(m * m * vec3(1.5, 1.35, 0.8), g * g * vec3(1.55, 1.35, 1.0), k) * (0.72 + 0.5 * vnoise(vWP.xz * 3.1 + 11.0));
      // Snow holds on to it even where the deep of it has slid off in a thaw, all but where the stalks stand through and where a warm chimney, or one that burned, has bared it (painted darker). Laid on last, or the moss's green came through it.
      if (uSnow > 0.25 || uRime > 0.0) {
        float n1 = vnoise(vWP.xz * 2.3 + vWP.y), n2 = vnoise(vWP.xz * 13.0 + vWP.y * 9.0), stalk = smoothstep(0.1, 0.4, dot(g, vec3(0.33)) * (0.5 + n2)), kept = smoothstep(0.38, 0.68, vColor.g);
        float lies = smoothstep(0.2, 0.7, normalize(vWN).y + (n1 - 0.5) * 0.4) * smoothstep(0.25, 0.75, uSnow) * (1.0 - 0.55 * stalk * n2) * smoothstep(0.22, 0.42, n1 * 0.6 + n2 * 0.4 + 0.18 - 0.2 * uThaw) * kept;
        diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(0.8, 0.87, 0.95), 0.3 * uRime * n2), vec3(0.84, 0.89, 0.95) * (1.0 - 0.12 * uThaw), 0.94 * lies);
      } }` });
    this.plain = lam({}, 'c-plain', true, undefined, OUT);
    // Tarp: a fine woven grid, scuffed.
    const weave = 'diffuseColor.rgb *= (0.84 + 0.26 * vnoise(vWP.xz * 5.0 + vWP.y * 6.0)) * (0.94 + 0.12 * vnoise(vec2(vWP.x + vWP.z, vWP.y) * 90.0));';
    this.cloth = lam({ side: THREE.DoubleSide }, 'c-cloth', true, weave);
    // A pitched tarp: poly cloth (see `sheet` for what its corners carry). How it moves is ./pitched.ts.
    this.tarp = ownShadowOff(patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { key: 'c-tarp', cut: true, through: 0.4, shine: { gloss: '0.2', wet: 0.9 }, color: weave + 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.5, 0.2))) + 0.012, 0.22) * (0.97 + 0.05 * crease(vWP));' + CLOTH.color,
      // Creased from being stuffed away: faint little ridges running every way (any plainer, they looked like light on water).
      pars: CLOTH.pars + 'float crease(vec3 p) { vec2 q = vec2(p.x + p.z * 0.8, p.y * 1.2 + p.z * 0.45 - p.x * 0.3); q += 0.3 * vec2(vnoise(q * 2.0), vnoise(q * 2.0 + 7.0)); return pow(1.0 - abs(vnoise(q * 4.5) * 2.0 - 1.0), 3.0) * 0.7 + pow(1.0 - abs(vnoise(q * 11.0 + 3.0) * 2.0 - 1.0), 3.0) * 0.35; }',
      bump: CLOTH.bump + 'if (uSheen > 0.5 && distance(vWP, uEye) < 16.0) { float h = crease(vWP); vec3 g = vec3(crease(vWP + vec3(0.02, 0.0, 0.0)) - h, crease(vWP + vec3(0.0, 0.02, 0.0)) - h, crease(vWP + vec3(0.0, 0.0, 0.02)) - h); normal = normalize(normal - (viewMatrix * vec4(g, 0.0)).xyz * 0.16); }', vpars: CLOTH.vpars, vmain: CLOTH.vmain }));
    this.hide = hide('c-hide', [60, 60, 60], 0.24, 0.3, 0.3, { side: THREE.DoubleSide });
    this.snow = snowMat('c-snow'); this.heap = heapMat();
    // Handled things: a fine grain, and the wear of use.
    this.cut = lam({}, 'c-cut', false, 'diffuseColor.rgb *= (0.84 + 0.2 * vnoise(vec2(vWP.x + vWP.z * 0.7, vWP.y * 0.12 + vWP.z * 0.1) * 420.0)) * (0.86 + 0.22 * vnoise(vWP.xz * 45.0 + vWP.y * 60.0));');
    this.ember = new THREE.MeshBasicMaterial({ color: 0xff5a1c, toneMapped: false });
    this.window = new THREE.MeshBasicMaterial({ color: 0x0c0e12 });
    this.rock = rockMat(tex, 'c-rock', false, undefined, false, { foot: '0.0' });
    this.scorch = patch(new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), { key: 'c-scorch', shine: { wet: 0.5 }, uniforms: FIRE_COLD.uniforms, pars: FIRE_COLD.pars, color: SCORCHED });
    /** Scanned things, outside and in a shelter; null when they didn't come. */
    this.scan = scanMat(tex, 'camp'); this.indoors = scanMat(tex, 'in');
    this.all = [timber, char, this.bough, this.thatch, this.eaves, this.sod, this.plain, this.cloth, this.tarp, this.hide, this.duff, this.earth, this.void, this.snow, this.heap, this.cut, this.ember, this.window, this.rock, this.scorch, this.raw, this.skins.bare, this.skins.fur, this.seam, ...(this.scan && this.indoors ? [this.scan, this.indoors] : [])];
    for (const m of this.all) homely(m); // any of them may go into a shelter
  }
}
/**
 * Where a fire has been put out: the ground burnt black, ash kicked out over that and thinning away, crumbs of charcoal, and clods of whatever you kicked over it. Its corners carry how far out they
 * are (red, 0 to 1) and which way (green and blue). New snow comes over it as it falls, as over the stones of a cold one (firemarks.ts).
 */
const SCORCHED = `{
    float r = vColor.r, w = 0.0, best = 1.5; vec2 p = vWP.xz, d = normalize(vColor.gb * 2.0 - 1.0 + 0.001);
    for (int i = 0; i < 3; i++) { float a = distance(p, uMelt[i].xy); if (uAsh[i].w > 0.5 && a < best) { best = a; w = uMelt[i].w; } }
    vec2 q = mat2(0.79, 0.61, -0.61, 0.79) * p + 0.05 * vec2(vnoise(p * 8.0), vnoise(p.yx * 8.0 + 5.0)); // (bent and turned, or what's strewn stands in rows)
    float n = 0.5 * vnoise(p * 5.0) + 0.32 * vnoise(p.yx * 12.0 + 3.0) + 0.18 * vnoise(q * 41.0), flung = vnoise(d * 4.0 + 9.0) * 0.65 + vnoise(d * 11.0 + r * 1.7) * 0.35;
    float black = smoothstep(0.09, -0.09, r - 0.44 - (n - 0.5) * 0.55), ash = smoothstep(0.46, 0.66, n + 0.42 * flung - 0.55 * r) * smoothstep(1.0, 0.55, r), crumb = smoothstep(0.0, 0.05, 0.62 * vnoise(q * 47.0) + 0.38 * vnoise(q.yx * 19.0 + 7.0) - 0.7 - 0.12 * r) * smoothstep(0.85, 0.6, r);
    float clod = smoothstep(0.6, 0.86, 0.75 * vnoise(q * 8.0 + 21.0) + 0.25 * vnoise(q * 23.0) + 0.2 * (n - 0.5)) * smoothstep(0.55, 0.25, r);
    vec3 c = mix(vec3(0.022, 0.018, 0.016) * (0.7 + 0.9 * n), vec3(0.235, 0.225, 0.215) * (0.6 + 0.7 * n), ash * (0.35 + 0.65 * smoothstep(0.1, 0.5, r)));
    c = mix(c, mix(vec3(0.075, 0.055, 0.038), vec3(0.62, 0.64, 0.68), smoothstep(0.25, 0.7, uSnow)) * (0.75 + 0.4 * n), clod * 0.85); c = mix(c, vec3(0.012), crumb);
    diffuseColor = vec4(c, max(max(black * 0.95, clod * 0.85), max(ash * 0.72, crumb * 0.9)) * (1.0 - smoothstep(0.15, 0.95, w * 1.3 + (n - 0.5) * 0.6)));
  }`;
/** A floor's edge, frayed out to the snow or the leaves it lies on: its corners carry how near the edge they are, 0 to 1, as eight tenths of that in more blue than it has (a colour is kept as 0 to 1); which is taken out again. */
const FRAYED = `{ diffuseColor.b *= min(1.0, vColor.r * 0.53 / max(vColor.b, 0.001)); float k = (vColor.b - vColor.r * 0.53) / 0.8; if (k > 0.05) { vec2 p = vWP.xz; if (k + 0.55 * (vnoise(p * 6.0) - 0.5) + 0.35 * (vnoise(p.yx * 19.0 + 3.0) - 0.5) + 0.2 * (vnoise(p * 61.0) - 0.5) > 0.5) discard; } }`;
/** Packed leaves, needles and earth, from the forest floor's own picture, laid on from three sides. */
export function duffMat(tex: Textures, key: string, more: { color?: string; pars?: string; bump?: string; flat?: string; uniforms?: Record<string, THREE.IUniform>; snow?: boolean; wet?: number } = {}) {
  return patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { key, snow: more.snow ?? true, lie: [0.35, 0.9], cut: true, shine: { wet: more.wet ?? 0.6 }, uniforms: { uLitter: { value: tex.litter }, ...more.uniforms }, pars: `uniform sampler2D uLitter;${more.pars ?? ''}`, color: `{
      vec3 an = abs(normalize(vWN)); an *= an; an /= an.x + an.y + an.z;
      vec3 t = texture2D(uLitter, vWP.zy * 0.7).rgb * an.x + texture2D(uLitter, vWP.xz * 0.7).rgb * an.y + texture2D(uLitter, vWP.xy * 0.7).rgb * an.z;
      diffuseColor.rgb *= t * t * 5.2;
    }${more.color ?? ''}`,
    // Its leaves and crumbs stand up a little. Three looks at the picture, a pixel apart: the differences a graphics card gives for nothing are one for every four pixels, and peppered a floor with hard dark dots.
    bump: `if (uSheen > 0.5) { float deep = 0.012 * (1.0 - smoothstep(3.0, 9.0, length(vViewPosition))) * faceDirection${more.flat ? ` * (1.0 - ${more.flat})` : ''}; if (deep != 0.0) {
      vec3 an = abs(normalize(vWN)); vec2 p = (an.y > max(an.x, an.z) ? vWP.xz : an.x > an.z ? vWP.zy : vWP.xy) * 0.7; vec3 wx = dFdx(vWP) * 0.7, wy = dFdy(vWP) * 0.7; vec2 gx = an.y > max(an.x, an.z) ? wx.xz : an.x > an.z ? wx.zy : wx.xy, gy = an.y > max(an.x, an.z) ? wy.xz : an.x > an.z ? wy.zy : wy.xy;
      vec3 h = vec3(dot(textureGrad(uLitter, p, gx, gy).rgb, vec3(0.33)), dot(textureGrad(uLitter, p + gx, gx, gy).rgb, vec3(0.33)), dot(textureGrad(uLitter, p + gy, gx, gy).rgb, vec3(0.33))); h *= h * 5.2 * dot(vColor.rgb, vec3(0.33)); h /= h + 0.12;
      vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1); normal = normalize(abs(det) * normal - sign(det) * deep * ((h.y - h.x) * r1 + (h.z - h.x) * r2));
    } }${more.bump ?? ''}` });
}
/** Snow that's been heaped or has lain: lumps and wind crust, close to. */
const snowMat = (key: string, pars = '', color = '', bump = '') => patch(new THREE.MeshLambertMaterial({ vertexColors: true }), { key, cut: true, pars, color: color + 'diffuseColor.rgb *= 0.95 + 0.07 * vnoise(vWP.xz * 3.0);', bump: `if (distance(vWP, uEye) < 22.0) {
      // Slopes of soft noise, from above and from the side, so it doesn't streak down a steep face.
      vec2 warp = 1.5 * vec2(vnoise(vWP.xz * 2.1 + vWP.y * 1.3), vnoise(vWP.zx * 2.1 - vWP.y * 1.7 + 5.0)), a = mat2(0.8, 0.6, -0.6, 0.8) * vWP.xz * 4.0 + warp, c = vec2(vWP.x * 0.8 + vWP.z * 0.6 + vWP.y * 0.5, vWP.y * 0.87 - vWP.x * 0.4 - vWP.z * 0.3) * 4.5 + warp.yx; // (bent and turned, or its squares would show, one over another)
      float h = vnoise(a), k = vnoise(c), up = abs(normalize(vWN).y);
      vec3 d = vec3(vnoise(a + vec2(0.2, 0.0)) - h, 0.0, vnoise(a + vec2(0.0, 0.2)) - h) * up; vec2 f = vec2(vnoise(c + vec2(0.2, 0.0)) - k, vnoise(c + vec2(0.0, 0.2)) - k) * (1.0 - up);
      float near = smoothstep(9.0, 3.0, distance(vWP, uEye)); if (near > 0.0) { vec3 q = vWP * 17.0; vec2 s = vec2(q.x + q.y * 0.7, q.z - q.y * 0.6); float e = vnoise(s), g = vnoise(s * 3.1); d += near * (vec3(vnoise(s + vec2(0.3, 0.0)) - e, 0.0, vnoise(s + vec2(0.0, 0.3)) - e) * 0.55 + vec3(vnoise(s * 3.1 + vec2(0.3, 0.0)) - g, 0.0, vnoise(s * 3.1 + vec2(0.0, 0.3)) - g) * 0.3); } // and its crumbs
      ${bump}
      normal = normalize(normal - (viewMatrix * vec4(d + vec3(f.x * 0.8, f.y, f.x * 0.6), 0.0)).xyz * 1.1); }` });
/** Snow as it came off the shovel: lumps that held together, big and small, lying in one another's gaps, but for where the wind and their own weight have smoothed them. */
const heapMat = () => snowMat('c-heap', `vec3 gTilt; float gDown; const mat3 AWRY = mat3(0.744, 0.540, -0.393, -0.212, 0.744, 0.634, 0.634, -0.393, 0.666); // (a turn: set level, the lumps lay in rows like bricks)
      vec3 h3(vec3 p) { return fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)))) * 43758.5453); }
      // Each rounded over on its own, no two as high, run together where they meet: the way its side slopes, and how far down between them a place is. (In the round, so there's no edge where one face of the heap turns into the next.)
      void clods(vec3 p, float k) { p = p * AWRY; p += 0.5 * vec3(vnoise(p.xy * 1.9), vnoise(p.yz * 1.9 + 31.0), vnoise(p.zx * 1.9 + 9.0)) - 0.65; vec3 i = floor(p), f = p - i, at = vec3(0.0); float top = 0.0, all = 0.0; for (int c = 0; c < 8; c++) { vec3 o = vec3(float(c & 1), float((c >> 1) & 1), float(c >> 2)), r = h3(i + o), h = o + 0.64 * (r - 0.5) - f; float up = 0.5 * r.x * r.y - dot(h, h), w = exp(up * 13.0); at += h * w; top += up * w; all += w; } at /= all; top /= all;
        gTilt += AWRY * at * k; gDown += k * smoothstep(0.05, -0.4, top); }`, `gTilt = vec3(0.0); gDown = 0.0; { float far = distance(vWP, uEye); if (far < 18.0) { float k = (smoothstep(0.36, 0.66, vnoise(vWP.xz * 1.1 + vWP.y * 0.8 + 3.0)) * 0.8 + 0.2) * smoothstep(18.0, 10.0, far);
        clods(vWP * 4.4, k); clods(vWP * 11.0 + 5.0, k * 0.6); diffuseColor.rgb *= 1.0 - vec3(0.13, 0.105, 0.08) * gDown; } }`, '{ vec3 n = normalize(vWN); d += (gTilt - n * dot(n, gTilt)) * 0.9; }');
/** A scanned thing, `size` times its own size. */
export const placeScan = (b: Build, m: THREE.Material, name: Scan, at: V, turn: number, size = 1, color = '#ffffff') => b.add(m, scan(name), color, trs(at, [0, turn, 0], [size, size, size]));
/** A scanned stone, by its width, height and depth (metres), on its middle. */
export const stone = (b: Build, m: THREE.Material, i: number, at: V, size: V, color: THREE.ColorRepresentation, turn: V) => { const n = LAID.length; return b.add(m, rock(((i % n) + n) % n), color, trs(at, turn, size)); };
/** Wood that's stood in the weather loses some of its red (the logs' picture has its grey already: ../art/logs.py). */
const GREYED = 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))) * vec3(1.05, 1.0, 0.93), 0.16);';
/** Where it stands or lies on the ground in winter: snow up against it, as at the trunks' feet (plants.ts), and shade down there. None on what's indoors (`out`: 0). */
const SET = (out: string) => `if (vLow < 0.3 && uSnow > 0.3) { float out_ = ${out}, pale = dot(diffuseColor.rgb, vec3(0.33)) / max(0.05, dot(vColor.rgb, vec3(0.33))); diffuseColor.rgb *= 1.0 - 0.3 * smoothstep(0.3, -0.02, vLow) * smoothstep(0.3, 0.75, uSnow); vec3 bare = diffuseColor.rgb;
    ${LAPS('(pale / (pale + 0.12))', 0.1)} gFoot *= out_; diffuseColor.rgb = mix(bare, diffuseColor.rgb, out_); }`;
export const SNOW = '#ebedf2';
const WOOD = '#a89f93', DARK = '#0b0a09';
/** How much of the daylight is left `deep` metres in from an open end, on whatever's in there: it comes in over the sill and dies away. */
const DAYIN = (deep: number) => 0.5 + 0.7 * Math.exp(-0.5 * Math.max(0, deep));

interface Fire { st: Structure; at: THREE.Vector3; flames: Flame[]; /** where its smoke starts */ smokes: THREE.Vector3; spark: number }
/** Stands `name` in the camp. `look` says all that its shapes come from: `make` is called again only once that's different. */
type Put = (name: string, look: string | number, make: (b: Build) => void, x: number, y: number, z: number, rot?: number) => THREE.Object3D;

export class Camp {
  readonly group = new THREE.Group();
  targets: Target[] = [];
  /** Where a hare's runway goes over a tile (metres), and the way it runs there (far3d.ts). */
  runway: ((x: number, y: number) => { x: number; z: number; turn: number } | null) | null = null;
  solids: Solid[] = [];
  /** The dark on the ground down a snow shelter's crawl-way in. */
  private crawls: Patch[] = [];
  /** Your shelters as the eye meets them (./eye.ts). */
  hulls: Hull[] = [];
  /** Goes up each time the camp is built again. */
  built = 0;
  fires: Fire[] = [];
  readonly mats: CampMats;
  private film: THREE.Texture | null;
  /** Which way each shelter's body lies, kept on this device like your trail: worked out afresh it would turn once you'd felled a tree or built something by it. */
  private dirs = new Map<number, number>();
  /** Each fire's fuel when last seen: one that has none here, or had none, has only just been lit. */
  private lastFuel = new Map<number, number>();
  /** Where each fire out of doors lies on its tile (metres from the middle), kept on this device as the shelters' ways are: a new one is laid a step in front of you (`fireLay`). */
  private lays = new Map<number, [number, number]>(); /** The shelters each has been kept clear of (`offWalls`). */ private keptOff = new Map<number, string>();
  /** The fire you're about to lay: its tile, and where on it. */
  private laying: { x: number; y: number; at: [number, number] } | null = null;
  /** Which way you face (the world tells it): for a fire that's there without your having been seen to lay it, and for whatever else you've laid or stood up by hand. */
  yaw: () => number = () => 0;
  /** And where you're drawn just now (metres), which a job may have brought you a step or two away from where the rules have you: what you put down lies by you there. */
  own: () => { x: number; z: number } = () => ({ x: this.g.s.x * S, z: this.g.s.y * S });
  /** Which way each thing you made by hand in front of you stands: a tip-up, a net, a rack, a cache, a cairn, a snare off its runway. Kept on this device; what was there before it knew (`old`) stands as it always has. */
  private turns = new Map<number, number>(); private old = new Set<number>();
  /** What's in your hands just now, so that it isn't seen where it stood. */
  private held: string | null = null;
  private key = '';
  /** What's being hung on the rack to smoke, and how much of that is up yet (0 to 1), once `strung` has said so. */
  smoking: { fish: number; meat: number } | null = null; private hanging: { of: Camp['smoking']; k: number } | null = null;
  /** Something's boiling or cooking on the fire you're at ('pan': held over it, so that the steam's off that and not the pot standing by); where the pot stands, and by which fire; and how thick the steam may be on this device. */
  steaming: boolean | 'pot' | 'pan' = false; steam = 1;
  private pot: THREE.Vector3 | null = null; private potBy = -1; private use = new PotUse(); private boil = 0; private fed = new Map<number, number>();
  private soot() { return this.g.s.kit.includes('pot') ? sootOf(this.use.count(this.g.s)) : 0; }
  /** What stands in the camp, and how each thing looked when its shapes were made. */
  private parts = new Map<string, { look: string; o: THREE.Object3D }>();
  private flames = new Map<number, Flame[]>();
  /** Fires you've put out since the morning: the black patch each has left, with the ends of its wood and its stones kicked about on it (`till`: when that's gone too); and those going out just now, their flames sinking and the wet steaming off them (`t`: for how long). */
  burnt: { st: Structure; at: THREE.Vector3; till: number }[] = [];
  private dying: { f: Fire; flames: Flame[]; t: number; steam: number }[] = [];
  /** Fires and burnt patches together: all that melts a ring and lets ash go. */
  private places: { st: Structure; at: THREE.Vector3 }[] = [];
  private kills: { look: string; it: Kill }[] = [];
  readonly beasts = new THREE.Group();
  /** Chimneys and smoke holes with a fire under them. */
  private vents: { at: THREE.Vector3; st: Structure }[] = []; private chimneys: { id: number; at: THREE.Vector3 }[] = [];
  /** Everything that smokes, nearest first (Smoke in fx.ts draws it). */
  readonly plumes: Vent[] = [];
  /** Green wood spitting and steaming on the fires out here (#291), and the chimneys that have caught (#298). */
  /** Told when a fire spits: how big a one, and how many tiles off. */
  spat: (k: number, dist: number) => void = () => {};
  private sap = new Sap(); private flues = new Map<number, ChimneyFire>();
  /** Where meltwater drips off each finished shelter's roof (#207). */
  lips: { x: number; z: number; at: THREE.Vector3[] }[] = [];

  /** How long fires have burned in each cabin, for the soot on its stones (#256). */
  readonly hearths: HearthUse; readonly marks: FireMarks;
  /** How much firelight gets out through a cabin's walls, in quarters. */
  private leak(st: Structure, lit = !!this.g.fireInside(st)) { return st.type === 'cabin' && st.built && lit ? Math.round(leaks(st.wear) * 4) / 4 : 0; }
  /** The shelter your fat lamp burns in (#273), when its light is all there is to see of it from outside: the one you're at, or were last. (It's on you by the rules, but nobody walks off with a dish of hot fat.) */
  private lampIn(): Structure | null {
    const g = this.g; if (!lampBurns(g)) { this.lampHome = null; return null; }
    const all = g.s.structures.filter((st) => st.built && SHELTER_TYPES.includes(st.type)), far = (st: Structure) => Math.hypot(st.x + 0.5 - g.s.x, st.y + 0.5 - g.s.y);
    this.lampHome = g.shelterHere()?.id ?? this.lampHome ?? all.sort((a, b) => far(a) - far(b))[0]?.id ?? null; // (the nearest, if this device never saw where)
    const st = all.find((q) => q.id === this.lampHome); return st && HEARTHS.includes(st.type) && !g.fireInside(st) ? st : null;
  }
  private lampHome: number | null = null;

  /** The snow on a cabin's roof (#278): how much has fallen this year, by thirds, and how much the thaw has taken, by quarters; null with none to speak of. */
  private snowed(cover: number): Load | null { const g = this.g; return cover > 0.4 ? { full: Math.round(clamp((cover - 0.4) / 0.55) * 3) / 3, shed: Math.round(shedNow(g.s.seed, g.day, g.hour, g.sky) * 4) / 4 } : null; }

  /** `run`: whose shelters these are on this device ('' keeps nothing). */
  constructor(private g: Game, private land: Land, private plants: Plants, tex: Textures, private run = '') {
    this.film = tex.flame; this.mats = new CampMats(tex); this.hearths = new HearthUse(g, run); this.marks = new FireMarks(g, run); void loadGear().then(loadRaised); for (const st of g.s.structures) { this.old.add(st.id); if (st.type === 'campfire') { this.lastFuel.set(st.id, st.fuel); this.lays.set(st.id, [0, 0]); } } // (one from before this device knew it: in the middle of its tile)
    if (run) try { for (const [id, x, y, k] of JSON.parse(shelf.getItem(`dirs.${run}`) ?? '[]') as number[][]) if (DIRS[k] && g.s.structures.some((st) => st.id === id && st.x === x && st.y === y)) this.dirs.set(id, k); } catch { /* storage blocked or spoilt */ }
    if (run) try { for (const [id, x, y, ox, oz] of JSON.parse(shelf.getItem(`fires.${run}`) ?? '[]') as number[][]) if (Math.abs(ox) <= 9 && Math.abs(oz) <= 9 && this.lays.has(id) && g.s.structures.some((st) => st.id === id && st.x === x && st.y === y)) this.lays.set(id, [ox, oz]); } catch { /* storage blocked or spoilt */ }
    if (run) try { for (const [id, x, y, turn] of JSON.parse(shelf.getItem(`turns.${run}`) ?? '[]') as number[][]) if (Number.isFinite(turn) && g.s.structures.some((st) => st.id === id && st.x === x && st.y === y)) this.turns.set(id, turn); } catch { /* storage blocked or spoilt */ }
    if (run) try { for (const [x, y, ox, oz] of JSON.parse(shelf.getItem(`piles.${run}`) ?? '[]') as number[][]) if ([x, y, ox, oz].every(Number.isFinite)) this.piles.set(`${x},${y}`, [ox, oz]); } catch { /* storage blocked or spoilt */ }
  }

  /** You're about to lay a fire: where it will lie (in tiles), to turn to; null if it goes on a floor indoors. */
  layFire(yaw: number): { x: number; y: number } | null {
    const g = this.g, t = fireSpot(g), c = g.hearthHere() ?? g.coverAt(t.x, t.y);
    this.laying = null;
    if (c && HEARTHS.includes(c.type)) return null;
    const at = this.lay(t.x, t.y, yaw); this.laying = { x: t.x, y: t.y, at };
    return { x: t.x + 0.5 + at[0] / S, y: t.y + 0.5 + at[1] / S };
  }
  /** Where a fire of yours lies out of doors (in tiles), lit or not yet, to turn to as you tend it; null for one in a hearth, or none. */
  fireAt(id: number | undefined): { x: number; y: number } | null {
    const st = id === undefined ? undefined : this.g.s.structures.find((o) => o.id === id && o.type === 'campfire'), at = st && !inHearth(this.g, st) ? this.lays.get(st.id) : undefined;
    return st && at ? { x: ((st.x + 0.5) * S + at[0]) / S, y: ((st.y + 0.5) * S + at[1]) / S } : null;
  }
  private lay(x: number, y: number, yaw: number): [number, number] {
    const g = this.g, cx = (x + 0.5) * S, cz = (y + 0.5) * S, OK = [Tile.Meadow, Tile.Forest, Tile.Sand, Tile.Bog, Tile.Rock];
    const free = (dx: number, dy: number) => g.inBounds(x + dx, y + dy) && OK.includes(g.tileAt(x + dx, y + dy)) && !g.objIndex.get(g.idx(x + dx, y + dy))?.some((o) => g.amountOf(o) > 0) && !g.s.structures.some((st) => st.x === x + dx && st.y === y + dy);
    return this.offWalls(x, y, fireLay({ x: g.s.x * S - cx, z: g.s.y * S - cz }, yaw, free, (ox, oz) => this.solids.some((c) => Math.hypot(c.x - cx - ox, c.z - cz - oz) < c.r + 0.75)));
  }
  /** A fire laid `at` so far from the middle of its tile, moved clear of any shelter it would be in the walls of. */
  private offWalls(x: number, y: number, at: [number, number]): [number, number] {
    const g = this.g, OK = [Tile.Meadow, Tile.Forest, Tile.Sand, Tile.Bog, Tile.Rock];
    for (const st of g.s.structures) {
      if (!SHELTER_TYPES.includes(st.type) || Math.hypot(st.x - x, st.y - y) > 4) continue;
      const [dx, dz] = this.dirOf(st), ox = (st.x - x) * S, oz = (st.y - y) * S, px = (st.x + 0.5) * S, pz = (st.y + 0.5) * S;
      const free = (a: number, b: number) => {
        const tx = Math.floor((px + a) / S), ty = Math.floor((pz + b) / S); if (!g.inBounds(tx, ty) || !OK.includes(g.tileAt(tx, ty))) return false;
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (g.inBounds(tx + i, ty + j) && g.objIndex.get(g.idx(tx + i, ty + j))?.some((o) => g.amountOf(o) > 0 && Math.hypot((tx + i + 0.5) * S - px - a, (ty + j + 0.5) * S - pz - b) < 1)) return false;
        return !g.s.structures.some((o) => {
          if (o === st || (o.x === x && o.y === y)) return false; const u = px + a - (o.x + 0.5) * S, v = pz + b - (o.y + 0.5) * S;
          if (!SHELTER_TYPES.includes(o.type)) return Math.hypot(u, v) < 1.1; const [p, q] = clearOf(o.type, ...this.dirOf(o), u, v); return p !== u || q !== v;
        });
      };
      const [a, b] = clearOf(st.type, dx, dz, at[0] - ox, at[1] - oz, free); at = [Math.round((a + ox) * 100) / 100, Math.round((b + oz) * 100) / 100];
    }
    return at;
  }
  /** Where a fire lies on its tile: as it was laid; and one that's new, where you meant to lay it, or would now. */
  private laid(st: Structure): [number, number] {
    let at = this.lays.get(st.id); const had = at, by = this.g.s.structures.filter((o) => SHELTER_TYPES.includes(o.type)).map((o) => o.id).join(); if (at && this.keptOff.get(st.id) !== by) at = this.offWalls(st.x, st.y, at); this.keptOff.set(st.id, by); // (from before they were kept off a shelter's walls, or one has been put up over it since)
    if (!at || !had || at[0] !== had[0] || at[1] !== had[1]) {
      if (!at) { const L = this.laying; this.laying = null; at = L && L.x === st.x && L.y === st.y ? L.at : this.lay(st.x, st.y, this.yaw()); }
      this.lays.set(st.id, at);
      if (this.run) try { shelf.setItem(`fires.${this.run}`, JSON.stringify(this.g.s.structures.filter((o) => this.lays.has(o.id)).map((o) => [o.id, o.x, o.y, ...this.lays.get(o.id)!]))); } catch { /* storage full or blocked */ }
    }
    return at;
  }

  /** You've just laid or stood this up, facing `yaw`: that's how it stands from now on. (One that's new to the camp takes the way you face as it's first seen, so this is only for when that isn't it.) */
  facing(id: number, yaw: number) { this.turns.set(id, yaw); this.keepTurns(); this.refresh(); }
  private keepTurns() { if (this.run) try { shelf.setItem(`turns.${this.run}`, JSON.stringify(this.g.s.structures.filter((o) => this.turns.has(o.id)).map((o) => [o.id, o.x, o.y, +this.turns.get(o.id)!.toFixed(3)]))); } catch { /* storage full or blocked */ } }
  /** Which way it stands; one from before this device knew it, any way at all, but for a net, and for a rack, which goes across from the fire. */
  turnOf(st: Structure): number {
    if (!this.turns.has(st.id) && !this.old.has(st.id)) { this.turns.set(st.id, this.yaw()); this.keepTurns(); }
    return this.turns.get(st.id) ?? (st.type === 'gillnet' ? 0.5 : st.type === 'rack' ? this.rackTurn(st) : ((st.id * 37) % 62) / 10);
  }
  /** That one's in your hands (a tip-up you're taking up, a net you're hauling in), so it isn't drawn where it stood; `'load'`: what you'd let down off your back is; `null`: there it is again. A hole in the ice stays a hole. */
  away(id: number | 'load' | null) {
    const was = this.held; this.held = typeof id === 'number' ? `st${id}` : id;
    for (const name of [was, this.held]) { const p = name && this.parts.get(name); if (p) p.o.visible = name !== this.held; }
  }
  /** Where a job is done, in metres, for the one who does it to go to (all of them null where there's nothing of the kind). The pot by that fire: */
  potAt(st: { id: number }): { x: number; z: number } | null { return this.pot && this.potBy === st.id ? { x: this.pot.x, z: this.pot.z } : null; }
  /** The nearest rack within three tiles of there (in tiles), and which way you face, square to the front of it, with the pole across before you. */
  rackAt(x: number, y: number): { x: number; z: number; turn: number } | null {
    let best: Structure | null = null, d = 3; for (const st of this.g.s.structures) { const q = Math.hypot(st.x + 0.5 - x, st.y + 0.5 - y); if (st.type === 'rack' && st.built && q <= d) { best = st; d = q; } }
    if (!best) return null;
    // Either side will do: the one you're on.
    const X = (best.x + 0.5) * S, Z = (best.y + 0.5) * S, t = this.turnOf(best), over = Math.sin(t) * (x * S - X) + Math.cos(t) * (y * S - Z) < 0; return { x: X, z: Z, turn: over ? t + Math.PI : t };
  }
  /** Your wet things, hung out of doors, and the way you face them, from the side away from the fire. */
  hungAt(): { x: number; z: number; turn: number } | null { const h = this.hung; return h && { x: h.x, z: h.z, turn: h.turn }; }
  /** What you've set down or left lying, the nearest of it within three tiles of there (in tiles). */
  heapAt(x: number, y: number): { x: number; z: number } | null {
    let best: { x: number; z: number } | null = null, d = 3 * S; for (const h of this.down ? [this.down, ...this.heaps] : this.heaps) { const q = Math.hypot(h.x - x * S, h.z - y * S); if (q <= d) { best = h; d = q; } }
    return best && { x: best.x, z: best.z };
  }
  /** Where a cord over that shelter comes down to its peg, on the side you're nearer, and the way you face to throw it over from there. */
  lashAt(id: number): { x: number; z: number; turn: number } | null {
    const st = this.g.s.structures.find((o) => o.id === id && o.built), L = st && LASHED[st.type]; if (!st || !L) return null;
    const [dx, dz] = this.dirOf(st), cx = (st.x + 0.5) * S, cz = (st.y + 0.5) * S, B = BODY[st.type], at = (across: number, on: number) => ({ x: cx + dx * on - dz * across, z: cz + dz * on + dx * across });
    if (st.type === 'leanto') return { ...at(B.half * L.at[1], B.near + L.out), turn: facing(dx, dz) }; // over the ridge from in front of it
    const side = Math.sign((this.g.s.y * S - cz) * dx - (this.g.s.x * S - cx) * dz) || 1; return { ...at(side * L.out, B.near + (B.far - B.near) * L.at[0]), turn: facing(dz * side, -dx * side) };
  }

  /** Where the woodpile or the hide stands, if there is one. */
  pile(name: 'wood' | 'hide') { return this.parts.get(name)?.o.position ?? null; }
  /** The shade where what you've built meets the ground (#168); a fire lights its own. */
  *footing(): Iterable<Patch> { yield* this.crawls; for (const c of this.solids) if (!this.fires.some((f) => Math.hypot(f.at.x - c.x, f.at.z - c.z) < 0.5)) yield { x: c.x, z: c.z, long: c.r * 1.5 + 0.2, wide: c.r * 1.5 + 0.2, turn: 0, dark: c.open ? 0.22 : 0.55 }; }

  /** The beavers' lodge as it's drawn just now: '' till its models are in, and then how deep the snow lies on it, 0 to 1 in quarters. */
  private lodge(cover: number) { return lodgeReady() ? `d${Math.round(clamp((cover - 0.3) / 0.6) * 4) / 4}` : ''; }
  /** What the camp looks like, so it's only built again when something shows differently. */
  look(): string {
    this.hearths.watch(); this.marks.watch(); this.letDown(); const g = this.g, s = g.s, cover = snowCover(g.season), load = this.rackNow(), kept = campStock(g), home = this.yard(() => false).home, snow = s.structures.some((st) => st.type === 'cabin' && st.built) ? this.snowed(cover) : null, lamp = this.lampIn();
    return s.structures.map((st) => `${st.id}${st.type === 'campfire' ? (st.built ? fireKey(st.fuel, st.coals) + woodKey(st) : 'n') : st.type === 'tipup' && g.tipupFlag(st) ? 't' : structKey(st, cover, st.type === 'gillnet' && g.netFrozen(st)) ?? '-'}${st.built ? '' : `/${stepOf(st)}`}${this.turns.has(st.id) ? `~${this.turns.get(st.id)!.toFixed(2)}` : ''}${st.built && SHELTER_TYPES.includes(st.type) && g.fireInside(st) ? `L${this.leak(st)}` : ''}${st.type === 'cabin' ? this.hearths.of(st.id) + flueKey(st) : ''}${st.doorShut ? 'D' : ''}${st.type === 'quinzhee' ? sagOf(st.wear ?? 0) : ''}`).join()
      + (s.carcass ? `k${s.carcass.x},${s.carcass.y},${killStage(s.carcass, g.season >= LATE_GAME_DAY)}` : '') + `${s.carcass && flayed(s.carcass) ? 'f' : ''}${s.guts ? `u${s.guts.x},${s.guts.y}` : ''}${(s.strays ?? []).map((a) => `a${a.x},${a.y}`).join('')}${s.frame ? `h${frameKey(s.frame, g.day)}` : ''}${s.structures.map((st) => (st.curtain && st.built ? `v${st.id}` : '')).join('')}` // #295, #296
      + (s.carcass ? `b${killReady(s.carcass.kind, killStage(s.carcass, g.season >= LATE_GAME_DAY))}` : '') + (s.wolfKill ? `w${carcassStage(s.wolfKill.kcal, 'moose', true)}${killReady('moose', carcassStage(s.wolfKill.kcal, 'moose', true))}` : '')
      + `|${s.iceHoles.map((h) => h + (g.holeOpen(h) ? 'o' : 'x')).join()},${brokenCreek(g).join()}|${woodStep(logsIn(kept))}${greenPile(kept).join('')}${stickStep(kept.stick ?? 0)}${load.fish}${load.meat}${load.up}${snow ? `s${snow.full},${snow.shed}` : ''}${boneStep(kept.bone ?? 0)}${hangKey(hangs(kept))}${home ? `${home.x},${home.y}` : ''}${companion(g) ? 'c' : ''}|${this.soot()}${gearReady() ? 'm' : ''}${toolsReady() ? 't' : ''}${cutReady() ? `w${g.has('axe') || g.has('hatchet')}` : ''}${iceReady() ? 'i' : ''}${raisedReady() ? 'r' : ''}${laidReady() ? 'l' : ''}${frontReady() ? 'f' : ''}${this.lodge(cover)}|${this.burnt.filter((q) => s.minute < q.till).map((q) => q.st.id).join()}|${this.kept()}${lamp ? `|l${lamp.id},${this.leak(lamp, true)}` : ''}|${heapsSeen(g, this.burnt).map((h) => `${h.x},${h.y},${pileKey(h.pile)}`).join()}|${hungKey(hungNow(g))}|${this.down ? `${this.down.x.toFixed(1)},${this.down.z.toFixed(1)}` : ''}`;
  }
  /** Builds the camp again if it looks different (or always, with `force`). */
  refresh(force = false): boolean {
    const k = this.look();
    if (k === this.key && !force) return false;
    const n = this.turns.size; this.build(); this.built++; this.key = this.turns.size === n ? k : this.look(); // (what's new has taken its way to stand)
    return true;
  }
  /** What hangs on the rack, fish and then meat, by their places along it (`PEGS`); and `up`: a bit for each of those that has its strip on it just now. A fresh batch goes up after what was there. */
  rackNow(): { fish: number; meat: number; up: number } {
    const inv = campStock(this.g), had = rackLoad(inv.fish_dried ?? 0, inv.meat_dried ?? 0, null), all = rackLoad(inv.fish_dried ?? 0, inv.meat_dried ?? 0, this.smoking), n = all.fish + all.meat, k = this.smoking && this.hanging?.of === this.smoking ? this.hanging.k : 1;
    let up = 0, left = Math.round(k * (n - had.fish - had.meat)); for (let i = 0; i < n; i++) if (i < all.fish ? i < had.fish : i - all.fish < had.meat) up |= 1 << i; else if (left > 0) { up |= 1 << i; left--; }
    return { ...all, up };
  }
  /** So much of what's to be smoked is on the rack now (0 to 1): a strip more with each stroke. Till this is called, it's all there from the first. */
  strung(k: number) { if (!this.smoking) return; this.hanging = { of: this.smoking, k: clamp(k) }; this.refresh(); }
  /** How full a finished food cache is (#206), 0 with no cache to put it in. */
  private kept() { return this.g.s.structures.some((st) => st.type === 'cache' && st.built) ? cacheStep(keptFood(campStock(this.g))) : 0; }

  /** Which way a shelter's body lies from its doorstep: the way with the least in its way, the same every time. */
  dirOf(st: Structure): [number, number] {
    let k = this.dirs.get(st.id);
    if (k === undefined) {
      const g = this.g, b = BODY[st.type] ?? BODY.aframe, y0 = this.land.relief.at(st.x + 0.5, st.y + 0.5);
      let best = Infinity; k = 0;
      DIRS.forEach(([dx, dy], i) => {
        const l = Math.hypot(dx, dy); let cost = i * 0.01 + (dy < 0 ? 0 : 0.3); // the door to the south, if it's all the same
        for (let d = b.near + 0.4; d <= b.far; d += 0.9) for (let w = -b.half; w <= b.half; w += b.half) {
          const x = st.x + 0.5 + (dx * d - dy * w) / l / S, y = st.y + 0.5 + (dy * d + dx * w) / l / S, tx = Math.floor(x), ty = Math.floor(y);
          if (!g.inBounds(tx, ty)) { cost += 50; continue; }
          const t = g.tileAt(tx, ty);
          if (t === Tile.Water || t === Tile.Deep || t === Tile.Creek) cost += 9;
          for (const o of g.objIndex.get(g.idx(tx, ty)) ?? []) if (g.amountOf(o) > 0) cost += 1.5;
          for (const o of g.s.structures) if (o !== st && Math.hypot(o.x + 0.5 - x, o.y + 0.5 - y) < 0.8) cost += 8;
          if (OUTSIDE.includes(st.type) && Math.hypot(st.x + 0.5 - x, st.y + 1.5 - y) < 0.8) cost += 2; // (its fire is to burn to the south of it, in front: camp.ts in the rules, fireSpot)
          cost += Math.abs(this.land.relief.at(x, y) - y0) * 0.9;
        }
        if (cost < best) { best = cost; k = i; }
      });
      this.dirs.set(st.id, k);
      if (this.run) try { shelf.setItem(`dirs.${this.run}`, JSON.stringify(g.s.structures.filter((o) => this.dirs.has(o.id)).map((o) => [o.id, o.x, o.y, this.dirs.get(o.id)]))); } catch { /* storage full or blocked */ }
    }
    const [dx, dy] = DIRS[k], l = Math.hypot(dx, dy);
    return [dx / l, dy / l];
  }

  private build() {
    this.land.level?.(this.g.s.structures); // (the flat land of a test has none)
    const g = this.g, s = g.s, cover = snowCover(g.season), M = this.mats, lamp = this.lampIn();
    const lit = this.fires; this.fires = []; this.pot = null; this.potBy = -1; this.targets = []; this.solids = []; this.crawls = []; this.hulls = []; this.vents = []; this.chimneys = []; this.lips = [];
    const hidden = new Set<number>(), clear: Solid[] = [], gone = new Set(this.parts.keys()), come = `${M.fire ? 'F' : ''}${M.gear ? 'm' : ''}${M.tool ? 't' : ''}`, set = M.ice ? 'i' : '', up = M.raised ? 'r' : '', over = `${M.laid ? 'l' : ''}${frontReady() ? 'f' : ''}`; // the models from Blender change most things as they come
    const put: Put = (name, look, make, x, y, z, rot = 0) => {
      const now = `${look}|${come}`; let p = this.parts.get(name); gone.delete(name);
      if (p?.look !== now) { if (p) { this.tarps.drop(p.o); dispose(p.o); } const b = new Build(); make(b); this.parts.set(name, p = { look: now, o: b.group() }); p.o.userData.stands = { feet: b.feet, walls: b.walls }; this.group.add(p.o); this.tarps.hang(p.o, pace.level > 1 ? 2 : 1); }
      p.o.position.set(x, y, z); p.o.rotation.y = rot; p.o.visible = name !== this.held; return p.o;
    };
    for (const st of s.structures) {
      const cx = (st.x + 0.5) * S, cz = (st.y + 0.5) * S, wet = [Tile.Water, Tile.Deep].includes(g.tileAt(st.x, st.y)), y = wet ? Math.max(0.01, this.land.relief.at(st.x + 0.5, st.y + 0.5)) : this.land.relief.at(st.x + 0.5, st.y + 0.5);
      const at = { x: st.x + 0.5, y: st.y + 0.5 }, target = (r: number, h: number, x = cx, z = cz) => this.targets.push({ kind: 'st', id: st.id, at, x, z, y0: y - 0.2, y1: y + h, r });
      if (SHELTER_TYPES.includes(st.type)) {
        const [dx, dy] = this.dirOf(st), body = BODY[st.type], mid = (body.near + body.far) / 2;
        const bx = cx + dx * mid, bz = cz + dy * mid;
        // Built level, at the middle of the ground it covers; its walls run down past the low side.
        const ground = (this.land.relief.at(bx / S, bz / S) + y) / 2;
        const lit = st.built && !!g.fireInside(st), look = shelterLook(st, cover), stage = st.built ? 3 : STAGED.includes(st.type) ? buildStage(st) : 0, step = stepOf(st);
        const floor = (lx: number, lz: number) => this.land.relief.at((cx - dx * lz - dy * lx) / S, (cz - dy * lz + dx * lx) / S) - ground;
        const vent = st.type === 'quinzhee' && st.built && !!st.vented, sag = st.type === 'quinzhee' && st.built ? sagOf(st.wear ?? 0) : 0, soot = blackened(this.hearths.of(st.id), st), burnt = !!st.scorched, leak = this.leak(st), load = st.type === 'cabin' && st.built ? this.snowed(cover) ?? undefined : undefined;
        const o = put(`st${st.id}`, `${st.type}${st.x},${st.y},${stage}${st.built ? '' : `/${step}`}${lit}${vent}${sag}${soot}${burnt ? 'S' : ''},${leak}${JSON.stringify(look)}${load ? `${load.full},${load.shed}` : ''}${over}`, (b) => {
          b.home = true; // drawn whole: the eye keeps out of it (./eye.ts)
          // Local x runs across the body and -z back along it.
          shelter(b, M, st.type, stage, look, lit, st.id, floor, step, sag, soot, leak, load, burnt);
          if (vent) b.ball(M.cut, [0.3, 1.86 - sag * 0.92, -2.4], [0.09, 0.03, 0.09], DARK, [0, 0, 0], 8);
        }, cx, ground, cz, facing(dx, dy)); o.updateMatrixWorld();
        if (st.type === 'cabin' && st.built) this.door(st, o, `${over}${come}${lit}`, (b) => { b.home = true; leaf(b, M, st.id); }, frontReady() ? (b) => { b.home = true; indoors(b, M, lit, floor); } : null);
        // By itself, so that the shelter needn't be built again for it to be lit, or go out.
        if (st === lamp) { const q = this.leak(st, true); put(`lamp${st.id}`, `${st.type}${st.x},${st.y},${q}${look.gaps}`, (b) => { b.home = true; lamplit(b, M, st.type, st.id, q, !look.gaps); }, cx, ground, cz, facing(dx, dy)); }
        const hull = hullOf(st.type, stage, cx, ground, cz, dx, dy, !!st.doorShut, st.built ? undefined : step); if (hull) this.hulls.push({ ...hull, id: st.id });
        if (st.built) this.lips.push({ x: bx, z: bz, at: lipOf(st.type).map((p) => o.localToWorld(new THREE.Vector3(...p))) });
        for (let d = body.near + body.half * 0.7; d <= body.far - body.half * 0.4; d += body.half * 0.8) if (st.type !== 'leanto' || d > 1.2) this.solids.push({ x: cx + dx * d, z: cz + dy * d, r: body.half * 0.92 });
        if (st.type === 'quinzhee' && st.built) for (const [d, long, dark] of [[1.5, 1.0, 0.85], [2.0, 1.1, 0.95]]) this.crawls.push({ x: cx + dx * d, z: cz + dy * d, long, wide: 0.95, turn: facing(dx, dy), dark });
        for (let d = 0.1; d <= body.far - body.half * 0.5; d += 0.8) clear.push({ x: cx + dx * d, z: cz + dy * d, r: d < body.near ? 0.8 : body.half + 0.1 });
        if (st.type === 'cabin') for (const s of [-1.3, 1.3]) clear.push({ x: cx + dx * 3.9 - dy * s, z: cz + dy * 3.9 + dx * s, r: 1.75 }); // its far corners, now that you can see in
        target(body.half * 0.95, st.type === 'cabin' ? 2.9 : st.type === 'debris' ? 1.3 : 2, bx, bz);
        for (const sp of this.plants.spots.values()) {
          const rx = sp.x - cx, rz = sp.z - cz; if (Math.abs(rx) > 7 || Math.abs(rz) > 7) continue;
          const f = rx * dx + rz * dy, w = Math.abs(-rx * dy + rz * dx);
          if (f > body.near - 0.4 && f < body.far + 0.4 && w < body.half + 0.45) hidden.add(sp.o.id);
          else if (st.type === 'cabin' && sp.o.type === 'deadfall' && f > body.near) this.plants.shift(sp, ...(f > body.far ? [dx, dy, body.far + 2 - f] as const : [-dy * Math.sign(-rx * dy + rz * dx), dx * Math.sign(-rx * dy + rz * dx), body.half + 2 - w] as const)); // or its limbs would come in through the wall, where you can see them now
        }
        // A chimney or a smoke hole smokes; a lean-to's or a debris hut's fire burns out in front, and its smoke is its own.
        if (HEARTHS.includes(st.type)) {
          const v = (st.type === 'cabin' ? new THREE.Vector3(CHIMNEY.x, CHIMNEY.top - 0.05, CHIMNEY.z) : new THREE.Vector3(0, 2.3, -1.3)).applyAxisAngle(new THREE.Vector3(0, 1, 0), facing(dx, dy)).add(new THREE.Vector3(cx, ground, cz));
          if (lit || st.flue !== undefined) this.vents.push({ at: v, st });
          if (st.flue !== undefined && !this.flues.has(st.id)) this.flues.set(st.id, new ChimneyFire(st.id, this.film, this.group));
          if (st.type === 'cabin' && st.built) this.chimneys.push({ id: st.id, at: v });
        }
        continue;
      }
      if (st.type === 'campfire') {
        if (inHearth(g, st)) continue;
        const [ox, oz] = this.laid(st), fx = cx + ox, fz = cz + oz, fy = ox || oz ? this.land.relief.at(fx / S, fz / S) : y;
        put(`st${st.id}`, `campfire${!st.built ? '' : st.fuel > 0 ? `lit${fireTier(st.fuel)}${woodKey(st)}` : coalStep(st.coals)}`, (b) => campfire(b, M, st, false, (lx, lz) => { const c = Math.cos(st.id), k = Math.sin(st.id); return this.land.relief.at((fx + lx * c + lz * k) / S, (fz - lx * k + lz * c) / S) - fy; }), fx, fy, fz, st.id);
        this.solids.push({ x: fx, z: fz, r: 0.62 }); clear.push({ x: fx, z: fz, r: 1.3 }); target(0.55, 0.7, fx, fz);
        if (st.built) this.fires.push(this.fire(st, new THREE.Vector3(fx, fy, fz)));
        continue;
      }
      const foot = (lx: number, lz: number) => this.under(X, y, Z, turn, lx, lz), fell = lies(cover);
      let h = 0.6, r = 0.5, look: string | number = '', make = (_b: Build): void => {}; const ice: [x: number, seed: number][] = []; // the holes it's set through, which stay when it's in your hands
      if (!st.built) { look = 'begun'; make = (b) => { for (let i = 0; i < 5; i++) b.log(M.bark, [-0.5 + i * 0.22, 0.05 + (i % 2) * 0.07, -0.45], [-0.45 + i * 0.2, 0.05 + (i % 2) * 0.07, 0.5], 0.05, WOOD); }; }
      else switch (st.type) {
        case 'rack': { const load = this.rackNow(); look = `${load.fish},${load.meat},${load.up}${up}${fell}`; make = (b) => { rack(b, M, load, foot, fell, st.id); }; h = 1.5; r = 0.75; this.solids.push({ x: cx, z: cz, r: 0.6, open: true }); break; }
        case 'cache': { const full = this.kept(); look = `${full}${up}${fell}`; make = (b) => { cache(b, M, full, st.id, foot, fell); b.feet.push(...CACHED); }; h = 3.4; r = 0.9; this.solids.push({ x: cx, z: cz, r: 0.85, open: true }); break; }
        case 'cairn': look = `${cover > 0.3 ? Math.min(1, cover * 1.5) : 0}${up}`; make = (b) => cairn(b, M, cover, st.id, foot); h = 1.15; r = 0.45; this.solids.push({ x: cx, z: cz, r: 0.38 }); break; // #145
        case 'snare': look = `${st.cord ? 'cord' : ''}${st.result === 'lost' ? 'lost' : st.baited ? 'baited' : ''}${up}${fell}`; make = (b) => { snare(b, M, st, fell); b.feet.push(...SNARED); }; h = 1.9; r = 0.4; break;
        case 'tipup': { const flag = g.tipupFlag(st); look = `${flag}${set}`; make = (b) => tipup(b, M, flag); if (!s.iceHoles.includes(g.idx(st.x, st.y))) ice.push([0, 5]); h = 0.8; r = 0.45; break; }
        case 'gillnet': { const under = netIced(g, st); look = `${under ? 'ice' : Math.min(3, st.foul ?? 0)}${set}`; make = (b) => gillnet(b, M, st, under); if (under) ice.push([-1.72, st.id - 1], [1.72, st.id + 1]); h = 0.4; r = 1.1; break; }
        default: break;
      }
      // A snare over a hare's runway stands across it, where it really goes.
      const on = st.type === 'snare' ? this.runway?.(st.x, st.y) : null, X = on?.x ?? cx, Z = on?.z ?? cz;
      const turn = on?.turn ?? this.turnOf(st), Y = st.type === 'gillnet' && !netIced(g, st) ? 0 : on ? this.land.relief.at(X / S, Z / S) : y;
      put(`st${st.id}`, `${st.type}${look}${['rack', 'cache', 'cairn'].includes(st.type) ? turn.toFixed(2) : ''}`, make, X, Y, Z, turn); target(r, h, X, Z); // (their feet go down to the ground, whichever way they're turned)
      if (ice.length) put(`ice${st.id}`, `${st.type}${set}`, (b) => { for (const [x, seed] of ice) { b.at = trs([x, 0, 0]); iceHole(b, M, true, seed, st.type === 'tipup' ? HOLE : 0.23); } b.at = null; }, X, Y, Z, turn);
    }
    // Those there were, and aren't: put out, and scattered.
    for (const f of lit) if (!s.structures.some((st) => st.id === f.st.id)) {
      this.burnt.push({ st: { ...f.st, fuel: 0, coals: 0 }, at: f.at, till: dawnAfter(s.minute) }); if (f.st.fuel > 0 || f.st.coals) { this.dying.push({ f, flames: this.flames.get(f.st.id) ?? [], t: 0, steam: 0 }); this.flames.delete(f.st.id); } // (a cold one's, kept out of sight, go further down)
    }
    this.burnt = this.burnt.filter((q) => s.minute < q.till && !this.fires.some((f) => Math.hypot(f.at.x - q.at.x, f.at.z - q.at.z) < 0.9)); // (not under one you've laid there since)
    this.places = this.burnt.length ? [...this.fires, ...this.burnt] : this.fires;
    for (const { st, at } of this.burnt) {
      put(`burnt${st.id}`, '', (b) => scattered(b, M, st.id, (x, z) => this.land.relief.at((at.x + x) / S, (at.z + z) / S) - at.y), at.x, at.y, at.z).traverse((o) => { if ((o as THREE.Mesh).material === M.scorch) { o.castShadow = false; o.renderOrder = 5; } });
      clear.push({ x: at.x, z: at.z, r: 0.95 });
    }
    // A kill too big to carry in one trip, and the moose the wolves pulled down.
    const old = this.kills; this.kills = [];
    const kill = (x: number, y: number, kind: string, stage: number, bare = false) => {
      const look = `${kind}${stage}${bare}${killReady(kind, stage)},${x},${y},${g.lakeFrozen()}`, i = old.findIndex((k) => k.look === look), k = i < 0 ? { look, it: new Kill(kind === 'moose' ? 'moose' : 'deer', stage, x, y, (u, v) => this.land.floor(u, v, g.lakeFrozen()), bare) } : old.splice(i, 1)[0];
      if (i < 0) this.beasts.add(k.it.group);
      this.kills.push(k); clear.push({ x: (x + 0.5) * S, z: (y + 0.5) * S, r: kind === 'moose' ? 1.5 : 0.95 });
    };
    if (s.carcass) kill(s.carcass.x, s.carcass.y, s.carcass.kind, killStage(s.carcass, g.season >= LATE_GAME_DAY), flayed(s.carcass));
    if (s.wolfKill) { const w = s.wolfKill; kill(w.x, w.y, 'moose', carcassStage(w.kcal, 'moose', true)); this.targets.push({ kind: 'place', id: PLACE_KILL, at: { x: w.x + 0.5, y: w.y + 0.5 }, x: (w.x + 0.5) * S, z: (w.y + 0.5) * S, y0: this.land.relief.at(w.x + 0.5, w.y + 0.5), y1: this.land.relief.at(w.x + 0.5, w.y + 0.5) + 0.9, r: 1.1 }); }
    for (const k of old) k.it.dispose();
    if (s.guts) { const k = gutsKind(g), p = gutsAt(s.guts, k); clear.push({ x: p.x * S, z: p.y * S, r: k === 'moose' ? 1.1 : 0.75 }); } // nothing stands up through the heap (hunt3d.ts draws it)
    for (const a of strayPlaces(g)) clear.push({ x: a.x * S, z: a.y * S, r: 0.5 }); // nor over an arrow you're to find again (#290)
    const lg = lodgeOf(g);
    if (lg) {
      const look = this.lodge(cover), deep = +look.slice(1); put('lodge', look, (b) => { if (look) b.add(M.duff, lodged('lodgeheap')).add(M.bark.mat, lodgeSticks()); else lodge(b, M); if (deep) b.add(M.snow, lodgeSnow(deep), SNOW); }, (lg.x + 0.5) * S, 0, (lg.y + 0.5) * S); this.targets.push({ kind: 'place', id: PLACE_LODGE, at: { x: lg.x + 0.5, y: lg.y + 0.5 }, x: (lg.x + 0.5) * S, z: (lg.y + 0.5) * S, y0: 0, y1: 1.1, r: 1.4 }); this.solids.push({ x: (lg.x + 0.5) * S, z: (lg.y + 0.5) * S, r: 1.3 });
    }
    for (const h of s.iceHoles) {
      const t = g.tileXY(h), open = g.holeOpen(h);
      put(`hole${h}`, `${open}${set}`, (b) => iceHole(b, M, open, h), (t.x + 0.5) * S, M.ice ? 0.01 : 0.03, (t.y + 0.5) * S);
    }
    // Where you went through a creek's ice. That leans with the creek, so the hole is bent to lie along it.
    for (const k of brokenCreek(g)) {
      const t = g.tileXY(k), x = (t.x + 0.5) * S, z = (t.y + 0.5) * S, R = this.land.relief, y = R.creekAt(x / S, z / S);
      const o = put(`broke${k}`, set, (b) => iceHole(b, M, true, k, BROKE), x, y + (M.ice ? 0.01 : 0.03), z);
      if (!o.userData.bent) { o.userData.bent = true; o.traverse((m) => { const p = (m as THREE.Mesh).geometry?.attributes.position; if (p) for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + R.creekAt((x + p.getX(i)) / S, (z + p.getZ(i)) / S) - y); }); }
    }
    this.stores(put, cover, clear); this.lying(put, clear); this.hang(put); this.skins(put);
    for (const id of this.doors.keys()) if (!s.structures.some((st) => st.id === id && st.type === 'cabin' && st.built)) this.doors.delete(id); // (their shapes went with the cabin's)
    for (const name of gone) { this.tarps.drop(this.parts.get(name)!.o); dispose(this.parts.get(name)!.o); this.parts.delete(name); }
    this.stood(cover);
    for (const [id, f] of this.flames) if (!this.fires.some((x) => x.st.id === id)) { for (const x of f) x.dispose(); this.flames.delete(id); }
    for (const [id, f] of this.flues) if (s.structures.find((st) => st.id === id)?.flue === undefined) { f.dispose(); this.flues.delete(id); }
    this.plants.clear = clear;
    this.plants.hidden = hidden; this.plants.touch();
  }

  // ---------- #245: the cabins' doors ----------
  /** Each door as it hangs in its cabin (`on`), its leaf and what's seen in past it; how far open it stands (`k`, 0 to 1) and how far through a swing it is (`t`, from `from` to `shut`); and what a hand is doing with it, till the rules say so too, or for so long at the most. */
  private doors = new Map<number, { st: Structure; on: THREE.Object3D; look: string; leaf: THREE.Object3D; room: THREE.Object3D | null; k: number; from: number; shut: boolean; t: number; hand: { shut: boolean; left: number } | null }>();
  /** Hangs one in its cabin, or leaves it as it hangs there. */
  private door(st: Structure, on: THREE.Object3D, look: string, make: (b: Build) => void, room: ((b: Build) => void) | null) {
    let d = this.doors.get(st.id);
    if (d?.on !== on || d.look !== look) {
      if (d && d.on === on) { dispose(d.leaf); if (d.room) dispose(d.room); } // (a cabin built again took its door with it)
      const b = new Build(); make(b); const leaf = b.group(), c = room ? new Build() : null; leaf.position.set(...HINGE); leaf.name = 'leaf'; on.add(leaf); let past: THREE.Object3D | null = null; if (c) { room!(c); on.add(past = c.group()); }
      const shut = !!st.doorShut; this.doors.set(st.id, d = { k: shut ? 0 : 1, from: 0, shut, t: 1, hand: null, ...d, st, on, look, leaf, room: past });
    }
    d.st = st; this.ajar(d);
  }
  private ajar(d: { leaf: THREE.Object3D; room: THREE.Object3D | null; k: number }) { d.leaf.rotation.y = AJAR * d.k; if (d.room) d.room.visible = d.k > 0.004; }
  /** Your hand is on that cabin's door just now, opening it or pushing it to: it goes with it, ahead of the rules, which only have it so once you've done. Left alone, it stands as they say. */
  swing(id: number, shut: boolean) { const d = this.doors.get(id); if (d) d.hand = { shut, left: 4 }; }
  /** You've just come out at it: shut, it falls to behind you; and open, it's as you left it, however it was when you went in. */
  fallsTo(id: number) { const d = this.doors.get(id); if (!d) return; d.hand = null; d.shut = !!d.st.doorShut; d.k = d.from = d.shut ? 0.7 : 1; d.t = d.shut ? 0 : 1; this.ajar(d); }
  /** Whether a cabin's door is as good as shut, as it's seen just now. */
  private shutNow(st: Structure) { const d = this.doors.get(st.id); return d ? d.k < 0.12 : !!st.doorShut; }
  private swings(dt: number) {
    for (const d of this.doors.values()) {
      if (d.hand && (!!d.st.doorShut === d.hand.shut || (d.hand.left -= dt) < 0)) d.hand = null;
      const shut = d.hand ? d.hand.shut : !!d.st.doorShut; if (shut !== d.shut) { d.shut = shut; d.from = d.k; d.t = 0; }
      if (d.t >= 1) continue;
      d.t = Math.min(1, d.t + dt / (shut ? SHUTS : OPENS)); d.k = swungTo(shut, d.from, d.t); this.ajar(d);
    }
  }
  /**
   * Where the latch of a cabin's shut door is, and which way you face, square to it (metres); and `by`: where to stand to it so that the door swings clear of you, off past its outer edge
   * and turned in toward it, with the latch where the hands go for it (acts/build.ts). Null for what has no door.
   */
  doorAt(id: number): { x: number; z: number; turn: number; by: { x: number; z: number; turn: number } } | null {
    const st = this.g.s.structures.find((o) => o.id === id && o.type === 'cabin' && o.built); if (!st) return null;
    const [dx, dz] = this.dirOf(st), at = (across: number, out: number) => ({ x: (st.x + 0.5) * S - dx * out - dz * across, z: (st.y + 0.5) * S - dz * out + dx * across }), wall = -BODY.cabin.near + 0.25, turn = facing(dx, dz); // (its own metres: across to the right as you face it, and out from the doorstep toward you)
    return { ...at(LATCH, wall), turn, by: { ...at(LATCH - 0.12 * Math.cos(ROUND) + 0.52 * Math.sin(ROUND), wall + 0.12 * Math.sin(ROUND) + 0.52 * Math.cos(ROUND)), turn: turn + ROUND } };
  }

  // ---------- #293: what you've set down or left lying, and #292: your wet things by the fire ----------
  /** Where each heap is stacked (metres from the middle of its tile), by its tile: kept on this device, so it's found where it was left. */
  private piles = new Map<string, [number, number]>(); private heaps: { x: number; z: number }[] = [];
  /** At a camp where your things are kept out of sight, in the shelter or up in the cache: what you've let down off your back there, by you where you stood, till you take it up again, the day's done or what was out of sight there isn't any more. */
  private down: { x: number; z: number; turn: number; at: string; till: number } | null = null; private had: { heft: string; at: string } = { heft: '', at: '' };
  private letDown() {
    const s = this.g.s, at = s.at ? `${s.at.x},${s.at.y}` : '', heft = s.heft ?? '';
    const open = (id: string) => heapsSeen(this.g, this.burnt).some((h) => `${h.x},${h.y}` === id), D = this.down;
    if (D && (heft === 'gear' && D.at === at || s.minute >= D.till || open(D.at))) this.down = null;
    if (this.had.heft === 'gear' && !heft && at && at === this.had.at && !open(at)) { const p = this.beside(this.solids); if (p) this.down = { ...p, turn: this.yaw(), at, till: dawnAfter(s.minute) }; }
    this.had = { heft, at };
  }
  /** Where a pack goes as you swing it off (metres): down by your right foot, or on whichever side there's room. */
  private beside(solids: readonly Solid[]): { x: number; z: number } | null {
    const g = this.g, { x, z } = this.own(), yaw = this.yaw(), ice = g.lakeFrozen();
    for (const a of [0, -0.7, 0.7, Math.PI, -2.4, 2.4]) {
      const X = x + Math.cos(yaw + a) * ASIDE, Z = z - Math.sin(yaw + a) * ASIDE, tx = Math.floor(X / S), ty = Math.floor(Z / S), t = g.inBounds(tx, ty) ? g.tileAt(tx, ty) : Tile.Deep;
      if ((LIES.includes(t) || ice && (t === Tile.Water || t === Tile.Deep)) && !g.objIndex.get(g.idx(tx, ty))?.some((o) => g.amountOf(o) > 0) && !solids.some((c) => Math.hypot(c.x - X, c.z - Z) < c.r + 0.5)) return { x: X, z: Z };
    }
    return null;
  }
  /** Lays it down as the ground lies there, turned that way. */
  private onGround(o: THREE.Object3D, turn: number) {
    const { x, z } = o.position, ice = this.g.lakeFrozen(), y = (dx: number, dz: number) => this.land.floor((x + dx) / S, (z + dz) / S, ice), [e, w, s, n] = [y(0.45, 0), y(-0.45, 0), y(0, 0.45), y(0, -0.45)];
    o.position.y = (e + w + s + n) / 4; o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3((w - e) / 0.9, 1, (n - s) / 0.9).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn));
  }
  private lying(put: Put, clear: Solid[]) {
    this.heaps = []; if (this.down) { const { x, z, turn } = this.down; this.onGround(put('load', '', (b) => heap(b, this.mats, LOAD, 7), x, 0, z), turn); clear.push({ x, z, r: 0.6 }); }
    const g = this.g, seen = heapsSeen(g, this.burnt), was = this.piles.size; let fresh = 0;
    const solids = [...this.solids], ice = g.lakeFrozen();
    for (const h of seen) {
      const cx = (h.x + 0.5) * S, cz = (h.y + 0.5) * S, id = `${h.x},${h.y}`; let at = this.piles.get(id);
      if (!at) {
        const free = (x: number, z: number) => {
          const tx = Math.floor((cx + x) / S), ty = Math.floor((cz + z) / S); if (!g.inBounds(tx, ty) || !LIES.includes(g.tileAt(tx, ty)) && !(ice && [Tile.Water, Tile.Deep].includes(g.tileAt(tx, ty)))) return false;
          return !g.objIndex.get(g.idx(tx, ty))?.some((o) => g.amountOf(o) > 0) && !solids.some((c) => Math.hypot(c.x - cx - x, c.z - cz - z) < c.r + 0.75);
        };
        const p = Math.hypot(g.s.x * S - cx, g.s.y * S - cz) < 1.5 * S ? this.beside(solids) : null; // where the hands have just put it down, if you're there
        this.piles.set(id, at = p ? [p.x - cx, p.z - cz] : stackSpot({ x: g.s.x * S - cx, z: g.s.y * S - cz }, free)); fresh++;
      }
      const X = cx + at[0], Z = cz + at[1], seed = (h.x * 31 + h.y * 17) % 97;
      this.onGround(put(`heap${id}`, pileKey(h.pile), (b) => heap(b, this.mats, h.pile, seed), X, 0, Z), (seed % 21) / 21 * 1.2 - 0.6);
      this.solids.push({ x: X, z: Z, r: 0.5, open: true }); clear.push({ x: X, z: Z, r: 0.75 }); this.heaps.push({ x: X, z: Z });
    }
    // Gone, and another set down there some day may lie somewhere else.
    for (const id of [...this.piles.keys()]) if (!seen.some((h) => `${h.x},${h.y}` === id)) this.piles.delete(id);
    if (this.run && (fresh || this.piles.size !== was)) try { shelf.setItem(`piles.${this.run}`, JSON.stringify([...this.piles].map(([id, at]) => [...id.split(',').map(Number), ...at]))); } catch { /* storage full or blocked */ }
  }
  /** Where your boots and mittens hang, out of doors, and which way they face; and the steam still to come off them. */
  private hung: { x: number; y: number; z: number; turn: number } | null = null; private hungOn: { id: number; a: number } | null = null; private hungDue = 0;
  private hang(put: Put) {
    const g = this.g, s = g.s, h = hungNow(g), f = h && [...this.fires].filter((q) => q.st.fuel > 0 || q.st.coals).sort((a, b) => Math.hypot(a.at.x - s.x * S, a.at.z - s.y * S) - Math.hypot(b.at.x - s.x * S, b.at.z - s.y * S))[0]; this.hung = null;
    if (!h) { this.hungOn = null; return; }
    if (!f || Math.hypot(f.at.x - s.x * S, f.at.z - s.y * S) > 3.4 * S) return;
    // A quarter of the way round the fire from you, where nothing else stands; and once hung there they only go back from it, or on to another fire.
    if (this.hungOn?.id !== f.st.id) {
      const you = Math.atan2(s.x * S - f.at.x, s.y * S - f.at.z), taken = (a: number) => this.solids.some((c) => Math.hypot(c.x - f.at.x, c.z - f.at.z) > 0.1 && Math.hypot(c.x - f.at.x - Math.sin(a) * 1.15, c.z - f.at.z - Math.cos(a) * 1.15) < c.r + 0.35) || (this.pot !== null && Math.hypot(this.pot.x - f.at.x - Math.sin(a) * 0.95, this.pot.z - f.at.z - Math.cos(a) * 0.95) < 0.5);
      const ways = [1.35, -1.35, 1.8, -1.8, 2.3, -2.3, 3.1, 0.95, -0.95]; this.hungOn = { id: f.st.id, a: you + (ways.find((w) => !taken(you + w)) ?? ways[0]) };
    }
    const a = this.hungOn.a, x = f.at.x + Math.sin(a) * hungFar(h), z = f.at.z + Math.cos(a) * hungFar(h), y = this.land.relief.at(x / S, z / S);
    this.hung = { x, y, z, turn: a }; put('hung', hungKey(h), (b) => hungClothes(b, this.mats.cut, h), x, y, z, a);
  }

  /** How far the ground falls away (metres, 0 or less) under a place on something that stands at (x, y, z), turned: its posts go down to it (#274). */
  /** What of it all stands in the snow, and what the wind has made of that there (./wells.ts). */
  readonly wells = new Wells();
  stood(cover = snowCover(this.g.season), anew = false) {
    const feet: Stood[] = [], walls: Wall[] = [], at = new THREE.Vector3();
    for (const { o } of this.parts.values()) {
      const B = o.userData.stands as Pick<Build, 'feet' | 'walls'> | undefined; if (!B || !B.feet.length && !B.walls.length) continue;
      o.updateMatrixWorld(); const to = (x: number, z: number): [number, number] => { at.set(x, 0, z).applyMatrix4(o.matrixWorld); return [at.x, at.z]; };
      for (const [x, z, r] of B.feet) { const [X, Z] = to(x, z); feet.push({ x: X, z: Z, r }); } for (const [x, z, u, v, high] of B.walls) walls.push({ from: to(x, z), to: to(u, v), high });
    }
    this.wells.lay(feet, walls, cover > 0.3 ? Math.ceil(Math.min(1, cover) * 4) / 4 : 0, anew);
  }
  private under(x: number, y: number, z: number, turn: number, lx: number, lz: number) { const c = Math.cos(turn), s = Math.sin(turn); return Math.min(0, this.land.relief.at((x + lx * c + lz * s) / S, (z - lx * s + lz * c) / S) - y); }
  /** The rack stands across from the nearest fire, so its smoke goes through it. */
  private rackTurn(st: Structure) { const f = this.g.s.structures.filter((x) => x.type === 'campfire').sort((a, b) => Math.hypot(a.x - st.x, a.y - st.y) - Math.hypot(b.x - st.x, b.y - st.y))[0]; return f ? facing(f.x - st.x, f.y - st.y) : 0; }

  /** The woodpile, a drying hide and fish bones, by the camp you're nearest. */
  /** Where your stores stand about the camp. By a fire you've put out they stay where they were, with no other camp near, till its place is gone too. */
  private yard(free: (x: number, y: number) => boolean) {
    const s = this.g.s, spots = storeSpots(s.structures, s.x, s.y, CAMP_SEEN, free); return spots.home || !this.burnt.length ? spots : storeSpots([...s.structures, ...this.burnt.map((q) => q.st)], s.x, s.y, CAMP_SEEN, free);
  }
  private stores(put: Put, cover: number, clear: Solid[]) {
    const g = this.g, s = g.s, M = this.mats, OK = [Tile.Meadow, Tile.Forest, Tile.Sand, Tile.Bog];
    const free = (x: number, y: number) => g.inBounds(x, y) && OK.includes(g.tileAt(x, y)) && !g.objIndex.get(g.idx(x, y))?.some((o) => g.amountOf(o) > 0) && !this.solids.some((o) => Math.hypot(o.x - (x + 0.5) * S, o.z - (y + 0.5) * S) < o.r + 0.8) && !this.burnt.some(({ at }) => Math.hypot(at.x - (x + 0.5) * S, at.z - (y + 0.5) * S) < 1.42);
    const spots = this.yard(free);
    if (!spots.home) return;
    const at = (t: { x: number; y: number }): V => [(t.x + 0.5) * S, this.land.relief.at(t.x + 0.5, t.y + 0.5), (t.y + 0.5) * S];
    // The stack stands on the next tile, turned a little, and a wide shelter reaches over the edge of that: it's set out from the wall, or its logs would go through the tarp.
    const stack = (t: { x: number; y: number }): V => {
      const st = s.structures.find((o) => o.x === spots.home!.x && o.y === spots.home!.y && o.built && BODY[o.type]), p = at(t); if (!st) return p;
      const [dx, dy] = this.dirOf(st), x = p[0] - (st.x + 0.5) * S, z = p[2] - (st.y + 0.5) * S, across = z * dx - x * dy, along = x * dx + z * dy, wide = 0.78 * Math.abs(Math.cos(0.3) * dy + Math.sin(0.3) * dx) + 0.68 * Math.abs(Math.cos(0.3) * dx - Math.sin(0.3) * dy);
      const out = along > -0.5 && along < BODY[st.type].far + 0.6 ? clamp(BODY[st.type].half + 0.25 + wide - Math.abs(across), 0, 0.5) * Math.sign(across) : 0, X = p[0] - dy * out, Z = p[2] + dx * out;
      return [X, this.land.relief.at(X / S, Z / S), Z];
    };
    const kept = campStock(g), wood = woodStep(logsIn(kept)), sticks = stickStep(kept.stick ?? 0), rows = [0, 1, 2, 4][wood], snowy = cover > 0.4 && rows > 0, [fresh, birch] = greenPile(kept);
    const all = [0, 6, 11, 18][wood], green = Math.round(all * fresh / 4);
    if (spots.wood && (wood || sticks) && cutReady()) {
      const [X, Y, Z] = stack(spots.wood), turn = 0.3, lie = (x: number, z: number) => this.land.relief.at((X + x) / S, (Z + z) / S) - Y, dx = gentle((lie(0.7, 0) - lie(-0.7, 0)) / 1.4), dz = gentle((lie(0, 0.7) - lie(0, -0.7)) / 1.4);
      // The stack leans with the ground it's on; sticks and chips lie on it as it goes.
      const c = Math.cos(turn), q = Math.sin(turn), lean = (x: number, z: number) => dx * (x * c + z * q) + dz * (z * c - x * q);
      const fell = lies(cover);
      put('wood', `w${wood},${sticks},${fresh}${birch},${dx.toFixed(2)},${dz.toFixed(2)}${fell}`, (b) => {
        const pile = stacked(all, green, Math.round(green * birch / 4)).map((g) => onSlope(g, lean)); if (fell) { onTop(b, M, openTops(pile), fell, 3); const box = new THREE.Box3(); for (const g of pile) box.union(g.boundingBox!); const { min: p, max: q } = box; for (const [x, z, u, v] of [[q.x, q.z, p.x, q.z], [p.x, q.z, p.x, p.z], [p.x, p.z, q.x, p.z], ...(sticks ? [] : [[q.x, p.z, q.x, q.z]])]) b.walls.push([u, v, x, z, 0.11]); } for (const g of pile) b.add(M.bark.mat, g);
        for (let k = 0; k < sticks; k++) b.add(M.bark.mat, onSlope(cut('kindling').applyMatrix4(trs([1 + 0.05 * k, 0.055 * k, -0.05], [0, 2.9 * k, 0])), lean));
      }, X, Y, Z, turn);
      if (wood) clear.push({ x: X, z: Z, r: 0.75 });
      // Split wood wants a block to split it on, where there's room by the stack: not on your doorstep, nor where the hide hangs.
      const by = (t: { x: number; y: number } | null, x: number, z: number, r: number) => !!t && Math.hypot((t.x + 0.5) * S - x, (t.y + 0.5) * S - z) < r;
      const spot = wood && (g.has('axe') || g.has('hatchet')) ? blockSpot(turn, (x, z) => {
        const wx = X + x, wz = Z + z, tx = Math.floor(wx / S), ty = Math.floor(wz / S);
        return g.inBounds(tx, ty) && OK.includes(g.tileAt(tx, ty)) && !g.objIndex.get(g.idx(tx, ty))?.some((o) => g.amountOf(o) > 0) && !by(spots.hide, wx, wz, 1.3) && !by(spots.home, wx, wz, 2.1) && !s.structures.some((o) => by(o, wx, wz, 1.5)) && !this.solids.some((o) => Math.hypot(o.x - wx, o.z - wz) < o.r + 0.5);
      }) : null;
      if (spot) {
        const x = X + spot[0], z = Z + spot[1], y = this.land.relief.at(x / S, z / S), bare = cover <= 0.4, low = Math.min(0, ...[0, 1, 2, 3].map((k) => this.land.relief.at((x + 0.2 * Math.cos(k * 1.57)) / S, (z + 0.2 * Math.sin(k * 1.57)) / S) - y + 0.06));
        put('block', `${bare}${fell}${x.toFixed(1)},${z.toFixed(1)}`, (b) => { const g = cut('block'); g.computeBoundingBox(); const top = g.boundingBox!.max.y + low, d = DEEP[fell] * 0.7; b.add(M.bark.mat, g, 0xffffff, trs([0, low, 0])); b.feet.push([0, 0, 0.19]); if (fell) b.ball(M.snow, [0.01, top - 0.01, 0], [0.185, d, 0.175], SNOW, [0, 1, 0], 16, 0.08, 5); if (bare) b.add(M.bark.mat, onSlope(cut('chips'), (cx, cz) => this.land.relief.at((x + cx) / S, (z + cz) / S) - y + 0.03)); }, x, y, z);
        clear.push({ x, z, r: 0.7 });
      }
    } else if (spots.wood && (wood || sticks)) put('wood', `${wood},${sticks},${snowy},${fresh}${birch}`, (b) => {
      const r = rand(9); let nth = 0;
      // No two the same length or thickness, laid in the hollows of the row below, their ends all in and out.
      for (let j = 0; j < rows; j++) for (let i = 0; i < 6 - j * (wood === 1 ? 3 : 1); i++) {
        const x = -0.65 + i * 0.25 + j * 0.12, y = 0.115 + j * 0.205, R = 0.085 + r() * 0.045, slip = (r() - 0.5) * 0.16, skew = (r() - 0.5) * 0.05;
        const p: V = [x + skew, y + (r() - 0.5) * 0.02, -0.6 + slip - r() * 0.1], q: V = [x - skew, y + (r() - 0.5) * 0.02, 0.62 + slip + r() * 0.1], grey = ['#aaa69e', '#8f8a80', '#bab3a5', '#a6977c'][Math.floor(r() * 4)], thin = R * (0.86 + r() * 0.12), left = all - ++nth;
        // What was felled last lies on top, its bark still dark and its ends as pale as the day they were cut (#291).
        const kind = left < green ? (left < Math.round(green * birch / 4) ? M.birch : M.spruce) : null; b.log(kind ?? M.bark, p, q, R, kind ? (kind === M.birch ? '#d3cdc4' : ['#6d5443', '#7b5f4b', '#5f4a3c'][nth % 3]) : grey, thin, 10);
      }
      for (let i = 0; i < sticks * 6; i++) { const x = 0.85 + r() * 0.35, thick = 0.011 + r() * 0.014; b.log(M.bark, [x, 0.03 + r() * 0.12, -0.62 + r() * 0.35], [x + (r() - 0.5) * 0.34, 0.04 + r() * 0.16, 0.35 + r() * 0.4], thick, ['#8d8a82', '#6f6a60', '#a0927c'][i % 3], thick * 0.6, 5); }
      if (M.scan) for (let i = 0; i < 3; i++) placeScan(b, M.scan, i % 2 ? 'bark2' : 'bark1', [0.5 + r() * 0.5 - i * 0.5, -0.01, 0.95 + r() * 0.2], r() * 6, 0.6);
      if (snowy) snowOn(b, M, [-0.78 + rows * 0.1, 0.06 + rows * 0.21, -0.68], [1.5 - rows * 0.12, 0, 0], [0, 0, 1.36], [0, 1, 0], 0.15, 3);
    }, ...stack(spots.wood), 0.3);
    // The hides and furs you have by you, over a pole till they're worked, or sewn into something (#296).
    const skins = hangs(kept); if (spots.hide && hangKey(skins)) { const [X, Y, Z] = at(spots.hide); const fell = lies(cover); put('hide', `${hangKey(skins)}|${fell}`, (b) => snowed(b, M, fell, 7, () => hung(b, this.skinKit((lx, lz) => this.under(X, Y, Z, 0.8, lx, lz)), skins)), X, Y, Z, 0.8); }
    const bones = boneStep(kept.bone ?? 0), fire = this.fires.find((f) => Math.hypot(f.st.x - spots.home!.x, f.st.y - spots.home!.y) <= 4);
    if (fire && bones) put('bones', bones, (b) => { for (let i = 0; i < bones * 3; i++) { const a = 0.6 + i * 0.5; b.log(M.plain, [Math.cos(a) * 0.95, 0.03, Math.sin(a) * 0.95], [Math.cos(a) * 0.95 + 0.17, 0.035, Math.sin(a) * 0.95 + 0.06], 0.011, '#e7e0cf', 0.005, 5); } }, fire.at.x, fire.at.y, fire.at.z);
    const steel = M.tool, kettle = steel ?? M.scan;
    if (fire && kettle && s.kit.includes('pot')) {
      // Drawn in close against the stones where they're narrow: there are two places, and it's the one away from where the carved man stands.
      const [a, soot] = [[NARROW, 4.5].map((q) => q - fire.st.id * 2.7).find((q) => Math.hypot(Math.cos(q) * POT - 0.75, Math.sin(q) * POT - 0.4) > 0.45)!, this.soot()];
      // On the ground where it stands: on a slope it was buried to its lid.
      const px = fire.at.x + Math.cos(a) * POT, pz = fire.at.z + Math.sin(a) * POT; this.pot = new THREE.Vector3(px, this.land.relief.at(px / S, pz / S) + 0.01, pz); this.potBy = fire.st.id; put('pot', soot, (b) => b.add(kettle, sootyPot(soot, !!steel)), this.pot.x, this.pot.y, this.pot.z, a); }
    if (companion(g)) {
      const homes = s.structures.filter((h) => h.built && SHELTER_TYPES.includes(h.type)), near = (f: Fire) => Math.min(99, ...homes.map((h) => Math.hypot(h.x - f.st.x, h.y - f.st.y)));
      const f = [...this.fires].sort((a, b) => near(a) - near(b))[0];
      if (f) put('man', '', (b) => carvedMan(b, M, [0, 0, 0], 0, 1.15), f.at.x + 0.75, f.at.y + 0.02, f.at.z + 0.4, 2.4);
    }
  }

  /** What a frame or a pole for hides is built with here. */
  private skinKit(foot: Foot): SkinKit { const M = this.mats; return { bark: M.bark, char: M.char, cord: M.plain, skins: M.skins, pole: WOOD, stand: (b, at, to, r, r2) => { b.feet.push([...met(at, to, foot), r]); stand(b, M, at, to, r, r2, foot); }, lash: (b, at, r) => cord(b, M, at, r) }; }
  /** #296: the frame with what's laced in it, its bare side to the fire; and the curtains in the doorways, each hung by its pole, so that it can swing. */
  private skins(put: Put) {
    const g = this.g, f = g.s.frame; this.frameAt = null; this.curtains = [];
    if (f && f.hide + f.pelt > 0) {
      const X = (f.x + 0.5) * S, Z = (f.y + 0.5) * S, Y = this.land.relief.at(f.x + 0.5, f.y + 0.5), near = [...this.fires].sort((a, b) => Math.hypot(a.at.x - X, a.at.z - Z) - Math.hypot(b.at.x - X, b.at.z - Z))[0], home = g.s.structures.filter((st) => st.built && SHELTER_TYPES.includes(st.type)).sort((a, b) => Math.hypot(a.x - f.x, a.y - f.y) - Math.hypot(b.x - f.x, b.y - f.y))[0];
      const to = near && Math.hypot(near.at.x - X, near.at.z - Z) < 12 ? [near.at.x - X, near.at.z - Z] : home ? [(home.x + 0.5) * S - X, (home.y + 0.5) * S - Z] : [0, 1], turn = Math.atan2(to[0], to[1]), state = frameState(f, g.day);
      const fell = lies(snowCover(g.season)); put('frame', `${frameKey(f, g.day)}${turn.toFixed(2)}${fell}`, (b) => snowed(b, this.mats, fell, 5, () => hideFrame(b, this.skinKit((lx, lz) => this.under(X, Y, Z, turn, lx, lz)), f, state)), X, Y, Z, turn);
      const wide = frameSize(f.hide, f.pelt).half; for (const q of wide > 0.8 ? [-0.5, 0.5] : [0]) this.solids.push({ x: X + Math.cos(turn) * wide * q - Math.sin(turn) * 0.25, z: Z - Math.sin(turn) * wide * q - Math.cos(turn) * 0.25, r: wide > 0.8 ? wide * 0.55 : wide * 0.85, open: true });
      this.frameAt = { x: X, y: Y, z: Z, turn, wide: wide * 0.8 };
    }
    for (const st of g.s.structures) if (st.curtain && st.built && st.type in DOORWAY) {
      const type = st.type as Hung, [dx, dy] = this.dirOf(st), body = BODY[type], mid = (body.near + body.far) / 2, cx = (st.x + 0.5) * S, cz = (st.y + 0.5) * S, y0 = this.land.relief.at(st.x + 0.5, st.y + 0.5), ground = (this.land.relief.at((cx + dx * mid) / S, (cz + dy * mid) / S) + y0) / 2;
      const back = body.near + { cabin: 0.2, aframe: 0.02, debris: 0.42 }[type], o = put(`curtain${st.id}`, type, (b) => { b.home = true; curtain(b, this.skinKit(() => 0), type, st.id); }, cx + dx * back, ground + DOORWAY[type].high, cz + dy * back, facing(dx, dy)); o.rotation.order = 'YXZ';
      this.curtains.push({ o, st });
    }
  }
  private curtains: { o: THREE.Object3D; st: Structure }[] = [];
  /** Where the hide frame stands and which way it faces, for its smoke (and for you to turn to). */
  frameAt: { x: number; y: number; z: number; turn: number; wide: number } | null = null;
  /** Someone's at the frame with a smudge under it: how much of its smoke is owed. */
  smudging = false; private smudge = 0;

  /** For the picture of the country from inside one of your huts: takes it out of the world for a moment, its curtain and the fires that are drawn in there, and puts them back. */
  without(id: number, fires: number[]): (back: boolean) => void {
    const out: THREE.Object3D[] = []; for (const [k, p] of this.parts) if (k === `st${id}` || k === `curtain${id}` || fires.some((f) => k === `st${f}`)) out.push(p.o);
    for (const f of fires) for (const x of this.flames.get(f) ?? []) out.push(x.mesh); const was = out.map((o) => o.visible);
    return (back) => out.forEach((o, i) => { o.visible = back && was[i]; });
  }

  private fire(st: Structure, at: THREE.Vector3): Fire {
    // Kept, out of sight, while the fire's out: with its last flame gone the flames' shader would have to be made again.
    let flames = this.flames.get(st.id) ?? [];
    if (st.fuel > 0 && !flames.length) this.flames.set(st.id, flames = Array.from({ length: this.film ? 2 : 3 }, (_, i) => { const x = new Flame(st.id * 3 + i, this.film); this.group.add(x.mesh); return x; }));
    flames.forEach((x, i) => { x.mesh.visible = st.fuel > 0; x.mesh.position.copy(at).add(new THREE.Vector3([0, 0.14, -0.13][i], this.film ? 0.02 : 0.1, [0, 0.08, -0.06][i])); });
    return { st, at, flames: st.fuel > 0 ? flames : [], smokes: new THREE.Vector3(), spark: 0 };
  }

  /** Your tarps in the wind. */
  readonly tarps = new Tarps();
  /** Flames, smoke and sparks. `far`: too far off to matter. */
  /** How high the lake's waves stand at a place (metres), if it has any: a net's floats go up and down with them. */
  water: ((x: number, z: number) => number) | null = null;
  animate(dt: number, dark: number, puffs: Puffs, sparks: Puffs) {
    if (this.water) for (const st of this.g.s.structures) if (st.type === 'gillnet' && !netIced(this.g, st)) { const o = this.parts.get(`st${st.id}`)?.o, W = this.water; if (o) { const c = Math.cos(o.rotation.y), s = -Math.sin(o.rotation.y), X = o.position.x, Z = o.position.z, a = W(X + c * 1.2, Z + s * 1.2), b = W(X - c * 1.2, Z - s * 1.2); o.position.y = (a + b + W(X, Z)) / 3; o.rotation.z = (a - b) / 2.4; } }
    for (const k of this.kills) k.it.fur();
    this.tarps.update(dt, U.time.value, { x: this.g.s.x * S, z: this.g.s.y * S }); this.swings(dt); for (const c of this.curtains) c.o.rotation.x = -swayOf(performance.now() / 1000 + c.st.id * 3, U.wind.value, !!c.st.doorShut);
    const F = this.frameAt; if (F && this.smudging) for (this.smudge += dt * 26; this.smudge > 1; this.smudge--) { const u = (Math.random() - 0.5) * F.wide * 1.5, v = 0.42 + Math.random() * 0.16; puffs.add(F.x + Math.cos(F.turn) * u + Math.sin(F.turn) * v, F.y + 0.1 + Math.random() * 0.1, F.z - Math.sin(F.turn) * u + Math.cos(F.turn) * v, -Math.sin(F.turn) * 0.12, 0.62 + Math.random() * 0.3, -Math.cos(F.turn) * 0.12, 2.2 + Math.random() * 1.2, 0.16, 0.7, 0.75, dark < 0.6 ? [0.42, 0.43, 0.47] : [0.3, 0.29, 0.29], -0.02, PUFF.smoke); }
    const g = this.g, s = g.s, w = g.climate.weather; this.plumes.length = 0; this.marks.draw(dt, this.places, s.x * S, s.y * S, dark); this.hearths.draw(dt, this.chimneys, s.x * S, s.y * S); seamGlow(this.mats.seam, dark, performance.now() / 1000);
    for (const f of this.fires) {
      const L = fireLook(f.st.fuel, f.st.coals), burning = f.st.fuel > 0, B = burnOf(f.st), T = performance.now() / 1000, up = (i: number) => gutter(B.dull, i + f.st.id, T);
      if (burning) {
        const k = FIRE_SIZE[fireTier(f.st.fuel)], n = 1 + Math.sin(performance.now() / 110 + f.st.id) * 0.05;
        if (this.film) { const a = up(0), c = up(1); f.flames[0]?.set(0.92 * k * B.wide, 1.35 * k * B.tall * (0.55 + 0.45 * a), B.bright * (0.35 + 0.65 * a), B.dull); f.flames[1]?.set(0.7 * k * B.wide, 0.95 * k * B.tall * (0.55 + 0.45 * c), 0.85 * B.bright * (0.35 + 0.65 * c), B.dull); } else {
        f.flames[0]?.set(1.15 * k, 1.5 * k * n * B.tall, B.bright * up(0), B.dull); f.flames[1]?.set(0.72 * k, 1.0 * k * B.tall, 0.9 * B.bright * up(1), B.dull); f.flames[2]?.set(0.74 * k, 0.85 * k * B.tall, 0.9 * B.bright * up(2), B.dull); }
      }
      const off = Math.hypot(f.at.x - s.x * S, f.at.z - s.y * S); if (off > 70) continue;
      const last = this.lastFuel.get(f.st.id);
      if (last !== undefined && f.st.fuel > last + 20) { for (let i = 0; i < 26; i++) spark(sparks, f.at); this.fed.set(f.st.id, performance.now()); }
      this.lastFuel.set(f.st.id, f.st.fuel);
      // #145: a burning fire's smoke climbs on up past the treetops as a thin column, so you can find your way back to camp by it; the wind lays it over.
      if (L.smokeEvery) this.plumes.push({ id: f.st.id, at: f.smokes.set(f.at.x, f.at.y + (burning ? 0.7 : 0.25), f.at.z), thick: burning ? Math.min(1, 0.35 + L.smokeA * 1.9) * B.smoke : 0.3, wide: burning ? FIRE_SIZE[fireTier(f.st.fuel)] * B.plume : 0.6, lift: burning ? B.lift : 1, last: burning ? mix(8, 15, plumeFor(L, burning, w, dark).thick) * (w === 'wind' ? 0.7 : 1) : 5, fire: burning ? 1 - 0.78 * B.dull : 0.12, fresh: !last });
      // #160: wet wood just put on, and snow or rain falling in, go up as low pale wisps off the edge of the fire, apart from its smoke.
      const wet = burning ? Math.max(fireSteam(w, snowCover(g.season), g.air), performance.now() - (this.fed.get(f.st.id) ?? -1e9) < 5000 ? 0.8 : 0) : 0;
      if (wet > 0.05 && Math.random() < dt * 24 * wet * this.steam) { const a = Math.random() * 6.283, r = 0.36 + Math.random() * 0.18; puffs.add(f.at.x + Math.cos(a) * r, f.at.y + 0.14, f.at.z + Math.sin(a) * r, Math.cos(a) * 0.1, 0.55 + Math.random() * 0.35, Math.sin(a) * 0.1, 1.6, 0.24, 0.9, 0.55 + 0.2 * snowCover(g.season), steamTone(dark, snowCover(g.season)), 0, PUFF.wisp); }
      if (L.sparkEvery) { const every = L.sparkEvery * (1 + 1.5 * B.dull); f.spark += dt * 1000; while (f.spark > every) { f.spark -= every; spark(sparks, f.at); } }
      if (off < 45) this.sap.update(dt, f.st, B, f.at, f.st.id, 1, puffs, sparks, steamTone(dark, snowCover(g.season)), this.steam, (k) => this.spat(k, off / S));
    }
    for (const q of this.dying) this.goesOut(q, dt, dark, puffs); if (this.dying.length && this.dying[0].t > DIES.smoke) this.dying.shift();
    // #292: and your wet things hung by it.
    this.hungDue = this.hung ? hungWisps(puffs, this.hung, hungSteam(g), this.hungDue, dt, 1 - this.steam, steamTone(dark, snowCover(g.season))) : 0;
    // The pot (or pan) you're cooking in.
    if (this.steaming) {
      const f = [...this.fires].filter((q) => q.st.fuel > 0 || q.st.coals).sort((a, b) => Math.hypot(a.at.x - s.x * S, a.at.z - s.y * S) - Math.hypot(b.at.x - s.x * S, b.at.z - s.y * S))[0], p = this.steaming !== 'pan' && f && this.pot && this.pot.distanceTo(f.at) < 1.5 ? this.pot : f?.at; const pale: [number, number, number] = [mix(0.98, 0.62, dark), mix(0.98, 0.46, dark), mix(0.98, 0.34, dark)];
      this.boil += dt * 13 * this.steam;
      for (; this.boil > 1; this.boil--) if (p) puffs.add(p.x + (Math.random() - 0.5) * 0.12, p.y + (p === this.pot ? 0.24 : 0.5), p.z + (Math.random() - 0.5) * 0.12, (Math.random() - 0.5) * 0.08, 0.42 + Math.random() * 0.3, (Math.random() - 0.5) * 0.08, 1.9, 0.1, 0.62, 0.75, pale, 0, PUFF.wisp);
    }
    this.vents.forEach(({ at, st }, i) => { this.plumes.push({ id: -1 - i, at, ...chimneySmoke(st, g.fireInside(st) ?? null) }); if (Math.hypot(at.x - s.x * S, at.z - s.y * S) < 90) this.flues.get(st.id)?.update(dt, at, sparks, this.steam); });
    this.plumes.sort((a, b) => Math.hypot(a.at.x - s.x * S, a.at.z - s.y * S) - Math.hypot(b.at.x - s.x * S, b.at.z - s.y * S));
  }

  /** One that's been put out: its flames sink into it, the snow and wet earth kicked over it hiss, and it smokes on a little while. */
  private goesOut(q: Camp['dying'][number], dt: number, dark: number, puffs: Puffs) {
    const { f, flames } = q, g = this.g, k = 1 - Math.min(1, (q.t += dt) / DIES.flames), hot = f.st.fuel > 0, size = FIRE_SIZE[fireTier(f.st.fuel)], T = performance.now() / 1000;
    if (flames.length && !k) { for (const x of flames) x.dispose(); q.flames = []; }
    else flames.forEach((x, i) => x.set((i ? 0.7 : 0.92) * size * (0.45 + 0.55 * k), (i ? 0.95 : 1.35) * size * k ** 1.4 * (0.7 + 0.3 * gutter(1, i + f.st.id, T)), 0.35 + 0.65 * k, 1 - k));
    const L = fireLook(f.st.fuel, f.st.coals), left = 1 - clamp(q.t / DIES.smoke); this.plumes.push({ id: f.st.id, at: f.smokes.set(f.at.x, f.at.y + 0.2 + 0.4 * k, f.at.z), thick: (hot ? 0.35 + L.smokeA * 1.9 : 0.3) * left, wide: 0.6, lift: 0.9, last: 5, fire: 0.5 * k, fresh: true });
    for (q.steam += dt * (hot ? 30 : 16) * this.steam * clamp(1.25 - q.t / 2.2); q.steam > 1; q.steam--) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 0.42; puffs.add(f.at.x + Math.cos(a) * r, f.at.y + 0.08, f.at.z + Math.sin(a) * r, Math.cos(a) * 0.18, 0.7 + Math.random() * 0.6, Math.sin(a) * 0.18, 1.7, 0.2, 0.95, 0.6, steamTone(dark, snowCover(g.season)), 0, PUFF.wisp); }
  }
  /** The lights your camp gives off, brightest first round you. */
  glows(): Glow[] {
    const g = this.g, out: Glow[] = [];
    for (const f of this.fires) {
      const L = fireLook(f.st.fuel, f.st.coals);
      const B = burnOf(f.st); if (L.r > 0) out.push({ x: f.at.x, y: f.at.y + (f.st.fuel > 0 ? 0.62 : 0.25), z: f.at.z, color: f.st.fuel > 0 ? 0xffa25a : 0xff7a3a, power: L.a * (f.st.fuel > 0 ? 38 * B.bright * (1 - 0.35 * B.dull * (1 - gutter(1, f.st.id, performance.now() / 1000))) : 14) * (L.r / 90), reach: 8 + L.r / 6, flicker: L.flicker + 0.3 * B.dull });
    }
    for (const { f, t } of this.dying) if (t < DIES.flames) { const k = (1 - t / DIES.flames) ** 1.5, hot = f.st.fuel > 0, L = fireLook(f.st.fuel, f.st.coals); out.push({ x: f.at.x, y: f.at.y + (hot ? 0.25 + 0.37 * k : 0.25), z: f.at.z, color: hot ? 0xffa25a : 0xff7a3a, power: L.a * (hot ? 38 : 14) * (L.r / 90) * k, reach: 8 + L.r / 6, flicker: L.flicker }); }
    // A burning chimney lights the snow all round, and drowns what comes from the doorway under it.
    for (const { at, st } of this.vents) { const f = this.flues.get(st.id); if (f) out.push(f.glow(at)); }
    for (const st of g.s.structures) {
      if (!st.built || !SHELTER_TYPES.includes(st.type) || this.flues.has(st.id) || !g.fireInside(st) || !HEARTHS.includes(st.type)) continue;
      // Out at the doorway; from behind a shut door, at the window beside it.
      const [dx, dy] = this.dirOf(st), shut = this.shutNow(st), side = shut ? 1.4 : 0;
      out.push({ x: (st.x + 0.5) * S - dx * 0.1 - dy * side, y: this.land.relief.at(st.x + 0.5, st.y + 0.5) + (shut ? 1.3 : 1.1), z: (st.y + 0.5) * S - dy * 0.1 + dx * side, color: 0xffb060, power: shut ? 4.5 : 11, reach: shut ? 7 : 10, flicker: 0.12 });
    }
    // The fat lamp's: a little of it on the snow at a cabin's doorway or window, or on the boughs inside an A-frame, once it's dark enough to show.
    const st = this.lampIn(), dark = st ? ease(0.25, 0.7, darkness(dayOf(g.s.minute), hourOf(g.s.minute))) : 0;
    if (st && dark) {
      const [dx, dy] = this.dirOf(st), shut = this.shutNow(st), hut = st.type !== 'cabin', side = hut ? -0.3 : shut ? 1.4 : 0, back = hut ? 1.3 : 0.1;
      out.push({ x: (st.x + 0.5) * S + (hut ? dx : -dx) * back - dy * side, y: this.land.relief.at(st.x + 0.5, st.y + 0.5) + (hut ? 0.85 : shut ? 1.2 : 1), z: (st.y + 0.5) * S + (hut ? dy : -dy) * back + dx * side, color: 0xffbe74, power: (hut ? 2 : shut ? 1.1 : 2.4) * dark, reach: hut ? 4 : 5, flicker: 0 });
    }
    return out;
  }
  dispose() { this.hearths.dispose(); this.marks.dispose(); for (const k of this.kills) k.it.dispose(); for (const f of this.flames.values()) for (const x of f) x.dispose(); for (const q of this.dying) for (const x of q.flames) x.dispose(); for (const f of this.flues.values()) f.dispose(); for (const c of [...this.group.children]) dispose(c); for (const m of this.mats.all) m.dispose(); freeHeaped(); }
}
/** How long a door takes to shut before a push, and to swing open once it's pulled (seconds). */
export const SHUTS = 0.36, OPENS = 0.72;
/** How far open it stands `t` of the way (0 to 1) through a swing from `from`: pushed, it gathers way till it meets its frame, and jumps back off it a finger's breadth; pulled, it comes slowly out of its frame, and has all but stopped before it's back against the wall. */
export const swungTo = (shut: boolean, from: number, t: number) => (shut ? (t < 0.88 ? from * (1 - (t / 0.88) ** 1.7) : 0.018 * from * Math.sin((t - 0.88) / 0.12 * Math.PI)) : mix(from, 1, ease(0, 1, t ** 0.92)));
function spark(p: Puffs, at: THREE.Vector3) { p.add(at.x + (Math.random() - 0.5) * 0.3, at.y + 0.4, at.z + (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.7, 1.3 + Math.random() * 1.6, (Math.random() - 0.5) * 0.7, 0.9 + Math.random() * 1.5, 0.045, 0.018, 1, [1, 0.6, 0.2], 0.35); }

/** How far from the middle of a fire the pot stands by it, and to one side of you a pack's let down (metres); and the ground things can lie on. */
const POT = 0.73, ASIDE = 0.95, LIES = [Tile.Meadow, Tile.Forest, Tile.Sand, Tile.Bog, Tile.Rock];
/** What you let down at a camp where the rest of it's out of sight: a bundle and a bag of food. */
const LOAD = { logs: 0, sticks: 0, bundles: 1, bags: 1, meat: 0, stiff: false, robbed: false };
/** How long the flames of a fire you put out take to sink, and how long it smokes on (seconds). */
const DIES = { flames: 1.5, smoke: 6 };
/** What's left where you put one out: the scorched ground with its ash, laid over how that lies (`on`), the black ends of its wood and the stones of its ring, all kicked about. */
function scattered(b: Build, M: CampMats, seed: number, on: (x: number, z: number) => number) {
  const r = rand(seed * 17 + 3), R = 1.3, g = new THREE.RingGeometry(0.001, R, 30, 9).rotateX(-Math.PI / 2), p = g.attributes.position, col = new Float32Array(p.count * 3), ends: [V, V][] = [];
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z) || 1; p.setY(i, on(x, z) + 0.018); col.set([Math.min(1, d / R), 0.5 + x / d / 2, 0.5 + z / d / 2], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); b.add(M.scorch, g);
  // The ends that hadn't burned: near the middle for the most part, one or two sent further.
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4 + r(), d = 0.12 + 0.62 * r() ** 1.4 + (i === 4 ? 0.3 : 0), t = r() * 6.283, l = 0.09 + r() * 0.12, x = Math.cos(a) * d, z = Math.sin(a) * d, end = (s: number): V => [x + Math.cos(t) * l * s, on(x + Math.cos(t) * l * s, z + Math.sin(t) * l * s) + 0.035, z + Math.sin(t) * l * s];
    if (M.fire) ends.push([end(-1), end(1)]); else b.log(M.wood, end(-1), end(1), 0.04, '#241e1a', 0.028, 7);
  }
  if (M.fire) { strewn(b, M.fire, r, on, ends); return; }
  for (let i = 0; i < 9; i++) {
    const a = (i + 0.7 * (r() - 0.5)) / 9 * 6.283, d = 0.56 + 0.42 * r() ** 1.6, x = Math.cos(a) * d, z = Math.sin(a) * d;
    stone(b, M.rock, i * 3 + 1, [x, on(x, z) + 0.035, z], [0.23 + 0.09 * r(), 0.15 + 0.05 * r(), 0.2 + 0.05 * r()], ['#3d3a37', '#565149', '#2f2c2a'][i % 3], [0.5 * (r() - 0.5), r() * 6, 0.5 * (r() - 0.5)]);
  }
}
/** `indoors`: no snow falls there, so its logs can have real bark on. */
export function campfire(b: Build, M: CampMats, st: Structure, indoors = false, on: Foot = () => 0, turn = st.id * 1.7) {
  if (!st.built) { for (let i = 0; i < 4; i++) b.log(M.bark, [-0.3 + i * 0.18, 0.04, -0.3], [-0.25 + i * 0.18, 0.06, 0.32], 0.03, WOOD); return; }
  const burning = st.fuel > 0, coals = coalStep(st.coals), n = burning ? 3 + fireTier(st.fuel) : coals ? 2 : 1, green = greenLogsOf(st, n);
  for (let i = 0; i < green.spruce + green.birch; i++) freshLog(b, indoors ? M.bark : M.cut, M.cut, n - 1 - i, i < green.birch, 0.056, M.fire ? 0.03 : 0); // the last put on, uppermost
  if (M.fire) { firebed(b, M.fire, { hot: burning ? 1 : coals ? 0.3 + coals * 0.14 : 0, burning, n, on, indoors, turn }); return; }
  for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283; stone(b, M.rock, i * 3 + 1, [Math.cos(a) * (0.52 + 0.03 * Math.sin(i * 5)), 0.055, Math.sin(a) * (0.52 + 0.03 * Math.sin(i * 5))], [0.29 + 0.05 * Math.sin(i * 7), 0.2 + 0.04 * Math.cos(i * 3), 0.23], ['#5f5b56', '#76716a', '#4c4945'][i % 3], [0, i * 2.4, 0]); }
  // Ash, pale in the middle and black toward the stones.
  const ash = new THREE.CircleGeometry(0.5, 18, 0, 6.2832), ring = ash.attributes.position, col = new Float32Array(ring.count * 3);
  for (let i = 0; i < ring.count; i++) { const d = Math.hypot(ring.getX(i), ring.getY(i)) / 0.5; col.set(d < 0.5 ? [0.085, 0.08, 0.078] : [0.012, 0.011, 0.01], i * 3); ring.setZ(i, 0.05 * (1 - d * d)); }
  ash.setAttribute('color', new THREE.BufferAttribute(col, 3)); ash.rotateX(-Math.PI / 2); ash.computeVertexNormals(); b.add(M.cut, ash, 0xffffff, trs([0, 0.015, 0]));
  const wood = burning || coals ? M.char : M.wood;
  for (let i = 0; i < n; i++) { const fresh = burning && i > 2; b.log(fresh ? M.bark : wood, ...lie(i), 0.056, fresh ? '#8a735c' : '#241e1a', 0.046, 8); }
  if (burning || coals) for (let i = 0; i < (burning ? 12 : coals * 3); i++) { const a = i * 2.4, d = 0.06 + (i % 5) * 0.05; b.ball(M.ember, [Math.cos(a) * d, 0.045, Math.sin(a) * d], [0.04, 0.025, 0.04], 0xffffff, [0, 0, 0], 6); }
}
/** The beavers' lodge out in the water, till the one built in Blender comes. */
function lodge(b: Build, M: CampMats) {
  const r = rand(77); b.ball(M.duff, [0, -0.25, 0], [1.6, 1.1, 1.45], '#2e251c', [0, 0, 0], 26, 0.1, 3);
  // Peeled and gnawed sticks dragged up over the mud every which way, lying close, most of them pointing up the heap, old ones grey and this year's pale; and a rough skirt of branches in the water.
  const on = (x: number, z: number, up: number): V => [x, -0.2 + 1.13 * Math.sqrt(Math.max(0, 1 - (x / 1.7) ** 2 - (z / 1.55) ** 2)) + up, z], TONES = ['#a79f91', '#8d867a', '#b9ab92', '#9b9183', '#cdb894', '#7f776b'];
  for (let i = 0; i < 360; i++) {
    const a = i * 2.4, d = 1.58 * Math.sqrt((i + 0.5) / 360), out = r() < 0.4 ? a + (r() - 0.5) * 1.3 : r() * 6.28, l = (0.17 + r() * r() * 0.42) * (d > 1.2 ? 0.8 : 1), x = Math.cos(a) * d, z = Math.sin(a) * d * 0.92, thick = 0.01 + r() ** 3 * 0.042, up = r() * 0.07, p = on(x - Math.cos(out) * l, z - Math.sin(out) * l, up), q = on(x + Math.cos(out) * l, z + Math.sin(out) * l, up * (0.4 + r()));
    b.log(i % 4 ? M.wood : M.bark, p, q, thick, i % 4 ? TONES[Math.floor(r() * 6)] : WOOD, thick * (0.5 + r() * 0.3), 5);
  }
  // Mud plastered over in places, and green wood just brought.
  for (let i = 0; i < 9; i++) { const a = r() * 6.28, d = 0.35 + r() * 0.95, p = on(Math.cos(a) * d, Math.sin(a) * d, -0.02); b.ball(M.duff, p, [0.22 + r() * 0.2, 0.07, 0.2 + r() * 0.15], '#33291f', [Math.sin(a) * d * 0.5, 0, -Math.cos(a) * d * 0.5], 9, 0.16, i + 2); }
}
/** Where along its pole each strip hangs, in the order they're hung: from your right as you stand to it, the first three where the hands put them (acts/hearth.ts, `smoke`), and then the rest either side. */
const PEGS = [0.34, 0.07, -0.2, -0.43, 0.58, -0.64];
function rack(b: Build, M: CampMats, load: { fish: number; meat: number; up: number }, foot: Foot, snow = 0, seed = 0) {
  b.home = 'post'; const I = M.raised;
  const legs = [-0.75, 0.75].flatMap((x) => [-1, 1].map((z): [V, V] => [[x, -0.15, z * 0.42], [x * 0.97, 1.45, -z * 0.06]]));
  b.feet.push(...legs.map(([a, t]): [number, number, number] => [...met(a, t, foot), 0.036]));
  if (I) b.add(M.bark.mat, rooted(raised('rack'), legs, 0.5, foot)).add(I.set, raised('rackcord'));
  else {
    for (const x of [-0.73, 0.73]) { cord(b, M, [x, 1.33, 0], 0.05); for (const z of [-0.16, 0.16]) cord(b, M, [x, 0.92, z * 1.02], 0.045); }
    for (const [at, to] of legs) stand(b, M, at, to, 0.036, 0.028, foot);
    for (const [y, z] of [[1.36, 0], [0.92, 0.16], [0.92, -0.16]] as const) b.log(M.bark, [-0.85, y, z], [0.85, y, z], 0.024, WOOD, 0.02);
  }
  b.home = 'load'; onTop(b, M, [{ a: [-0.86, 1.36, 0], b: [0.86, 1.358, 0], r: 0.024, bare: PEGS.filter((_, i) => load.up & 1 << i).map((x) => (x + 0.86) / 1.72) }, ...[1, -1].map((q): Pole => ({ a: [-0.85, 0.924, q * (I ? 0.1405 : 0.16)], b: [0.86, 0.915 + 0.008 * q, q * (I ? 0.1395 : 0.16)], r: 0.022 }))], snow, seed);
  for (let i = 0; i < load.fish + load.meat; i++) if (load.up & 1 << i) {
    const x = PEGS[i], fish = i < load.fish;
    if (M.gear) { const k = (i % 3 + 1) as 1 | 2 | 3, v = (fish ? 0.92 : 0.76) + 0.1 * Math.sin(i * 5); b.add(M.gear.food, gear(fish ? `split${k}` : `jerky${k}`, new THREE.Color(v, v, v)), 0xffffff, trs([x, 1.362, 0], [0, i % 2 ? 0 : Math.PI, 0], [1 + 0.06 * Math.sin(i * 3), 1 + 0.12 * Math.sin(i * 5), 1])); continue; }
    // A split fish hung by its tail with the two sides either side of the pole, or a long strip of meat folded over it.
    const y = 1.385, l = fish ? 0.3 + 0.03 * Math.sin(i * 5) : 0.36 + 0.05 * Math.sin(i * 3);
    for (const s of [-1, 1]) {
      const g = new THREE.PlaneGeometry(1, 1, 3, 6), p = g.attributes.position;
      for (let q = 0; q < p.count; q++) { const u = p.getX(q) * 2, t = 0.5 - p.getY(q), half = fish ? 0.018 + 0.05 * Math.pow(Math.sin(Math.min(1, t * 1.02) * Math.PI * 0.86), 0.8) : 0.036 + 0.008 * Math.sin(t * 13 + i); p.setXYZ(q, u * half + 0.01 * Math.sin(t * 7 + i), -t * l, s * (0.026 + 0.03 * t + 0.012 * u * u) + (fish ? 0 : 0.008 * Math.sin(t * 19 + i * 2))); }
      g.computeVertexNormals(); b.add(M.hide, g, fish ? (s > 0 ? '#b9703f' : '#a9622f') : i % 2 ? '#5e2219' : '#4b1b14', trs([x, y, 0], [0, 0.12 * Math.sin(i * 2.3), 0]));
    }
  }
}
/** Snow along the tops of these poles, `snow` (0 to 3) deep. */
function onTop(b: Build, M: CampMats, poles: readonly Pole[], snow: number, seed: number) { const g = ridges(poles, DEEP[snow], seed); if (g) b.add(M.snow, g); }
/** Whatever's built of poles in `make`, with snow on those that lie level enough. */
function snowed(b: Build, M: CampMats, snow: number, seed: number, make: () => void) { b.poles = []; make(); const all = b.poles; b.poles = null; b.home = 'post'; onTop(b, M, all.filter((p) => p.r > 0.015), snow, seed); }
/** How far the ground falls away under a place (see `under`). */
type Foot = (x: number, z: number) => number;
/** A post from its foot up to `to`, going on down the way it leans to where the ground is, if that falls away under it (#274: on a slope one hung in the air). */
function stand(b: Build, M: CampMats, at: V, to: V, r: number, r2: number, foot: Foot) {
  const k = -foot(at[0], at[2]) / (to[1] - at[1]);
  b.log(M.bark, [at[0] + (at[0] - to[0]) * k, at[1] + (at[1] - to[1]) * k, at[2] + (at[2] - to[2]) * k], to, r, WOOD, r2);
}
/** Where such a post comes out of the ground: on a slope that's a little further out than it would be on the level, as it leans. */
function met(at: V, to: V, foot: Foot): [x: number, z: number] { let y = 0, x = 0, z = 0; for (let i = 0; i < 4; i++) { const k = (y - at[1]) / (to[1] - at[1]); x = at[0] + (to[0] - at[0]) * k; z = at[2] + (to[2] - at[2]) * k; y = foot(x, z); } return [x, z]; }
/** The same for posts already built, which reach `deep` into the ground: what's below it is drawn down along each until that's deep enough where it stands. */
function rooted(g: THREE.BufferGeometry, posts: [at: V, to: V][], deep: number, foot: Foot): THREE.BufferGeometry {
  const p = g.attributes.position, ways = posts.map(([a, b]) => { const lx = (b[0] - a[0]) / (b[1] - a[1]), lz = (b[2] - a[2]) / (b[1] - a[1]), x = a[0] - a[1] * lx, z = a[2] - a[1] * lz; return { lx, lz, x, z, k: Math.max(1, (0.15 - foot(x, z)) / deep) }; });
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (y >= 0) continue;
    const off = (w: typeof ways[0]) => Math.hypot(w.x + w.lx * y - x, w.z + w.lz * y - z), w = ways.reduce((a, c) => (off(c) < off(a) ? c : a)), d = y * (w.k - 1);
    p.setXYZ(i, x + d * w.lx, y + d, z + d * w.lz);
  }
  return g;
}
/** Where the legs of a rack and of a cache (and its ladder) go into the ground, and how thick they are there. */
const SNARED: [number, number, number][] = [[-0.615, -0.05, 0.024], [-0.4, 0, 0.026], [0.405, 0.015, 0.024]];
const CACHED: [number, number, number][] = [...[-0.708, 0.708].flatMap((x) => [-0.599, 0.599].map((z): [number, number, number] => [x, z, 0.085])), [0.99, 0.885, 0.036], [0.99, 0.435, 0.036]];
/** A platform out of reach on four legs, open under its roof, with the food you're keeping stood on it in sacks and bundles (#206): fewer as it goes. */
function cache(b: Build, M: CampMats, full: number, id: number, foot: Foot, snow = 0) {
  const I = M.raised, legs = [-0.65, 0.65].flatMap((x) => [-0.55, 0.55].map((z): [V, V] => [[x * 1.1, -0.3, z * 1.1], [x, 2.3, z]])), rails = [0.9, 0.45].map((z): [V, V] => [[1.0, -0.1, z], [0.75, 2.4, z - (z > 0.5 ? 0.4 : 0.35)]]);
  if (I) {
    b.home = 'post'; b.add(M.bark.mat, rooted(raised('cachelow'), [...legs, ...rails], 0.9, foot)).add(I.set, raised('cachelowcord'));
    b.home = 'load'; b.add(M.bark.mat, raised('cachetop')).add(I.set, raised('cachetopcord'));
  } else {
    b.home = 'post';
    for (const [at, to] of legs) { const [x, , z] = to; stand(b, M, at, to, 0.085, 0.07, foot); b.log(M.bark, [x, 2.3, z], [x, 3.12, z], 0.05, WOOD, 0.045); }
    // The ladder, with a rung more where its foot goes further down.
    const down = foot(1.0, 0.68), low = Math.ceil(1 + down / 0.35); for (const [at, to] of rails) stand(b, M, at, to, 0.035, 0.035, () => down);
    for (let i = low; i < 7; i++) b.log(M.bark, [1.0 - i * 0.036, i * 0.35, 0.9 - i * 0.057], [1.0 - i * 0.036, i * 0.35, 0.45 - i * 0.05], 0.022, WOOD);
    b.home = 'load';
    for (let i = 0; i < 8; i++) b.log(M.bark, [-0.9, 2.3, -0.65 + i * 0.185], [0.9, 2.3, -0.65 + i * 0.185], 0.07, '#8b7460');
    for (const z of [-0.6, 0.6]) b.log(M.bark, [-0.78, 2.42, z], [0.78, 2.42, z], 0.05, '#94795f').log(M.bark, [-0.85, 3.12, z * 0.92], [0.85, 3.12, z * 0.92], 0.05, '#94795f');
    for (const x of [-0.72, 0.72]) b.log(M.bark, [x, 2.42, -0.66], [x, 2.42, 0.66], 0.05, '#94795f');
    for (let i = 0; i < 9; i++) b.log(M.bark, [-0.9 + i * 0.225, 3.22 + 0.02 * Math.sin(i * 2), -0.82], [-0.9 + i * 0.225, 3.22, 0.82], 0.07, '#7d6650');
    for (const x of [-0.65, 0.65]) for (const z of [-0.55, 0.55]) cord(b, M, [x, 3.1, z], 0.075);
  }
  // Boughs under the roof poles keep the wet off.
  if (M.thatch.map) { boughs(b, M, [0, 3.3, 0.86], [1.9, 0, 0], [0, 0, -1.74], [0, 1, 0], id); fringe(b, M, [-0.95, 3.32, 0.8], [0.95, 3.32, 0.8], [0, -0.17, 0.12], [0, 0.5, 1], id); fringe(b, M, [-0.95, 3.32, -0.8], [0.95, 3.32, -0.8], [0, -0.17, -0.12], [0, 0.5, -1], id + 1); for (const s of [-1, 1]) { fringe(b, M, [s * 0.92, 3.32, -0.85], [s * 0.92, 3.32, 0.85], [s * 0.12, -0.17, 0], [s, 0.5, 0], id + 2 + s); } if (!I) for (const z of [-0.5, 0.45]) b.log(M.bark, [-1.05, 3.42, z], [1.05, 3.41, z + 0.06], 0.035, WOOD, 0.028); }
  if (snow) {
    // The roof keeps it off the floor but for what blows in along its edges, and on the rungs of the ladder.
    snowOn(b, M, [-0.98, 3.36, 0.86], [1.96, 0, 0], [0, 0, -1.72], [0, 1, 0], DEEP[snow] * 1.15, id, 52);
    onTop(b, M, [...[-1, 1].map((q): Pole => (I ? { a: [-0.95, 2.441, q * 0.676], b: [0.87, 2.439, q * 0.676], r: 0.039 } : { a: [-0.78, 2.42, q * 0.6], b: [0.78, 2.42, q * 0.6], r: 0.05 })), ...[-1, 1].map((q): Pole => (I ? { a: [q * 0.768, 2.384, -0.8], b: [q * 0.768, 2.386, 0.82], r: 0.04 } : { a: [q * 0.72, 2.42, -0.66], b: [q * 0.72, 2.42, 0.66], r: 0.05 }))], Math.min(2, snow), id);
    const rung = (i: number): Pole => { const y = 0.23 + 0.325 * i, k = y / 2.78, x = 1.184 - 0.0985 * y; return I ? { a: [x, y, 0.33 - 0.085 * k], b: [x, y, 0.86 - 0.13 * k], r: 0.0205 } : { a: [1.0 - i * 0.036, i * 0.35, 0.9 - i * 0.057], b: [1.0 - i * 0.036, i * 0.35, 0.45 - i * 0.05], r: 0.022 }; };
    b.home = 'post'; onTop(b, M, [1, 2, 3, 4, 5, 6].map(rung), snow, id + 3); b.home = 'load';
  }
  // The corners fill first, then the edges, and the middle last, so a few still show from any side.
  const r = rand(id * 13 + 5), SPOTS = [[0.45, 0.32], [-0.42, -0.3], [-0.45, 0.3], [0.4, -0.32], [0, 0.34], [-0.02, -0.33], [0.47, 0], [-0.47, 0.01], [0.02, 0]];
  for (let i = 0; i < CACHE_BUNDLES[full]; i++) {
    const [x, z] = SPOTS[i], k = 1.95 + r() * 0.35, c = ['#c9b48a', '#8f6b48', '#b8a27c', '#7c8a78', '#a5805a'][(i + id) % 5], turn = r() * 6.28;
    if (M.gear) b.add(M.gear.food, gear((['sack', 'sack2', 'sack3'] as const)[(i + id) % 3], ['#cbc7bf', '#8f7c6a', '#b3a998', '#7f8476', '#9b8b7b'][(i + id) % 5]), 0xffffff, trs([x, 2.36, z], [0, turn, 0], [k * 0.92, k * 0.92, k * 0.92]));
    else b.ball(M.cloth, [x, 2.36 + 0.1 * k, z], [0.09 * k, 0.11 * k, 0.085 * k], c, [0, turn, 0], 10).ball(M.cloth, [x, 2.36 + 0.215 * k, z], [0.03 * k, 0.025 * k, 0.03 * k], c, [0, 0, 0], 7);
  }
}
/** #145: stones stacked smaller to the top, about knee-high: a mark you can pick out across open ground, no two alike. */
function cairn(b: Build, M: CampMats, cover: number, id: number, foot: Foot) {
  if (M.raised) {
    // One of three piles laid stone by stone in Blender, each let down to where it lies closest, and turned its own way.
    const n = Math.abs(id) % CAIRNS.length, turn = id * 2.4, k = 1.08 + 0.12 * Math.abs(Math.sin(id * 1.7)), c = Math.cos(turn) * k, s = Math.sin(turn) * k; b.at = trs([0, -0.05, 0], [0, turn, 0], [k, k, k]); // bedded in a little
    for (const { stone: i, at, size, turn: lie, light, tone } of CAIRNS[n]) {
      // The stones at its foot go on down where the ground falls away under their outer edge.
      const down = at[1] < 0.12 ? foot((at[0] * c + at[2] * s) * 1.4, (at[2] * c - at[0] * s) * 1.4) / k : 0, g = rock(i).applyMatrix4(trs([at[0], at[1] + down / 2, at[2]], lie as V, [size[0], size[1] - down, size[2]])), q = g.attributes.normal, col = new Float32Array(q.count * 3), t = new THREE.Color(['#a09a8f', '#86837b', '#aba293', '#918e87'][tone]);
      // Darker where its neighbours keep the sky off it: `light` is how much there is of it to each side (+x, +y, +z, then the other ways).
      for (let j = 0; j < q.count; j++) { let sky = 0; for (let a = 0; a < 3; a++) { const v = q.getComponent(j, a); sky += light[v > 0 ? a : a + 3] * v * v; } t.toArray(col, j * 3); for (let a = 0; a < 3; a++) col[j * 3 + a] *= sky; }
      b.add(M.rock, g.setAttribute('color', new THREE.BufferAttribute(col, 3)));
    }
    if (cover > 0.3) { const g = raised(`cairnsnow${(n + 1) as 1 | 2 | 3}`), p = g.attributes.position, thin = 1 - 0.75 * Math.min(1, cover * 1.5); for (let j = 0; j < p.count; j++) p.setY(j, p.getY(j) - thin * g.attributes.uv.getX(j) * 0.1); g.deleteAttribute('color'); b.add(M.snow, g, SNOW); } // (their places on a picture they haven't got say how deep it lies)
    b.at = null; return;
  }
  const r = rand(id * 7 + 3), n = 4 + Math.floor(r() * 3), FLAT = [3, 1, 2, 0], ROUND = [4, 6, 5];
  let y = -0.06;
  for (let i = 0; i < n; i++) {
    // A blocky one at the foot, slabs over it, and a round one to finish.
    const t = i / (n - 1), top = i === n - 1, w = 0.88 - 0.6 * Math.pow(t, 0.8) + (r() - 0.5) * 0.08, h = (1.2 / n) * (i ? 1.16 - 0.32 * t : 1.4), slip = i ? 0.07 : 0, set = i && !top ? FLAT : ROUND;
    stone(b, M.rock, set[Math.floor(r() * set.length)], [(r() - 0.5) * slip, y + h / 2, (r() - 0.5) * slip], [w, h, w * (0.8 + r() * 0.2)], ['#a09a8f', '#86837b', '#aba293', '#918e87'][Math.floor(r() * 4)], [(r() - 0.5) * 0.1, r() * 6.28, (r() - 0.5) * 0.1]);
    if (cover > 0.3) b.ball(M.snow, [0, y + h * 0.9, 0], [w * 0.36, h * 0.2 * Math.min(1, cover * 1.5), w * 0.32], '#eef3f8', [0, 0, 0], 8);
    y += h * 0.8; // settled into the one below
  }
}
const CAIRNS: { stone: number; at: number[]; size: number[]; turn: number[]; light: number[]; tone: number }[][] = cairns;
const FLAG = '#ff3d00';
/** A trapper's flag, tall and orange, to find the snare again by over brush and snow (the 2D game's has one too). */
function snareFlag(b: Build, M: CampMats) {
  b.log(M.bark, [-0.62, -0.1, -0.05], [-0.56, 1.95, -0.02], 0.024, WOOD, 0.014);
  // Two tails of tape knotted round the stick, one across the other so it shows from every side: bowed and curling, each side lit its own way.
  const tail = (turn: number, long: number, wide: number, y: number, k: number) => {
    const g = new THREE.PlaneGeometry(1, 1, 10, 3), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const t = p.getX(i) + 0.5, v = p.getY(i), w = wide * (0.55 + 0.45 * Math.min(1, t * 4)) * (1 - 0.1 * t); p.setXYZ(i, t * long * (1 - 0.06 * t), v * w - long * 0.42 * t * t - 0.03 * t + (t > 0.95 ? v * v * 0.05 : 0), 0.035 * Math.sin(t * 7 + k) * t + 0.03 * v * Math.sin(t * 5 + k * 2)); }
    g.computeVertexNormals(); b.add(M.cloth, g, FLAG, trs([-0.56, y, -0.02], [0, turn, 0]));
  };
  tail(0.05, 0.62, 0.25, 1.78, 0.5); tail(-1.5, 0.5, 0.23, 1.74, 2); tail(2.6, 0.2, 0.16, 1.79, 4);
  bent(b, M.cloth, [[-0.565, 1.71, -0.02], [-0.561, 1.79, -0.02], [-0.558, 1.86, -0.02]], [0.024, 0.043, 0.024], FLAG, undefined, 6, 8);
}
/** Wire as it came from Blender, `by` thinner all round (metres): snare wire is no thicker than it has to be. */
const thin = (g: THREE.BufferGeometry, by: number) => { const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) - n.getX(i) * by, p.getY(i) - n.getY(i) * by, p.getZ(i) - n.getZ(i) * by); return g; };
/** Where the foot of each of the four boughs is on their picture, and how long each one is (metres). */
const BOUGH = [[0.25, 0.485, 0.58], [0.75, 0.485, 0.6], [0.25, 0.985, 0.68], [0.75, 0.985, 0.72]] as const;
/** What shuts the ways round a snare: dead sticks and cut boughs pushed into the ground at a slant to either side, over and under each other, so the only way through is by the wire. No two snares have the same. */
function brush(b: Build, M: CampMats, green: THREE.Material, seed: number, snow = 0) {
  const r = rand(seed), pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], ix: number[] = [], q = new THREE.Vector3();
  for (const s of [-1, 1]) {
    for (let i = 0; i < 7; i++) { // dead sticks, leaning in over the gap's edge and out again
      const x = s * (0.2 + (i + r()) * 0.088), out = (i % 2 ? 1 : -1) * (0.1 + 0.3 * r()), up = 0.36 + 0.3 * r(), z = (r() - 0.5) * 0.1, back = (r() - 0.5) * 0.24, to = s * Math.max(0.15, s * x + out), k = 0.0045 + 0.0055 * r(), bow = (r() - 0.5) * 0.07, tint = ['#b3a898', '#94866f', '#c6bbae', '#857663'][Math.floor(r() * 4)];
      bent(b, M.bark, [[x, -0.12, z], [x + (to - x) * 0.45 + bow, up * 0.5, z + back * 0.4], [to, up, z + back]], [k * 1.15, k, k * 0.55], tint, undefined, 5, 5);
      if (r() < 0.6) { const t = 0.5 + 0.3 * r(), fx = x + (to - x) * t, fy = up * t, l = 0.1 + 0.12 * r(), d = r() < 0.5 || s * fx < 0.33 ? s : -s; bent(b, M.bark, [[fx, fy, z + back * t], [fx + d * l * 0.5, fy + l * 0.55, z + back * t + 0.02], [fx + d * l * 0.8, fy + l, z + back * t + 0.05 * (r() - 0.5)]], [k * 0.6, k * 0.45, k * 0.25], tint, undefined, 3, 4); }
    }
    for (let i = 0; i < 7; i++) { // boughs: each a sheet folded along its stem and drooping to either side of it
      const [cu, cv, full] = BOUGH[Math.floor(r() * 4)], L = full * (0.8 + 0.35 * r()), x = s * (0.3 + (i + r()) * 0.074), in_ = i < 2 ? 0.25 : i % 2 ? 0.75 : -0.55, a = s * (in_ + 0.35 * (r() - 0.5)), face = (r() - 0.5) * 1.5, z = (r() - 0.5) * 0.12, back = (r() - 0.5) * 0.5, k0 = 0.62 + 0.3 * r(), flip = r() < 0.5 ? 1 : -1, at = pos.length / 3;
      const stem = new THREE.Vector3(Math.sin(a), Math.cos(a), back).normalize(), side = new THREE.Vector3(Math.cos(face), 0, Math.sin(face)).addScaledVector(stem, -stem.x * Math.cos(face) - stem.z * Math.sin(face)).normalize(), off = new THREE.Vector3().crossVectors(side, stem); if (off.y < 0 || (Math.abs(off.y) < 0.1 && off.z < 0)) off.negate();
      for (let j = 0; j < 5; j++) for (let e = -1; e < 2; e++) {
        const t = j / 4, w = e * L * 0.47, fold = -Math.abs(e) * L * (0.1 + 0.05 * t);
        q.set(x, -0.1, z).addScaledVector(stem, L * t).addScaledVector(side, w).addScaledVector(off, fold); q.y -= L * (0.16 * t * t + 0.07 * Math.abs(e)) * (0.3 + Math.abs(Math.sin(a))); q.x = s * Math.max(0.135, s * q.x); // (trimmed where the wire hangs)
        pos.push(q.x, q.y, q.z); uv.push(cu + e * 0.235 * flip, cv - t * 0.485); const c = k0 * (0.4 + 0.6 * t ** 0.7); col.push(c, c, c);
        q.set(0, 0.8, 0).addScaledVector(off, 0.7).addScaledVector(side, e * 0.5).normalize(); nor.push(q.x, q.y, q.z);
      }
      // Snow caught in it, where it's broad: small pads of it, sunk in among the needles.
      if (snow) for (let n = 0; n < 3; n++) { const t = 0.3 + 0.2 * (n + r() * 0.8), o = at + Math.floor(t * 4) * 3 + 1, f = t * 4 % 1, p = [0, 1, 2].map((d) => pos[o * 3 + d] + (pos[o * 3 + 9 + d] - pos[o * 3 + d]) * f), k = (0.022 + 0.022 * r()) * (0.5 + 0.2 * snow); if (p[1] > 0.16) b.ball(M.snow, [p[0], p[1] + k * 0.1, p[2]], [k * 1.2, k * 0.8, k], SNOW, [stem.z * 0.4, r() * 3, -stem.x * 0.4], 7, 0.1, i + n); }
      for (let j = 0; j < 4; j++) for (let e = 0; e < 2; e++) { const o = at + j * 3 + e; ix.push(o, o + 1, o + 4, o, o + 4, o + 3); }
      bent(b, M.bark, [[x, -0.14, z], [x + stem.x * L * 0.25, -0.1 + stem.y * L * 0.25, z + stem.z * L * 0.25], [x + stem.x * L * 0.6, -0.1 + stem.y * L * 0.57, z + stem.z * L * 0.6]], [0.0075, 0.006, 0.003], '#8d7a64', undefined, 3, 5);
    }
  }
  const g = new THREE.BufferGeometry(); for (const [k, v, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n)); g.setIndex(ix);
  b.add(green, g);
}
function snare(b: Build, M: CampMats, st: Structure, snow = 0) {
  const I = M.raised;
  if (I) {
    const lost = st.result === 'lost', L = M.laid; b.add(M.bark.mat, raised('snare')).add(I.set, raised('snarecord')); if (L) brush(b, M, L.boughs, st.id * 13 + 5, snow); else b.add(M.bough, raised('snarebough')); onTop(b, M, [{ a: [-0.47, 0.47, 0.03], b: [0.46, 0.44, 0.025], r: 0.021, r2: 0.015 }], snow, st.id);
    b.add(st.cord ? I.set : M.plain, st.cord ? raised(lost ? 'nooselost' : 'noose') : thin(raised(lost ? 'wirelost' : 'wire'), 0.0014)); if (st.baited && !lost) b.add(M.plain, raised('bait'));
    return;
  }
  snareFlag(b, M); const r = rand(st.id * 5 + 1);
  b.log(M.bark, [-0.4, -0.12, 0], [-0.36, 0.56, 0.01], 0.026, WOOD, 0.022).log(M.bark, [0.41, -0.12, 0.02], [0.36, 0.52, 0], 0.024, WOOD, 0.02).log(M.bark, [-0.47, 0.47, 0.03], [0.46, 0.44, 0.025], 0.021, WOOD, 0.015);
  cord(b, M, [-0.367, 0.465, 0.015], 0.035); cord(b, M, [0.365, 0.442, 0.012], 0.035);
  // Brush stuck in to either side, so the only way through is by the wire.
  for (let i = 0; i < 16; i++) { const s = i % 2 ? 1 : -1, x = s * (0.2 + r() * 0.62), z = (r() - 0.5) * 0.16 * (1 + Math.abs(x)), h = 0.22 + r() * 0.36; bent(b, M.bark, [[x, -0.05, z], [x + s * 0.03, h * 0.5, z + (r() - 0.5) * 0.05], [x + s * (0.03 + r() * 0.12), h, z + (r() - 0.5) * 0.16]], [0.009, 0.006, 0.002], ['#8b8175', '#7a6c5c', '#968a78'][i % 3], undefined, 4, 4); }
  for (let i = 0; i < 7; i++) { const s = i % 2 ? 1 : -1; b.card(M.bough, [s * (0.27 + r() * 0.42), -0.02, (r() - 0.5) * 0.12], 0.3, 0.34 + r() * 0.12, new THREE.Color(0.85, 0.8, 0.6).multiplyScalar(0.6 + r() * 0.4), [-0.2 + r() * 0.4, r() * 6, s * -(0.1 + r() * 0.35)]); }
  if (st.baited && st.result !== 'lost') for (let i = 0; i < 3; i++) b.ball(M.plain, [0.05 * i - 0.05, 0.03, 0.12], [0.02, 0.018, 0.02], '#8d1a1c', [0, 0, 0], 7);
  if (st.cord) { noose(b, M, st.result === 'lost'); return; }
  const wire = '#a98a4c';
  if (st.result === 'lost') { bent(b, M.plain, [[0, 0.45, 0.02], [0.01, 0.36, 0.03], [0.07, 0.27, 0.05], [0.05, 0.2, 0.09]], [0.0035, 0.003, 0.0028, 0.002], wire); return; }
  // Snare wire: wound on the pole, twisted down to its eye, and the loop a hand above the ground.
  b.add(M.plain, new THREE.TorusGeometry(0.021, 0.0035, 4, 10).rotateY(Math.PI / 2), wire, trs([-0.004, 0.455, 0.026])).add(M.plain, new THREE.TorusGeometry(0.021, 0.0035, 4, 10).rotateY(Math.PI / 2), wire, trs([0.005, 0.455, 0.026]));
  bent(b, M.plain, [[0, 0.435, 0.026], [0.004, 0.38, 0.02], [0, 0.318, 0.012]], [0.0045, 0.0042, 0.0045], wire, undefined, 5, 5);
  b.add(M.plain, new THREE.TorusGeometry(0.115, 0.0042, 5, 30), wire, trs([0, 0.2, 0.01], [0, 0.12, 0], [0.94, 1.05, 1]));
}
/** One strand of a twisted cord: round and round a line, `off` from the middle of it. */
class Strand extends THREE.CatmullRomCurve3 {
  private t = new THREE.Vector3(); private n = new THREE.Vector3();
  constructor(private along: THREE.Curve<THREE.Vector3>, private turns: number, private off: number, private from: number) { super(); }
  override getPoint(u: number, to = new THREE.Vector3()) {
    const { t, n } = this, a = u * this.turns * Math.PI * 2 + this.from; this.along.getPointAt(u, to); this.along.getTangentAt(u, t); n.crossVectors(t, OUT).normalize();
    return to.addScaledVector(n, Math.cos(a) * this.off).addScaledVector(t.cross(n).normalize(), Math.sin(a) * this.off);
  }
}
/** Never quite the way a noose's cord runs. */
const OUT = new THREE.Vector3(0.12, 0, 1);
/** A noose of bark cord in place of the wire, two strands twisted hard: tied round the pole, down to a slip knot with its end hanging out, and the loop, which two twigs hold open. `bitten`: a hare has gone off with the rest of it. */
function noose(b: Build, M: CampMats, bitten: boolean) {
  const twine = (at: V[], turns: number, closed = false, thick = 0.0042) => {
    const path = new THREE.CatmullRomCurve3(at.map((p) => new THREE.Vector3(...p)), closed);
    for (const half of [0, Math.PI]) {
      const strand = new Strand(path, turns, thick * 0.85, half);
      b.add(M.plain, new THREE.TubeGeometry(strand, Math.round(turns * 5.5), thick, 4, closed), half ? '#8f7b55' : '#b09a70');
    }
  };
  for (const x of [-0.009, 0.004]) b.add(M.plain, new THREE.TorusGeometry(0.0235, 0.006, 4, 10).rotateY(Math.PI / 2), '#a18c63', trs([x, 0.455, 0.026], [0, 0.12, 0]));
  if (bitten) { twine([[0, 0.435, 0.03], [0.006, 0.38, 0.034], [0.024, 0.335, 0.03], [0.02, 0.29, 0.036]], 5); for (let i = 0; i < 4; i++) b.log(M.plain, [0.02, 0.292, 0.036], [0.008 + i * 0.008, 0.268, 0.03 + (i % 2) * 0.012], 0.0016, '#b09a70', 0.0008, 3); return; }
  twine([[0, 0.435, 0.03], [0.004, 0.38, 0.024], [0, 0.322, 0.014]], 4);
  b.ball(M.plain, [0, 0.314, 0.014], [0.0125, 0.0145, 0.0125], '#a18c63', [0.3, 0.4, 0.2], 7, 0.2, 3); twine([[0.006, 0.312, 0.018], [0.03, 0.3, 0.03], [0.041, 0.266, 0.032]], 2, false, 0.0036);
  // It's heavier than wire and hangs a little out of round.
  twine(Array.from({ length: 12 }, (_, i): V => { const a = i / 12 * 6.2832; return [Math.sin(a) * (0.108 - 0.022 * Math.cos(a)), 0.196 + 0.118 * Math.cos(a), 0.012 + 0.012 * Math.sin(a * 2)]; }), 20, true);
  for (const s of [-1, 1]) bent(b, M.bark, [[s * 0.17, -0.03, 0.03], [s * 0.15, 0.1, 0.028], [s * 0.112, 0.19 + s * 0.02, 0.014]], [0.0055, 0.0045, 0.003], '#7a6c5c', undefined, 4, 4);
}
/** A hole cut in the ice: black water below a rim of wet blue ice, with the slush and chips that came out of it thrown round. `open`: or skinned over again. */
function iceHole(b: Build, M: CampMats, open: boolean, seed: number, size = HOLE) {
  if (M.ice) { const at = trs([0, 0, 0], [0, seed * 2.4, 0], [size / HOLE, size / HOLE, size / HOLE]); b.add(M.ice.set, onIce('rim'), 0xffffff, at).add(open ? M.ice.water : M.ice.set, onIce(open ? 'water' : 'skin'), 0xffffff, at); return; }
  const r = rand(seed * 11 + 3), rim = new THREE.TorusGeometry(size * 1.08, 0.028, 6, 32).rotateX(Math.PI / 2), p = rim.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), th = Math.atan2(z, x), k = 1 + 0.06 * sway(Math.cos(th) * 2, Math.sin(th) * 2, seed); p.setXYZ(i, x * k, p.getY(i) * 0.7, z * k); }
  rim.computeVertexNormals(); b.add(M.cut, rim, '#8fb0c0', trs([0, 0.012, 0])).ball(M.cut, [0, 0.004, 0], [size * 1.05, 0.01, size * 1.05], open ? '#16262b' : '#7f98a8', [0, 0, 0], 32);
  if (open) for (let i = 0; i < 5; i++) { const a = r() * 6.28, d = size * (0.55 + r() * 0.35); b.ball(M.cut, [Math.cos(a) * d, 0.013, Math.sin(a) * d], [0.02 + r() * 0.03, 0.006, 0.02 + r() * 0.02], '#9db4c0', [0, r() * 6, 0], 6, 0.15, i + 2); }
  for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = size * 1.25 + r() * r() * 0.3, k = 0.01 + r() * r() * 0.036; b.ball(M.snow, [Math.cos(a) * d, k * 0.25, Math.sin(a) * d], [k * 1.4, k * 0.8, k * 1.2], i % 4 ? '#e2eaf0' : '#b9ced9', [r(), r() * 6, r()], 6, 0.22, i + seed); }
}
function tipup(b: Build, M: CampMats, flag: boolean) {
  if (M.ice) { b.add(M.ice.set, onIce('sticks')).add(M.ice.set, onIce(flag ? 'up' : 'set')); return; }
  // Two sticks tied across the hole; a third one swings on them, its line down in the water and its flag out over the ice until something pulls.
  b.log(M.bark, [-0.44, 0.045, 0.02], [0.42, 0.05, -0.02], 0.021, WOOD, 0.017).log(M.bark, [0.02, 0.08, -0.34], [-0.02, 0.085, 0.33], 0.019, WOOD, 0.015); cord(b, M, [0, 0.066, 0], 0.028);
  const cloth = (mat: THREE.Material, at: V, rot: V) => { const g = new THREE.PlaneGeometry(1, 1, 8, 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getX(i) + 0.5, v = p.getY(i); p.setXYZ(i, t * 0.24, v * 0.16 * (1 - 0.15 * t) - 0.05 * t * t, 0.022 * Math.sin(t * 7) * t); } g.computeVertexNormals(); b.add(mat, g, FLAG, trs(at, rot)); };
  if (flag) { bent(b, M.wood, [[-0.02, 0.0, 0], [0, 0.3, 0.005], [0.015, 0.8, 0]], [0.011, 0.01, 0.006], '#c9b896', undefined, 6, 6); cloth(M.cloth, [0.015, 0.7, 0], [0, 0.4, 0]); b.log(M.plain, [-0.02, 0.01, 0], [-0.03, -0.1, 0], 0.0018, '#d8d5c8', 0.0018, 3); }
  else { bent(b, M.wood, [[-0.16, 0.05, -0.01], [0.1, 0.115, 0.012], [0.62, 0.14, 0.05]], [0.011, 0.01, 0.006], '#c9b896', undefined, 6, 6); 
    // Folded limp over the stick's end, both faces drawn.
    for (const side of [1, -1]) { const g = new THREE.PlaneGeometry(1, 1, 8, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getX(i) + 0.5, v = p.getY(i) * -2 * side; p.setXYZ(i, 0.42 + t * 0.24, 0.147 - 0.075 * Math.pow(Math.abs(v), 1.4) + 0.008 * Math.sin(t * 9 + v * 2) * Math.abs(v), 0.045 + v * 0.085 * (1 + 0.12 * Math.sin(t * 6))); } g.computeVertexNormals(); b.add(M.cut, g, FLAG); }
    b.log(M.plain, [-0.15, 0.052, -0.01], [-0.08, -0.1, 0], 0.0018, '#d8d5c8', 0.0018, 3); }
}
function gillnet(b: Build, M: CampMats, st: Structure, frozen: boolean) {
  if (M.ice) {
    b.add(M.ice.set, onIce(frozen ? 'netice' : 'net'));
    if (!frozen) for (const weed of (['weed1', 'weed2', 'weed3'] as const).slice(0, st.foul ?? 0)) b.add(M.ice.set, onIce(weed));
    return;
  }
  const n = 9, X = (i: number) => -1.7 + i * 0.425, Z = (x: number) => 0.13 * Math.sin((x + 1.7) * 2.35);
  for (const s of [-1, 1]) { b.log(M.bark, [s * 1.82, -1.2, 0], [s * 1.8, 0.4, 0.02], 0.028, WOOD, 0.022); cord(b, M, [s * 1.81, 0.16, 0.015], 0.036); }
  if (frozen) {
    // Set under the ice: a hole at either end with its stake, and the line going down.
    for (const s of [-1, 1]) { bent(b, M.plain, [[s * 1.8, 0.16, 0.02], [s * 1.74, 0.1, 0.03], [s * 1.66, -0.04, 0]], [0.006, 0.006, 0.006], '#8a8a72', undefined, 6, 4); }
    return;
  }
  // Floats of whittled wood along the head line, riding low; the meshes hang from it into the dark.
  for (let i = 0; i < n; i++) b.ball(M.cut, [X(i), 0.018, Z(X(i))], [0.075, 0.032, 0.034], i % 4 ? '#8f8068' : '#9c3a1a', [0, 0.3 * Math.cos(i * 2), 0.05 * Math.sin(i * 3)], 9);
  bent(b, M.plain, Array.from({ length: 14 }, (_, i): V => { const x = -1.8 + i * 3.6 / 13; return [x, i === 0 || i === 13 ? 0.16 : 0.012 + 0.012 * Math.sin(i * 2.1), Z(x)]; }), [0.006, 0.006], '#77806c', undefined, 40, 4);
  const at = (i: number, j: number): V => { const x = -1.7 + i * 0.1; return [x, -0.01 - j * 0.09, Z(x) + 0.05 * Math.sin(j * 0.8 + x * 2)]; };
  for (let j = 0; j < 6; j++) for (let i = j % 2; i < 34; i += 2) for (const s of [-1, 1]) if (i + s >= 0 && i + s <= 34) b.log(M.plain, at(i, j), at(i + s, j + 1), 0.0026, '#66705f', 0.0026, 3);
  for (let i = 0; i < Math.min(3, st.foul ?? 0) * 7; i++) { const x = -1.6 + ((i * 0.77) % 3.2), g = new THREE.PlaneGeometry(0.05 + (i % 3) * 0.02, 0.32, 1, 5), p = g.attributes.position; for (let k = 0; k < p.count; k++) p.setZ(k, 0.05 * Math.sin(p.getY(k) * 14 + i)); g.computeVertexNormals(); b.add(M.cloth, g, i % 2 ? '#4c5a2a' : '#5e5a2c', trs([x, 0.012, Z(x) + 0.03 * Math.sin(i * 3)], [-1.45, i * 1.9, 0])); }
}
/** Gentle bumps, the same every time: about -1 to 1. */
const sway = (x: number, y: number, k: number) => 0.5 * Math.sin(x * 2.1 + y * 1.3 + k) + 0.3 * Math.sin(x * 4.7 - y * 3.9 + k * 2.3) + 0.2 * Math.sin(x * 9.1 + y * 8.3 - k * 1.7);
/**
 * Snow lying on a sloping roof, over the four-sided patch from `o` along `u` and `v`, `v` down the slope: humped where it's lain, slumped toward the eaves. Rings from its middle out to where it
 * ends, a wandering line with its corners gone, and then round its lip and in under it: so its edge is as thick as it is. It runs on under what lies along the ridge, at the top.
 */
function snowOn(b: Build, M: CampMats, o: V, u: V, v: V, up: V, depth: number, seed: number, N = 84) {
  const U = Math.hypot(...u), W = Math.hypot(...v), In = [0, 0.22, 0.42, 0.6, 0.74, 0.84, 0.91, 0.96, 1], Lip = [-0.6, -1.25, -1.9], R = In.length + Lip.length, pos = new Float32Array(R * (N + 1) * 3), col = new Float32Array(pos.length), ix: number[] = [], round = 2 * (U + W);
  for (let n = 0; n <= N; n++) {
    // Once round the patch's sides at one pace, drawn in to a rounded corner.
    let q = (n % N) / N * round, x = 0, y = 0; if (q < U) { x = q; } else if ((q -= U) < W) { x = U; y = q; } else if ((q -= W) < U) { x = U - q; y = W; } else y = W - (q - U);
    const a = (x / U - 0.5) * 2, c = (y / W - 0.5) * 2, k = (Math.abs(a) ** 5 + Math.abs(c) ** 5) ** -0.2, X = a * k * U / 2, Y = c * k * W / 2, far = Math.hypot(X, Y), low = ease(0, 0.4, y), cut = low * (0.09 + 0.12 * sway(x * 1.5, y * 1.5, seed) + 0.045 * sway(x * 4.1, y * 3.7, seed + 8)) * (y > W - 0.01 ? 0.7 : 1), out = (far - cut) / far;
    for (let r = 0; r < R; r++) {
      const lip = r >= In.length ? Lip[r - In.length] : 0, f = (r < In.length ? In[r] : 1) * out, px = U / 2 + X * f, py = W / 2 + Y * f, t = clamp(py / W);
      const H = Math.max(0.05, depth * (0.88 + 0.22 * sway(px, py, seed + 3) + 0.3 * t) + 0.04 * sway(px * 2.2, py * 1.6, seed + 6) + 0.012 * sway(px * 6.1, py * 5.3, seed + 9)), e = clamp((1 - (r < In.length ? In[r] : 1)) * far * out / (0.1 + 0.55 * H)), h = lip ? H * (0.48 + 0.6 * Math.sin(lip)) : H * (0.48 + 0.52 * Math.sqrt(e * (2 - e))), back = lip ? (1 - Math.cos(lip)) * 0.42 * H / far : 0;
      const S = (px - X * back) / U, T = (py - Y * back) / W; for (let d = 0; d < 3; d++) pos[(r * (N + 1) + n) * 3 + d] = o[d] + u[d] * S + v[d] * T + up[d] * h - (d === 1 ? 0.25 * H * (1 - e) * low : 0);
      const old = lip ? 1 : ease(0.5, 0, e) * 0.5; for (let d = 0; d < 3; d++) col[(r * (N + 1) + n) * 3 + d] = [0.72, 0.77, 0.85][d] * (1 - [0.30, 0.26, 0.20][d] * old); // (its edge lies in its own shade, and in the sky's)
      if (r && n) { const i = r * (N + 1) + n, w = i - N - 1; ix.push(w - 1, i - 1, w, w, i - 1, i); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const turned = (u[1] * v[2] - u[2] * v[1]) * up[0] + (u[2] * v[0] - u[0] * v[2]) * up[1] + (u[0] * v[1] - u[1] * v[0]) * up[2] > 0; if (!turned) for (let i = 0; i < ix.length; i += 3) { const k = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = k; }
  g.setIndex(ix); g.computeVertexNormals(); const nm = g.attributes.normal; for (let r = 0; r < R; r++) { const i = r * (N + 1), l = i + N, c = [0, 1, 2].map((d) => nm.getComponent(i, d) + nm.getComponent(l, d)), q = Math.hypot(...c) || 1; nm.setXYZ(i, c[0] / q, c[1] / q, c[2] / q); nm.setXYZ(l, c[0] / q, c[1] / q, c[2] / q); }
  b.add(M.snow, g, SNOW);
}
/** How near a place is to the middle of the cushion it's on, 1 to 0: one to each square of a grid, more or less. */
function cushions(x: number, y: number, k: number): number {
  const i = Math.floor(x), j = Math.floor(y), dice = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); }; let far = 9;
  for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) far = Math.min(far, Math.hypot(i + p + 0.2 + 0.6 * dice(i + p, j + q) - x, j + q + 0.2 + 0.6 * dice(j + q + 31, i + p) - y) / (0.8 + 0.4 * dice(i + p + 7, j + q + 5))); return clamp(1 - far);
}
/**
 * Snow clinging to an A-frame's boughs, over its ridge and down both sides in one: deepest along the ridge, thin and lumpy further down, where it has let go in places and slid, and broken off ragged
 * before the eaves. Where there's none the sheet runs under the boughs, so that they are its edge. `w` and `top`: half the width of the roof and its height; `full`: 1 to 3, how long it has snowed.
 */
function clung(b: Build, M: CampMats, w: number, top: number, z0: number, z1: number, depth: number, full: number, seed: number) {
  const W = Math.hypot(w, top), sx = w / W, sy = top / W, nt = 34, nz = 64, A = nt * 2 + 1, L = z0 - z1, pos: number[] = [], col: number[] = [], on: boolean[] = [], ix: number[] = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i < A; i++) {
    const a = (i - nt) / nt, y = Math.abs(a) ** 1.25 * W * 0.98, s = Math.sign(a), x = j / nz * L, k = seed + s * 5, far = y / W;
    // It lies in cushions, each on a bough or two and longer down the slope than across; up by the ridge they've run together into one. Between those lower down the boughs show.
    const on_ = cushions(x / 0.25, y / 0.38, k), low = (W * (0.34 + 0.16 * full) + 0.3 * sway(x * 1.3, 0, k) + 0.16 * sway(x * 3.9, 2, k + 1) - y) / 0.6, slid = 0.62 * sway(x * 1.5, y * 0.8, k + 2) + 0.38 * sway(x * 4.4, y * 2.6, k + 3) + 0.5 + 0.12 * full - 0.75 * far, near = Math.min(x, L - x) + 0.02 + 0.07 * sway(y * 3.3, x > L / 2 ? 1 : 0, k + 4);
    const e = clamp(Math.min(0.9 * Math.min(low, slid * 1.6) + 1.5 * (on_ - 0.45), near / 0.16) / 0.9), n = sway(x * 2.3, y * 2.1, k + 6), m = sway(x * 6.7, y * 5.9, k + 7);
    const up = e > 0 ? 0.08 + (0.06 + depth * (1.15 - 0.7 * far)) * Math.sqrt(e * (2 - e)) * (0.72 + 0.5 * on_ + 0.3 * n + 0.15 * m) : -0.06, g = a * W / Math.hypot(a * W, 0.16), o = Math.hypot(g * sy, sx + (1 - Math.abs(g)) * (1 - sx)), crest = 0.1 * Math.exp(-((y / 0.22) ** 2));
    pos.push(s * y * sx + g * sy / o * up, top - y * sy + (sx + (1 - Math.abs(g)) * (1 - sx)) / o * up + crest, z0 - x);
    const old = 0.95 * (1 - e) ** 1.4 + 0.3 * clamp(-n) + 0.35 * clamp(0.7 - on_); on.push(e > 0); col.push(0.72 * (1 - 0.3 * old), 0.77 * (1 - 0.26 * old), 0.85 * (1 - 0.2 * old)); // (its edge is in its own shade)
    if (i && j) { const q = j * A + i; if (on[q] || on[q - 1] || on[q - A] || on[q - A - 1]) ix.push(q - A - 1, q - A, q - 1, q - A, q, q - 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(ix); g.computeVertexNormals(); b.add(M.snow, g, SNOW);
}
/**
 * One slope of a cabin's roof of moss and turf, a hand thick over its poles: `at` is a place on it (0 at the ridge to 1 at the eaves, and z), `face` the way out of it. It runs from `from` down
 * and from `z0` back to `z1`, its edges rounded and hanging a little ragged, with the earth showing where it's cut.
 */
function sod(b: Build, M: CampMats, at: (t: number, z: number) => V, face: V, z0: number, z1: number, seed: number, from = 0) {
  const nu = 18, nv = 34, w = nv + 1, pos: number[] = [], uv: number[] = [], col: number[] = [], ix: number[] = [];
  // Down the slope, and at its foot over the edge and back in under it; the same at each end.
  for (let i = 0; i <= nu + 2; i++) for (let j = 0; j <= nv; j++) {
    const over = Math.max(0, i - nu), t = from + (1 - from) * Math.min(i, nu) / nu, v = clamp((j - 1) / (nv - 2)), side = j === 0 || j === nv, z = z0 + (z1 - z0) * v, d = Math.min(1 - t, t - from + (from ? 0 : 9)) * 3, q = Math.min(v, 1 - v) * Math.abs(z1 - z0);
    const lump = sway(t * 6, z * 1.9, seed) * 0.024 + sway(t * 17, z * 5.3, seed + 3) * 0.012, round = Math.sqrt(clamp(d / 0.3) * (2 - clamp(d / 0.3))) * Math.sqrt(clamp(q / 0.25 + 0.2) * (2 - clamp(q / 0.25 + 0.2)));
    const h = over || side ? (over === 2 ? -0.09 : -0.06 + 0.03 * sway(t * 23, z * 7, seed + 7)) : 0.045 + 0.07 * round + lump, out = over ? (over === 1 ? 0.012 : -0.03) : 0, [x, y, zz] = at(t + out, z + (side ? 0 : 0.03 * sway(t * 15, j < nv / 2 ? 1 : 4, seed + 5) * (q < 0.05 ? 1 : 0)));
    const edge = over || side ? 1 : 0, old = clamp(0.5 + 0.7 * sway(t * 5, z * 1.3, seed + 11)), k = (edge ? 0.34 : 0.86 + 0.2 * sway(t * 9, z * 3, seed + 13)) * (0.8 + 0.2 * round);
    const top = i === 0 && !from; pos.push(top ? -Math.sign(face[0]) * 0.02 : x + face[0] * h, y + (top ? h : face[1] * h), zz); uv.push(0, 0); col.push(k * mix(0.92, 1.22, old), k * mix(1.02, 0.98, old), k * mix(0.8, 0.66, old));
  }
  const turn = face[0] < 0; for (let i = 0; i < nu + 2; i++) for (let j = 0; j < nv; j++) { const a = i * w + j, c = a + w; if (!turn) ix.push(a, c, a + 1, a + 1, c, c + 1); else ix.push(a, a + 1, c, a + 1, c + 1, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); g.computeVertexNormals(); b.add(M.sod, g);
}
/** What grows on it: the meadow's own grasses, gone to straw, in clumps with moss between them, thick along the ridge and hanging over the eaves. `down`: which way the slope falls. Needs `laidReady`. */
function tufts(b: Build, M: CampMats, at: (t: number, z: number) => V, down: number, z0: number, z1: number, seed: number, n = 150) {
  if (!M.laid) return; const r = rand(seed * 7 + 3), long = Math.abs(z1 - z0);
  const kinds = ['fescue', 'grass', 'plumes'].map((k) => { const g = level(plant(k)), run = (g.userData.runs as [number, number][])[0]; return { g, ix: Array.from(g.index!.array.slice(run[0], run[0] + run[1])) }; });
  for (let i = 0, tries = 0; i < n && tries < n * 6; tries++) {
    const t = i % 5 === 0 ? 0.97 + 0.025 * r() : i % 5 === 1 ? r() * 0.07 : r() * 0.95, v = r(), here = 0.5 + 0.5 * sway(t * 4.2, v * long * 1.15, seed + 21), edge = t > 0.96 || t < 0.07; if (!edge && here + 0.35 * (r() - 0.5) < 0.5) continue; i++;
    const [x, y, z] = at(t, z0 + (z1 - z0) * (0.03 + 0.94 * v)), which = r() < 0.72 ? 0 : r() < 0.75 ? 1 : 2, { g: from, ix } = kinds[which], s = (0.34 + 0.42 * r() * here + (edge ? 0.1 : 0)) * (which === 2 ? 0.75 : 1), g = new THREE.BufferGeometry(), old = r();
    for (const k of ['position', 'uv', 'color']) g.setAttribute(k, from.attributes[k].clone()); g.setIndex(ix.slice()); const c = g.attributes.color, N = new Float32Array(c.count * 3), tone = 0.78 + 0.34 * r(), tint = old < 0.55 ? [0.76, 0.6, 0.3] : old < 0.8 ? [0.5, 0.48, 0.2] : [0.68, 0.45, 0.2];
    for (let j = 0; j < c.count; j++) { N[j * 3 + 1] = 1; c.setXYZ(j, c.getX(j) * tone * tint[0], c.getY(j) * tone * tint[1], c.getZ(j) * tone * tint[2]); }
    g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.applyMatrix4(new THREE.Matrix4().makeScale(s, s * (1.05 + 0.75 * r()), s).premultiply(new THREE.Matrix4().makeRotationY(r() * 6.283)).premultiply(new THREE.Matrix4().makeRotationZ(-down * (t > 0.96 ? 0.55 + 0.4 * r() : 0.12 + 0.12 * r()))).premultiply(new THREE.Matrix4().makeTranslation(x, y + 0.07, z)));
    b.add(M.laid.grass, g);
  }
}
/** How far a tile of the boughs' picture goes, and a row of them (metres), as in ../art/blender/thatch.py. */
const TILE = 1.5, ROW = 0.25;
/**
 * A slope laid with boughs, tips down: `o` is the middle of its top edge, `u` runs along that edge and `v` down the slope, `up` is out of it, and `wide` is how much wider it is at its foot. Every row
 * stands a little proud of the one below. `within`: the side you see from inside, flat and gone brown. `worn`: some have slipped, and it's thin and dark there, down to the poles.
 */
function boughs(b: Build, M: CampMats, o: V, u: V, v: V, up: V, seed: number, within = false, wide = 1, worn = false) {
  const U = Math.hypot(...u) * Math.max(1, wide), W = Math.hypot(...v), rows = Math.max(1, Math.round(W / ROW)), nu = within ? 6 : Math.max(4, Math.round(U / 0.24)), pos: number[] = [], uv: number[] = [], col: number[] = [], ix: number[] = [], w = nu + 1, turn = ((u[1] * v[2] - u[2] * v[1]) * up[0] + (u[2] * v[0] - u[0] * v[2]) * up[1] + (u[0] * v[1] - u[1] * v[0]) * up[2]) < 0;
  const line = (t: number, lift: number, dark: number) => { for (let i = 0; i < w; i++) {
    const s = (i / nu - 0.5) * (1 + (wide - 1) * t), x = s * U / Math.max(1, wide), y = t * W, n = sway(x * 3, y * 2, seed), thin = worn ? clamp((sway(x * 2.1, y * 1.5, seed + 31) + 0.45 * sway(x * 5.7, y * 3.1, seed + 33) - 0.22) / 0.3) : 0, h = within ? 0 : lift + 0.022 * n - 0.17 * thin, d = within ? 0 : 0.035 * sway(x * 5.3, y * 7, seed + 5), T = t + d / W, k = dark * (0.88 + 0.16 * sway(x * 1.1, y * 1.4, seed + 9)) * (1 - 0.72 * thin);
    pos.push(o[0] + u[0] * s + v[0] * T + up[0] * h, o[1] + u[1] * s + v[1] * T + up[1] * h, o[2] + u[2] * s + v[2] * T + up[2] * h); uv.push((x + seed * 0.37) / TILE, -y / TILE);
    if (within) col.push(k * 1.12, k * 0.96, k * 0.68); else col.push(k * 1.22, k * 1.1, k * 0.86);
  } };
  if (within) for (let j = 0; j <= 6; j++) line(j / 6, 0, 0.8); else for (let j = 0; j < rows; j++) { line(j / rows, 0.02, 0.78); line((j + 1.12) / rows, 0.075, 1.12); }
  const lines = pos.length / 3 / w; for (let j = 0; j < lines - 1; j++) for (let i = 0; i < nu; i++) { const a = j * w + i, c = a + w; if (turn) ix.push(a, c, a + 1, a + 1, c, c + 1); else ix.push(a, a + 1, c, a + 1, c + 1, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); g.computeVertexNormals(); b.add(M.thatch, g);
}
/** Boughs thrown over a rounded heap from its crown down one side (`s`), row over row, sunk out of sight in places so the leaves show between: `on` is the heap's surface, `u` 0 at the crown and 1 at its foot, `t` back along it. */
function laidOver(b: Build, M: CampMats, on: (u: number, t: number) => V, mid: V, s: number, len: number, seed: number) {
  const nt = 26, rows = 6, reach = 0.86, down = 1.9, pos: number[] = [], uv: number[] = [], col: number[] = [], ix: number[] = [], w = nt + 1;
  const bareAt = (T: number, u: number) => clamp((sway(T * 6.5, u * 5, seed) + 0.5 * sway(T * 15, u * 13, seed + 1) + u * 0.4 - 0.5) / 0.35);
  const line = (u: number, lift: number, dark: number) => { for (let i = 0; i <= nt; i++) {
    const T = -0.02 + 0.95 * i / nt, U = clamp(u + 0.05 * sway(T * 9, u * 6, seed + 5)), p = on(U, clamp(T)), z = p[2] - Math.min(0, T) * len, x0 = p[0] - mid[0], y0 = p[1] - mid[1], n = Math.hypot(x0, y0) || 1, bare = bareAt(T, u), h = lift * (1 - bare) - 0.05 * bare + 0.03 * sway(T * 12, u * 9, seed + 3), k = dark * (0.86 + 0.2 * sway(T * 5, u * 4, seed + 9)), old = clamp(sway(T * 8, u * 7, seed + 12) * 2 - 0.6);
    pos.push(p[0] + x0 / n * h, p[1] + y0 / n * h, z); uv.push((T * len + seed * 0.37) / TILE, -u * down / TILE); col.push(k * (1.04 + 0.5 * old), k * 0.95, k * (0.74 - 0.2 * old));
  } };
  for (let j = 0; j < rows; j++) { line(j / rows * reach, 0.025, 0.72); line((j + 1.15) / rows * reach, 0.085, 1.14); }
  for (let j = 0; j < rows * 2 - 1; j++) for (let i = 0; i < nt; i++) { const a = j * w + i, c = a + w; if (s > 0) ix.push(a, c, a + 1, a + 1, c, c + 1); else ix.push(a, a + 1, c, a + 1, c + 1, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); g.computeVertexNormals(); b.add(M.thatch, g);
  // Each row ends in tips, lying over the next.
  const P: number[] = [], Q: number[] = [], C: number[] = [], N: number[] = [], K: number[] = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i <= nt; i++) {
    const T = clamp(-0.02 + 0.95 * i / nt), top = (j + 0.95) / rows * reach + 0.05 * sway(T * 9, j, seed + 5), k = 0.86 + 0.22 * sway(T * 5, j * 1.3, seed + 9), base = P.length / 3;
    for (const e of [0, 1]) { const p = on(clamp(top + e * (0.1 + 0.03 * sway(T * 23, j, seed))), T), x0 = p[0] - mid[0], y0 = p[1] - mid[1], n = Math.hypot(x0, y0) || 1, h = 0.09 + 0.03 * e + 0.03 * sway(T * 12, top * 9, seed + 3); P.push(p[0] + x0 / n * h, p[1] + y0 / n * h, p[2]); Q.push((T * len + j * 0.43 + seed * 0.61) / TILE, 1 - e); N.push(x0 / n, y0 / n, 0); const c = k * (e ? 1.15 : 0.8); C.push(c * 1.1, c, c * 0.78); }
    if (i && bareAt(T, top) < 0.75) K.push(base - 2, base - 1, base, base, base - 1, base + 1);
  }
  const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); f.setAttribute('uv', new THREE.Float32BufferAttribute(Q, 2)); f.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); f.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); f.setIndex(K); b.add(M.eaves, f);
  // The heap is a hand deep, and shows it round the door: a lumpy roll of packed boughs along the cut edge.
  const lip = 22, ring = 7, L: number[] = [], M2: number[] = [], D: number[] = [], I: number[] = [];
  for (let i = 0; i <= lip; i++) { const u = i / lip * 0.97, p = on(u, 0.012), x0 = p[0] - mid[0], y0 = p[1] - mid[1], n = Math.hypot(x0, y0) || 1, fat = 0.1 + 0.035 * sway(u * 11, 2, seed + 21) + 0.05 * u;
    for (let k = 0; k <= ring; k++) { const a = k / ring * 6.283, r = fat * (1 + 0.28 * sway(u * 17, (k % ring) * 1.9, seed + 23)), o = 0.035 + Math.cos(a) * r * 0.75, f = Math.sin(a) * r, t = 0.5 + 0.28 * Math.cos(a) + 0.2 * sway(u * 13, (k % ring) * 2.3, seed + 25); L.push(p[0] + x0 / n * o, p[1] + y0 / n * o, p[2] + f); M2.push(u * down / TILE, a * 0.13 / TILE + seed * 0.3); D.push(t * 1.12, t, t * 0.78); } }
  for (let i = 0; i < lip; i++) for (let k = 0; k < ring; k++) { const a = i * (ring + 1) + k, c = a + ring + 1; if (s > 0) I.push(a, c, a + 1, a + 1, c, c + 1); else I.push(a, a + 1, c, a + 1, c + 1, c); }
  const roll = new THREE.BufferGeometry(); roll.setAttribute('position', new THREE.Float32BufferAttribute(L, 3)); roll.setAttribute('uv', new THREE.Float32BufferAttribute(M2, 2)); roll.setAttribute('color', new THREE.Float32BufferAttribute(D, 3)); roll.setIndex(I); roll.computeVertexNormals(); b.add(M.thatch, roll);
  // Loose tips over the brow of the door, and along the lowest row.
  for (let i = 0; i < 5; i++) { const at = (k: number): V => { const p = on(0.02 + k * 0.17, 0); return [p[0] * 1.05, p[1] * 1.05 + 0.02, p[2] + 0.1]; }, p = at(i), q = at(i + 1); fringe(b, M, p, q, [s * 0.05, -0.16, 0.1], [s * 0.3, 0.3, 0.9], seed + i, 0.95); }
  for (let i = 0; i < 6; i++) { const at = (k: number): V => { const p = on(reach * 0.93 + 0.04 * sway(k * 2, 1, seed), k / 6 * 0.92); return [p[0] * 1.05, p[1] + 0.05, p[2]]; }, p = at(i), q = at(i + 1); if (sway(i * 1.7, 3, seed) < 0.35) fringe(b, M, p, q, [s * 0.09, -0.2, 0], [s * 0.8, 0.6, 0], seed + i + 9, 0.95); }
}
/** A fringe of bough tips along a line, `drop` its reach and the way it hangs; `out` is the way it faces, and takes the snow unless it's kept `dry` under a roof. */
function fringe(b: Build, M: CampMats, from: V, to: V, drop: V, out: V, seed: number, k = 1, dry = false) {
  const L = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]), n = Math.max(2, Math.round(L / 0.4)), pos: number[] = [], uv: number[] = [], nor: number[] = [], col: number[] = [], ix: number[] = [];
  for (let i = 0; i <= n; i++) for (const e of [0, 1]) { const s = i / n, q = 0.03 * sway(s * L * 4, e, seed) * e, c = k * (e ? 1.1 : 0.7); for (let d = 0; d < 3; d++) pos.push(from[d] + (to[d] - from[d]) * s + drop[d] * e + out[d] * q); uv.push((s * L + seed * 0.61) / TILE, 1 - e); nor.push(...(dry ? out.map((x) => -x) : out)); col.push(c * 1.04, c * 0.95, c * 0.74); }
  const turn = ((to[1] - from[1]) * drop[2] - (to[2] - from[2]) * drop[1]) * out[0] + ((to[2] - from[2]) * drop[0] - (to[0] - from[0]) * drop[2]) * out[1] + ((to[0] - from[0]) * drop[1] - (to[1] - from[1]) * drop[0]) * out[2] > 0;
  for (let i = 0; i < n; i++) { const a = i * 2; if (turn === dry) ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); else ix.push(a, a + 2, a + 1, a + 2, a + 3, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); b.add(M.eaves, g);
}
/** Whole boughs laid up on a slope or a wall, seen from beneath: `foot` and `top` are its lower and upper edges, each from end to end, `out` the way it faces; `across` lengths of them side by side, tips down, some gone brown. Needs `laidReady`. */
export function boughWall(b: Build, M: CampMats, foot: [V, V], top: [V, V], out: V, seed: number, across: number, k = 1) {
  const n = v3(out).normalize(), at = (f: number, d: number) => v3(top[0]).lerp(v3(top[1]), f).lerp(v3(foot[0]).lerp(v3(foot[1]), f), d), r = rand(seed * 17 + 3);
  for (let i = 0; i < across; i++) for (const [d0, d1] of [[0.4, 1.02], [-0.03, 0.62]]) { // the lower ones first, the upper lapped over them
    const g = laid('bed'), p = g.attributes.position, N = g.attributes.normal, c = g.attributes.color, turn = r() < 0.5 ? -1 : 1, f0 = (i - 0.12 + 0.1 * r()) / across, f1 = (i + 1.12 - 0.1 * r()) / across, tone = k * (0.8 + 0.35 * r()), old = r() < 0.4 ? 0.55 : 0.15 * r(), mid = at((f0 + f1) / 2, (d0 + d1) / 2), X = at(f1, (d0 + d1) / 2).sub(at(f0, (d0 + d1) / 2)).normalize(), Z = at((f0 + f1) / 2, d1).sub(mid).normalize();
    for (let j = 0; j < p.count; j++) {
      const q = at(clamp(mix(f0, f1, clamp(p.getX(j) * turn / BED[0] + 0.5))), clamp(mix(d0, d1, p.getZ(j) / BED[1] + 0.5))).addScaledVector(n, p.getY(j) * 0.6 - 0.05), m = X.clone().multiplyScalar(N.getX(j) * turn).addScaledVector(n, N.getY(j)).addScaledVector(Z, N.getZ(j)).normalize();
      p.setXYZ(j, q.x, q.y, q.z); N.setXYZ(j, m.x, m.y, m.z); c.setXYZ(j, c.getX(j) * tone * (1 + 0.5 * old), c.getY(j) * tone * (1 - 0.12 * old), c.getZ(j) * tone * (1 - 0.35 * old)); g.attributes.uv.setX(j, g.attributes.uv.getX(j) + DRY);
    }
    b.add(M.laid!.boughs, g);
  }
}
/** How many corners each bough on the roofs has: they come one after another, each on its own. */
const SPRIG = 12;
/** Those of an A-frame's boughs that are on by the time it's covered this high (metres): laid from the ground up, each whole, so that where they end they end in boughs, not in a line. */
export function boughsTo(name: 'aframe' | 'aframemore', high: number): THREE.BufferGeometry {
  const g = laid(name), p = g.attributes.position, ix = g.index!, keep: number[] = [], on: boolean[] = [];
  for (let k = 0; k * SPRIG < p.count; k++) { let top = -9; for (let i = 0; i < SPRIG; i++) top = Math.max(top, p.getY(k * SPRIG + i)); on.push(top < high); }
  for (let i = 0; i < ix.count; i += 3) if (on[Math.floor(ix.getX(i) / SPRIG)]) keep.push(ix.getX(i), ix.getX(i + 1), ix.getX(i + 2));
  g.setIndex(keep); const n = g.toNonIndexed(); g.dispose(); return n;
}
/**
 * Boughs laid up one side (`s`) of a debris hut's ribs, tips down, from the ground to `f` of the way up: an A-frame's own, one by one, each turned to the slope it's on and smaller where that's short.
 * `rib`: the top and the foot of the slope, this far back (0 to 1).
 */
function boughsUp(b: Build, M: CampMats, rib: (t: number) => [V, V], s: number, f: number, len: number, seed: number) {
  const g = laid('aframe'), p = g.attributes.position, N = g.attributes.normal, c = g.attributes.color, uv = g.attributes.uv, tri = g.index!, r = rand(seed * 13 + 7 * s), A = BODY.aframe, sl = Math.hypot(A.half, 2.35);
  const from = { down: v3([s * A.half / sl, -2.35 / sl, 0]), out: v3([s * 2.35 / sl, A.half / sl, 0]) }, mine: number[] = [], P: number[] = [], Q: number[] = [], U: number[] = [], C: number[] = [], X: number[] = [], mid = new THREE.Vector3(), q = new THREE.Vector3();
  for (let k = 0; k * SPRIG < p.count; k++) if (p.getX(k * SPRIG) * s > 0.3) mine.push(k);
  for (let t = 0.03; t < 0.97; t += 0.15 / len) {
    const [top, foot] = rib(t).map(v3), long = top.distanceTo(foot), down = foot.clone().sub(top).divideScalar(long), out = v3([s * -down.y, s * down.x, 0]), size = clamp(long / 1.5, 0.45, 0.8);
    for (let up = (0.3 + 0.2 * r()) * size, row = 0; !row || up < f * long - 0.12 * size; up += 0.34 * size, row++) {
      const k = mine[Math.floor(r() * mine.length)], z = top.z + (r() - 0.5) * 0.2, tone = 0.85 + 0.3 * r(); mid.set(0, 0, 0); for (let i = 0; i < SPRIG; i++) mid.add(q.fromBufferAttribute(p, k * SPRIG + i)); mid.divideScalar(SPRIG);
      const turn = (v: THREE.Vector3, k: number) => { const d = v.dot(from.down) * k, o = v.dot(from.out) * k, a = v.z * k; return v.copy(down).multiplyScalar(d).addScaledVector(out, o).setZ(a); }, base = P.length / 3;
      for (let i = 0; i < SPRIG; i++) {
        const j = k * SPRIG + i; turn(q.fromBufferAttribute(p, j).sub(mid), size).addScaledVector(foot, 1).addScaledVector(down, -up).addScaledVector(out, 0.05 + 0.012 * row); P.push(q.x, Math.max(0.01, q.y), q.z + z - foot.z);
        turn(q.fromBufferAttribute(N, j), 1).normalize(); Q.push(q.x, q.y, q.z); U.push(uv.getX(j), uv.getY(j)); C.push(Math.min(1, c.getX(j) * tone), Math.min(1, c.getY(j) * tone), Math.min(1, c.getZ(j) * tone));
      }
      for (let i = 0; i < tri.count; i++) if (Math.floor(tri.getX(i) / SPRIG) === k) X.push(tri.getX(i) - k * SPRIG + base);
    }
  }
  const o = new THREE.BufferGeometry(); for (const [name, a, n] of [['position', P, 3], ['normal', Q, 3], ['uv', U, 2], ['color', C, 3]] as const) o.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
  o.setIndex(X); g.dispose(); b.add(M.laid!.boughs, o);
}
/** How wide and long the bed built in Blender is, and how high the pad under it. */
const BED = [1.5, 1.9, 0.16] as const;
/** Spruce boughs laid for a bed, `w` by `l`, humped in the middle, `high` at the most; `lie` is how high the ground is there. With something lying flat on them they're pressed down to less than `under`; and nothing of it comes above `lid` (a roof that slopes down over it). `down`: it's on the ground, and its tips hang to it all round. */
export function boughBed(b: Build, M: CampMats, w: number, l: number, seed: number, high = 0.12, at: V = [0, 0, 0], lie: (x: number, z: number) => number = () => 0, under = 0, lid: (x: number, z: number) => number = () => Infinity, down = false) {
  // (Whole boughs lie out over the edge of the pad, or it would end in a clean cut.)
  const nu = 12, nv = 18, drawn = !M.laid ? 0 : down ? 0.4 : 0.3, short = !M.laid ? 0 : down ? 0.55 : 0.2, g = new THREE.PlaneGeometry(w - drawn, l - short, nu, nv).rotateX(-Math.PI / 2), p = g.attributes.position, uv = g.attributes.uv, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), u = Math.abs(x / (w - drawn) * 2), v = Math.abs(z / (l - short) * 2), e = Math.max(0, (1 - u ** 4) * (1 - v ** 8)), rag = 0.05 * sway(x * 7, z * 6, seed), c = 1 / Math.max(1, (u ** 3.5 + v ** 5) ** 0.25), X = at[0] + x * c + rag * u ** 3 * Math.sign(x), Z = at[2] + z * c + rag * v ** 6 * Math.sign(z), foot = 1 - Math.min(1, e / 0.2), k = 0.75 + 0.6 * e + 0.16 * sway(x * 5, z * 4, seed + 2);
    p.setXYZ(i, X, Math.min(lid(X, Z), at[1] + lie(X, Z) + 0.012 - (at[1] + 0.05) * foot * foot + (under ? Math.min(high, under - 0.015) : high) * Math.sqrt(e) * (0.8 + 0.2 * sway(x * 6, z * 5, seed + 4))), Z); uv.setXY(i, (x + seed * 0.37) / TILE * 1.25, -z / TILE * 1.25); col.set([k * 1.05, k * 0.95, k * 0.72], i * 3);
  }
  // Wound the other way about, since it lies under a roof: no snow is drawn on a back face.
  const ix = g.index!.array; for (let i = 0; i < ix.length; i += 3) { const k = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = k; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); b.add(M.thatch, g);
  // Whole boughs over it, longer or shorter to fit: on a bed wider than it's long (across a lean-to) two lengths side by side, so their tips and not their bare sides show at its open front. On the ground they're bent down to it, for you look in under them.
  if (M.laid) {
    const n = w > l ? 2 : 1;
    for (let j = 0; j < n; j++) {
      const off = (j + 0.5 - n / 2) * w / n * 0.88, bed = laid('bed'), q = bed.applyMatrix4(new THREE.Matrix4().makeScale(w / n * (n > 1 ? 1.3 : 1) / BED[0], high / BED[2], l / BED[1]).premultiply(new THREE.Matrix4().makeRotationY(j * Math.PI))).attributes;
      for (let i = 0; i < q.position.count; i++) { const x = at[0] + off + q.position.getX(i), z = at[2] + q.position.getZ(i), sag = down ? Math.max(ease(l / 2 - 0.38, l / 2 - 0.02, Math.abs(z - at[2])), ease(w / 2 - 0.25, w / 2 + 0.12, Math.abs(x - at[0]))) : 0, y = q.position.getY(i) * (1 - 0.3 * sag) - (0.045 + at[1]) * sag + 0.012 * j; q.position.setXYZ(i, x, Math.min(lid(x, z), at[1] + lie(x, z) + (under ? under * (1 - Math.exp(-y / under)) : y)), z); q.uv.setX(i, q.uv.getX(i) + DRY); }
      b.add(M.laid.boughs, bed);
    }
    return;
  }
  // Tips sticking out all round, a few short lengths to a side.
  for (const [a, c, d, out, n] of [[[-w / 2, -l / 2], [-w / 2, l / 2], [-1, 0], w, 4], [[w / 2, l / 2], [w / 2, -l / 2], [1, 0], w, 4], [[w / 2, -l / 2], [-w / 2, -l / 2], [0, -1], l, 2], [[-w / 2, l / 2], [w / 2, l / 2], [0, 1], l, 2]] as [number[], number[], number[], number, number][]) for (let i = 0; i < n; i++) {
    const s = (j: number): V => { const t = j / n, x = at[0] + a[0] + (c[0] - a[0]) * t - d[0] * 0.09, z = at[2] + a[1] + (c[1] - a[1]) * t - d[1] * 0.09; return [x, at[1] + lie(x, z) + 0.055 + 0.02 * sway(j, out, seed), z]; }, far = 0.2 + 0.07 * sway(i * 3, out, seed + 6);
    fringe(b, M, s(i), s(i + 1), [d[0] * far + d[1] * 0.05 * (i % 2 ? 1 : -1), -0.045, d[1] * far + d[0] * 0.05 * (i % 2 ? 1 : -1)], [0, 1, 0], seed + i * 3 + out, 1.05, true);
  }
}
/** How low a lean-to's tarp hangs over a place under it, a hand's breadth or two either way counted, less a finger's: between its poles it's a good way lower than on them. */
function overhead(x: number, z: number) {
  const { nx, ny, wide, p } = PITCHED, mid = Math.round((x / wide + 0.5) * nx); let low = Infinity;
  for (let c = Math.max(0, mid - 3); c <= Math.min(nx, mid + 3); c++) for (let r = 0; r < ny; r++) {
    const i = (r * (nx + 1) + c) * 3, j = i + (nx + 1) * 3, a = p[i + 2] / 1000, b = p[j + 2] / 1000; if (z > a || z < b) continue;
    low = Math.min(low, (p[i + 1] + (p[j + 1] - p[i + 1]) * (z - a) / (b - a)) / 1000 - 0.03);
  }
  return low;
}
/** How high something on a heap ends up, `y` over the level it's built at, where the ground is `lie` over that (metres): what's near the ground goes down with it, by less the higher it is. */
export const settled = (y: number, lie: number) => y + Math.min(0, Math.max(lie, -SETTLES)) * clamp(1 - y / SETTLES);
const SETTLES = 1.1;
/** Cord round two poles where they cross: square on, or (`steep`) leaning together. */
export function cord(b: Build, M: CampMats, at: V, r: number, steep = false) {
  if (M.tool) { b.add(M.tool, tool('lash'), steep ? 0xffffff : '#d3c9b4', steep ? trs(at, [0, 0, 0], [0.95, 1.4, 1.3]).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 4)) : trs(at, [0, 0, 0], [r / 0.075, r / 0.075, r / 0.075])); return; }
  for (let i = 0; i < 4; i++) b.add(M.plain, new THREE.TorusGeometry(r, 0.009, 4, 10), i % 2 ? '#a08e66' : '#8a7853', trs([at[0], at[1] + (i - 1.5) * 0.02, at[2]], [0.5 + i * 0.12, i % 2 ? 0.75 : 2.35, 0]));
}
export const WEATHERED = ['#c9b79c', '#b8a588', '#d3bf9e', '#ab997f', '#c2ab88'];
/** The same logs out of doors after years of rain and sun: some still gold, most going grey, a few nearly silver, as on Proenneke's cabin. */
const SILVERED = ['#c4ab86', '#a89b88', '#cdb48b', '#94897a', '#b59a77', '#9f9484', '#bba17a', '#887e71'];
/** Cuts the ends of a log lying across a gable (along y, up along -x) aslant, `lean` along for each metre up; `half` is half its length. */
/** What's split or sawn out of the same wood as the logs, a little grey with weather too. */
function rained(g: THREE.BufferGeometry): THREE.BufferGeometry { const a = g.attributes.color; if (a) for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), l = (x + y + z) / 3 * 0.96; a.setXYZ(i, mix(x, l, 0.45), mix(y, l, 0.35), mix(z, l, 0.3)); } return g; }
function aslant(g: THREE.BufferGeometry, half: number, lean: number): THREE.BufferGeometry {
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * Math.max(0.05, 1 + p.getX(i) * lean / half));
  return g;
}

/** How far the thaw has let the roof of a snow shelter down (metres), in a few steps, by its wear: none till it's worn enough for you to heap fresh snow on it. */
export const sagOf = (wear: number) => (wear < SAG_MEND_FROM ? 0 : 0.2 + 0.15 * Math.min(3, Math.floor((wear - SAG_MEND_FROM) / 19)));
/** Lets the top of a mound of snow (its middle at z = `zm`) sink by up to `by` metres: a dip with a soft rim, its sides and its way in left standing. */
export function sagIn<G extends THREE.BufferGeometry>(g: G, zm: number, by: number): G {
  if (!by) return g;
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i) - zm + 0.25, k = Math.exp(-(x * x * 0.9 + z * z * 0.75)); if (y > 1) p.setY(i, y - by * ease(1, 1.65, y) * (0.35 + 0.65 * k) * (1 + 0.12 * Math.sin(x * 5 + z * 3))); }
  p.needsUpdate = true; g.computeVertexNormals(); return g;
}

/** A shelter in its own space: doorstep at the origin, its body running back along -z. `stage` 3 is finished, and `step` how far it is till then (eye.ts); `sag`: how far a snow shelter's roof has sunk (sagOf). */
export function shelter(b: Build, M: CampMats, type: string, stage: number, L: ShelterLook, lit: boolean, seed: number, ground: (x: number, z: number) => number = () => 0, step = 9, sag = 0, soot = 0, leak = 0, load = LOADED, burnt = false) {
  const r = rand(seed * 31 + 5), done = stage === 3, B = BODY[type], w = B.half, z0 = -B.near, z1 = -B.far, len = z0 - z1, zm = (z0 + z1) / 2;
  /** A bough laid on, its tip away from `at`: dark where the next row covers it, some of them gone brown. */
  const thatch = (at: V, size: number, rot: V, k = 1) => {
    if (L.gaps && done && r() < 0.3) return;
    const c = (0.5 + r() * 0.42) * k, brown = r() < 0.16, g = new THREE.PlaneGeometry(size, size * 1.05).translate(0, size * 0.525, 0), col = new Float32Array(12);
    for (let i = 0; i < 4; i++) { const f = c * (i < 2 ? 1.12 : 0.34); col.set(brown ? [f * 1.5, f * 0.92, f * 0.5] : [f, f * 0.98, f * 0.9], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); b.add(M.bough, g, 0xffffff, trs(at, rot));
  };
  /** What the wind has banked up along its walls, each from corner to corner: out is away from the middle of it. */
  const banked = (high: number, ...at: [x: number, z: number, x2: number, z2: number][]) => { if (done) for (const [x, z, u, v] of at) b.walls.push(-(v - z) * ((x + u) / 2) + (u - x) * ((z + v) / 2 - zm) > 0 ? [x, z, u, v, high] : [u, v, x, z, high]); };
  /** One wall after another, each from where the last one ends: the snow lies round the corners between them too (wells.ts). */
  const round = (...at: [x: number, z: number][]) => at.slice(1).map((q, i): [number, number, number, number] => [...at[i], ...q]);
  /** Snow on a roof slope, thicker the longer it's been left. */
  const depth = [0, 0.07, 0.16, 0.28][done ? L.snow : 0];
  /** Bare earth inside, laid over the lie of the land. */
  const floor = (wide: number, long: number) => {
    const X = 14, Z = 22, g = new THREE.PlaneGeometry(wide, long, X, Z).rotateX(-Math.PI / 2), p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      // Trodden in by your own feet: it wanders out over what's round it, and there's no step at its edge. Snow has blown in a little way.
      const u = p.getX(i) / wide * 2, v = p.getZ(i) / long * 2, e = 1 - Math.max(Math.abs(u), Math.abs(v)), n = sway(u * 3.1, v * 4.3, seed + 15), x = u * wide / 2 * (1 + 0.05 * n), z = zm + v * long / 2 * (1 + 0.045 * sway(u * 4.1 + 2, v * 3.3, seed + 16)) - (L.snow ? 0.45 * clamp(v) : 0), into = ease(0, 0.22, e + 0.05 * n);
      p.setXYZ(i, x, ground(x, z) + mix(-0.04, 0.032, Math.min(1, e / (L.snow ? 0.3 : 0.13))) + 0.006 * n * into, z); c.set('#62584a').lerp(new THREE.Color('#4e4336'), into).multiplyScalar(1 + 0.1 * sway(u * 7, v * 9, seed + 17)); c.toArray(col, i * 3); col[i * 3 + 2] += 0.8 * (1 - ease(0, L.snow ? 0.3 : 0.16, e));
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
  };
  if (type === 'leanto') {
    const back = z1 + 0.15, top = 1.72;
    b.feet.push([-w + 0.017, z0 - 0.107, 0.054], [w - 0.017, z0 - 0.107, 0.054]); if (done) for (const s of [-1, 1]) b.feet.push([s * w * 1.35, z0 + 1, 0.018]);
    // Two forked posts: the trunk of each parts below the ridge pole, which lies in the crotch.
    for (const x of [-w, w]) { const k = Math.sign(x), y = top - 0.17; b.log(M.bark, [x - k * 0.02, -0.3, z0 - 0.1], [x, y + 0.03, z0 - 0.145], 0.054, WOOD, 0.047, 12).log(M.bark, [x, y - 0.05, z0 - 0.152], [x + k * 0.03, top + 0.2, z0 - 0.262], 0.037, WOOD, 0.026, 9).log(M.bark, [x, y - 0.03, z0 - 0.136], [x - k * 0.02, top + 0.25, z0 - 0.03], 0.033, WOOD, 0.022, 9); }
    b.log(M.bark, [-w - 0.25, top, z0 - 0.14], [w + 0.25, top, z0 - 0.14], 0.05, WOOD, 0.042, 12);
    for (const x of [-w, w]) cord(b, M, [x, top, z0 - 0.14], 0.075);
    const poles: Bar[] = []; for (let i = 0; i < (done ? 5 : 2 + stage); i++) { const x = -w + i * w / 2, foot = x + (r() - 0.5) * 0.1; poles.push({ from: [x, z0 - 0.14], to: [foot, back], over: false }); b.log(M.bark, [x, top + 0.02, z0 - 0.14], [foot, -0.05, back], 0.034, WOOD, 0.024); }
    if (stage > 0) {
      // It's tied along the ridge, by its eyelets to the two end poles, and weighted at its foot. It can't go in through a pole it lies on, but between them it bellies in by what slack it has; and out as far as that lets it, but not where a cord's hauled over it.
      const k = done ? 1 : stage * 0.4, bars = [...poles, ...(done && L.lashed ? LASHED.leanto.at : []).map((q): Bar => ({ from: [q * w, z0 - 0.1], to: [q * w, back + 0.1], over: true }))], inn = (z: number) => (z > z0 - 0.3 ? 0.008 : 0.2) /* (over the ridge pole it has nowhere to go) */, out = 0.6;
      // Finished, it hangs as a cloth would (../art/blender/tarp): the last of it lies out along the ground behind, under the stones.
      if (done) snowy(b, M, L.snow, sheet(PITCHED.nx, PITCHED.ny, (across, down) => { const i = (Math.round(down * PITCHED.ny) * (PITCHED.nx + 1) + Math.round(across * PITCHED.nx)) * 3; return { at: [PITCHED.p[i] / 1000, PITCHED.p[i + 1] / 1000, PITCHED.p[i + 2] / 1000], foot: down, tied: !down || down > 0.9 || (!across || across === 1) && EYELETS.includes(Math.round(down * PITCHED.ny)), inn: inn(PITCHED.p[i + 2] / 1000), out }; }, { load: SNOWED[L.snow], bars }));
      // Till then it's being unrolled: it hangs between the poles, with creases pulled toward the lines at its corners.
      else b.add(M.tarp, sheet(20, 12, (across, down) => {
        const x = (across - 0.5) * (w * 2 + 0.3), v = down * k, sag = Math.abs(Math.sin((x + w) / w * 2 * Math.PI)) * 0.05 * Math.sin(v * Math.PI) + Math.sin(v * Math.PI) * 0.03 + 0.012 * Math.sin(x * 13 + v * 9), hem = Math.abs(x) > w ? 0.03 * Math.sin(v * 21) : 0;
        const z = z0 - 0.1 + v * (back - z0);
        return { at: [x + hem, top + 0.09 - v * (top + 0.05) - sag, z], foot: 0, tied: !down || (!across || across === 1) && Math.round(down * 12) % 4 === 0, inn: inn(z), out };
      }, { shown: k, bars }));
      if (done) for (const x of [-w, w]) {
        // Guy lines: wound on above the lashing, drawn down (a little slack in them) and round a peg that leans away.
        const X = x * 1.35, Z = z0 + 1.0, y0 = ground(X, Z), a: V = [x, top + 0.07, z0 - 0.06], to: V = [X, y0 + 0.09, Z]; bent(b, M.plain, Array.from({ length: 7 }, (_, i): V => { const t = i / 6; return [a[0] + (to[0] - a[0]) * t, a[1] + (to[1] - a[1]) * t - 0.035 * Math.sin(t * Math.PI), a[2] + (to[2] - a[2]) * t]; }), [0.0048, 0.0048], GUY, undefined, 14, 5);
        b.log(M.bark, [X + Math.sign(x) * 0.03, y0 + 0.17, Z + 0.09], [X - Math.sign(x) * 0.02, y0 - 0.2, Z - 0.05], 0.019, WOOD, 0.013, 8); for (const h of [0.082, 0.094, 0.106]) b.add(M.plain, new THREE.TorusGeometry(0.0215, 0.0045, 5, 12).rotateX(1.25), GUY, trs([X + Math.sign(x) * 0.008, y0 + h, Z + 0.022]));
      }
      if (done) for (const [e, { from, to }] of [[0, poles[0]], [PITCHED.nx, poles[4]]] as const) for (const y of EYELETS) {
        const i = (y * (PITCHED.nx + 1) + e) * 3, [ex, ey, ez] = [0, 1, 2].map((q) => PITCHED.p[i + q] / 1000), t = clamp((ez - from[1]) / (to[1] - from[1])); const s = Math.sign(ex), px = from[0] + (to[0] - from[0]) * t, py = top - (top + 0.07) * t;
        // Each eyelet's tied with a loop round the pole.
        for (const o of [-0.007, 0.007]) bent(b, M.plain, [[ex * 0.987, ey, ez], [(ex + px) / 2 + s * 0.01, (ey + py) / 2 - 0.012, ez + o], [px + s * 0.03, py - 0.008 + o, ez + o], [px - s * 0.006, py - 0.04, ez + o * 1.6]], [0.0034, 0.0034], GUY, undefined, 8, 4);
      }
      // Lashed down: two cords more over the ridge and down the back of it, either side of the way in.
      if (done && L.lashed) for (const k of LASHED.leanto.at) {
        const x = w * k, front = z0 - LASHED.leanto.out, foot = back - 0.3, on = (v: number): V => [x, top + 0.15 - v * (top + 0.02), z0 - 0.1 + v * (back - z0 + 0.05)];
        roped(b, M, [[x, ground(x, front), front], [x, top + 0.13, z0 - 0.05], on(0.08), on(0.3), on(0.55), on(0.8), [x, ground(x, foot), foot]], [0, -1]);
      }
      // Stones along the foot of the tarp, on the cloth or on the ground that's come up over it.
      if (done) for (let i = 0; i < 6; i++) { const x = -w + (i + 0.3 + r() * 0.4) * w / 3, z = back - 0.11; stone(b, M.rock, i, [x, 0.07 + Math.max(0, ground(x, z)), z], [0.3, 0.17, 0.24], i % 2 ? '#6d6a63' : '#7f7a70', [0, r() * 6, 0]); }
    }
    if (done) {
      for (const x of [-w * 0.8, w * 0.8]) b.log(M.bark, [x, 0.05, z0 - 0.35], [x, 0.05, back + 0.29], 0.07, WOOD);
      if (M.thatch.map) boughBed(b, M, w * 1.5, back - z0 < -1.4 ? 1.25 : 1.1, seed, 0.16, [0, 0.02, z0 - 0.95], (x, z) => Math.max(0, ground(x, z)), 0, overhead, true);
      else for (let i = 0; i < 40; i++) thatch([(r() - 0.5) * w * 1.7, 0.06 + r() * 0.08, z0 - 0.4 - r() * 1.25], 0.75, [1.38 + r() * 0.24, r() * 6, 0], 1.0);
    }
    b.tone((_, y, z) => (z < z0 - 0.3 && y < 0.4 ? 0.85 : 1));
    return;
  }
  if (type === 'debris') {
    const top = 1.25, R = done ? M.laid : null; for (const s of [-1, 1]) b.feet.push([s * 0.34, z0 + 0.04, 0.05]); banked(0.24, ...round([0.46, z0 - 0.06], [w * 0.9, z0 - 0.16], [w * 1.0, z0 - 0.36], [w * 0.68, z1 + 0.3], [w * 0.48, z1 + 0.14], [-w * 0.48, z1 + 0.14], [-w * 0.68, z1 + 0.3], [-w * 1.0, z0 - 0.36], [-w * 0.9, z0 - 0.16], [-0.46, z0 - 0.06]));
    /** The heap's surface: `a` 0..1 over it from side to side, `t` 0..1 back from the door. `even`: without its lumps, this much out from its middle. */
    const heap = (a: number, t: number, even?: number): V => { const th = a * Math.PI, half = w * (1.08 - t * 0.38), h = (top + 0.16 - t * (top - 0.42)) * Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, t - 0.8) / 0.2, 2) * 0.75), 0.5), lump = even ?? 1 + 0.05 * Math.sin(a * 23 + t * 17 + seed) + 0.04 * Math.sin(a * 11 - t * 29); return [-Math.cos(th) * half * lump, Math.pow(Math.sin(th), 0.8) * h * lump - 0.08, z0 - 0.12 - t * (len - 0.05)]; };
    /** Pulled tight over the heap and all that's laid on it, `up` from the leaves (metres). */
    const over = (a: number, t: number, up: number): V => { const [x, y, z] = heap(a, t, R ? 1.01 : 1.07), n = Math.hypot(x, y - 0.2) || 1; return [x + x / n * up, y + (y - 0.2) / n * up, z]; };
    /** A tarp hauled down over it presses flat what stuck out: each corner comes in to just under the cloth, along the way it stood out. */
    const press = (p: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) => {
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), t = (z0 - 0.12 - p.getZ(i)) / (len - 0.05); if (t < -0.03 || t > 0.96) continue;
        const way = Math.atan2(x, y - 0.2); let lo = 0, hi = 1, q: V = [0, 0, 0]; for (let k = 0; k < 9; k++) { const a = (lo + hi) / 2; q = over(a, clamp(t), 0.085); if (Math.atan2(q[0], q[1] - 0.2) < way) lo = a; else hi = a; }
        const k = Math.hypot(q[0], q[1] - 0.2) / (Math.hypot(x, y - 0.2) || 1); if (k < 1) p.setXY(i, x * k, 0.2 + (y - 0.2) * k);
      }
    };
    if (R) {
      // Its foot follows the ground down where that falls away; where it rises, the heap runs into it.
      for (const [mat, name] of [[R.heap, 'debris'], [M.bark.mat, 'debrissticks'], [R.boughs, 'debrisboughs'], [R.bracken, 'debrisleaves'], ...(L.tarp ? [] : [[M.bark.mat, 'debrispokes'], [R.bracken, 'debrisbrush'], [R.boughs, 'debrisproud']] as const)] as const) {
        const g = laid(name), p = g.attributes.position; if (L.tarp) press(p); for (let i = 0; i < p.count; i++) p.setY(i, settled(p.getY(i), ground(p.getX(i), p.getZ(i))));
        // Twigs of two bushes, one's purple and the other's red on their picture: dead, both are grey and brown. And needles gone brown are lighter than green ones.
        { const u = g.attributes.uv, c = g.attributes.color, tint = (i: number, x: number, y: number, z: number) => c.setXYZ(i, c.getX(i) * x, c.getY(i) * y, c.getZ(i) * z);
          if (mat === R.bracken) for (let i = 0; i < c.count; i++) { const k = Math.min(3, Math.floor(u.getX(i) * 4)) + 4 * Math.min(3, Math.floor(u.getY(i) * 4)); if (k === 3) tint(i, 2.7, 2.15, 1.5); else if (k === 10) tint(i, 1.2, 1.6, 1.2); }
          if (mat === R.boughs) for (let i = 0; i < c.count; i++) if (c.getX(i) > 1.5 * c.getY(i)) tint(i, 1.5, 1.8, 2.8); }
        b.add(mat, g);
        // Loose ones over the heap, and about its foot where they slid off it.
        if (name === 'debris') {
          const lie: V[] = []; if (!depth) for (let i = 0; i < 260; i++) { const t = r() * 1.12 - 0.06, s = i % 2 ? 1 : -1, back = t > 1, x = back ? (r() - 0.5) * 1.5 : s * (w * (1.06 - clamp(t) * 0.38) + 0.42 * r() * r() + 0.02), z = back ? z1 - 0.05 - 0.4 * r() * r() : z0 - t * len + (t < 0.05 ? 0.45 * r() : 0); lie.push([x, ground(x, z), z]); }
          b.add(R.leaves, looseLeaves(g, L.tarp ? 500 : depth ? 1300 : 2300, seed, (x, y, z) => z < z0 - 0.12 && Math.hypot(x / 0.62, y / 1.2) < 1, lie));
        }
      }
    } else b.log(M.bark, [-0.4, -0.2, z0 + 0.05], [0.08, top + 0.15, z0 - 0.02], 0.05, WOOD).log(M.bark, [0.4, -0.2, z0 + 0.05], [-0.08, top + 0.15, z0 - 0.02], 0.05, WOOD).log(M.bark, [0, top, z0 + 0.25], [0, 0.15, z1], 0.07, WOOD, 0.05);
    const n = done ? 11 : 5 + stage * 3;
    if (!R) for (let i = 0; i < n; i++) { const t = i / (n - 1), y = top - t * (top - 0.2), z = z0 - t * len * 0.96; for (const s of [-1, 1]) b.log(M.bark, [0, y, z], [s * (w * (1 - t * 0.45)), -0.05, z], 0.026, WOOD, 0.02, 5); }
    if (stage > 0) {
      const f = done ? 1 : stage * 0.42;
      if (done && !R) {
        const nu = 40, nv = 26, g = new THREE.PlaneGeometry(1, 1, nu, nv), p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
        for (let i = 0; i < p.count; i++) {
          // Leaves and needles raked up into drifts, slumping out at the foot.
          const a = p.getX(i) + 0.5, t = 0.5 - p.getY(i), q = heap(a, t), foot = Math.abs(a - 0.5) * 2, n = sway(q[2] * 3.1, foot * 5 + a, seed) + 0.6 * sway(q[2] * 7.3, foot * 11 - a * 2, seed + 4), k = 1 + 0.045 * n + 0.13 * foot ** 6;
          const X = q[0] * k, Z = q[2] + 0.03 * n, y = q[1] * (1 + 0.03 * n), low = clamp((foot - 0.86) / 0.14); p.setXYZ(i, X * (1 + 0.16 * low), y + (Math.min(y, ground(X, Z) - 0.12) - y) * low, Z); c.set('#77603f').lerp(new THREE.Color('#4d3d2b'), clamp(0.5 + 0.5 * sway(q[2] * 4, a * 13, seed + 8))).multiplyScalar(0.9 + 0.14 * n); c.toArray(col, i * 3);
        }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); b.add(M.duff, g);
      }
      if (done) {
        // The way in, with a bed of boughs going back into the dark.
        if (!R) b.add(M.void, new THREE.CircleGeometry(0.62, 20, 0, Math.PI).scale(1.05, 1.75, 1), lit ? '#3a1a08' : DARK, trs([0, -0.05, z0 - 0.55]));
        if (M.thatch.map) boughBed(b, M, 0.72, R ? 1.9 : 0.9, seed, 0.08, [0, 0.02, z0 - (R ? 1.05 : 0.4)], (x, z) => Math.max(0, ground(x, z)), 0, undefined, true);
        else for (let i = 0; i < 7; i++) thatch([(r() - 0.5) * 0.6, 0.05, z0 - 0.1 - r() * 0.3], 0.5, [1.4, r() * 6, 0], 0.7);
      }
      // Boughs laid over in patches, sticks and slabs of bark on top to hold it all down.
      if (R) { /* they came with the heap */ }
      else if (done && M.thatch.map) for (const s of [-1, 1]) laidOver(b, M, (u, t) => heap(0.5 + s * u / 2, t), [0, 0.2, 0], s, len, seed + s);
      else if (!done && M.laid) for (const s of [-1, 1]) boughsUp(b, M, (t) => { const y = top - t * (top - 0.2), z = z0 - t * len * 0.96; return [[0, y, z], [s * w * (1 - t * 0.45), -0.05, z]]; }, s, f, len, seed);
      else for (let i = 0; i < 46 * f; i++) { const t = r() * f * 0.94, a = 0.06 + r() * 0.88, p = heap(a, t), s = a < 0.5 ? -1 : 1, u = Math.abs(a - 0.5) * 2; thatch([p[0], p[1] + 0.05, p[2]], 0.5 + r() * 0.3, [1.75 + u * 1.2, s * 1.57 + (r() - 0.5) * 1.1, 0], 0.95); }
      if (done && !R) for (let i = 0; i < 15; i++) { const t = 0.05 + r() * 0.8, s = i % 2 ? 1 : -1, p = heap(0.5 + s * 0.03, t), q = heap(0.5 + s * (0.3 + r() * 0.17), Math.min(0.95, t + (r() - 0.5) * 0.25)); b.log(M.bark, [p[0], p[1] + 0.07, p[2]], [q[0] * 1.06, q[1] + 0.05, q[2]], 0.022 + r() * 0.018, i % 3 ? WOOD : '#a3927c', 0.014, 5); }
      if (done && !R && M.scan) for (let i = 0; i < 5; i++) { const s = i % 2 ? 1 : -1, p = heap(0.5 + s * (0.18 + r() * 0.2), 0.15 + i * 0.15); b.add(M.scan, scan(i % 2 ? 'bark2' : 'bark1'), '#ffffff', trs([p[0], p[1] + 0.03, p[2]], [0, r() * 6, -s * 0.85], [0.8, 0.8, 0.8])); }
    }
    b.tone((_, y, z) => (0.55 + 0.45 * clamp(y / 0.35 + 0.1)) * (!R && z < z0 - 0.02 && z > z0 - 0.5 && y < 0.7 && Math.abs(_) < 0.42 ? 0.35 : R && y < 0.3 && Math.abs(_) < 0.5 && z < z0 ? DAYIN(z0 - z) : 1));
    // Snow lying over its back, thin at first, so that boughs and sticks stand out of it, its edge wandering down among them. Under a tarp there's none.
    if (depth && !L.tarp) {
      const nu = 34, nv = 30, g = new THREE.PlaneGeometry(1, 1, nu, nv), p = g.attributes.position, col = new Float32Array(p.count * 3), wide = 0.34 + 0.04 * L.snow;
      for (let i = 0; i < p.count; i++) {
        const s = -p.getX(i), front = 0.02 + 0.7 * s * s, t = mix(front, 0.965, 0.5 - p.getY(i)), a = 0.5 + s * 2 * wide, [x, y, z] = heap(a, t, 1), n = sway(x * 1.3, z * 1.05, seed + 2), e = clamp((Math.min(0.5 - Math.abs(s), (t - front) * 2.2, (0.965 - t) * 1.6) - 0.05 - 0.05 * sway(x * 2.2 + y * 1.4, z * 2.5, seed + 6) - 0.035 * sway(x * 6.1 + y * 5.3, z * 7.7, seed + 7)) / 0.12);
        const up = e > 0 ? 0.02 + depth * Math.sqrt(e * (2 - e)) * (1 + 0.25 * n) + 0.045 * n : -0.22, th = a * Math.PI, ny = Math.sin(th) + 0.25, nx = -Math.cos(th), l = Math.hypot(nx, ny); p.setXYZ(i, x + nx / l * up, y + ny / l * up - 0.2 * clamp(1 - t / 0.1) ** 2, z);
        const low = e > 0 ? 0.55 * (1 - e) ** 1.5 + 0.1 * clamp(-n) : 1; for (let d = 0; d < 3; d++) col[i * 3 + d] = [0.72, 0.77, 0.85][d] * (1 - [0.30, 0.26, 0.20][d] * low); // (its edge is in its own shade)
      }
      g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); b.add(M.snow, g, SNOW);
    }
    tarpOver(b, M, L, done, L.lashed ? LASHED.debris.at.map((t) => heap(0, t)[2]) : [], (u, v) => over(0.5 + u * 0.44, 0.9 * (1 - v), (R ? 0.125 : 0.155) + 0.012 * Math.sin(u * 9 + v * 7)));
    if (done && L.lashed) for (const t of LASHED.debris.at) {
      const z = heap(0, t)[2], pegs = [-1, 1].map((q): V => [q * LASHED.debris.out, ground(q * LASHED.debris.out, z), z]);
      roped(b, M, [pegs[0], ...Array.from({ length: 9 }, (_, i) => over(0.09 + i * 0.1025, t, L.tarp ? (R ? 0.15 : 0.195) : Math.max(R ? 0.122 : 0.14, depth * 0.95))), pegs[1]], [1, 0]);
    }
    return;
  }
  if (type === 'aframe') {
    const top = 2.35, R = done ? M.laid : null; for (const s of [-1, 1]) b.feet.push([s * (w - 0.133 * (w + 0.14)), z0, 0.07]); banked(0.17, [-w - 0.02, z0 - 0.1, -w - 0.02, z1], [w + 0.02, z0 - 0.1, w + 0.02, z1], [-w, z1 - 0.06, w, z1 - 0.06]);
    for (const z of [z0, zm, z1]) for (const s of [-1, 1]) b.log(M.bark, [s * w, -0.4, z], [-s * 0.14, top + 0.25, z], 0.07, WOOD, 0.05, 8);
    b.log(M.bark, [0, top, z0 + 0.4], [0, top - 0.02, z1 - 0.25], 0.075, WOOD, 0.065, 8);
    const rows = done ? 7 : 2 + stage * 2;
    for (let i = 1; i <= rows; i++) { const t = i / 8; for (const s of [-1, 1]) b.log(M.bark, [s * w * t, top * (1 - t), z0 + 0.12 + r() * 0.1], [s * w * t, top * (1 - t), z1 - 0.12], 0.036, WOOD, 0.028, 6); }
    // Cord round the poles where they cross.
    for (const z of [z0, z1]) cord(b, M, [0, top + 0.02, z], 0.13, true);
    if (stage > 0) {
      const f = done ? 1 : stage * 0.4;
      const sl = Math.hypot(w, top), nx = top / sl, ny = w / sl;
      if (done) {
        b.add(M.earth, floor(w * 1.86, len - 0.1));
        if (M.thatch.map) boughBed(b, M, w * 0.95, 1.9, seed, 0.1, [0, 0.08, z0 - 1.3], (x, z) => Math.max(0, ground(x, z)), 0, undefined, true);
        else for (let i = 0; i < 12; i++) thatch([(r() - 0.5) * w, 0.12, z0 - 0.15 - r() * 0.9], 0.6, [1.4 + r() * 0.15, r() * 6, 0], 1);
        // The back: boughs stood against the end poles.
        for (const within of [false, true]) boughs(b, M, [0, top + 0.12, z1 + (within ? 0.05 : -0.04)], [0.02, 0, 0], [0, -top - 0.16, 0], [0, 0, within ? 1 : -1], seed + 7, within, w * 104);
      }
      for (const s of [-1, 1]) {
        const h = 0.1, q = 1 - f, at = (t: number, z: number): V => [s * (w * t + nx * h), top * (1 - t) + ny * h + 0.03, z], out: V = [s * nx, ny, 0]; // laid from the ground up
        if (!done && M.laid) { // going up: whole boughs as far as it has got, and the same from inside
          boughWall(b, M, [[s * w, 0, z0 - 0.06], [s * w, 0, z1 + 0.06]], [[s * w * q, top * f, z0 - 0.06], [s * w * q, top * f, z1 + 0.06]], [-s * nx, -ny, 0], seed + s, 3, 2.4); continue;
        }
        boughs(b, M, at(q, zm), [0, 0, -len - 0.24], [s * w * (f + 0.03), -top * (f + 0.03), 0], out, seed + s, false, 1, done && L.gaps);
        if (!R) fringe(b, M, at(1, z0 + 0.1), at(1, z1 - 0.12), [s * 0.16, -0.24, 0], out, seed + s);
        if (!done) continue;
        boughs(b, M, [0, top, zm], [0, 0, -len + 0.04], [s * w, -top, 0], [-s * nx, -ny, 0], seed + s, true);
        if (R) boughWall(b, M, [[s * w, 0, z0 - 0.06], [s * w, 0, z1 + 0.06]], [[0, top, z0 - 0.06], [0, top, z1 + 0.06]], [-s * nx, -ny, 0], seed + s, 3, 2.4);
        if (R) continue;
        for (const [z, d] of [[z0 + 0.1, 1], [z1 - 0.1, -1]]) fringe(b, M, at(0, z), at(1, z), [s * 0.04, -0.16, d * 0.2], out, seed + s * 2 + d);
        fringe(b, M, [-s * 0.05, top + 0.17, z0 + 0.16], [-s * 0.05, top + 0.17, z1 - 0.16], [s * 0.32, -0.36, 0], out, seed + s * 3); // over the ridge, from either side
      }
      // Loose boughs over all that, and poles leant on over them, so the wind can't lift them.
      if (!done && M.laid) for (const name of ['aframe', 'aframemore'] as const) b.add(M.laid.boughs, boughsTo(name, top * f + 0.2));
      if (R) { b.add(R.boughs, laid('aframe')).add(M.bark.mat, laid('aframepoles')); if (!L.gaps) b.add(R.boughs, laid('aframemore')); }
      else if (done) for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const z = z0 - 0.35 - i * (len - 0.6) / 3 + (r() - 0.5) * 0.2; b.log(M.bark, [-s * 0.12, top + 0.34, z], [s * (w + 0.2), -0.08, z + (r() - 0.5) * 0.4], 0.032, WOOD, 0.022, 6); }
    }
    // Dark inside, the more so the further back (what closes the back, square on to the door, gets what light comes in straight); and the damp ground's shade along the eaves.
    b.tone((x, y, z) => { const in_ = w * (1 - y / top) - Math.abs(x) > 0.02 && z < z0 + 0.02 && z > z1 - 0.02; return in_ ? DAYIN(z0 - z) * (1 + 0.3 * ease(z1 + 0.5, z1 + 0.15, z)) : 0.6 + 0.4 * clamp(y / 0.5 + 0.1); });
    if (depth && R) clung(b, M, w, top, z0 + 0.12, z1 - 0.12, depth, L.snow, seed); else if (depth) for (const s of [-1, 1]) snowOn(b, M, [s * 0.08, top + 0.19, z0 + 0.08], [0, 0, -len - 0.16], [s * w * (0.84 + L.snow * 0.05), -top * (0.84 + L.snow * 0.05), 0], [s * 0.86, 0.5, 0], Math.max(depth, R ? 0.13 : 0) + 0.07, seed + s); // (over the poles too)
    if (depth && !R) b.add(M.snow, new THREE.CapsuleGeometry(0.1 + depth * 0.6, len - 0.1, 4, 10).rotateX(Math.PI / 2), SNOW, trs([0, top + 0.18 + depth * 0.4, zm]));
    tarpOver(b, M, L, done, L.lashed ? LASHED.aframe.at.map((t) => z0 - len * t) : [], (u, v) => [u * w * 0.8, top + 0.58 - 2 * Math.abs(u) + 0.03 * Math.sin(u * 9 + v * 7), z1 + v * (z0 - z1)], depth && depth + 0.07);
    // Lashed down: cords thrown over the ridge and hauled tight across all that's on it, to pegs either side.
    if (done && L.lashed) for (const t of LASHED.aframe.at) {
      const z = z0 - len * t, out = LASHED.aframe.out, sl = Math.hypot(w, top), low = R ? 0.27 : 0.225, deep = depth ? Math.max(depth, R ? 0.13 : 0) + 0.27 : low; // over the boughs and poles, and over the snow on them
      const over = (s: number, q: number, up = deep): V => (L.tarp ? [s * w * 0.8 * q, top + 0.625 - 2 * q + 0.04 * q ** 6, z] : [s * (w * q + top / sl * up), top * (1 - q) + w / sl * up, z]), down = (s: number) => [over(s, 0.1), over(s, 0.36), over(s, 0.64), ...(L.tarp ? [over(s, 1)] : [over(s, 0.86), over(s, 0.99, L.snow > 1 ? deep - 0.06 : low)])];
      roped(b, M, [[-out, ground(-out, z), z], ...down(-1).reverse(), [0, top + (L.tarp ? 0.635 : depth ? deep + 0.03 : low + 0.04), z], ...down(1), [out, ground(out, z), z]], [1, 0]);
    }
    return;
  }
  if (type === 'quinzhee') {
    if (done && M.laid) {
      const heap = sagIn(laid('snowheap'), zm, sag), c = heap.attributes.color, snow = new THREE.Color(SNOW); for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * snow.r, c.getY(i) * snow.g, c.getZ(i) * snow.b);
      const hp = heap.attributes.position; for (let i = 0; i < hp.count; i++) { const y = hp.getY(i), lie = ground(hp.getX(i), hp.getZ(i)); hp.setY(i, y + Math.max(-SETTLES, Math.min(lie, 0.3)) * clamp(1 - (y - 0.05) / (lie < 0 ? SETTLES : 0.6))); } // its foot goes up and down with the ground, or it would end in an edge there
      // Down there it's lit as the snow it runs out into is, whose slope it takes on and which has none of the shade painted into it, or where they meet shows as a jagged line.
      const hn = heap.attributes.normal, N = new THREE.Vector3(), G = new THREE.Vector3(); for (let i = 0; i < hp.count; i++) { const x = hp.getX(i), z = hp.getZ(i), k = 1 - ease(0.2, 0.62, hp.getY(i) - ground(x, z)); // (the snow banked up round it is as high as that)
        if (k <= 0) continue; G.set(ground(x - 0.2, z) - ground(x + 0.2, z), 0.4, ground(x, z - 0.2) - ground(x, z + 0.2)).normalize(); N.fromBufferAttribute(hn, i).lerp(G, k).normalize(); hn.setXYZ(i, N.x, N.y, N.z); const q = k * (z > -2.4 ? ease(0.5, 0.9, Math.abs(x)) : 1); c.setXYZ(i, mix(c.getX(i), snow.r, q), mix(c.getY(i), snow.g, q), mix(c.getZ(i), snow.b, q)); } // (but for the way in, which is dark)
      b.add(M.heap, heap); b.add(M.void, new THREE.CircleGeometry(0.5, 20, 0, Math.PI).scale(1, 1.2, 1), lit ? '#5a2c10' : '#0a1018', trs([0, 0.03, -1.66]));
      // Sticks pushed in from outside, all to one length: hollowing it out, you stop where you meet their ends. Nobody pulls them out again.
      for (let i = 0; i < 9; i++) { const a = 0.5 + i * 0.66 + r() * 0.3, up = 0.35 + 0.75 * ((i * 0.618) % 1), c = Math.cos(up), d: V = [Math.sin(a) * c, Math.sin(up), -Math.cos(a) * c]; if (d[2] > 0.55) continue; const at = (k: number): V => [d[0] * 1.8 * k, d[1] * 1.96 * k - (up > 0.8 ? sag * 0.9 : 0), -2.5 + d[2] * 1.74 * k], q = at(1.05 + 0.09 * r()); b.log(M.bark, at(0.9), [q[0] + 0.04 * (r() - 0.5), q[1] + 0.05 * r(), q[2] + 0.04 * (r() - 0.5)], 0.011 + 0.005 * r(), WOOD, 0.009, 6); }
      return;
    }
    const k = done ? 1 : HEAPED[step] ?? 1, g = new THREE.SphereGeometry(1, 34, 22), p = g.attributes.position;
    // Heaped with a snowshoe or shovel and patted down: broad slumps, and the flats the blade left.
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 1 + 0.05 * Math.sin(x * 2.6 + seed) * Math.cos(z * 3.1) + 0.022 * Math.sin(x * 9 + y * 7 + seed) + 0.018 * Math.sin(z * 11 - y * 8), skirt = 1 + 0.16 * Math.pow(clamp(1 - Math.max(0, y) * 3.2), 2); p.setXYZ(i, x * w * k * f * skirt, -0.15 + Math.sign(y) * Math.pow(Math.abs(y), 0.94) * 2.0 * k * f, zm + z * len / 2 * k * f * skirt); }
    g.computeVertexNormals(); b.add(M.heap, sagIn(g, zm, sag), SNOW);
    if (done) {
      const arch = new THREE.TorusGeometry(0.58, 0.2, 9, 20, Math.PI), q = arch.attributes.position;
      for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), f = 1 + 0.06 * Math.sin(x * 9 + y * 5 + seed) + 0.05 * Math.sin(y * 13 + z * 9); q.setXYZ(i, x * f, y * 1.12 * f - 0.05, z * 2.3 * f); }
      arch.computeVertexNormals(); b.add(M.snow, arch, SNOW, trs([0, 0, z0 + 0.2]));
      b.add(M.void, new THREE.CircleGeometry(0.56, 20, 0, Math.PI).scale(1, 1.14, 1), lit ? '#5a2c10' : '#101a26', trs([0, -0.05, z0 + 0.3]));
      // The block that shuts the door, and what was dug out.
      b.ball(M.snow, [1.1, 0.12, z0 + 0.45], [0.32, 0.26, 0.26], SNOW, [0, 0.4, 0.1], 12, 0.05, seed + 2).ball(M.snow, [-1.2, -0.02, z0 + 0.35], [0.55, 0.22, 0.45], SNOW, [0, 0, 0], 14, 0.09, seed + 5);
    } else for (let i = 0; i < 5; i++) b.log(M.bark, [Math.cos(i * 1.3) * w * 0.5 * k, 1.1 * k, zm + Math.sin(i * 1.3) * 0.8 * k], [Math.cos(i * 1.3) * w * 0.75 * k, 1.75 * k, zm + Math.sin(i * 1.3) * 1.2 * k], 0.018, WOOD);
    return;
  }
  // The cabin: notched logs, peeled and weathered, lying close and chinked with moss; a pole roof on three long logs, under moss and turf; a stone chimney.
  // (After photographs of Richard Proenneke's cabin on Upper Twin Lake and the trappers' cabins about Lake Clark.)
  // Till it's finished it's as much as has been done: a log or two more on the walls each time, round by round; the gables and the roof's poles; and then earth and moss on those, moss in the walls and the chimney going up.
  const wall = 2.0, peak = 3.15, R = 0.133, door = 0.48, [sides, ends] = done ? [8, 8] : CABIN_ROWS[step];
  const tint = () => SILVERED[Math.floor(r() * SILVERED.length)], stick = () => 0.24 + r() * 0.12;
  const beam = (a: V, c: V, rr = R) => { const t = 1 + (r() - 0.5) * 0.06; b.log(M.wood, a, c, rr * t, tint(), rr * (2 - t), 14); };
  // (Walls 0 and 1 are its sides, 2 its front and 3 its back; each course's seams run on across the doorway.)
  const aged = () => { const c = new THREE.Color(tint()), l = (c.r + c.g + c.b) / 3; return c.lerp(new THREE.Color(l, l, l), 0.35).multiplyScalar(1.3); }; // (rain and sun have been at them longer than at what's split or sawn)
  const T = M.logs, sawn: Grain = { ...M.wood, ends: '#b3a58e' }, walls: readonly Seam[] = [0, 1, 2, 3].map((k) => seams(seed * 5 + k, k < 2 ? len / 2 : w, 8, 0.25, k === 2 ? () => 0.55 : undefined, false));
  const trunk = (k: number, j: number, from: [x: number, z: number], to: [x: number, z: number]) => {
    const up = k < 2 ? 0.002 : 0.102, a = k < 2 ? from[1] - zm : from[0], way = Math.sign(k < 2 ? to[1] - from[1] : to[0] - from[0]), at = (s: number) => a + way * (s - a);
    const g = hewn({ from, to, low: (s) => up + walls[k](j, at(s)), high: (s) => up + walls[k](j + 1, at(s)), at: a, deep: k === 2 ? 0.131 : 0.126 + 0.014 * r(), seed: seed * 97 + k * 31 + j * 7 + Math.round(a * 9), color: aged(), ring: 0.3, sides: 11, bow: k === 2 ? 0.004 : 0.014 }, sawn); b.add(T!, g.side).add(M.wood.mat, g.ends!);
  };
  for (let j = -2; j < Math.max(sides, ends); j++) {
    const y = 0.127 + j * 0.25;
    if (T) {
      if (j < sides) for (const k of [0, 1]) trunk(k, j, [k ? w : -w, z0 + stick()], [k ? w : -w, z1 - stick()]);
      if (j >= ends) continue;
      trunk(3, j, [-w - stick(), z1], [w + stick(), z1]);
      if (j < 7 && j >= 0) { trunk(2, j, [-w - stick(), z0], [-door, z0]); trunk(2, j, [w + stick(), z0], [door, z0]); } else trunk(2, j, [-w - stick(), z0], [w + stick(), z0]);
      continue;
    }
    if (j < sides) for (const x of [-w, w]) beam([x, y, z0 + stick()], [x, y, z1 - stick()]);
    if (j >= ends) continue;
    beam([-w - stick(), y + 0.1, z1], [w + stick(), y + 0.1, z1]);
    if (j < 7 && j >= 0) { beam([-w - stick(), y + 0.1, z0], [-door, y + 0.1, z0]); beam([w + stick(), y + 0.1, z0], [door, y + 0.1, z0]); } else beam([-w - stick(), y + 0.1, z0], [w + stick(), y + 0.1, z0]);
  }
  const hgt = sides * 0.25, high = ends * 0.25, chink = L.gaps || !done ? '#1d1610' : '#4a4029', mossed = done ? (L.gaps ? 0 : 7) : step === 9 ? 4 : 0;
  for (const x of [-w, w]) b.box(M.duff, [x, hgt / 2 - 0.2, zm], [0.13, hgt + 0.35, len], chink);
  b.box(M.duff, [0, high / 2 - 0.2, z1], [w * 2, high + 0.35, 0.13], chink);
  for (const s of [-1, 1]) b.box(M.duff, [s * (w + door) / 2, high / 2 - 0.2, z0], [w - door, high + 0.35, 0.13], chink);
  // Moss pushed into the gaps, till they open up again.
  for (let j = 0; j < mossed; j++) {
    const y = 0.252 + j * 0.25;
    if (T) {
      const caulk = (k: number, from: [x: number, z: number], to: [x: number, z: number], face: [x: number, z: number]) => { const a = k < 2 ? from[1] - zm : from[0], way = Math.sign(k < 2 ? to[1] - from[1] : to[0] - from[0]); b.add(M.duff, stuffed(from, to, a, (s) => (k < 2 ? 0.002 : 0.102) + walls[k](j + 1, a + way * (s - a)), face, 0.06, 0.042, seed * 53 + k * 29 + j * 11 + Math.round(a * 9))); };
      for (const s of [-1, 1]) { caulk(s < 0 ? 0 : 1, [s * w, z0], [s * w, z1], [s, 0]); caulk(2, [s * w, z0], [s * door, z0], [0, 1]); }
      caulk(3, [-w, z1], [w, z1], [0, -1]); continue;
    }
    for (const s of [-1, 1]) b.add(M.duff, mossRoll([s * w, y, z0], [s * w, y, z1], [s, 0, 0])).add(M.duff, mossRoll([s * w, y + 0.1, z0], [s * door, y + 0.1, z0], [0, 0, 1]));
    b.add(M.duff, mossRoll([-w, y + 0.1, z1], [w, y + 0.1, z1], [0, 0, -1]));
  }
  banked(0.24, [-w - 0.14, z0, -w - 0.14, z1], [w + 0.14, z0, w + 0.14, z1], [-w, z1 - 0.14, w, z1 - 0.14], [-w, z0 + 0.14, -door - 0.35, z0 + 0.14], [door + 0.35, z0 + 0.14, w, z0 + 0.14]);
  // River stones under the bottom logs, sunk where the ground is high and showing where it falls away.
  if (hgt > 0) {
    const q = rand(seed * 13 + 5), foot = (x: number, z: number, big = 1) => stone(b, M.rock, Math.floor(q() * 12), [x + (q() - 0.5) * 0.06, ground(x, z) - 0.02 + 0.05 * q(), z + (q() - 0.5) * 0.06], [(0.44 + 0.2 * q()) * big, (0.3 + 0.12 * q()) * big, (0.36 + 0.12 * q()) * big], ['#a8987e', '#b8a886', '#968872', '#ad9876'][Math.floor(q() * 4)], [(q() - 0.5) * 0.3, q() * 6.28, (q() - 0.5) * 0.3]);
    for (const x of [-w, w]) { for (const z of [z0, z1]) foot(x, z, 1.35); for (let z = z0 - 0.5; z > z1 + 0.3; z -= 0.42 + 0.2 * q()) foot(x + Math.sign(x) * 0.05, z); }
    for (let x = -w + 0.45; x < w - 0.3; x += 0.42 + 0.2 * q()) { foot(x, z1 - 0.05); if (x > 0.75) foot(x, z0 + 0.05); }
  }
  const F = done && frontReady(); if (!F) for (const x of [-door, door]) b.plank(M.wood, [x, 0.95, z0], [0.1, 1.95, 0.33], T ? '#9a8d7a' : '#a58f70');
  if (!done && step < 7) { b.tone((_, y) => 0.6 + 0.4 * clamp(y / 0.4 + 0.1)); return; }
  // Gables, each log cut off aslant under the roof's poles, with a backing so no daylight shows between them.
  for (const z of [z0, z1]) for (let j = 0; j < 5; j++) { const y = wall + 0.12 + j * 0.23, lean = (w + 0.45) / (peak - wall + 0.18), x = (peak + 0.18 - 0.05 - y) * lean - 0.01; if (T) { const q = (r() - 0.5) * 0.02, v = (r() - 0.5) * 0.024, g = hewn({ from: [-x, z], to: [x, z], low: (s) => y - 0.124 + q + v * s / x, high: (s) => y + 0.122 + q - v * s / x, at: -x, deep: 0.122, seed: seed * 61 + j * 5 + (z === z0 ? 1 : 3), color: aged(), ring: 0.3, sides: 11, bow: 0.006 }, sawn); for (const p of [g.side, g.ends!]) { const P = p.attributes.position; for (let i = 0; i < P.count; i++) P.setX(i, P.getX(i) * Math.max(0.05, 1 - (P.getY(i) - y) * lean / x)); p.computeVertexNormals(); } b.add(T, g.side).add(M.wood.mat, g.ends!); continue; } b.add(M.wood, aslant(woodLog(M.wood, [-x, y, z], 0.124, 0.12, x * 2, tint(), new THREE.Vector3(1, 0, 0)), x, lean), 0xffffff, trs([0, y, z], [0, 0, -Math.PI / 2])); }
  for (const z of [z0 - 0.03, z1 + 0.03]) b.add(M.duff, tri(w + 0.1, peak - wall + 0.08, 0), chink, trs([0, wall, z]));
  // Inside the doorway it falls away into the dark.
  const within = (x: number, y: number, z: number) => (done || step > 7) && z < z0 - 0.14 && z > z1 + 0.14 && Math.abs(x) < w - 0.06 && y < 2.2;
  b.tone((x, y, z) => (within(x, y, z) ? 0.3 * Math.exp((z - z0) * 0.9) : 0.6 + 0.4 * clamp(y / 0.4 + 0.1)));
  if (!done) { roofing(b, M, step, w, z0, z1, wall, peak, seed); return; }
  const wx = 1.4, wy = 1.25, wz = z0 + 0.13;
  if (lit) { firelit(b, M, w * 2 - 0.1, 2.1, [0, 1.0, z0 - 1.05], 0.34, [-0.75, -0.7], 1.5, 0.25); firelit(b, M, 0.62, 0.5, [wx, wy, wz + 0.022], 0.62, [0.05, -0.12], 0.42, 0); }
  if (F) {
    // Built in Blender: its frame and window. (Its door and what you see in past it: `leaf` and `indoors`.)
    b.dry(within); b.add(M.bark.mat, rained(front('front'))).add(M.plain, front('front_plain')).add(M.plain, front('pane'));
    for (let i = 0; i < 28; i++) r(); // the roof's poles lie as they did over the plain front
  } else {
    b.box(M.earth, [0, 0.03, z0 - 0.6], [w * 2 - 0.1, 0.06, 1.1], '#2a2016');
    if (!lit) b.add(M.void, new THREE.PlaneGeometry(w * 2 - 0.1, 2.1), '#080706', trs([0, 1.0, z0 - 1.05]));
    for (let i = 0; i < 24; i++) r(); // (its door's, once: see `leaf`)
    // The window: a framed pane, a sill, and shutters folded back.
    b.box(M.window, [wx, wy, wz], [0.62, 0.5, 0.03]);
    b.plank(M.wood, [wx, wy, wz + 0.03], [0.045, 0.52, 0.035], '#a58f70').plank(M.wood, [wx, wy, wz + 0.03], [0.045, 0.64, 0.035], '#a58f70', [0, 0, 1.57]).plank(M.wood, [wx, 0.96, wz + 0.05], [0.09, 0.86, 0.17], '#b39c7a', [0, 0, 1.57]).plank(M.wood, [wx, 1.55, wz + 0.04], [0.1, 0.86, 0.1], '#a58f70', [0, 0, 1.57]);
    for (const s of [-1, 1]) { b.plank(M.wood, [wx + s * 0.35, wy, wz + 0.04], [0.08, 0.56, 0.08], '#a58f70'); if (wx + s * 0.6 < w - 0.1 || s < 0) for (let i = 0; i < 2; i++) b.plank(M.wood, [wx + s * (0.47 + i * 0.145), wy, wz + 0.05], [0.138, 0.56, 0.03], tint()); }
  }
  // The three logs the roof lies on, their ends standing out at the gables; its poles side by side; and moss and turf over those, kept on by a pole along the eaves and one down each end.
  for (const [k, rr] of [[0, 0.115], [-0.5, 0.1], [0.5, 0.1]]) { const y = wall + (peak - wall + 0.18) * (1 - Math.abs(k) * w / (w + 0.45)) - 0.13 - (k ? 0.015 : 0.02); b.log(M.wood, [k * w, y, z0 + 0.56], [k * w, y, z1 - 0.54], rr, WEATHERED[k ? 1 : 3], rr * 0.94, 10); }
  const past = (z: number) => { const o = z - CHIMNEY.z, k = CHIMNEY.half[1] + 0.05; return Math.abs(o) < k ? CHIMNEY.z + Math.sign(o) * k : z; }; // (to one side of the chimney)
  const held = [0, 1, 2, 3, 4].map((i) => { const from = past(z0 + 0.25 - i * (len + 0.5) / 4 + (r() - 0.5) * 0.15); return { from, to: [past(from + (r() - 0.5) * 0.25), from + (r() - 0.5) * 0.25] as const }; });
  const out = w + 0.45, rise = peak - wall + 0.18, sl = Math.atan2(rise, out), sLen = Math.hypot(rise, out), nx = Math.sin(sl), ny = Math.cos(sl);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 24; i++) { const z = z0 + 0.42 - i * (len + 0.84) / 23; b.log(M.bark, [s * 0.02, wall + rise + 0.05, z], [s * (out + r() * 0.08), wall + 0.02, z], 0.062, i % 3 ? WOOD : '#a18b70', 0.052, 6); }
    b.box(M.duff, [s * out / 2 + s * nx * 0.09, wall + 0.02 + rise / 2 + ny * 0.09, zm], [sLen, 0.07, len + 0.8], '#6d5636', [0, 0, -s * sl]);
    const at = (t: number, z: number): V => [s * (out * t + nx * 0.13), wall + rise * (1 - t) + ny * 0.13, z], face: V = [s * nx, ny, 0]; // (either side's turf runs on over the ridge to the other's)
    sod(b, M, depth ? (t, z) => at(t * 0.965, z) : at, face, z0 + (depth ? 0.38 : 0.44), z1 - (depth ? 0.38 : 0.44), seed + s); // (drawn in under the snow's own edge)
    if (!depth) tufts(b, M, at, s, z0 + 0.4, z1 - 0.4, seed + s);
    b.log(M.bark, [s * (out + 0.12), wall + 0.09, z0 + 0.5], [s * (out + 0.12), wall + 0.08, z1 - 0.5], 0.05, WOOD, 0.043, 7);
    for (const z of [z0 + 0.485, z1 - 0.485]) b.log(M.bark, [-s * 0.12, wall + rise + 0.13, z], [s * (out + 0.1), wall + 0.03, z], 0.046, WOOD, 0.04, 7);
  }
  if (depth && lit) b.tone((x, y, z) => (y > 2.2 ? mix(0.4, 1, ease(0.15, 0.75, Math.hypot(Math.max(0, Math.abs(x - CHIMNEY.x) - CHIMNEY.half[0]), Math.max(0, Math.abs(z - CHIMNEY.z) - CHIMNEY.half[1])))) : 1)); // the moss wet and dark where a warm chimney has bared them
  // And where the chimney has burned (#298): poles, moss and earth scorched black round it, ragged at the edge, and the snow beyond that grey with it.
  const scorch = (from: number, to: number, k: number) => b.tone((x, y, z) => (y > 1.9 ? mix(k, 1, ease(from, to, Math.hypot(Math.max(0, Math.abs(x - CHIMNEY.x) - CHIMNEY.half[0]), Math.max(0, Math.abs(z - CHIMNEY.z) - CHIMNEY.half[1])) + 0.3 * (sway(x * 4.1, z * 3.7, seed) - 0.5) + 0.16 * (sway(x * 11, z * 13, seed + 3) - 0.5))) : 1));
  if (burnt) scorch(0.35, 1.25, 0.07);
  if (depth) b.add(M.snow, roofSnow({ out, eave: wall, rise, front: z0 + 0.46, back: z1 - 0.46, poles: held, smooth: true }, depth + 0.06, load, lit, L.gaps, seed, burnt), SNOW); if (burnt) scorch(0.5, 1.7, 0.42);
  // The chimney: stones laid in clay round a flue, with a cap of snow while there's no fire under it.
  const { x: cx, z: cz, top } = CHIMNEY, cap = depth && !lit ? chimneySnow(depth, load, seed) : null; if (cap) b.add(M.snow, cap, SNOW);
  if (M.gear) b.add(M.gear.stone, sootyChimney(soot), 0xffffff, trs([cx, 0, cz]));
  else b.box(M.duff, [cx, top / 2, cz], [0.62, top - 0.1, 0.56], '#54483a').box(M.void, [cx, top - 0.04, cz], [0.3, 0.02, 0.26], '#050505');
  if (!M.gear) for (let i = 0; i < 14; i++) { const y = top - 0.12 - i * 0.175; for (const [x, z] of [[-0.21, -0.17], [0.21, -0.17], [0.21, 0.17], [-0.21, 0.17]]) stone(b, M.rock, i + (x > 0 ? 1 : 0) + (z > 0 ? 2 : 0), [cx + x + (r() - 0.5) * 0.06, y, cz + z + (r() - 0.5) * 0.05], [0.44 + r() * 0.08, 0.25, 0.4], new THREE.Color(['#6a665f', '#7c766d', '#5a564f', '#77695a'][Math.floor(r() * 4)]).multiplyScalar(1 - chimneyStain(soot, x, y - top + 3.5, z)), [0, r() * 6, 0]); }
  if (leak) seamLight(b, M.seam, seed, leak, !L.gaps);
}
/** A cabin's roof as far as it's come once its walls are up (`step`): its ridge pole and the first few rafters; every pole of it; and then the earth and the moss on those, from the eaves up. And its chimney by then. */
function roofing(b: Build, M: CampMats, step: number, w: number, z0: number, z1: number, wall: number, peak: number, seed: number) {
  const r = rand(seed * 31 + 11), len = z0 - z1, zm = (z0 + z1) / 2, out = w + 0.45, rise = peak - wall + 0.18, sl = Math.atan2(rise, out), nx = Math.sin(sl), ny = Math.cos(sl), n = step > 7 ? 24 : 3;
  b.log(M.bark, [0, wall + rise - 0.06, z0 + 0.42], [0, wall + rise - 0.06, z1 - 0.42], 0.08, WOOD, 0.07, 8);
  for (const s of [-1, 1]) {
    for (let i = 0; i < n; i++) { const z = step > 7 ? z0 + 0.42 - i * (len + 0.84) / 23 : z0 - 0.35 - i * 0.62; b.log(M.bark, [s * 0.02, wall + rise + 0.05, z], [s * (out + r() * 0.08), wall + 0.02, z], 0.062, i % 3 ? WOOD : '#a18b70', 0.052, 6); }
    if (step < 9) continue;
    const t = 0.42;
    b.box(M.duff, [s * out * (1 + t) / 2 + s * nx * 0.09, wall + 0.02 + rise * (1 - t) / 2 + ny * 0.09, zm], [Math.hypot(rise, out) * (1 - t), 0.07, len + 0.8], '#6d5636', [0, 0, -s * sl]);
    sod(b, M, (u, z) => [s * (out * u + nx * 0.13), wall + rise * (1 - u) + ny * 0.13, z], [s * nx, ny, 0], z0 + 0.44, z1 - 0.44, seed + s, t);
  }
  if (step < 8) return;
  b.add(M.void, new THREE.PlaneGeometry(w * 2 - 0.1, 2.1), '#080706', trs([0, 1.0, z0 - 1.05])); // dark in there now
  // As many of its stones as lie below that.
  const top = step === 9 ? 3.5 : 1.9, { x, z } = CHIMNEY; if (!M.gear) { b.box(M.duff, [x, top / 2, z], [0.8, top, 0.74], '#54483a'); return; }
  const g = sootyChimney(0), p = g.attributes.position, ix = g.index!.array, keep: number[] = []; for (let i = 0; i < ix.length; i += 3) if (Math.max(p.getY(ix[i]), p.getY(ix[i + 1]), p.getY(ix[i + 2])) < top) keep.push(ix[i], ix[i + 1], ix[i + 2]); g.setIndex(keep);
  b.add(M.gear.stone, g, 0xffffff, trs([x, 0, z])).box(M.duff, [x, top - 0.45, z], [0.66, 0.5, 0.6], '#54483a');
}
/** Where a cabin's door hangs (its own metres), and how far round it stands when it's been left ajar: it opens outward, back against the wall. */
const HINGE: V = [-0.5, 0, 0.19 - BODY.cabin.near], AJAR = 0.95 - Math.PI;
/** Where its latch is across the doorway, and how far round toward it you stand to it. */
const LATCH = 0.36, ROUND = 0.96;
/** The door of a cabin (#245), by itself on its hinge: built in Blender, or till that's come split boards on leather hinges, wide and high enough to lap over its frame. */
function leaf(b: Build, M: CampMats, seed: number) {
  if (frontReady()) { b.add(M.bark.mat, rained(front('door'))).add(M.plain, front('door_plain')).box(M.plain, [0.495, 0.945, 0], [0.93, 1.74, 0.014], '#2b2015'); return; } // (its boards lie close: no daylight between them)
  const r = rand(seed * 31 + 9);
  for (let i = 0; i < 6; i++) b.plank(M.wood, [0.085 + i * 0.163, 0.94 + (r() - 0.5) * 0.03, 0], [0.158, 1.84 + r() * 0.04, 0.045], WEATHERED[Math.floor(r() * 5)], [0, 0, (r() - 0.5) * 0.006]);
  for (const y of [0.38, 1.45]) b.plank(M.wood, [0.49, y, 0.04], [0.11, 0.9, 0.035], '#a58f70', [0, 0, 1.57]).plank(M.wood, [0.5, y, -0.04], [0.11, 0.8, 0.035], '#a58f70', [0, 0, 1.57]);
  for (const y of [0.4, 1.47]) b.box(M.plain, [0.03, y, 0.065], [0.22, 0.09, 0.015], '#4a3020');
  b.log(M.plain, [0.86, 0.86, 0.06], [0.86, 1.08, 0.06], 0.014, '#b8a67c').log(M.plain, [0.86, 0.86, -0.06], [0.86, 1.08, -0.06], 0.014, '#b8a67c');
}
/** What the doorway shows of the room behind it, drawn only while the door is open: the floor, the dark under a roof no light comes to, and by day what light the doorway lets in on the walls. That's in its colours. */
function indoors(b: Build, M: CampMats, lit: boolean, ground: (x: number, z: number) => number) {
  const { half: w, near, far } = BODY.cabin, g = front('floor'), p = g.attributes.position;
  b.add(M.void, new THREE.PlaneGeometry(w * 2 - 0.1, far - near - 0.1).rotateX(Math.PI / 2), lit ? '#2c1407' : '#050403', trs([0, 2.13, -(near + far) / 2]));
  for (let i = 0; i < p.count; i++) p.setY(i, Math.max(p.getY(i), ground(p.getX(i), p.getZ(i)) + 0.07)); b.add(M.earth, g);
  if (lit) return;
  // Its walls are as thick as the cabin's, and stood out through those here and there as black logs over the bright ones: they stop half way through them.
  const room = front('room'), q = room.attributes.position; for (let i = 0; i < q.count; i++) q.setXYZ(i, clamp(q.getX(i), -w, w), q.getY(i), Math.max(q.getZ(i), -far));
  b.add(M.bark.mat, room).add(M.plain, front('room_plain'));
}
/** What shows from outside of the fat lamp burning in there with no fire (#273): a cabin's window faintly gold, its back wall through an open door and its worn seams; in an A-frame, open at the front, the lamp itself. */
function lamplit(b: Build, M: CampMats, type: string, seed: number, leak: number, moss: boolean) {
  const { half: w, near, far } = BODY[type], z0 = -near;
  if (type === 'cabin') {
    firelit(b, M, 0.62, 0.5, [1.4, 1.25, z0 + 0.153], 0.34, [-0.12, -0.1], 0.36, 0, true);
    firelit(b, M, 4.5, 2.1, [0, 1.0, z0 - 1.04], 0.17, [0.5, -0.45], 0.95, 0.25, true); // (behind the door, while that's shut)
    if (leak) seamLight(b, M.seam, seed, leak, moss, 0.36);
  } else {
    const q = LAMP_AT.aframe, x = q.at[0] - 0.02, z = z0 - 1.8 + q.at[2]; fatLamp(b, M.bark, M.cut, { ...q, at: [x, 0.03, z] }); // (room.ts has its middle where this has its mouth less half its depth)
    firelit(b, M, 0.05, 0.1, [x + 0.05, q.high + 0.145, z + 0.03], 2.4, [0, -0.02], 0.028, 0, true);
    // What it lights in there: the boughs at the back, and the ground round it. The shelter's own are all but black so far in (see its `tone`), and no light would show on them.
    const lay = (g: THREE.BufferGeometry, to: (x: number, y: number) => V, k: (x: number, y: number, z: number) => number) => {
      const p = g.attributes.position, col = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const at = to(p.getX(i), p.getY(i)); p.setXYZ(i, ...at); col.set(gilt(k(...at)), i * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); b.add(M.void, g);
    }, within = (y: number) => w * (1 - y / 2.35) - 0.06;
    lay(new THREE.PlaneGeometry(2, 1, 22, 9), (u, v) => [u * within((v + 0.5) * 2.1), (v + 0.5) * 2.1, 0.16 - far], (X, Y) => 0.2 * Math.exp(-(((X - x) / 1.1) ** 2) - ((Y - 0.4) / 0.75) ** 2) * (0.62 + 0.38 * sway(X * 13, Y * 5, seed)));
    lay(new THREE.RingGeometry(0.12, 0.95, 20, 5), (u, v) => [Math.max(x + u, -within(0.06)), 0.06, z - v], (X, _, Z) => 0.42 * Math.exp(-((Math.hypot(X - x, Z - z) / 0.42) ** 2)));
  }
}
/** The colour of what a lamp lights this brightly. */
const gilt = (k: number): V => [k * 1.02, k * (0.47 + 0.2 * k), k * (0.13 + 0.16 * k)];
/** A room seen by the light of its fire: brightest near the hearth at `from`, falling off over `reach` metres, with the courses of a log wall in it every `course`. `gold`: by a lamp's light. */
function firelit(b: Build, M: CampMats, w: number, h: number, at: V, bright: number, from: [number, number], reach: number, course: number, gold = false) {
  const g = new THREE.PlaneGeometry(w, h, 12, course ? 32 : 10), p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), k = bright * Math.exp(-(((x - from[0]) / reach) ** 2) - ((y - from[1]) / reach) ** 2) * (course ? 0.35 + 0.65 * Math.abs(Math.sin((y + h / 2) / course * Math.PI)) : 0.82 + 0.18 * sway(x * 9, y * 8, 2)); col.set(gold ? gilt(k) : [k * 1.05, k * (0.3 + 0.2 * k), k * (0.05 + 0.1 * k)], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); b.add(M.void, g, 0xffffff, trs(at));
}
function tri(w: number, h: number, z: number) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-w, -0.05, z, w, -0.05, z, 0, h, z], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 1]); return g; }
/**
 * A tarp of `nx` by `ny` squares, `lay` saying where each corner of them is, from side to side and down (0..1), how near the ground it is (0..1: mud and snow gather there), and how it's made fast there (`Tied` in ./pitched.ts,
 * which moves it). Its faces look out. A corner carries its place on the cloth as red and green, as parts of its blue, which is how bright it is (so `tone` still darkens it), and the last in the place for a
 * picture; CLOTH draws it from those. `shown`: how much of it has been unrolled; `load`: the snow lying on it, kg a square metre; `backed`: it lies over a roof; `bars`: the poles under it and the cords over it.
 */
function sheet(nx: number, ny: number, lay: (across: number, down: number) => { at: V; foot: number; tied: boolean; inn: number; out: number }, { shown = 1, load = 0, backed = false, bars = [] as readonly Bar[] } = {}) {
  const g = new THREE.PlaneGeometry(1, 1, nx, ny), p = g.attributes.position, n = p.count, col = new Float32Array(n * 3), ix = g.index!.array, how: Tied = { nx, ny, tied: new Uint8Array(n), inn: new Float32Array(n), out: new Float32Array(n), backed, load, bars };
  for (let i = 0; i < n; i++) { const across = i % (nx + 1) / nx, down = Math.floor(i / (nx + 1)) / ny, q = lay(across, down); p.setXYZ(i, ...q.at); g.attributes.uv.setXY(i, 0, q.foot); col.set([across, down * shown, 1], i * 3); how.tied[i] = q.tied ? 1 : 0; how.inn[i] = q.inn; how.out[i] = q.out; }
  for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]];
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); g.userData.hangs = how; return g;
}
/** A pitched tarp, and the snow that lies on it. */
const snowy = (b: Build, M: CampMats, snow: number, g: THREE.BufferGeometry) => { const lies = onCloth(g, [0, 0.045, 0.07, 0.095][snow]); b.add(M.tarp, g); if (lies) b.add(M.snow, lies, SNOW); };
/** Which rows of a pitched tarp have an eyelet in its sides (`CLOTH` draws them), near enough. */
const EYELETS = [4, 10, 14, 18, 24];
/** What the snow lying on a tarp weighs, kg a square metre, by how deep it is (`ShelterLook.snow`): most of it slides off one. */
const SNOWED = [0, 3, 7, 12];
/** Your tarp stretched over the roof (never a cabin's), tied along the ridge, at its corners and halfway along its sides. `at`: where each part of it lies, `u` from side to side (-1..1) and `v` from the back (0) to the door (1); `cords`: where (z) cords are hauled over it; `deep`: how deep (metres) the snow lies that's drawn on top of it, which no wind lifts. */
function tarpOver(b: Build, M: CampMats, L: ShelterLook, done: boolean, cords: number[], at: (u: number, v: number) => V, deep = 0) {
  if (!done || !L.tarp) return;
  snowy(b, M, deep ? 0 : L.snow, sheet(28, 16, (across, down) => { const u = across * 2 - 1, v = 1 - down, side = Math.abs(u), p = at(u, v); return { at: p, foot: side, tied: side < 0.01 || side > 0.99 && Math.abs(v * 2 % 1) < 0.01, inn: 0.004, out: deep ? 0.004 : 0.6 }; }, { load: deep * 120 || SNOWED[L.snow], backed: true, bars: cords.map((z) => ({ from: [-9, z], to: [9, z], over: true })) }));
}
/** Where the cords over each kind of shelter that's lashed down (rules: `lash`) cross it, as shares of its length back from its door (or of half its width, for a lean-to), and how far out from its middle (or in front) they're pegged. The first is the one your hands throw. */
const LASHED: Record<string, { at: readonly number[]; out: number }> = { aframe: { at: [0.16, 0.5, 0.84], out: 2.2 }, debris: { at: [0.12, 0.52], out: 1.65 }, leanto: { at: [0.52, -0.52], out: -0.75 } };
/** A cord from peg to peg, over whatever's between: drawn tight, wound on the pegs, which lean back from it, and its end left lying. `way`: how it runs, from the first of them to the last (across and along). */
function roped(b: Build, M: CampMats, pts: V[], [wx, wz]: [number, number]) {
  const tied = pts.map((p, i): V => (i && i < pts.length - 1 ? p : [p[0], p[1] + 0.1, p[2]])); bent(b, M.plain, tied, [0.0085, 0.0085], ROPE, undefined, 64, 6);
  for (const [q, [x, y, z]] of [[-1, pts[0]], [1, pts[pts.length - 1]]] as const) {
    b.log(M.bark, [x + q * wx * 0.07, y + 0.21, z + q * wz * 0.07], [x - q * wx * 0.1, y - 0.24, z - q * wz * 0.1], 0.03, '#8a745a', 0.021, 7);
    for (const h of [0.085, 0.108, 0.13]) b.add(M.plain, new THREE.TorusGeometry(0.031, 0.0075, 6, 12).rotateX(1.35), ROPE, trs([x + q * wx * (h - 0.1) * 0.35, y + h, z + q * wz * (h - 0.1) * 0.35]));
    bent(b, M.plain, [[x + 0.03, y + 0.09, z], [x + 0.09, y + 0.03, z + 0.05], [x + 0.17, y + 0.012, z + 0.02], [x + 0.24, y + 0.012, z + 0.09]], [0.008, 0.007], ROPE, undefined, 12, 5);
  }
}
const ROPE = '#8f7d5c', GUY = '#a39774';
