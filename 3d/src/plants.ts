/**
 * Everything that grows or lies about: spruce, birch, snags, deadfall, bushes, mushrooms, rocks,
 * cattails, moss and grass. Each thing in the map's own object list is drawn from its amount left and
 * the season, near ones in full and far ones as pictures baked from the same models.
 */
import * as THREE from 'three';
import type { Row } from './sunshade';
import type { Game } from '../../src/sim/game';
import { Tile, dampOf, type WorldObject } from '../../src/sim/world';
import { Noise, hashXY } from '../../src/game/art/noise';
import { lie } from './pits';
import { mossClump, mossShowing } from '../../src/game/art/moss';
import { groundLookFor } from '../../src/game/art/ground';
import { CANOPY } from './canopy';
import { Build, S, U, clamp, dispose, ease, mix, patch, rand, shadeOf, stillOf, trs, type Patch } from './kit';
import type { Land } from './land';
import { Heaps, Mounds, type Mound } from './mounds';
import type { Patch as Contact } from './contact';
import { boughTips, type Hang } from './drips';
import { clumpTips } from './clumps';
import { AFTER, GRASS, HERBS, REACH, REEDS, REED_SNOW, SQUARE, YARD, birchCrown, birchStump, redBerries, bitten, LAY, LOW, cushion, drift, sward, fallenLeaves, ferns, fireweed, floraMats, floraReady, posed, grassSinks, leaved, skirted, level, lingonberry, mushrooms, plant, wild } from './flora';
import { DETAIL, model, modelReady, ranged, tiered, type Model } from './models';
import { CLOSE, needleMat, twigged, ended } from './needles';
import { Felled, wayDown, type Fell, type Tree } from './felled';
import { FALLEN, deadfall, fallen, fallenAs, fallenReady } from './logs';
import { Roots, SINKS } from './roots';
import { BoulderSnow, capOf, heaped, type Boulders } from './rocks';
import { GROUND, heap, onGround, rockMat, scan, scanMat, scanned, type Lay, type Scan } from './scans';
import type { Textures } from './paint';
import { BIRCH as BIRCHES, SNAG as SNAGS, SPRUCE as SPRUCES, becalmed, leanAt, stirred, type Sway } from './wind';

type V = [number, number, number];
/** How many handfuls of fallen leaves lie on a tile, by how far it is from a birch (0: its own tile, 1: beside it, 2: cornerwise; further, none), one fewer on slow devices; and how many can be drawn at once. */
export const leafLots = (off: number, slow: boolean): number => (off > 2 ? 0 : (slow ? 3 : 4) - off);
const LEAF_LOTS = 2000;
type Add = (kind: number, x: number, y: number, turn: number, sx: number, sy: number, sink: number, r: number, g: number, b: number, sz?: number) => void;
/** One drawn thing: its place in metres, size and turn. */
export interface Spot { o: WorldObject; x: number; y: number; z: number; s: number; r: number; tint: number; /** Which of the four shapes a spruce is. */ shape: number; m: Float32Array; c: [number, number, number]; /** The rest of a patch (mushrooms), drawn with it. */ also?: Spot[] }
/** Trees standing together far off, ready to be drawn: where the middle of them is and how far they reach from it (tiles), how far off that is now, and for each kind their places and colours. */
interface Stand { x: number; y: number; r: number; d: number; lists: { mesh: THREE.InstancedMesh; m: Float32Array; c: Float32Array }[] }
/** Puts them together from single trees. */
function stand(x: number, y: number, r: number, trees: { mesh: THREE.InstancedMesh; m: ArrayLike<number>; c: ArrayLike<number> }[]): Stand {
  const lists = [...new Set(trees.map((t) => t.mesh))].map((mesh) => { const own = trees.filter((t) => t.mesh === mesh), m = new Float32Array(own.length * 16), c = new Float32Array(own.length * 3); own.forEach((t, i) => { m.set(t.m, i * 16); c.set(t.c, i * 3); }); return { mesh, m, c }; });
  return { x, y, r, d: 0, lists };
}
interface Kind { pose?: THREE.BufferGeometry; near: { geo: THREE.BufferGeometry; mat: THREE.Material; shadow: boolean }[]; far?: { mesh: THREE.InstancedMesh; w: number; h: number; rt: THREE.WebGLRenderTarget }; meshes: THREE.InstancedMesh[]; low?: THREE.InstancedMesh[] }
/** Where the camera is (tiles) and what it takes in: `tan` of half its width with room to turn, `pad` tiles kept beside that, `shade` tiles kept all round for the shadows they throw. */
export interface Eye { x: number; y: number; tan: number; pad: number; shade: number }

/** Tiles off at which everything but trees stops being drawn; and at which trees are picked by the block of 8 x 8 tiles instead of one by one. */
const SMALL_REACH = 26, BLOCKS = SMALL_REACH + 6;
/** A picture taken of a model for when it's far off: metres across and up, how much of that the card needs at the foot and at the top, how far up its lower corners are cut off, how many there can be, and its size in points if it isn't a tree's. */
interface Shot { w: number; h: number; foot: number; top: number; cut: number; max: number; px?: [number, number] }
const SPRUCE: Shot = { w: 3.6, h: 9.9, foot: 1.1, top: 0.22, cut: 0.045, max: 3400 }, BIRCH: Shot = { w: 4.4, h: 9, foot: 0.6, top: 1, cut: 0, max: 1400 }, SNAG: Shot = { w: 2.6, h: 6.8, foot: 0.75, top: 0.5, cut: 0, max: 200 }, BUSH: Shot = { w: 1.9, h: 1.3, foot: 0.85, top: 0.9, cut: 0.12, max: 260, px: [128, 88] };
/** The card for such a picture, cut to the tree's own outline, so little of it is empty. BOARD turns it to face you and lights it as if it were round: `normal` is how much it looks to its right, up, and at you. */
function board({ w, h, foot, top, cut }: Shot): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), pos: number[] = [], nor: number[] = [], uv: number[] = [];
  // (Its foot is round, as the skirt of a tree is from a little above: two straight edges made a spike of it.)
  for (const [y, k] of [[0, foot], [1, top]]) for (const u of [-1, -0.6, 0, 0.6, 1]) { const up = 0.32 + 0.3 * y, l = Math.hypot(1, up), v = y || cut * u * u; pos.push(u * k * w / 2, v * h, 0); uv.push(0.5 + u * k / 2, v); nor.push(u / l, up / l, (1 - Math.abs(u)) / l); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex([0, 1, 2, 3].flatMap((i) => [i, i + 1, i + 5, i + 1, i + 6, i + 5]));
  return g;
}
/** Half of them are turned round, so two side by side aren't the same tree. */
const BOARD = `vec2 spot = instanceMatrix[3].xz, to = normalize(uEye.xz - spot), aside = vec2(-to.y, to.x), ix = instanceMatrix[0].xz, iz = instanceMatrix[2].xz; float turned = fract(spot.x * 0.37 + spot.y * 0.61) > 0.5 ? 1.0 : -1.0;
          transformed.xz = position.x * turned * vec2(dot(ix, aside), dot(iz, aside)) / length(ix); wpp = instanceMatrix * vec4(transformed, 1.0);
          wnn = vec3(aside * normal.x * turned + to * normal.z, normal.y).xzy; vNormal = normalize((viewMatrix * vec4(wnn, 0.0)).xyz);`;
/** A spruce's card ends in a curve (SPRUCE.cut), which showed as a clean V on snow: the lowest boughs end one by one instead, each its own way, up to half a metre short of it. */
const FRINGE = `float fx = vMapUv.x * 2.0 - 1.0, fn = fx * 7.0 + 0.6 * sin(fx * 17.0), fy = ${SPRUCE.cut} * fx * fx / ${(SPRUCE.foot * SPRUCE.foot).toFixed(3)} + abs(fract(fn) - 0.5) * (0.05 + 0.04 * sin(floor(fn) * 2.4)) * min(1.0, abs(fx) * 5.0); diffuseColor.a *= smoothstep(0.0, 0.012, vMapUv.y - fy);`;
/** The lower boughs of a wood stand in each other's shade. */
const SHADED = 'diffuseColor.rgb *= 0.7 + 0.3 * smoothstep(0.0, 0.55, vMapUv.y);';
/**
 * How far pictures take the light, so that a tree doesn't change as you walk up to it (measured on the same ones drawn in full). They were taken under a sky already, so they're lightened again
 * (`bare`, `snowy`). The sun comes in over and between the branches, so every side gets some of it (`any`), and what faces it more (`more`). But a spruce lets none through from right `behind` it.
 */
export const LEAFY = { bare: 2.1, snowy: 2.3, any: 0.1, more: 0.3 }, SPRUCED = { bare: 1.26, snowy: 1.18, any: 0.10, more: 0.03, behind: [-0.95, -0.25] };
const distant = (key: 'far' | 'beyond', kind: string): Patch => {
  const spruce = kind.startsWith('spruce'), k = spruce ? SPRUCED : LEAFY, n = (v: number) => v.toFixed(2);
  const own = spruce ? SPRUCES : kind.startsWith('birch') ? BIRCHES : kind.startsWith('snag') ? SNAGS : { lean: 0, bough: 0.08, sheds: true };
  const o = { uBare: { value: kind.endsWith('bare') ? 1 : 0 } };
  // (One shader for every kind, near the edge of the near wood or beyond it, and one for spruces: what differs is asked for, not written in, for each more there is a run's start waits for.)
  return { key: spruce ? 'far-spruce' : 'far', soft: true, full: 0, cut: true, ...(!spruce && { haze: 'uBare' }), uniforms: o, pars: 'uniform float uBare;', sway: { ...own, leaf: 0, as: 'board' }, stir: stirred.board, aloof: kind.startsWith('bush') ? 1 : 2.2, vpars: 'uniform vec3 uEye;', vmain: BOARD, color: `${spruce ? FRINGE : ''} ${SHADED} diffuseColor.rgb *= mix(${n(k.bare)}, ${n(k.snowy)}, clamp(uSnow, 0.0, 1.0)${spruce ? ' * (1.0 - uShed * (1.0 - 0.7 * uRime))' : ''});`,
    light: `${n(k.any)}${spruce ? ` * smoothstep(${SPRUCED.behind.map(n)}, ndl)` : ''} + ${n(k.more)} * max(ndl, 0.0)` };
};
/** How far you go (tiles) and turn (radians) before what's in view is picked again. */
const STEP = 1.6;
export const TURN = 0.25;

/** A spruce's low boughs as single shoots, made once for each of its shapes, and when each of its cards gives way to them. */
const SHOOTS: { of: unknown; geo: THREE.BufferGeometry; when?: THREE.BufferAttribute; ends?: THREE.BufferAttribute }[] = [], YOUNG_ONE = 9;
const shoots = (v: number, cards: THREE.BufferGeometry) => {
  const of = model(SPRUCE_MODELS[v]) ?? model('spruce'), kept = SHOOTS[v]; if (kept?.of === of && kept.when?.count === cards.attributes.position.count) { cards.setAttribute('aBough', kept.when); if (kept.ends) cards.setAttribute('aEnd', kept.ends); return kept.geo; }
  const geo = twigged(cards, 4.3, 60 + v); SHOOTS[v] = { of, geo, when: cards.attributes.aBough as THREE.BufferAttribute, ends: cards.attributes.aEnd as THREE.BufferAttribute }; return geo;
};
/** How many spruces at most are drawn twig by twig, and between which distances from your eye (m) their low boughs turn into cards (`twigged`). */
const CLOSEST = 7, CHANGE = [5.5, 8.5];
/** Seconds a felled tree lies there. */
const LIES = 40;
/** What the grass dies to, clump by clump: straw, and then paler, redder, browner, and still green at heart. */
const HAY: readonly (readonly [number, number, number])[] = [[1, 1, 1], [1.14, 1.15, 1.25], [1.02, 0.84, 0.72], [0.82, 0.78, 0.80], [0.74, 0.92, 0.72], [1.08, 1.06, 1.02], [0.95, 0.92, 0.92]];
/** How many patches of low grass (`sward` in flora.ts) stand on a tile of open ground between the clumps. */
const SWARD = 4;
/** How many low bushes near you can stand leaf by leaf. */
const NEAR_BRUSH = 110, NEAR_YOUNG = 12;
/** How much low brush a kind of ground carries (dwarf birch and blueberry, knee high), and where it stands thick: in wide drifts. */
const BRUSHY = (t: Tile, shade: number) => (t === Tile.Bog ? 1.5 : t === Tile.Meadow ? 0.7 : t === Tile.Forest ? 0.75 * (1 - 0.8 * shade) : t === Tile.Rock ? 0.3 : 0);
export const brushDrift = (x: number, y: number) => clamp(0.5 + 0.9 * Math.sin(x * 0.37 + 2.1 * Math.sin(y * 0.29 + 1)) * Math.cos(y * 0.41 - 1.3 * Math.sin(x * 0.23)));
/** What one bush of it has turned, in leaf and bare. */
const brushTone = (q: number): [[number, number, number], [number, number, number]] => { const v = 0.8 + ((q >>> 6) & 15) / 32, rust = ((q >>> 12) & 15) / 15, [r, g, b] = TURNS[(q >>> 9) % TURNS.length]; return [[v * r * (0.95 + 0.1 * rust), v * g * (0.85 + 0.3 * rust), v * b], [v * 1.03, v * 1.0, v * 0.95]]; };
const TURNS: readonly (readonly [number, number, number])[] = [[1, 0.95, 1], [1, 0.7, 0.9], [1.05, 1.5, 1.1], [0.95, 1.6, 1.1], [0.72, 0.8, 1], [0.85, 1.45, 1.05]];
/** How a birch stands on a day of the season: in leaf, with its last leaves, bare. */
export const leafOn = (day: number) => (day > 9 ? 'bare' : day > 4 ? 'thin' : 'full');
export const isTree = (t: string) => t === 'spruce' || t === 'birch' || t === 'snag';

/** The shade at the foot of each thing: half its length and width (metres), and how dark. */
const FOOTING: Record<string, [number, number, number]> = { spruce: [0.95, 0.95, 0.6], birch: [0.62, 0.62, 0.5], snag: [0.8, 0.8, 0.55], rocks: [1.5, 1.35, 0.6], deadfall: [0.65, 1.35, 0.5], bush: [0.75, 0.75, 0.45] };

/** Boulders as they lie: a big one, one or two leaning on it, and bits that broke off (metres). You're kept 0.62 m from their middle, so the big ones stay about that wide. */
export const BOULDERS: Lay[][] = [
  [['big1', [0, -0.17, 0], 0.92, [0.15, 0.4, 0.12], '#827e77'], ['mid2', [-0.86, 0, 0.46], 0.78, 1.2, '#8a857c'], ['mid3', [0.78, -0.06, 0.62], 0.52, 3.9, '#7a756d'], ['small1', [0.42, 0, 0.98], 0.62, 2, '#77736c'], ['small2', [-0.52, 0, -0.88], 0.62, 0.3, '#8a857d'], ['small3', [0.98, 0, -0.34], 0.46, 4, '#7d7973'], ['small1', [-1.12, 0, -0.18], 0.36, 5.2, '#86817a']],
  [['big2', [0, 0, 0], 0.98, 0, '#858079'], ['mid1', [0.78, -0.02, 0.44], 0.80, 2.2, '#7b7771'], ['mid3', [-0.74, -0.13, -0.50], 0.72, [0.2, 0.7, -0.5], '#8a867e'], ['small3', [-0.66, 0, 0.66], 0.72, 3, '#76726b'], ['small1', [0.56, 0, -0.90], 0.60, 5, '#8c877f'], ['small2', [1.18, 0, -0.16], 0.40, 1.1, '#807b74'], ['small3', [0.06, 0, 1.10], 0.34, 0.4, '#85807a']],
  [['big2', [0, -0.1, 0], 1.04, [0.12, 3.0, 0.06], '#807c75'], ['mid3', [0.76, -0.15, -0.54], 0.84, [0.2, 2.4, -0.5], '#868179'], ['mid2', [-0.78, -0.03, -0.36], 0.66, 4.2, '#7a766f'], ['small2', [0.34, -0.043, 0.90], 0.72, [-0.5, 1, 0.5], '#8a857d'], ['small1', [-0.80, 0, 0.56], 0.66, 2.6, '#7d7972'], ['small3', [0.96, 0, 0.42], 0.42, 5.5, '#77726b'], ['small2', [-0.20, 0, -1.06], 0.38, 3.3, '#88837b']],
];
/** Loose stones a stride across: broken ones on bare rock, and ones the water has rounded along the shore. */
export const SHARDS: Lay[] = [['small1', [0, 0, 0], 0.62, 0.4, '#c9c4bb'], ['small3', [0.40, 0, 0.22], 0.42, 2, '#b5b0a7'], ['small2', [-0.34, 0, 0.30], 0.38, 4, '#bdb7ac'], ['small3', [0.10, 0, -0.44], 0.26, 1, '#a7a299'], ['small1', [-0.42, 0, -0.26], 0.22, 5, '#c4bcb0']];
export const COBBLES: Lay[] = [['cobble1', [0, 0, 0], 0.62, 0.4, '#c9c4bb'], ['cobble3', [0.42, 0, 0.20], 0.44, 2, '#b1a796'], ['cobble2', [-0.36, 0, 0.28], 0.50, 4, '#c2b8a8'], ['cobble1', [0.12, 0, -0.42], 0.34, 1, '#a39c91'], ['cobble3', [-0.44, 0, -0.24], 0.28, 5, '#c9bba6'], ['cobble2', [0.52, 0, -0.30], 0.22, 3, '#aaa59c']];

/** Only the biggest of them is drawn with all its triangles. */
const SMALLER = (lay: Lay[]) => lay.map((l) => (l[2] > 0.5 ? 0 : 1));

/** An oval patch wrapped round a trunk of radius `r`: `half` radians to each side, `h` metres up and down. */
function scar(r: number, half: number, h: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r, r, h * 2, 8, 8, true, -half, half * 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) / h, a = Math.atan2(p.getX(i), p.getZ(i)) * Math.sqrt(Math.max(0, 1 - t * t));
    p.setXYZ(i, Math.sin(a) * r, p.getY(i), Math.cos(a) * r);
  }
  g.computeVertexNormals();
  return g;
}

const lam = (o: THREE.MeshLambertMaterialParameters, p: Omit<Patch, 'key'> & { key: string }) => patch(new THREE.MeshLambertMaterial({ vertexColors: true, ...o }), p);
/** #139: with the screen's multisampling, a card's cut-out edge is smoothed by coverage instead of stair-stepping. */
const card = { alphaTest: 0.42, side: THREE.DoubleSide, alphaToCoverage: true };

/** A spruce's trunk and a dead one's; and a spruce no higher than you. */
const TRUNK: Sway = { ...SPRUCES, leaf: 0 }, YOUNG: Sway = { as: 'low', lean: 0.16, gives: 0.35 };

export class Plants {
  readonly group = new THREE.Group();
  readonly spots = new Map<number, Spot>();
  private kinds = new Map<string, Kind>();
  private mats: Record<string, THREE.Material>;
  private cells = new Map<number, Spot[]>();
  private key = '';
  private lookKey = '';
  private baked = '';
  /** Small growth close round you, by kind; and what stands in each block of tiles, worked out once. */
  private small: THREE.InstancedMesh[] = [];
  /** The same with fewer triangles, for further off (where there's any point). */
  private smallLow: (THREE.InstancedMesh | null)[] = [];
  /** And for a few steps round you, leaf by leaf (`leaved` in flora.ts): at the finest two settings only. */
  private smallNear: (THREE.InstancedMesh | undefined)[] = [];
  private blocks = new Map<number, Float32Array[]>();
  private blockKey = ''; private smallKey = '';
  /** Things standing under a shelter you built: not drawn, and not in your way. */
  hidden = new Set<number>();
  /** Where nothing small grows: under your shelters and round your fires (metres). Set by the camp. */
  clear: { x: number; z: number; r: number; low?: 'all' | 'high' }[] = [];
  /** #141: how worn a tile is by your walking (0..1), and a number that changes when any of it does. Set by the world. */
  worn: (i: number) => number = () => 0;
  wornRev: () => number = () => 0;
  /** The tiles moose keep trodden: nothing small is left standing on them, and no snow lies heaped. */
  private trod: ReadonlySet<number> = new Set();
  tread(tiles: ReadonlySet<number>) { this.trod = tiles; this.blocks.clear(); this.smallKey = ''; }
  /** The woods past the edge of the map, as far pictures: the skyline is forest, not bare hills. */
  private beyond: THREE.InstancedMesh[] = []; private edge: Stand[] = [];
  /** The map's own trees by the block, put together as they come into view. */
  private stands = new Map<number, Stand>();
  /** Trees you've felled, going over or lying there (./felled.ts), and who's told as one's hinge tears and as each length of it comes down. */
  private falling: { f: Felled; o: WorldObject }[] = []; onFell: ((e: Fell, o: WorldObject, way: number) => void) | null = null;
  /** What stands near you with some weight to it, nearest first, and a number that changes when it's picked again. */
  readonly standing: Spot[] = []; picked = 0;
  /** The shade where each of those meets the ground (#168). */
  *footing(): Iterable<Contact> {
    const deep = heaped(U.snow.value); // which throws light back into the shade, and is heaped against boulders and fallen trees: over the shade, which would end along its edge in a line
    for (const sp of this.standing) { const [long, wide, dark] = FOOTING[sp.o.type], cut = isTree(sp.o.type) && this.g.amountOf(sp.o) <= 0 ? 0.75 : 1; yield { x: sp.x, z: sp.z, long: long * sp.s * cut, wide: wide * sp.s * cut, turn: sp.r, dark: sp.o.type === 'bush' && this.g.day > 15 ? dark * 0.5 : sp.o.type === 'rocks' || sp.o.type === 'deadfall' ? dark * (1 - clamp(deep * 5)) : dark * (1 - 0.4 * deep) }; }
  }
  /** Tiles off at which the weather hides everything: nothing's drawn past it. */
  lost = 999;
  full = 17;
  /** Tiles within which logs, moss and berries are drawn with all their triangles. */
  fine = 9;

  private mossy: THREE.Texture;
  constructor(private g: Game, private land: Land, tex: Textures) {
    this.mossy = tex.moss;
    onGround(land.relief);
    this.mats = {
      bark: lam({ map: tex.bark }, { key: 'bark', sway: TRUNK, cut: true, tree: 'uRoots', shine: { wet: 0.7 }, ...FOOT, color: `gHigh = diffuseColor.a;\n${FOOT.color!.replace('* (1.0 - 0.75 * uShed);', '* (1.0 - 0.75 * uShed) * smoothstep(0.30, 0.46, vColor.g); // (up in the crown the boughs have caught it)')}`, bump: STOOD }),
      fell: lam({ map: tex.bark }, { key: 'fell', cut: true, ...SINKS, shine: { wet: 0.8 }, uniforms: { uMoss: { value: tex.moss }, uLitter: { value: tex.litter }, uGravel: { value: tex.gravel } }, pars: 'uniform sampler2D uMoss, uLitter, uGravel; float gHigh = 0.5, gCut = 1.0, gRim = 0.0; vec2 gEarth = vec2(0.0);', bump: `${CARVED.replace('hx = gCut', 'hx = gEarth.x + gCut').replace('hy = gCut', 'hy = gEarth.y + gCut')}\n${CAPPED}`, color: LYING }),
      standing: lam({ map: tex.bark }, { key: 'standing', sway: SNAGS, cut: true, tree: 'uRoots', shine: { wet: 0.7 }, ...FOOT, pars: `${FOOT.pars} float gRelief = 0.5;`, color: `${STANDING}\n${FOOT.color}\n${STANDING_SNOW}`, bump: STOOD }),
      birch: lam({ map: tex.birch }, birchBark(tex.bark)), stub: lam({ map: tex.birch }, birchBark(tex.bark, true)), // one shader for both
      // #137: snow lies on the tops of boughs you look down on, in clumps; undersides and the inner crown stay dark green.
      bough: lam({ map: tex.bough, ...card }, { key: 'bough', wide: true, sway: SPRUCES, cut: true, tree: 0, soft: true, through: 0.5, color: BOUGH_SNOW, ...bitten(0) }),
      leaves: lam({ map: tex.leaves, ...card }, { key: 'leaves', wide: true, sway: BIRCHES, cut: true, tree: 1.2, soft: true, through: 1.6 }),
      twigs: lam({ map: tex.twigs, ...card }, { key: 'twigs', wide: true, sway: BIRCHES, cut: true, tree: 1.2, soft: true, color: 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.8, 0.86), max(uRime * 0.38, smoothstep(0.4, 1.0, uSnow) * 0.14 * (1.0 - uShed)));', ...bitten(0.5) }),
      grass: lam({ map: tex.grass, ...card }, { key: 'grass', sway: GRASS, soft: true, through: 0.9, fade: [20, 29], color: 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.85, 0.9), clamp(uSnow * 0.5 + uRime * 0.5, 0.0, 0.8));' }),
      cattail: lam({ map: tex.cattail, ...card }, { key: 'cattail', sway: REEDS, soft: true, ...REED_SNOW }),
      fern: lam({ map: tex.fern, ...card }, { key: 'fern', sway: HERBS, soft: true, through: 0.8, fade: [20, 29], color: 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.85, 0.9), clamp(uSnow * 0.6 + uRime * 0.5, 0.0, 0.8));' }),
      sapling: lam({ map: tex.bough, ...card }, { key: 'sapling', wide: true, sway: YOUNG, snow: true, hold: 0.7, soft: true, cut: true, through: 0.5, fade: [21, 29] }),
      pebble: lam({}, { key: 'pebble', snow: true, fade: [16, 26], color: 'diffuseColor.rgb *= (0.7 + 0.6 * vnoise(vWP.xz * 23.0 + vWP.y * 19.0)) * (0.6 + 0.4 * smoothstep(0.0, 0.25, vWP.y));' }),
      moss: lam({}, { key: 'moss', snow: true, fade: [20, 29], uniforms: { uTurf: { value: tex.turf } }, pars: 'uniform sampler2D uTurf;', color: `{
        vec3 an = abs(normalize(vWN)); an /= an.x + an.y + an.z;
        float t = dot(texture2D(uTurf, vWP.zy * 1.9).rgb * an.x + texture2D(uTurf, vWP.xz * 1.9).rgb * an.y + texture2D(uTurf, vWP.xy * 1.9).rgb * an.z, vec3(0.4, 0.5, 0.1));
        diffuseColor.rgb *= (0.12 + 3.4 * t) * (0.65 + 0.5 * vnoise(vWP.xz * 7.0)) * vec3(1.06, 0.92, 0.8);
      }` }),
      plain: lam({}, { key: 'plain', snow: true, cut: true, sway: BIRCHES }), // berries move with the bush they hang on; mushrooms are too low to (`blown`)
      blaze: lam({}, { key: 'blaze', cut: true }),
      rock: rockMat(tex, 'rock', true), shard: rockMat(tex, 'shard', true, [18, 28]), cobble: rockMat(tex, 'cobble', false, [18, 28]),
    };
    if (model('spruce')) this.addNeedles();
    if (floraReady()) Object.assign(this.mats, floraMats(tex.moss));
    const wood = scanMat(tex, 'wood'), bits = scanMat(tex, 'bits', [18, 27]);
    if (wood && bits) { this.mats.scan = wood; this.mats.bits = bits; }
    this.make();
    const w = g.world, stood = new Uint8Array(w.w * w.h); for (const o of w.objects) if (isTree(o.type)) stood[o.y * w.w + o.x] = 1;
    const crowd = (x: number, y: number) => { let n = -1; for (let j = Math.max(0, y - 2); j <= Math.min(w.h - 1, y + 2); j++) for (let i = Math.max(0, x - 2); i <= Math.min(w.w - 1, x + 2); i++) n += stood[j * w.w + i]; return n; };
    for (const o of w.objects) {
      const { h, x, z, r } = lie(o);
      const v0 = ((h >>> 8) & 31) / 31, s = o.type === 'spruce' ? 0.55 + Math.pow(v0, 1.5) * 1.05 : isTree(o.type) ? 0.74 + v0 * 0.52 : (0.85 + (((h >>> 8) & 31) / 31) * 0.35) * (o.type === 'mushroom' ? 1.15 : 1);
      const sp: Spot = { o, x: x * S, z: z * S, y: land.relief.at(x, z) - 0.05, s, r, tint: ((h >>> 20) & 31) / 31, shape: o.type === 'spruce' ? spruceShape(crowd(o.x, o.y), (hashXY(o.x, o.y, o.id + 313) >>> 9 & 1023) / 1024) : o.type === 'birch' && (hashXY(o.x, o.y, o.id + 313) >>> 9 & 1023) < 360 ? 1 : 0, m: new Float32Array(16), c: [1, 1, 1] };
      if (o.type === 'cattail') { for (let a = 0; a < 6; a++) sp.y = Math.min(sp.y, land.relief.at(x + Math.cos(a) * 0.25, z + Math.sin(a) * 0.25) - 0.05); sp.y = Math.max(sp.y, -0.35); } // (rooted on the low side of them too)
      this.spots.set(o.id, sp);
      // Small trees are slim, big ones broad; and no two the same green.
      const tree = isTree(o.type), wide = o.type === 'spruce' ? s * (0.78 + (((h >>> 25) & 15) / 15) * 0.5) : s, v = tree ? 0.72 + sp.tint * 0.5 : 0.9 + sp.tint * 0.2, warm = ((h >>> 17) & 15) / 15 - 0.5;
      this.q.setFromAxisAngle(this.up, sp.r); this.sc.set(wide, s, wide);
      // A boulder has settled into the slope it's on till no side of it hangs clear, and is broader, lower or longer than the next.
      if (o.type === 'rocks') {
        const R = land.relief, e = 0.35, dx = (R.at(x + e, z) - R.at(x - e, z)) / (2 * e) * 0.8, dz = (R.at(x, z + e) - R.at(x, z - e)) / (2 * e) * 0.8;
        let gap = 0; for (let a = 0; a < 6.2; a += Math.PI / 4) { const u = Math.cos(a) * 0.42, v = Math.sin(a) * 0.42; gap = Math.max(gap, dx * u + dz * v + R.at(x, z) - R.at(x + u, z + v)); }
        sp.y -= clamp(gap - 0.04, 0, 0.35); this.q.premultiply(this.lean.setFromUnitVectors(this.up, this.p.set(-dx, S, -dz).normalize()));
        this.sc.set(s * (0.9 + sp.tint * 0.22), s * (0.82 + ((h >>> 25) & 15) / 15 * 0.36), s * (1.1 - sp.tint * 0.2));
      }
      // A fallen tree lies along the ground, whichever way that slopes.
      if (o.type === 'deadfall') { const R = { at: (x: number, z: number) => land.relief.at(x, z) - land.relief.pits.at(x, z).up }, e = 0.7; this.q.premultiply(this.lean.setFromUnitVectors(this.up, this.p.set((R.at(x - e, z) - R.at(x + e, z)) / (2 * e), S, (R.at(x, z - e) - R.at(x, z + e)) / (2 * e)).normalize())); }
      this.m.compose(this.p.set(sp.x, sp.y, sp.z), this.q, this.sc).toArray(sp.m);
      sp.c = o.type === 'spruce' ? [v * 0.8 * (1 + warm * 0.17), v * 0.79, v * 0.79 * (1 - warm * 0.2)] : o.type === 'mushroom' ? [v * 1.35, v * 1.12, v * 0.92] : [v, v, v]; // caps bright enough to pick out of the brown leaves
      // A patch, not one clump: three more by it, each smaller than the last, so it shows among the leaves and grass.
      if (o.type === 'mushroom') { const R = land.relief, dry = (x: number, z: number) => R.inBrook(x / S, z / S) < 0.1 && R.at(x / S, z / S) > 0.02; sp.also = [0.86, 0.66, 0.48].flatMap((i, n) => {
        for (let t = 0; t < 5; t++) { // (none in the water: on the next side of the patch, then)
          const a = sp.r + n * 2.3 + t * 1.25, out = 0.42 + n * 0.16, ax = sp.x + Math.sin(a) * out, az = sp.z + Math.cos(a) * out, k = s * i; if (!dry(ax, az)) continue;
          this.q.setFromAxisAngle(this.up, a * 1.7);
          return [{ ...sp, m: this.m.compose(this.p.set(ax, R.at(ax / S, az / S) - 0.05, az), this.q, this.sc.set(k, k, k)).toArray(new Float32Array(16)) as Float32Array }];
        }
        return [];
      }); }
      const c = this.cell(o.x, o.y), list = this.cells.get(c);
      if (list) list.push(sp); else this.cells.set(c, [sp]);
    }
    this.makeSmall();
    this.makeBeyond();
    this.boulders = [...this.spots.values()].filter((sp) => sp.o.type === 'rocks' || sp.o.type === 'deadfall'); this.heaped = new BoulderSnow(land); this.group.add(this.heaped.mesh);
    this.rooted = new Roots(land.relief, [...this.spots.values()].filter((sp) => isTree(sp.o.type) && sp.s > 0.72).map((sp) => ({ id: sp.o.id, x: sp.x / S, y: sp.z / S, r: 0.15 * Math.hypot(sp.m[0], sp.m[2]), stands: () => g.amountOf(sp.o) > 0 })));
    const over = this.inst(this.rooted.geo, this.mats.fell, 1, false); over.setMatrixAt(0, this.m.identity()); over.count = 1;
  }
  private boulders: Spot[]; private heaped: BoulderSnow;
  /** Roots over the ground about the bigger trees (roots.ts), in the bark of a fallen log. */
  private rooted: Roots;
  /** The boulders and fallen trees near enough for the snow on them to be a shape of its own, once it lies deep. */
  private snowy(px: number, py: number, as: (sp: Spot) => string | null): Boulders[] {
    if (heaped(U.snow.value) <= 0) return [];
    return this.boulders.flatMap((sp) => {
      const d = Math.hypot(sp.o.x + 0.5 - px, sp.o.y + 0.5 - py); if (d >= this.fine * 1.6 || this.hidden.has(sp.o.id)) return [];
      const name = as(sp), log = sp.o.type === 'deadfall', geo = !name || log && !this.felled ? null : log ? capOf(fallenAs(sp.o.id)) : this.kinds.get(name)!.meshes[0].geometry;
      return geo ? [{ id: sp.o.id, geo, m: sp.m, cap: log, close: d < 7 }] : [];
    });
  }

  /** The spruce built in Blender: its boughs are laid from photographs of real shoots (art/spruces.py), with their own relief (the further ones do without it). */
  private addNeedles() {
    const M = this.mats, eaten = bitten(0);
    M.needles = needleMat({ key: 'needles', wide: true, sway: SPRUCES, cut: true, tree: 0, ...eaten }, true, false, true); M.sprigs = needleMat({ key: 'sprigs', wide: true, sway: { ...SPRUCES, shared: true }, cut: true, tree: 0, ...eaten }, false, false, true);
    M.hung = needleMat({ key: 'sprigs', wide: true, sway: { ...SNAGS, shared: true }, cut: true, tree: 0, ...eaten }, false, false, true); // (the same shader as the sprigs': only how it stands in the wind is another)
    M.young = needleMat({ key: 'young', sway: YOUNG, cut: true, fade: [21, 29], near: [1.5, 3.2] }, false, false, true);
  }
  /** A run on a slow connection starts with the spruce made in code. Once the Blender ones are in, they take its place (#184): the far cards stay, and their picture is taken again. */
  private grown: boolean[] = [];
  private lateSpruce() {
    const had = !!this.mats.needles, now = SPRUCE_MODELS.map((n) => !!model(n)); if (!now[0] || had && now.every((v, i) => v === this.grown[i])) return;
    if (!had) this.addNeedles();
    for (let v = 0; v < now.length; v++) {
      if (had && now[v] === this.grown[v]) continue;
      const name = `spruce${v}`, old = this.kinds.get(name)!;
      for (const m of old.meshes) { m.geometry.dispose(); m.dispose(); m.removeFromParent(); }
      this.built(name, 420, this.leafy(v)); this.kinds.get(name)!.far = old.far;
    }
    this.grown = now; this.baked = this.key = this.blazeKey = ''; // the Blender trunk is a little stouter, so blazes are cut again too
  }

  /** The low boughs of the spruces you stand among, twig by twig (`twigged`): one shape for each of the four, drawn for the `CLOSEST` of them nearest your eye. */
  private twigs: (THREE.InstancedMesh | undefined)[] = [];
  private twigKey = '';
  private leafy(v: number) { const old = this.twigs[v]; if (old) { old.geometry.dispose(); old.dispose(); old.removeFromParent(); this.twigs[v] = undefined; } this.twigKey = ''; return spruceShapes(v); }
  /** Which trees those are: asked each frame, as you can look about without taking a step. Where there are more of them than there's room for, they change over nearer to you. */
  private nearBoughs(eye: Eye, px: number, py: number, yaw: number) {
    if (!this.mats.needles) return;
    // They're made where they're drawn at all, a shape a picture, and kept from run to run.
    const none = DETAIL.least ? -1 : SPRUCE_MODELS.findIndex((_, v) => !this.twigs[v]); if (none >= 0) { const cards = this.kinds.get(`spruce${none}`)?.meshes[1].geometry; if (cards) { this.twigs[none] = this.inst(shoots(none, cards), this.mats.needles, CLOSEST, false); this.twigKey = ''; } }
    const fx = Math.sin(yaw), fy = -Math.cos(yaw), near: [number, Spot][] = [], [full, gone] = CHANGE;
    if (!DETAIL.least) for (let cy = Math.max(0, Math.floor((eye.y - 5) / 8)); cy <= (eye.y + 5) / 8; cy++) for (let cx = Math.max(0, Math.floor((eye.x - 5) / 8)); cx <= (eye.x + 5) / 8; cx++) for (const sp of this.cells.get(cy * 64 + cx) ?? []) {
      if (sp.o.type !== 'spruce' || this.hidden.has(sp.o.id) || this.g.amountOf(sp.o) <= 0) continue; const x = sp.x / S - eye.x, y = sp.z / S - eye.y, d = Math.hypot(x, y) * S;
      if (d < gone && x * fx + y * fy > -1.4 && Math.hypot(sp.x / S - px, sp.z / S - py) < this.fine) near.push([d, sp]);
    }
    near.sort((a, b) => a[0] - b[0]); const to = Math.min(gone, near[CLOSEST]?.[0] ?? gone); CLOSE.value.set(...(DETAIL.least ? [-2, -1] : [to * full / gone, to]) as [number, number]); near.length = Math.min(near.length, CLOSEST);
    const key = `${U.snow.value < 0.25}${near.map(([, sp]) => sp.o.id)}`; if (key === this.twigKey) return; this.twigKey = key;
    for (const m of this.twigs) if (m) { m.count = 0; m.geometry.userData.runs[0][1] = U.snow.value < 0.25 ? m.geometry.userData.bare : m.geometry.index!.count; } for (const [, sp] of near) { const m = this.twigs[sp.shape]; if (m) put(m, sp); } for (const m of this.twigs) if (m) send(m);
  }

  /** The kinds of thing built in Blender beside the spruce, by the name `modelOf` gives them. */
  private makeFlora() {
    const Q = SQUARE, birch = BIRCH, bush = (name: string, square: number, berries: boolean, leaves = 0) => this.built(name, 260, [[leaves ? leaved('bush', square, leaves, 0.035, true, square === Q.bushBare) : plant('bush', [square]), 'spray'], ...(berries ? [[redBerries(), 'spray', false]] as [THREE.BufferGeometry, string, boolean][] : [])], BUSH);
    for (const [n, k] of [['birch', ''], ['birch2', '2']]) {
      const as = (name: string, squares: number[], share?: number, reach?: number) => this.built(`${n}_${name}`, 200, [[plant(`birchwood${k}`), 'birch'], [birchCrown(`birchcrown${k}`, squares, share, reach), 'spray']], birch);
      as('full', [Q.leafy, Q.leafy2]); as('thin', [Q.thin, Q.leafy2], 0.85); as('bare', [Q.bare], 0.8, 1.25);
    }
    this.makeSnag();
    this.built('stump', 400, [[wild('stump'), 'dead']]); this.built('birchstump', 200, birchStump());
    bush('bush_autumn', Q.bushRed, true, 24); bush('bush_berries', Q.bushThin, true, 7); bush('bush_bare', Q.bushBare, false, 2);
    for (const [n, square] of [['bush_autumn', Q.bushRed], ['bush_berries', Q.bushThin], ['bush_bare', Q.bushBare]] as const) this.kinds.get(n)!.pose = posed(plant('bush', [square])); // (by its cards: single leaves are too small for it)
    this.built('mushroom', 360, [[mushrooms(), 'wild']]);
    this.built('cattail', 160, [[plant('cattail'), 'reed']]);
  }
  /** A dead spruce still standing. The one built in Blender comes with the fallen trees, and wears the spruces' own twigs. */
  private makeSnag() { const M = this.mats; this.built('snag', 60, fallenReady() && M.hung ? [[fallen('standing'), 'standing'], [fallen('lichen'), 'hung']] : [[wild('snag'), 'dead']], SNAG); this.stood = fallenReady() && !!M.hung; }
  private stood = false;
  private lateSnag() {
    if (this.stood || !this.mats.hung || !fallenReady() || !this.mats.spray) return;
    const was = this.kinds.get('snag')!, { far } = was; for (const m of [...was.meshes, ...was.low ?? []]) { m.geometry.dispose(); m.dispose(); m.removeFromParent(); }
    this.makeSnag(); const f = this.kinds.get('snag')!.far!; f.mesh.geometry.dispose(); (f.mesh.material as THREE.Material).dispose(); f.mesh.dispose(); f.mesh.removeFromParent(); f.rt.dispose(); this.kinds.get('snag')!.far = far; this.baked = this.key = '';
  }
  /** Their small growth: takes the place of the kinds made in code, if they were, and adds more after the rest (`more` is where those start). */
  private floraSmall() {
    const M = this.mats, small = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number) => this.inst(geo, mat, n, false, 1), far = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number) => ranged(small(geo, mat, n), () => 1);
    for (const m of [...this.small.splice(0, this.plain), ...this.smallLow.splice(0, this.plain)]) if (m) { m.geometry.dispose(); m.dispose(); m.removeFromParent(); }
    const young = M.young ?? M.sapling, sapling = M.young ? plant('young', undefined, 'spruce') : null, grass = skirted(level(plant('grass')), SQUARE.grass), moss = cushion(LOW.moss, [LOW.moss, 1], 0.12, 9, 0, 1.5, 3), fern = ferns(), stones = heap(COBBLES, SMALLER(COBBLES)), shards = heap(SHARDS, SMALLER(SHARDS));
    this.small.unshift(small(upNormals(grass), M.turf, 2600), small(moss, M.low, 600), small(fern, M.frond, 700), small(sapling ?? domeNormals(this.youngSpruce()), young, 420), small(stones, M.cobble, 700));
    this.smallLow.unshift(far(grass, M.turf, 2600), far(moss, M.low, 600), far(fern, M.frond, 700), sapling && far(sapling, young, 420), far(stones, M.cobble, 700));
    this.more = this.small.length;
    const lichen = cushion(LOW.lichen, [LOW.lichenSide, 0.5], 0.06, 7, 46, 1.9), lingon = lingonberry(), weed = fireweed(), leaves = fallenLeaves();
    for (const [geo, mat, n] of [[upNormals(skirted(level(plant('sedge')), SQUARE.sedge)), M.turf, 1600], [lichen, M.low, 700], [lingon, M.lingon, 700], [weed, M.fireweed, 260]] as const) { this.small.push(small(geo, mat, n)); this.smallLow.push(geo === lichen || geo === lingon || geo === weed ? far(geo, mat, n) : null); }
    this.small.push(small(leaves, M.lying, LEAF_LOTS)); this.smallLow.push(far(leaves, M.lying, LEAF_LOTS));
    this.small.push(small(shards, M.shard, 500)); this.smallLow.push(far(shards, M.shard, 500));
    this.smallNear[2] = small(ferns(13, 7, true), M.frond, NEAR_BRUSH / 2);
    for (const [name, square] of [['heath', SQUARE.bushRed], ['heath', SQUARE.bushBare], ['heath2', SQUARE.bushRed]] as const) { const low = plant(name, [square]); this.small.push(small(low, M.under, 1100)); this.smallLow.push(far(low, M.under, 1100)); this.smallNear[this.small.length - 1] = small(square === SQUARE.bushRed ? leaved(name, square, 24, 0.030, false) : leaved(name, square, 2, 0.022, false, true), square === SQUARE.bushRed ? M.lingon : M.under, square === SQUARE.bushRed ? NEAR_BRUSH : NEAR_BRUSH / 2); }
    for (const [name, n] of [['plumes', 900], ['fescue', 2400]] as const) { const geo = upNormals(skirted(level(plant(name)), SQUARE[name])); this.small.push(small(geo, M.turf, n)); this.smallLow.push(far(geo, M.turf, n)); }
    for (const geo of [cushion(LOW.red, [LOW.redSide, 0.66], 0.055, 4, 46, 2.7, 3), cushion(LOW.crow, [LOW.crowSide, 0.62], 0.05, 5, 46, 2.3)]) { this.small.push(small(geo, M.low, 1300)); this.smallLow.push(far(geo, M.low, 1300)); }
    this.small.push(small(sward(16), M.turf, 3200)); this.smallLow.push(far(sward(7), M.turf, 3200));
    // And what goes on where those leave off: grass, tall grass, brush in leaf, brush bare.
    for (const m of this.drifts) { m.geometry.dispose(); m.dispose(); m.removeFromParent(); }
    this.drifts = ([[drift([SQUARE.fescue, SQUARE.sedge, SQUARE.grass], 7, 2.3, 0.72), 2200], [drift([SQUARE.plumes, SQUARE.grass, SQUARE.plumes, SQUARE.sedge], 6, 2.1, 0.94), 1400], [drift([SQUARE.bushRed, SQUARE.bushThin, SQUARE.bushRed], 14, 2.0, 0.44, 1, 1.2), 1400], [drift([SQUARE.bushBare], 11, 1.7, 0.42), 1400]] as const).map(([geo, n]) => small(geo, M.drift, n));
    this.fields.clear(); this.fieldKey = ''; this.brushBeyond();
  }
  /** What the brush beyond is drawn as: the patches it goes on from, of fewer and bigger cards, once their pictures are in. */
  private brushBeyond() {
    const m = this.beyond[5]; if (!m || !this.mats.brush) return; if (this.brushes.length) return;
    this.brushes = [drift([SQUARE.bushRed, SQUARE.bushThin, SQUARE.bushRed], 7, 2.0, 0.55, 1, 1.0), drift([SQUARE.bushBare], 6, 1.8, 0.5)];
    m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.material = this.mats.brush; m.geometry = this.brushes[0]; m.visible = true;
  }
  private more = 0;
  /** The patches on open ground further off than single tufts are drawn (`drift` in flora.ts), by blocks of 8 x 8 tiles. */
  private drifts: THREE.InstancedMesh[] = []; private fields = new Map<number, Float32Array[]>(); private fieldKey = '';
  /** Whether one of the small kinds is low brush. */
  private brush(kind: number) { return this.more > 0 && kind >= this.more + 6 && kind <= this.more + 8; }
  /** Snow lying over what's buried in the woods, drawn as the ground itself is, so it runs into it without an edge. */
  mounds!: Mounds; readonly heaps = new Heaps();
  /** The same for a slow connection as `lateSpruce`: they take over once they're in. */
  private lateFlora() {
    if (this.mats.spray || !floraReady()) return;
    Object.assign(this.mats, floraMats(this.mossy));
    const was = new Map(['birch_full', 'birch_thin', 'birch_bare', 'birch2_full', 'birch2_thin', 'birch2_bare', 'snag', 'stump', 'birchstump', 'bush_autumn', 'bush_berries', 'bush_bare', 'mushroom', 'cattail'].map((n) => [n, this.kinds.get(n)!]));
    for (const k of was.values()) for (const m of [...k.meshes, ...k.low ?? []]) { m.geometry.dispose(); m.dispose(); m.removeFromParent(); }
    this.makeFlora();
    for (const [n, k] of was) if (k.far) { const f = this.kinds.get(n)!.far!; f.mesh.geometry.dispose(); (f.mesh.material as THREE.Material).dispose(); f.mesh.dispose(); f.mesh.removeFromParent(); f.rt.dispose(); this.kinds.get(n)!.far = k.far; }
    this.floraSmall(); this.blocks.clear();
    this.baked = this.key = this.smallKey = this.blazeKey = '';
  }

  /**
   * The woods past the edge of the map, of the far trees' own pictures, so the seasons and the snow show on them too: old and young spruce, thick
   * here and thin there, some with their tops broken off, birch in groves, and dead trunks. And the low brush on the map's own far shores, or every
   * wood there would end in one straight row of trunks: it's too small to see from nearer than the small growth reaches.
   */
  /** Brush in leaf and bare. */
  private brushes: THREE.BufferGeometry[] = [];
  private makeBeyond() {
    const { w, h, tiles, seed } = this.g.world, R = this.land.relief, r = rand(77), lie = new Noise(seed ^ 0x51), far = (k: string) => this.kinds.get(k)!.far!.mesh, pic = (k: string) => (far(k).material as THREE.MeshLambertMaterial).map;
    // A broken top: the picture cut off aslant.
    const broken = far('spruce1').geometry.clone(), uv = broken.attributes.uv, at = broken.attributes.position; for (let n = at.count / 2, i = n; i < 2 * n; i++) { const k = 0.74 + 0.08 * (i - n) / (n - 1), x = (1.1 - 0.88 * k) / 0.22; uv.setXY(i, 0.5 + (uv.getX(i) - 0.5) * x, k); at.setXY(i, at.getX(i) * x, at.getY(i) * k); }
    const o = { alphaTest: 0.2, side: THREE.DoubleSide, alphaToCoverage: true }, wood = (k: string) => patch(new THREE.MeshLambertMaterial({ map: pic(k), ...o, alphaTest: k.startsWith('spruce') ? 0.32 : 0.2 }), distant('beyond', k));
    this.beyond = ([[far('spruce0').geometry, wood('spruce0'), 1500], [far('spruce1').geometry, wood('spruce1'), 1300], [broken, wood('spruce1'), 150], [far('birch_full').geometry, wood('birch_full'), 620], [far('snag').geometry, wood('snag'), 130], [far('bush_autumn').geometry, wood('bush_autumn'), 6000], [far('spruce2').geometry, wood('spruce2'), 900], [far('spruce3').geometry, wood('spruce3'), 900]] as [THREE.BufferGeometry, THREE.Material, number][]).map(([g, m, n]) => this.inst(g, m, n, false, 6));
    this.beyond[5].visible = false; this.brushBeyond();
    const count = this.beyond.map(() => 0), by = new Map<number, Parameters<typeof stand>[3]>();
    const grow = (k: number, x: number, y: number, up: number, wide: number, high: number, v: number, warm: number) => {
      const mesh = this.beyond[k], at = (Math.floor(y / 16) + 9) * 64 + Math.floor(x / 16) + 9; if (count[k]++ >= mesh.instanceMatrix.count) return;
      this.q.setFromAxisAngle(this.up, r() * 6.283); if (k === 5) this.q.premultiply(this.lean.setFromUnitVectors(this.up, this.p.set(R.at(x - 0.6, y) - R.at(x + 0.6, y), 1.2 * S, R.at(x, y - 0.6) - R.at(x, y + 0.6)).normalize())); // (it lies along the ground)
      this.m.compose(this.p.set(x * S, up - 0.3, y * S), this.q, this.sc.set(wide, high, wide));
      if (!by.has(at)) by.set(at, []);
      by.get(at)!.push({ mesh, m: this.m.toArray(), c: k === 5 ? TURNS[Math.floor(warm * 0.999 * TURNS.length)].map((c) => c * v) : k === 3 ? [v, v * (0.92 + warm), v * 0.9] : [v * 0.86 * (1 + warm), v * 0.8, v * 0.8 * (1 - warm)] });
    };
    for (let i = 0; i < 5200; i++) {
      // A spot on the edge, then some way out from it.
      const side = i & 3, t = r(), deep = 1.5 + 56 * r() ** 1.5, out = 1 + deep / (Math.min(w, h) / 2);
      const x = w / 2 + (side < 2 ? t * 2 - 1 : side === 2 ? -1 : 1) * w / 2 * out, y = h / 2 + (side < 2 ? (side ? 1 : -1) : t * 2 - 1) * h / 2 * out, up = this.land.beyond(x, y);
      if (r() > 0.25 + 1.5 * ease(0.3, 0.6, lie.at(x * 0.11 + 40, y * 0.11))) continue; // clearings
      const old = 0.72 + 0.62 * lie.at(x * 0.05 + 9, y * 0.05 + 31), kind = r(), v = 0.55 + r() * 0.5, warm = (r() - 0.5) * 0.3;
      if (kind < 0.05 + 0.75 * ease(0.52, 0.66, lie.at(x * 0.08 + 90, y * 0.08))) grow(3, x, y, up, old * (0.8 + r() * 0.5), old * (0.95 + r() * 0.4), 0.75 + r() * 0.45, (r() - 0.5) * 0.25);
      else if (r() < 0.045) grow(4, x, y, up, 1, 0.9 + r() * 0.6, 0.8 + r() * 0.3, 0);
      else if (r() < 0.05) grow(2, x, y, up, old * 1.1, old * (1.2 + r() * 0.4), v, warm);
      else { const s = old * (r() < 0.24 ? 0.3 + 0.35 * r() : r() < 0.07 ? 1.5 : 0.92 + 0.42 * r()); grow([0, 1, 6, 7][Math.floor(r() * 4)], x, y, up, s * (0.62 + r() * 0.42), s, v, warm); }
    }
    for (let i = 0; i < 7000; i++) {
      const x = 2 + r() * (w - 4), y = 2 + r() * (h - 4), k = Math.floor(y) * w + Math.floor(x), t = tiles[k], wet = R.toLake[k];
      if (t !== Tile.Forest && t !== Tile.Meadow && t !== Tile.Bog || r() > Math.exp(-wet / 12) || this.shingle(x, y) > 0.1) continue;
      // Where the ground itself is red with it, in drifts wider than they're tall (as near by: BRUSHY), from rust to ochre as the ground is.
      if (r() > (0.12 + 0.88 * this.land.heath.at(x, y).scrub) * (1 - this.land.shade[k] / 400)) continue;
      const long = 0.8 + 1.5 * r(), a = r() * 3.14, warm = r(), n = 3 + Math.floor(long * 3);
      for (let j = 0; j < n; j++) { const u = (r() * 2 - 1) * long, q = (r() * 2 - 1) * 0.6, bx = x + Math.cos(a) * u - Math.sin(a) * q, by = y + Math.sin(a) * u + Math.cos(a) * q; if (bx < 1 || by < 1 || bx > w - 1 || by > h - 1 || Math.hypot(...R.slope(bx, by)) > (tiles[Math.floor(by) * w + Math.floor(bx)] === Tile.Rock ? 0.4 : 0.74)) continue; /* (a tuft laid on a steep face stands on its edge) */ grow(5, bx, by, R.at(bx, by) + 0.28, 1.0 + 0.4 * r(), 0.6 + 0.45 * r(), 0.75 + r() * 0.35, r() < 0.6 ? warm : r()); }
    }
    this.edge = [...by].map(([at, trees]) => stand((at % 64 - 9) * 16 + 8, (Math.floor(at / 64) - 9) * 16 + 8, 12, trees));
  }

  /** The small growth: tall grass, moss, dead ferns, young spruce, and loose stones. */
  private makeSmall() {
    const M = this.mats; if (!M.spray) this.plainSmall();
    const scans = !!M.bits, litter = (low: boolean) => {
      const b = new Build();
      for (const [n, x, z, a, k] of [['branch3', 0.1, 0, 0.4, 1], ['branch1', -0.45, 0.35, 2, 1], ['bark1', 0.4, 0.45, 1, 0.55], ['branch2', -0.2, -0.45, 2.7, 0.8]] as [Scan, number, number, number, number][]) b.add(M.bits, scan(n, low), '#fff0df', trs([x, -0.015, z], [0, a, 0], [k, k, k]));
      return b.geo(M.bits);
    }, old = (low: boolean) => new Build().add(M.bits, scan('stump2', low), '#efe4d4', trs([0, -0.26, 0], [0, 0, 0], [1.05, 1.75, 1.05])).geo(M.bits);
    if (scans) {
      this.small.push(this.inst(litter(false), M.bits, 260, false, 1), this.inst(old(false), M.bits, 40, false, 1));
      this.smallLow.push(this.inst(litter(true), M.bits, 260, false, 1), this.inst(old(true), M.bits, 40, false, 1));
    }
    if (M.spray) this.floraSmall();
    this.mounds = new Mounds(this.land.ground); this.group.add(this.mounds.mesh);
  }

  /** The first five of the small kinds as made in code: grass, moss, dead ferns, young spruce and loose stones, for a run that starts before the ones built in Blender are in. */
  private plainSmall() {
    const M = this.mats, r = rand(9), gb = new Build(), mb = new Build(), fb = new Build(), pb = new Build();
    for (let i = 0; i < 4; i++) gb.card(M.grass, [Math.cos(i * 2.1) * 0.2, -0.04, Math.sin(i * 2.1) * 0.2], 0.85, 0.5 + 0.08 * (i % 2), 0xffffff, [(r() - 0.5) * 0.3, i * 0.8, 0]);
    for (let i = 0; i < 7; i++) mb.ball(M.moss, [Math.cos(i * 2.4) * 0.5 * (i / 7), 0, Math.sin(i * 2.4) * 0.5 * (i / 7)], [0.3, 0.13 + 0.05 * (i % 3), 0.28], i % 2 ? '#4c6a2a' : '#5f7c34', [0, 0, 0], 8, 0.1, i);
    for (let i = 0; i < 5; i++) fb.card(M.fern, [0, -0.03, 0], 0.62, 0.72, 0xffffff, [0.55 + r() * 0.35, i * 1.257 + r() * 0.4, 0]);
    for (let i = 0; i < 6; i++) { const a = r() * 6.3, d = r() * 0.55, k = 0.04 + r() * r() * 0.13; pb.ball(M.pebble, [Math.cos(a) * d, k * 0.25, Math.sin(a) * d], [k * 1.2, k * 0.72, k], new THREE.Color().setHSL(0.08 + r() * 0.05, 0.1, 0.1 + r() * 0.17), [0, r() * 6, 0], 6, 0.2, i + 1); }
    // Further off: rounder stones and moss, and scans with a quarter of their triangles.
    const ml = new Build(), pl = new Build(), r2 = rand(9), lump = () => new THREE.SphereGeometry(1, 6, 3);
    for (let i = 0; i < 7; i++) ml.add(M.moss, lump(), i % 2 ? '#4c6a2a' : '#5f7c34', trs([Math.cos(i * 2.4) * 0.5 * (i / 7), 0, Math.sin(i * 2.4) * 0.5 * (i / 7)], [0, 0, 0], [0.3, 0.13 + 0.05 * (i % 3), 0.28]));
    for (let i = 0; i < 6; i++) { const a = r2() * 6.3, d = r2() * 0.55, k = 0.05 + r2() * r2() * 0.13; pl.add(M.pebble, lump(), new THREE.Color().setHSL(0.08 + r2() * 0.05, 0.1, 0.1 + r2() * 0.17), trs([Math.cos(a) * d, k * 0.25, Math.sin(a) * d], [0, r2() * 6, 0], [k * 1.2, k * 0.72, k])); }
    this.small = [this.inst(upNormals(gb.geo(M.grass)), M.grass, 2600, false, 1), this.inst(mb.geo(M.moss), M.moss, 300, false, 1), this.inst(upNormals(fb.geo(M.fern)), M.fern, 700, false, 1), this.inst(domeNormals(this.youngSpruce()), M.sapling, 420, false, 1), this.inst(pb.geo(M.pebble), M.pebble, 700, false, 1)];
    this.smallLow = [null, this.inst(ml.geo(M.moss), M.moss, 300, false, 1), null, null, this.inst(pl.geo(M.pebble), M.pebble, 700, false, 1)];
    this.plain = 5;
  }
  /** How many of the small kinds, from the first, are those. */
  private plain = 0;

  /** A young spruce: boughs held up and out all the way up, each with needles hanging under it, so it's as full from the side as from above (#176). */
  private youngSpruce(): THREE.BufferGeometry {
    const M = this.mats, r = rand(19), sb = new Build();
    for (let i = 0; i < 17; i++) { const f = i / 16, l = 0.5 * Math.pow(1 - f, 0.8) + 0.13; sb.bough(M.sapling, [0, 0.05 + f * 0.95, 0], l * 1.05, l * 1.15, new THREE.Color().setScalar(0.42 + f * 0.4), [1.3 - f * 0.65 + (r() - 0.5) * 0.25, i * 2.4, 0], 0.42); }
    return sb.card(M.sapling, [0, 0.96, 0], 0.1, 0.26, 0xc0c0c0).card(M.sapling, [0, 0.96, 0], 0.1, 0.26, 0xc0c0c0, [0, 1.57, 0]).geo(M.sapling);
  }

  private cell(x: number, y: number) { return (y >> 3) * 64 + (x >> 3); }

  private inst(geo: THREE.BufferGeometry, mat: THREE.Material, n: number, cast: boolean, order = 0) {
    const m = new THREE.InstancedMesh(geo, mat, n);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.setColorAt(0, new THREE.Color(1, 1, 1));
    m.frustumCulled = false; m.castShadow = cast; m.receiveShadow = true; m.count = 0; m.renderOrder = order;
    if (cast) m.customDepthMaterial = shadeOf(mat);
    this.group.add(m);
    return geo.userData.runs ? ranged(m, () => (DETAIL.least ? 1 : 0)) : m;
  }

  /** A kind of tree from shapes made ready: near ones whole, further ones (and all shadows) from its simpler run of triangles. */
  private built(name: string, max: number, parts: [THREE.BufferGeometry, string, boolean?][], far?: Shot) {
    this.kind(name, max, parts.map(([g, m, shadow = m !== 'plain']) => [{ geo: () => g } as unknown as Build, m, shadow]), far);
    this.kinds.get(name)!.low = parts.map(([g, m, shadow = m !== 'plain']) => ranged(this.inst(g, this.mats[m === 'needles' ? 'sprigs' : m], max, shadow), () => 1));
  }

  private kind(name: string, max: number, parts: [Build, string, boolean?][], far?: Shot, low?: [Build, string, boolean?][]) {
    const near = parts.map(([b, m, shadow = true]) => ({ geo: b.geo(this.mats[m]), mat: this.mats[m], shadow }));
    for (const p of near) if (p.mat === this.mats.bough || p.mat === this.mats.leaves || p.mat === this.mats.twigs) { domeNormals(p.geo); if (p.mat === this.mats.bough) crownShade(p.geo); }
    const k: Kind = { near, meshes: near.map((p) => this.inst(p.geo, p.mat, max, p.shadow)) };
    if (low) k.low = low.map(([b, m, shadow = true]) => this.inst(b.geo(this.mats[m]), this.mats[m], max, shadow));
    if (far) {
      const rt = new THREE.WebGLRenderTarget(...far.px ?? [192, 384] as [number, number], { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4 });
      k.far = { mesh: this.inst(board(far), patch(new THREE.MeshLambertMaterial({ map: rt.texture, alphaTest: name.startsWith('spruce') ? 0.32 : 0.2, side: THREE.DoubleSide, alphaToCoverage: true }), distant('far', name)), far.max, false, 2), ...far, rt };
    }
    this.kinds.set(name, k);
  }

  /** The models. */
  private make() {
    const M = this.mats, r = rand(41); this.grown = SPRUCE_MODELS.map((n) => !!M.needles && !!model(n));
    for (let v = 0; v < SPRUCE_MODELS.length; v++) {
      if (M.needles) { this.built(`spruce${v}`, 420, this.leafy(v), SPRUCE); continue; }
      const wood = new Build(), leaf = new Build(), H = 9;
      wood.log(M.bark, [0, 0.5, 0], [0, H * 0.93, 0], 0.141, '#8a8076', 0.006, 8).add(M.bark, roots(0.141, 0.85, 5, 0.62, v + 1), '#8a8076');
      const tiers = v % 2 ? 15 : 17;
      for (let i = 0; i < tiers; i++) {
        const f = i / (tiers - 1), y = H * (0.125 + 0.835 * f), reach = (v % 2 ? 1.6 : 1.85) * Math.pow(1 - f, 0.86) + 0.34, n = f > 0.55 ? 4 : 5;
        for (let k = 0; k < n; k++) {
          const a = (k / n) * 6.283 + i * 1.9 + (r() - 0.5) * 0.5, l = reach * (0.7 + r() * 0.5), drop = 1.62 + (1 - f) * 0.36 + (r() - 0.5) * 0.3, c = 0.72 + 0.4 * f + (r() - 0.5) * 0.22;
          // The bough's stem is at the trunk, its tip out and a little down.
          leaf.bough(M.bough, [Math.sin(a) * 0.05, y, Math.cos(a) * 0.05], l * 0.96, l * 1.06, new THREE.Color(c, c, c), [drop, a, (r() - 0.5) * 0.5], 0.2 + r() * 0.1);
        }
      }
      // The leader: a thin spike over a few short boughs held up round it.
      for (let k = 0; k < 6; k++) { const f = k / 5, l = 0.62 - 0.34 * f; leaf.bough(M.bough, [0, H * (0.86 + 0.11 * f), 0], l, l * 1.15, 0xffffff, [1.25 - 0.55 * f, k * 2.4, 0]); }
      leaf.card(M.bough, [0, H * 0.93, 0], 0.24, 0.85, 0xffffff, [0, 0, 0]).card(M.bough, [0, H * 0.93, 0], 0.24, 0.85, 0xffffff, [0, 1.57, 0]);
      this.kind(`spruce${v}`, 420, [[wood, 'bark'], [leaf, 'bough']], SPRUCE);
    }
    this.makeLying();
    if (M.spray) { this.makeFlora(); return; }
    // Birch: a pale leaning trunk, rising limbs, and leaves that thin out with the season.
    const wood = new Build(), twig = new Build(), full = new Build(), thin = new Build();
    const trunk: V[] = [[0, -0.3, 0], [0.08, 2.4, 0.03], [-0.05, 4.8, 0.1], [0.06, 7.6, 0]];
    for (let i = 0; i < 3; i++) wood.log(M.birch, trunk[i], trunk[i + 1], [0.13, 0.1, 0.065][i], 0xffffff, [0.1, 0.065, 0.02][i], 9);
    wood.add(M.birch, roots(0.121, 0.55, 4, 0.45, 5), 0xffffff, trs([0.025, 0, 0.009]));
    // An old birch is dark and rough at the foot, and its upper stem goes from white to brown.
    wood.tone((_, y) => 0.42 + 0.58 * clamp((y + 0.05) / 0.75) - 0.4 * clamp((y - 5) / 2.4));
    for (let i = 0; i < 13; i++) {
      const y = 2.5 + i * 0.4, a = i * 2.4, l = 1.5 * (1 - Math.abs(i - 4) / 14), e: V = [Math.sin(a) * l, y + l * 0.85, Math.cos(a) * l];
      wood.log(M.birch, [0, y, 0.04], e, 0.032, '#b9ab9d', 0.012, 5);
      twig.card(M.twigs, [Math.sin(a) * l * 0.45, y + l * 0.35, Math.cos(a) * l * 0.45], 1.3, 1.5, 0xffffff, [0.55, a, 0]);
      for (let k = 0; k < 4; k++) {
        const c = new THREE.Color().setHSL(0.095 + r() * 0.035, 0.92, 0.33 + r() * 0.14), at: V = [e[0] * (0.55 + r() * 0.6) + (r() - 0.5) * 0.7, e[1] - 0.7 + r() * 0.9, e[2] * (0.55 + r() * 0.6) + (r() - 0.5) * 0.7];
        const b = k === 0 ? [thin, full] : [full];
        const rot: V = [r() * 3, r() * 6, r() * 3], sz = 1.05 + r() * 0.5;
        for (const t of b) t.card(M.leaves, at, sz, sz, c, rot);
      }
    }
    const f = BIRCH;
    for (const n of ['birch', 'birch2']) {
      this.kind(`${n}_full`, 200, [[wood, 'birch'], [full, 'leaves']], f);
      this.kind(`${n}_thin`, 200, [[wood, 'birch'], [twig, 'twigs'], [thin, 'leaves']], f);
      this.kind(`${n}_bare`, 200, [[wood, 'birch'], [twig, 'twigs']], f);
    }
    const snag = new Build();
    snag.log(M.bark, [0, -0.3, 0], [0.15, 4.2, 0.1], 0.17, '#b5aca2', 0.1).log(M.bark, [0.15, 4.2, 0.1], [0.05, 6.4, 0.3], 0.1, '#b5aca2', 0.03);
    for (let i = 0; i < 9; i++) { const y = 1.6 + i * 0.48, a = i * 2.4, l = 0.35 + r() * 0.9; snag.log(M.bark, [0.1, y, 0.06], [Math.sin(a) * l, y + 0.15 - r() * 0.35, Math.cos(a) * l], 0.035, '#a79d92', 0.01, 5); }
    const scans = !!M.scan, lay = (b: Build, name: Scan, at: V, turn: V, size: number, color = '#ffffff', low = false) => b.add(M.scan, scan(name, low), color, trs(at, turn, [size, size, size]));
    const foot = (low: boolean) => { const b = new Build(); lay(b, 'stump', [0.02, -0.12, 0], [0, 1, 0], 0.62, '#d8cfc4', low); lay(b, 'bark1', [0.55, 0, 0.3], [0, 0.6, 0], 0.7, '#ffffff', low); return lay(b, 'bark2', [-0.4, 0, 0.5], [0, 2, 0], 0.6, '#ffffff', low); };
    this.kind('snag', 60, scans ? [[snag, 'bark'], [foot(false), 'scan']] : [[snag, 'bark']], SNAG, scans ? [[snag, 'bark'], [foot(true), 'scan']] : undefined);
    const stump = new Build();
    stump.log(M.bark, [0, -0.2, 0], [0, 0.38, 0], 0.22, '#86715f', 0.18, 9).ball(M.bark, [0, 0.385, 0], [0.18, 0.012, 0.18], '#e0c79b', [0, 0, 0], 9);
    this.kind('stump', 400, [[stump, 'bark']]); this.kind('birchstump', 200, [[stump, 'bark']]);
    for (const [name, hue, mat, berries] of [['bush_autumn', 0.01, 'leaves', 1], ['bush_berries', 0.03, 'twigs', 1], ['bush_bare', 0.03, 'twigs', 0]] as const) {
      const b = new Build(), red = new Build(), dots = new Build();
      // Sprays leaning out all round from the middle, and a ring of smaller ones low down: round from any side (#176).
      for (let i = 0; i < 13; i++) {
        const low = i > 7, a = i * 2.4 + r() * 0.5, d = low ? 0.26 + r() * 0.1 : 0.06 + r() * 0.16, k = low ? 0.62 : 0.86 + r() * 0.12, lean = low ? 0.75 + r() * 0.3 : 0.12 + (i / 7) * 0.4;
        b.card(M[mat], [Math.sin(a) * d, mat === 'leaves' ? -0.05 : 0, Math.cos(a) * d], k, k, mat === 'leaves' ? new THREE.Color().setHSL(hue + r() * 0.05, 0.8, (low ? 0.11 : 0.15) + r() * 0.09) : 0xffffff, [lean, a, 0]);
      }
      if (berries) for (let i = 0; i < 16; i++) {
        const a = r() * 6.283, h = 0.2 + r() * 0.5, d = (0.14 + 0.24 * r()) * (1.25 - h * 0.6), at: V = [Math.sin(a) * d, h, Math.cos(a) * d]; // among the sprays, not hanging in the air beside them
        red.ball(M.plain, at, [0.021, 0.021, 0.021], '#c4161c', [0, 0, 0], 5); dots.add(M.plain, new THREE.OctahedronGeometry(0.024), '#c4161c', trs(at));
      }
      this.kind(name, 260, berries ? [[b, mat], [red, 'plain', false]] : [[b, mat]], BUSH, berries ? [[b, mat], [dots, 'plain', false]] : undefined);
    }
    const mush = new Build();
    for (let i = 0; i < 5; i++) { const x = (r() - 0.5) * 0.7, z = (r() - 0.5) * 0.7, h = 0.09 + r() * 0.12; mush.log(M.plain, [x, -0.03, z], [x, h, z], 0.022, '#e8dcc4', 0.018, 6).ball(M.plain, [x, h, z], [0.075 + r() * 0.04, 0.045, 0.085], i % 2 ? '#a9652e' : '#c08343', [0, 0, 0], 8); }
    this.kind('mushroom', 360, [[mush, 'plain', false]]);
    const cat = new Build();
    for (let i = 0; i < 4; i++) cat.card(M.cattail, [(r() - 0.5) * 0.7, -0.1, (r() - 0.5) * 0.7], 0.95, 1.75 + r() * 0.3, 0xffffff, [0, i * 0.8, 0]);
    this.kind('cattail', 160, [[{ geo: () => upNormals(cat.geo(M.cattail)) } as unknown as Build, 'cattail']]);
  }

  /** Fallen trees (logs.ts) with scanned branches about them, and boulders. */
  private makeLying() {
    this.makeFallen(); this.makeRocks();
  }
  /** Three kinds of fallen tree, or one three times over until those built in Blender are in. The branches by them are the same, and drawn as one. */
  private makeFallen() {
    const M = this.mats, made = this.felled = fallenReady(), max = 300;
    const litter = (low: boolean) => {
      const b = new Build(); if (!M.scan) return [];
      for (const [name, at, turn, size] of [['branch3', [0.55, 0.05, 0.5], [0, 1.9, 0.05], 0.85], ['branch2', [-0.6, 0.02, 0.55], [0, 0.5, 0], 0.9], ['bark2', [0.2, 0, 0.8], [0, 1.2, 0], 0.6]] as [Scan, V, V, number][]) b.add(M.scan, scan(name, low), '#fff0df', trs(at, turn, [size, size, size]));
      return [this.inst(b.geo(M.scan), M.scan, max, true)];
    };
    const near = litter(false), far = litter(true), old = made ? null : [false, true].map((low) => this.inst(deadfall(M.fell, low).geo(M.fell), M.fell, max, true));
    FALLEN.forEach((name) => {
      if (made) this.built(`fallen_${name}`, max, [[fallen(name), 'fell']]); else this.kinds.set(`fallen_${name}`, { near: [], meshes: [old![0]], low: [old![1]] });
      const k = this.kinds.get(`fallen_${name}`)!; k.meshes.push(...near); k.low!.push(...far);
    });
  }
  private felled = false;
  /** The same for a slow connection as `lateSpruce`. */
  private lateFallen() {
    if (this.felled || !fallenReady()) return;
    for (const m of new Set(FALLEN.flatMap((name) => { const k = this.kinds.get(`fallen_${name}`)!; return [...k.meshes, ...k.low!]; }))) { m.geometry.dispose(); m.dispose(); m.removeFromParent(); }
    this.makeFallen(); this.key = '';
  }

  /** Boulders with their broken pieces about them: three such heaps. */
  private makeRocks() {
    this.scanned = scanned();
    BOULDERS.forEach((lay, i) => { this.built(`rocks${i}`, 160, [[heap(lay), 'rock']]); this.kinds.get(`rocks${i}`)!.low!.forEach((m) => ranged(m, () => (DETAIL.least ? 2 : 1))); });
  }
  private scanned = false;
  /** The same for a slow connection as `lateSpruce`: rough lumps make way for the scanned stones. */
  private lateRocks() {
    if (this.scanned || !scanned()) return;
    for (let i = 0; i < BOULDERS.length; i++) { const k = this.kinds.get(`rocks${i}`)!; for (const m of [...k.meshes, ...k.low!]) { m.geometry.dispose(); m.dispose(); m.removeFromParent(); } }
    this.makeRocks();
    if (this.more) for (const [k, lay, mat] of [[4, COBBLES, 'cobble'], [this.more + 5, SHARDS, 'shard']] as const) {
      for (const m of [this.small[k], this.smallLow[k]!]) { m.geometry.dispose(); m.dispose(); m.removeFromParent(); }
      const g = heap(lay, SMALLER(lay)), n = this.small[k].instanceMatrix.count; this.small[k] = this.inst(g, this.mats[mat], n, false, 1); this.smallLow[k] = ranged(this.inst(g, this.mats[mat], n, false, 1), () => 1);
    }
    this.key = this.smallKey = '';
  }

  /** Which model a thing shows now, or null for nothing (as the 2D game's objTexture and refreshObject). */
  private modelOf(sp: Spot, day: number, runDay: number): string | null {
    const o = sp.o, left = this.g.amountOf(o);
    switch (o.type) {
      case 'spruce': return left <= 0 ? 'stump' : `spruce${sp.shape}`;
      case 'birch': return left <= 0 ? 'birchstump' : `birch${sp.shape ? 2 : ''}_${leafOn(day)}`;
      case 'snag': return left <= 0 ? 'stump' : 'snag';
      case 'bush': return day > 15 || left <= 0 ? 'bush_bare' : day > 7 ? 'bush_berries' : 'bush_autumn';
      case 'cattail': return left <= 0 ? null : 'cattail';
      case 'mushroom': return left <= 0 || runDay > 14 ? null : 'mushroom';
      case 'rocks': return left <= 0 ? null : `rocks${sp.o.id % BOULDERS.length}`;
      case 'deadfall': return left <= 0 ? null : `fallen_${fallenAs(sp.o.id)}`;
      default: return left <= 0 ? null : o.type;
    }
  }

  /** What stands or lies within `r` metres of a place and throws a shadow, for a fire's light or your headlamp's (casts.ts): each with the simplest shapes it's drawn with, and whether it's a tree. */
  *near(x: number, z: number, r: number): Iterable<{ sp: Spot; tall: boolean; meshes: THREE.InstancedMesh[] }> {
    const from = (v: number) => Math.max(0, Math.floor((v - r) / S / 8)), to = (v: number) => Math.floor((v + r) / S / 8);
    for (let cy = from(z); cy <= to(z); cy++) for (let cx = from(x); cx <= to(x); cx++) for (const sp of this.cells.get(cy * 64 + cx) ?? []) {
      if (Math.hypot(sp.x - x, sp.z - z) > r || this.hidden.has(sp.o.id)) continue;
      const name = this.modelOf(sp, this.g.season, this.g.day), k = name && this.kinds.get(name), meshes = k ? (k.low ?? k.meshes).filter((m) => m.castShadow) : [];
      if (meshes.length && name !== 'cattail') yield { sp, tall: isTree(sp.o.type) && this.g.amountOf(sp.o) > 0, meshes };
    }
  }

  /** Bakes the far pictures again when the snow or frost on them has changed. */
  bake(renderer: THREE.WebGLRenderer) {
    this.lateSpruce(); this.lateFlora(); this.lateRocks(); this.lateFallen(); this.lateSnag();
    const key = `${Math.round(U.snow.value * 10)}|${Math.round(U.rime.value * 5)}|${Math.round(U.shed.value * 5)}`;
    if (key === this.baked) return;
    this.baked = key;
    const scene = new THREE.Scene(), was = renderer.getRenderTarget(), tone = renderer.toneMapping, shadows = renderer.shadowMap.enabled, windy = becalmed();
    const color = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
    const amb = new THREE.HemisphereLight(0xffffff, 0x8a8a8a, Math.PI);
    renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = false;
    U.cut.value = 0; const deep = CANOPY.k.value.z; CANOPY.k.value.z = 0; // (where a tree stands is for its picture's own shader to see)
    const far = [...this.kinds.values()].filter((k) => k.far); scene.add(amb); // (their shaders are asked for all at once, as in World3D.makeShaders)
    for (const k of far) for (const p of k.near) scene.add(new THREE.Mesh(p.geo, stillOf(p.mat))); if (far.length) { renderer.setRenderTarget(far[0].far!.rt); renderer.compile(scene, new THREE.OrthographicCamera()); }
    for (const [name, k] of this.kinds) {
      if (!k.far) continue;
      scene.clear(); scene.add(amb);
      for (const p of k.near) scene.add(ranged(new THREE.Mesh(p === k.near[0] && k.pose || p.geo, stillOf(p.mat)), () => 0));
      const cam = new THREE.OrthographicCamera(-k.far.w / 2, k.far.w / 2, k.far.h, 0, 0.1, 30);
      cam.position.set(0, 0, 12);
      renderer.setClearColor(name.startsWith('spruce') ? (U.snow.value > 0.5 && U.shed.value < 0.5 ? 0x8a98a0 : 0x1c2a16) : name.endsWith('_full') ? 0x9a6a12 : 0x6a6058, 0);
      renderer.setRenderTarget(k.far.rt); renderer.clear(); renderer.render(scene, cam);
    }
    renderer.setRenderTarget(was); renderer.setClearColor(color, alpha);
    renderer.toneMapping = tone; renderer.shadowMap.enabled = shadows; U.cut.value = 1; CANOPY.k.value.z = deep; windy();
  }

  /** Every tree there is, for the shadows they throw far off (sunshade.ts): by kind, its picture, and where each stands and how big it is. `woodsKey` changes when they do. */
  shades(): Row[] {
    const by = new Map<string, number[]>();
    for (const sp of this.spots.values()) { if (!isTree(sp.o.type) || this.hidden.has(sp.o.id)) continue; const name = this.modelOf(sp, this.g.season, this.g.day); if (!name || !this.kinds.get(name)?.far) continue; let l = by.get(name); if (!l) by.set(name, l = []); l.push(sp.x, sp.y, sp.z, Math.hypot(sp.m[4], sp.m[5], sp.m[6])); }
    return [...by].map(([name, l]) => { const f = this.kinds.get(name)!.far!; return { map: f.rt.texture, w: f.w, h: f.h, at: new THREE.InstancedBufferAttribute(new Float32Array(l), 4), n: l.length / 4 }; });
  }
  get woodsKey() { return `${this.baked}|${this.g.season}|${this.woodsRev}`; } private woodsRev = 0;

  /** The trees drawn as far pictures now, by kind, with how wide and high such a picture is; and which way they were picked: for the lake to show (shore.ts). */
  *woods(): Iterable<[string, THREE.InstancedMesh, number, number]> {
    for (const [name, k] of this.kinds) if (k.far && !name.startsWith('bush')) yield [name, k.far.mesh, k.far.w, k.far.h];
    for (const [i, name, s] of [[0, 'spruce0', SPRUCE], [1, 'spruce1', SPRUCE], [6, 'spruce2', SPRUCE], [7, 'spruce3', SPRUCE], [3, this.leaves, BIRCH]] as const) yield [name, this.beyond[i], s.w, s.h];
  }
  get aim() { return this.at; }
  /** How the birches are now. */
  private leaves = 'birch_full';

  /** Something was picked, cut or built on: draw it all again next frame. */
  touch() { this.key = ''; this.woodsRev++; }

  /**
   * #145: each blazed tree shows its blaze: bark chopped off to the pale wood at eye height, on three
   * sides of the trunk so one shows whichever way you come. A handful of small shapes, redrawn only when a
   * blaze is cut or its tree comes down.
   */
  private blazes = new THREE.Group();
  private blazeKey = '';
  private drawBlazes() {
    const g = this.g, ids = (g.s.blazed ?? []).filter((id) => !this.hidden.has(id)), key = ids.join();
    if (key === this.blazeKey) return;
    this.blazeKey = key;
    for (const c of [...this.blazes.children]) dispose(c);
    if (!this.blazes.parent) this.group.add(this.blazes);
    const b = new Build();
    let n = 0;
    for (const id of ids) {
      const sp = this.spots.get(id);
      if (!sp || g.amountOf(sp.o) <= 0) continue;
      const birch = sp.o.type === 'birch', T = this.trunkAt(sp, birch ? 1.45 : 1.7), rad = T.r, at: V = [T.x, T.y, T.z]; // over the droop of a spruce's lowest boughs
      for (const side of [0.4, 0.4 + Math.PI * 2 / 3, 0.4 + Math.PI * 4 / 3]) {
        // A dark lip of cut bark, and the wood inside it.
        b.add(this.mats.blaze, scar(rad * 1.04, 0.98, birch ? 0.29 : 0.4), birch ? '#4b3524' : '#2a1b10', trs(at, [0, sp.r + side, 0]));
        b.add(this.mats.blaze, scar(rad * 1.09, 0.84, birch ? 0.25 : 0.36), birch ? '#c98650' : '#f2dfb2', trs(at, [0, sp.r + side, 0]));
        n++;
      }
    }
    if (n) this.blazes.add(b.group());
  }

  /**
   * The middle of a trunk `y` metres up it, and how thick it is there. They aren't quite straight, and a spruce tapers (as art/blender/spruces.py bends and tapers it);
   * the spruce made in code is.
   */
  trunkAt(sp: Spot, y: number): { x: number; y: number; z: number; r: number } {
    const w = Math.hypot(sp.m[0], sp.m[1], sp.m[2]), up = y / Math.hypot(sp.m[4], sp.m[5], sp.m[6]), birch = sp.o.type === 'birch', bent = !birch && this.mats.needles ? Math.min(1, up / 2) * 0.02 : 0;
    const lx = birch ? 0.052 * w : (Math.sin(up * 0.9) * bent + (bent && 0.004)) * w, lz = birch ? (this.mats.spray ? -0.046 : 0.02) * w : (Math.cos(up * 1.2) - 1) * bent * w, c = Math.cos(sp.r), s = Math.sin(sp.r);
    return { x: sp.x + lx * c + lz * s, y: sp.y + y, z: sp.z - lx * s + lz * c, r: (birch ? (this.mats.spray ? 0.119 : 0.112) : bent ? 0.157 * Math.pow(1 - Math.min(0.9, up / 8.6), 0.85) + 0.007 : 0.124) * w };
  }

  /** Somewhere on a spruce's lowest boughs that meltwater gathers (#207): the tips on the side toward `eye` (metres), where a drop falls in plain sight, `u` 0..1 to pick between them. */
  dripFrom(sp: Spot, eye: { x: number; z: number }, u: number, any = false): Hang | null {
    const k = this.kinds.get(`spruce${sp.shape}`), geo = k?.near[k.near.length - 1].geo;
    if (sp.o.type !== 'spruce' || !geo || this.hidden.has(sp.o.id)) return null;
    const memo = any ? this.laden : this.tips; let tips = memo.get(geo);
    if (!tips) memo.set(geo, tips = any ? clumpTips(geo.attributes.position) : boughTips(geo.attributes.position));
    const ex = eye.x - sp.x, ez = eye.z - sp.z, l = Math.hypot(ex, ez) || 1, m = this.m.fromArray(sp.m);
    const seen = tips.map((t) => new THREE.Vector3(t.x, t.y, t.z).applyMatrix4(m)).filter((v) => ((v.x - sp.x) * ex + (v.z - sp.z) * ez) / l > 0.55 * Math.hypot(v.x - sp.x, v.z - sp.z));
    const at = seen[Math.floor(u * seen.length)]; if (!at) return null; const go = leanAt(U.time.value, sp.x, sp.z, sp.s, at.y - sp.y); return { x: at.x + go.x, y: at.y, z: at.z + go.z };
  }
  private tips = new WeakMap<THREE.BufferGeometry, Hang[]>(); private laden = new WeakMap<THREE.BufferGeometry, Hang[]>();

  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private lean = new THREE.Quaternion();
  private p = new THREE.Vector3();
  private sc = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0);

  /** What was picked last: the player, the way the camera looked and where it stood. */
  private at = { x: 0, y: 0, yaw: 0, ex: 0, ey: 0, tan: 0, pad: 0, shade: 0, fx: 0, fy: -1, R: 0 };
  /** Whether something `r` tiles wide at (x, y) can come into view before the next picking. */
  private seen(x: number, y: number, r: number): boolean {
    const a = this.at, dx = x - a.ex, dy = y - a.ey, along = dx * a.fx + dy * a.fy, side = Math.abs(dx * a.fy - dy * a.fx), room = r + a.pad;
    return along > -room && side < Math.max(0, along) * a.tan + room;
  }
  private picks: { sp: Spot; k: Kind; d: number }[] = [];

  /** Picks what to draw round the player (tiles), of what the camera can see. */
  update(px: number, py: number, yaw: number, dt: number, eye: Eye) {
    this.nearBoughs(eye, px, py, yaw); this.fallStep(dt); this.rooted.update(px, py, U.snow.value, this.clear.map((c) => ({ x: c.x / S, y: c.z / S, r: c.r / S })));
    const g = this.g, look = `${g.season}|${Math.round(U.snow.value * 20)}|${heaped(U.snow.value) > 0 && modelReady('logsnow')}`, at = this.at;
    // On a clear day every tree there is, however far off; in haze those it doesn't hide (it goes by depth, so it hides less at the sides).
    const R = this.lost > 55 ? 999 : Math.ceil(Math.max(this.lost * Math.hypot(1, eye.tan) + Math.hypot(px - eye.x, py - eye.y), eye.shade) / 3) * 3;
    if (look !== this.lookKey) { this.lookKey = look; this.key = ''; }
    if (!this.key) this.drawBlazes();
    // Only when you've gone a way or turned: what's picked reaches past the edges of the view by as much.
    const still = this.key && Math.hypot(px - at.x, py - at.y) < STEP && Math.hypot(eye.x - at.ex, eye.y - at.ey) < STEP && Math.abs(Math.atan2(Math.sin(yaw - at.yaw), Math.cos(yaw - at.yaw))) < TURN && eye.tan === at.tan && eye.shade === at.shade && R === at.R && Math.abs(eye.pad + STEP - at.pad) < 0.6;
    if (still) { this.scatter(px, py, false); this.open(px, py, false); return; }
    const fx = Math.sin(yaw), fy = -Math.cos(yaw);
    this.at = { x: px, y: py, yaw, ex: eye.x, ey: eye.y, tan: eye.tan, pad: eye.pad + STEP, shade: eye.shade, fx, fy, R };
    this.scatter(px, py, true); this.open(px, py, true);
    if (!this.key) this.stands.clear();
    this.key = 'drawn';
    for (const m of this.beyond) m.count = 0;
    for (const k of this.kinds.values()) { for (const m of k.meshes) m.count = 0; for (const m of k.low ?? []) m.count = 0; if (k.far) k.far.mesh.count = 0; }
    const day = g.season, runDay = g.day, list = this.picks, now = (name: string) => this.kinds.get(name)!.far!.mesh.material as THREE.MeshLambertMaterial;
    this.leaves = `birch_${leafOn(day)}`; (this.beyond[3].material as THREE.MeshLambertMaterial).map = now(this.leaves).map; if (this.brushes.length) { const bare = day > 10 ? 1 : 0; this.beyond[5].geometry = this.brushes[bare]; (this.beyond[5].material as THREE.MeshLambertMaterial).color.setRGB(1 + 0.4 * bare, 1 - 0.1 * bare, 1 + 0.1 * bare); }
    const far = this.edge.filter((q) => (q.d = Math.hypot(q.x - px, q.y - py)) < R + q.r && this.seen(q.x, q.y, q.r));
    list.length = 0;
    const from = (v: number) => Math.max(0, Math.floor((v - R) / 8)), to = (v: number, end: number) => Math.min(end - 1, v + R) / 8, y1 = to(py, g.world.h), x1 = to(px, g.world.w);
    for (let cy = from(py); cy <= y1; cy++) for (let cx = from(px); cx <= x1; cx++) {
      const bx = cx * 8 + 4, by = cy * 8 + 4, off = Math.hypot(bx - px, by - py), c = cy * 64 + cx;
      if (off > eye.shade + 6 && !this.seen(bx, by, 7) || off > R + 6) continue;
      if (off > BLOCKS) {
        let q = this.stands.get(c);
        if (!q) this.stands.set(c, q = stand(bx, by, 7, (this.cells.get(c) ?? []).flatMap((sp) => { const name = isTree(sp.o.type) && !this.hidden.has(sp.o.id) && this.modelOf(sp, day, runDay), mesh = name && this.kinds.get(name)!.far?.mesh; return mesh ? [{ mesh, m: sp.m, c: sp.c }] : []; })));
        q.d = off; far.push(q); continue;
      }
      for (const sp of this.cells.get(c) ?? []) {
        const x = sp.x / S, y = sp.z / S, d = Math.hypot(x - px, y - py), tree = isTree(sp.o.type);
        if (d > (tree ? R : SMALL_REACH) || this.hidden.has(sp.o.id)) continue;
        // Out of view, a thing counts only for the shadow it throws into it.
        if (d > (tree ? eye.shade : eye.shade * 0.4) && !this.seen(x, y, tree ? 2 : 1)) continue;
        const name = this.modelOf(sp, day, runDay);
        if (name) list.push({ sp, k: this.kinds.get(name)!, d });
      }
    }
    // Near ones first: they hide the ones behind, which then cost next to nothing.
    list.sort((a, b) => a.d - b.d);
    this.picked++; this.standing.length = 0;
    for (const { sp, d } of list) { if (d > 22) break; if (sp.o.type in FOOTING) this.standing.push(sp); }
    const fuller = this.grown[1] ? this.kinds.get('spruce1') : null; // the fuller spruce costs more: slow devices draw it as its picture from a little nearer
    for (const { sp, k, d } of list) {
      if (k.far && d > this.full - (k === fuller && DETAIL.least ? 1.5 : 0)) put(k.far.mesh, sp); else for (const m of k.low && d > this.fine ? k.low : k.meshes) { put(m, sp); for (const e of sp.also ?? []) put(m, e); }
    }
    list.length = 0;
    this.heaped.lay(this.snowy(px, py, (sp) => this.modelOf(sp, day, runDay)), U.snow.value, !DETAIL.least);
    for (const q of far.sort((a, b) => a.d - b.d)) for (const { mesh, m, c } of q.lists) {
      const n = Math.min(DETAIL.least > 1 && mesh === this.beyond[5] ? Math.ceil(c.length / 6) : c.length / 3, mesh.instanceMatrix.count - mesh.count), all = n * 3 === c.length; if (n <= 0) continue;
      (mesh.instanceMatrix.array as Float32Array).set(all ? m : m.subarray(0, n * 16), mesh.count * 16); (mesh.instanceColor!.array as Float32Array).set(all ? c : c.subarray(0, n * 3), mesh.count * 3); mesh.count += n;
    }
    for (const m of this.beyond) send(m);
    for (const k of this.kinds.values()) { for (const m of k.meshes) send(m); for (const m of k.low ?? []) send(m); if (k.far) send(k.far.mesh); }
  }

  /** How shaded each tile is by the trees round it, 0..255. */
  shadeOf(out: Uint8Array) {
    const w = this.g.world, a = new Float32Array(w.w * w.h);
    for (const sp of this.spots.values()) {
      const o = sp.o; if (!isTree(o.type) || o.type === 'snag' || this.g.amountOf(o) <= 0) continue;
      const k = (o.type === 'spruce' ? 0.62 : 0.26) * sp.s;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = o.x + dx, y = o.y + dy; if (x >= 0 && y >= 0 && x < w.w && y < w.h) a[y * w.w + x] += k * (dx || dy ? (dx && dy ? 0.18 : 0.36) : 1); }
    }
    for (let i = 0; i < a.length; i++) out[i] = 255 * (1 - Math.exp(-a[i] * 1.15));
  }

  /** Grass in the open, moss, ferns and young spruce on the forest floor, stones on the shore: close round you. */
  private scatter(px: number, py: number, turned: boolean) {
    const g = this.g, look = `${Math.round(U.snow.value * 10)}|${g.season}|${this.wornRev()}|${DETAIL.least}|${this.clear.map((c) => `${c.x | 0},${c.z | 0}`).join()}`, key = `${px / 2 | 0},${py / 2 | 0}|${look}`;
    if (key === this.smallKey && !turned) return;
    this.smallKey = key;
    if (look !== this.blockKey) { this.blockKey = look; this.blocks.clear(); }
    if (this.blocks.size > 400) this.blocks.clear();
    const R = 15, out = this.small, low = this.smallLow, leaves = this.more > 0 && DETAIL.least > 1 ? this.more + 4 : -1; // slow devices leave out the fallen leaves too far off to tell one from the next
    const near = this.smallNear; if (!DETAIL.least && !near[3] && this.mats.young && this.more) near[3] = this.inst(SHOOTS[YOUNG_ONE]?.geo ?? (SHOOTS[YOUNG_ONE] = { of: 0, geo: twigged(out[3].geometry, 9, 77, true) }).geo, this.mats.young, NEAR_YOUNG, false, 1);
    for (const m of [...out, ...low, ...near]) if (m) m.count = 0; out[3].castShadow = !DETAIL.least; if (near[3]) { const q = near[3].geometry; near[3].castShadow = !DETAIL.least; q.userData.runs[0][1] = U.snow.value < 0.25 ? q.userData.bare : q.index!.count; } // (the young spruces: as high as you, they look adrift without a shadow)
    // Nearest first: where there's more than can be drawn, it's the far edge that goes without. (In wide meadows it was the ground at your feet.)
    const blocks: [number, Float32Array[], { at: Float32Array; list: Mound[] }?][] = [];
    for (let by = Math.floor((py - R) / 4); by <= (py + R) / 4; by++) for (let bx = Math.floor((px - R) / 4); bx <= (px + R) / 4; bx++) {
      const d = Math.hypot(bx * 4 + 2 - px, by * 4 + 2 - py);
      if (bx < 0 || by < 0 || bx * 4 >= g.world.w || by * 4 >= g.world.h || d > R + 2.5 || !this.seen(bx * 4 + 2, by * 4 + 2, 3)) continue;
      const k = by * 1000 + bx; let b = this.blocks.get(k);
      if (!b) this.blocks.set(k, b = this.block(bx * 4, by * 4));
      blocks.push([d, b, this.heaps.get(k)]);
    }
    blocks.sort((p, q) => p[0] - q[0]); this.mounds.clear(); for (const [d, , heap] of blocks) if (heap) this.mounds.add(heap.at, d < 6 && !DETAIL.least, heap.list); this.mounds.send();
    for (const [d, b] of blocks) b.forEach((a, i) => {
      const to = d > this.fine && low[i] || out[i], all = a.length / 19, leafed = !DETAIL.least && d < 4 ? near[i] : undefined; if (i === leaves && to !== out[i]) return;
      let from = 0; for (const m of leafed ? [leafed, to] : [to]) { // (what there's no more room for leaf by leaf stands there as its cards)
        const n = Math.min(all - from, m.instanceMatrix.count - m.count); if (n <= 0) continue;
        (m.instanceMatrix.array as Float32Array).set(a.subarray(from * 16, (from + n) * 16), m.count * 16); (m.instanceColor!.array as Float32Array).set(a.subarray(all * 16 + from * 3, all * 16 + (from + n) * 3), m.count * 3); m.count += n; from += n;
      }
    });
    for (const m of [...out, ...low, ...near]) if (m) send(m);
  }
  /** The face of a step in the rock, steeper than roots hold on to. */
  private steep(x: number, y: number) { const R = this.land.relief; if (!R.cuts.has(Math.floor(x * 2), Math.floor(y * 2)) || R.inBrook(x, y) > 0.02) return false; const [a, b] = R.lean(x, y); return Math.hypot(a, b) > 1.5; }
  /** What grass has died to at a place: the ground's own colours (land.ts), and `one`, a number, for what this clump of it makes of them. */
  private straw(x: number, y: number, v: number, late: number, one: number): [number, number, number] {
    const { green, pale, brown } = this.land.tone(x, y), k = green * (0.95 - 0.5 * late), l = pale * 0.7, m = brown * 0.55, dye = (from: number, g: number, p: number, b: number) => v * mix(mix(mix(from, g, k), p, l), b, m);
    const own = HAY[one % HAY.length]; return [dye(0.60, 0.43, 0.68, 0.46) * own[0], dye(0.43, 0.40, 0.545, 0.275) * own[1], dye(0.17, 0.14, 0.27, 0.11) * own[2]];
  }
  /** The open ground beyond the small growth (at the two or three finest settings): a patch of grass or brush to a tile, as thick as it stands nearer by, out to where you can't tell. */
  private open(px: number, py: number, turned: boolean) {
    const R = DETAIL.least > 1 ? 0 : DETAIL.least ? 21 : 30; if (!this.drifts.length) return;
    const g = this.g, w = g.world, look = `${Math.round(U.snow.value * 10)}|${g.season}|${DETAIL.least}`, key = `${px / 2 | 0},${py / 2 | 0}|${look}`; if (key === this.fieldKey && !turned) return;
    if (!this.fieldKey.endsWith(`|${look}`)) this.fields.clear(); this.fieldKey = key; REACH.value.set(R * S * 0.72, R * S * 0.98, 19, 27); AFTER.value.set(1e5, 2e5, R ? R * S * 0.72 : 40, R ? R * S * 0.98 : 60);
    for (const m of this.drifts) m.count = 0;
    if (R) for (let by = Math.floor((py - R) / 8); by <= (py + R) / 8; by++) for (let bx = Math.floor((px - R) / 8); bx <= (px + R) / 8; bx++) {
      const d = Math.hypot(bx * 8 + 4 - px, by * 8 + 4 - py); if (bx < 0 || by < 0 || bx * 8 >= w.w || by * 8 >= w.h || d > R + 5 || d < 3 || !this.seen(bx * 8 + 4, by * 8 + 4, 6)) continue;
      const k = by * 1000 + bx; let f = this.fields.get(k); if (!f) { if (this.fields.size > 200) this.fields.clear(); this.fields.set(k, f = this.field(bx * 8, by * 8)); }
      f.forEach((a, i) => { const m = this.drifts[i], all = a.length / 19, n = Math.min(all, m.instanceMatrix.count - m.count); if (n > 0) { (m.instanceMatrix.array as Float32Array).set(a.subarray(0, n * 16), m.count * 16); (m.instanceColor!.array as Float32Array).set(a.subarray(all * 16, all * 16 + n * 3), m.count * 3); m.count += n; } });
    }
    for (const m of this.drifts) send(m);
  }
  private field(x0: number, y0: number): Float32Array[] {
    const g = this.g, w = g.world, snow = U.snow.value, tall = clamp(1 - snow * 0.75), late = clamp((g.season - 1) / 12), mats: number[][] = [[], [], [], []], cols: number[][] = [[], [], [], []], R = this.land.relief;
    const add = (kind: number, x: number, y: number, h: number, wide: number, high: number, c: readonly number[]) => {
      if (this.shingle(x, y) > 0.45 || R.inBrook(x, y) > 0.2) return; const e = 0.6;
      this.q.setFromAxisAngle(this.up, (h >>> 20) / 650).premultiply(this.lean.setFromUnitVectors(this.up, this.p.set(R.at(x - e, y) - R.at(x + e, y), 4 * e * S / 2, R.at(x, y - e) - R.at(x, y + e)).normalize()));
      this.m.compose(this.p.set(x * S, R.at(x, y) - 0.02, y * S), this.q, this.sc.set(wide, high, wide)); mats[kind].push(...this.m.elements); cols[kind].push(...c);
    };
    for (let y = y0; y < Math.min(w.h, y0 + 8); y++) for (let x = x0; x < Math.min(w.w, x0 + 8); x++) {
      const t = g.tileAt(x, y), at = g.idx(x, y), h = hashXY(x, y, 1200), lush = 0.5 + 0.5 * Math.sin(x * 0.9 + 1.7 * Math.sin(y * 0.6)) * Math.cos(y * 0.8 + x * 0.3), shade = this.land.shade[at] / 255, gx = x + 0.2 + ((h >>> 4) & 31) / 52, gy = y + 0.2 + ((h >>> 9) & 31) / 52, v = (0.86 + ((h >>> 14) & 31) / 110) * (1 - shade * 0.12);
      const grass = t === Tile.Meadow ? 0.62 + 0.38 * lush : t === Tile.Bog ? 0.7 : t === Tile.Forest ? (1 - shade) * 0.55 * lush : 0;
      if ((h & 255) / 255 < grass * (1 - 0.45 * snow) * (1 - 0.85 * this.worn(at))) {
        const which = Math.sin(gx * 0.31 + 2.2 * Math.sin(gy * 0.23 + 0.7)) * Math.cos(gy * 0.27 - 1.1 * Math.sin(gx * 0.19)) + ((h >>> 22) % 16) / 16 - 0.5, k = (0.75 + ((h >>> 17) & 7) / 14) * (0.35 + tall * 0.65);
        add(t !== Tile.Bog && which > 0.45 ? 1 : 0, gx, gy, h, 1, k * (1 + 0.5 * snow), t === Tile.Bog ? [v * 0.46, v * 0.32, v * 0.14] : this.straw(gx, gy, v, late, h >>> 12));
      }
      // The belt of sedge round a pond, seen from over the water.
      if (R.toLake[at] <= 2 && R.soft(x + 0.5, y + 0.5) > 0.5) for (let i = 0; i < 9; i++) {
        const q = hashXY(x, y, 1440 + i), sx = x + (q & 255) / 255, sy = y + ((q >>> 8) & 255) / 255, d = R.at(sx, sy), b = this.reeds(sx, sy) * (1 - R.current(sx, sy)); if (d < -0.14 - 0.30 * b || d > 0.16 + 0.30 * b || ((q >>> 16) & 15) / 15 > 0.15 + 0.85 * b) continue;
        const u = 0.85 + ((q >>> 20) & 15) / 45, o = HAY[(q >>> 24) % HAY.length]; add(0, sx, sy, q, 0.8, (0.75 + ((q >>> 12) & 15) / 40) * (0.4 + tall * 0.6) + Math.max(0, -d) * 1.2, [u * 0.66 * o[0], u * 0.47 * o[1], u * 0.19 * o[2]]);
      }
      const q = hashXY(x, y, 1201), open = BRUSHY(t, shade), c = brushTone(q); if (open && snow < 0.85 && (q & 255) / 255 < open * brushDrift(x, y) * (1 - this.worn(at)) * 1.25 && !this.hides(x, y)) {
        const fallen = clamp((g.season - 6) / 8) > ((q >>> 26) & 31) / 31; add(fallen ? 3 : 2, x + ((q >>> 8) & 255) / 255, y + ((q >>> 16) & 255) / 255, q, 0.9 + ((q >>> 3) & 15) / 40, (0.75 + ((q >>> 20) & 7) / 14) * (1 - 0.35 * snow), fallen ? c[1] : c[0]);
      }
    }
    return mats.map((m, i) => Float32Array.from([...m, ...cols[i]]));
  }
  /** What stands in one block of 4 x 4 tiles: for each kind, its matrices, then its colours. */
  private block(x0: number, y0: number): Float32Array[] {
    const slow = this.more > 0 && DETAIL.least > 1; // plants are most of what the woods cost to draw, so slow devices get fewer
    const g = this.g, w = g.world, snow = U.snow.value, mats: number[][] = this.small.map(() => []), cols: number[][] = this.small.map(() => []), heaps: Mound[] = [];
    const near = this.clear.filter((c) => Math.abs(c.x / S - x0 - 2) < 4 && Math.abs(c.z / S - y0 - 2) < 4);
    const tall = clamp(1 - snow * 0.75), straw = clamp((g.season - 1) / 12), mossK = mossShowing(groundLookFor(g.season).snow), at = (a: number, b: number) => g.tileAt(a, b);
    // Where trunks stand in it and close round it: no grass or brush comes up through their bark.
    const trunks: { x: number; y: number; r: number }[] = []; for (let y = y0 - 1; y < y0 + 5; y++) for (let x = x0 - 1; x < x0 + 5; x++) if (g.inBounds(x, y)) for (const o of g.objIndex.get(g.idx(x, y)) ?? []) { const sp = isTree(o.type) && this.spots.get(o.id); if (sp) { const T = this.trunkAt(sp, 0.25); trunks.push({ x: T.x / S, y: T.z / S, r: (T.r * 1.3 + 0.06) / S }); } }
    let shore = false;
    const add = (kind: number, x: number, y: number, turn: number, sx: number, sy: number, sink: number, r: number, gr: number, b: number, sz = sx) => {
      if (shore && kind !== 4 && kind !== 5 && !(this.more && (kind === this.more + 4 || kind === this.more + 5)) ) {
        const k = this.shingle(x, y); if (k > 0.45) return; // little grows on shingle
        // Nor does a cushion lie on clean stones all by itself, like something dropped there: mats stay where the turf is, and moss and lichen want the lee of a log or a boulder.
        if (k > 0.06 && this.more && (kind > this.more + 10 || (kind === 1 || kind === this.more + 1) && !this.lee(x, y))) return;
      }
      if (this.steep(x, y) && kind !== 4 && kind !== 5 && !(this.more && (kind === this.more + 4 || kind === this.more + 5))) return; // nor on the face of a ledge, where it would hang in the air
      if (this.land.relief.pits.at(x, y).up < -0.1 && kind !== 4 && kind !== 5) return; // nor in the raw hole under a fallen tree's roots (pits.ts)
      if (trunks.length && kind !== 1 && kind !== 4 && kind !== 5 && !(this.more && (kind === this.more + 1 || kind === this.more + 4 || kind === this.more + 5 || kind > this.more + 10 && kind !== this.more + 13)) && trunks.some((q) => Math.hypot(q.x - x, q.y - y) < q.r)) return;
      if (this.land.relief.inBrook(x, y) > 0.27) return; // nor in a creek, whose stones are its own (stones.ts)
      if (near.length && kind !== 4 && near.some((c) => !c.low && Math.hypot(c.x - x * S, c.z - y * S) < c.r + (this.mats.bits && kind === 5 || this.brush(kind) ? 0.8 : 0))) return; // (a dead branch is as long as that, and a low bush as wide)
      if (near.length && kind !== 4 && kind !== 5 && !(this.more && (kind === this.more + 4 || kind === this.more + 5)) && near.some((c) => (c.low === 'all' || c.low && (kind === 3 || this.brush(kind))) && Math.hypot(c.x - x * S, c.z - y * S) < c.r)) { sx *= 0.8; sz *= 0.8; sy *= 0.42; } // grazed down
      this.q.setFromAxisAngle(this.up, turn);
      if (kind === 4 || this.more && (kind === 1 || kind === this.more + 1 || kind > this.more + 10 || kind >= this.more + 4 && kind <= this.more + 8)) { const R = this.land.relief, e = 0.25; this.q.premultiply(this.lean.setFromUnitVectors(this.up, this.p.set(R.at(x - e, y) - R.at(x + e, y), 4 * e * S / 2, R.at(x, y - e) - R.at(x, y + e)).normalize())); }
      let up = this.land.relief.at(x, y); if (this.land.relief.boggy(Math.floor(x * 2), Math.floor(y * 2))) { const R = this.land.relief;
        // In its pools little stands: sedge here and there, few stems close together. (A tuft is blades round an empty middle, which shows on water.)
        if (!this.brush(kind) && kind !== 4 && kind !== 5 && R.mossAt(x, y).wet > 0.4) { if (kind !== 0 && kind !== this.more + 10 || Math.abs(turn * 97) % 1 > 0.45) return; sx *= 0.34; sz *= 0.34; sy *= 1.15; }
        const e = Math.min(0.2, 0.17 * sx); up = Math.min(up, R.at(x - e, y), R.at(x + e, y), R.at(x, y - e), R.at(x, y + e)); } // (a tuft as wide as that on a cushion of moss no wider stood on air all round its edge)
      this.m.compose(this.p.set(x * S, up - sink, y * S), this.q, this.sc.set(sx, sy, sz));
      mats[kind].push(...this.m.elements); cols[kind].push(r, gr, b);
    };
    for (let y = y0; y < y0 + 4; y++) for (let x = x0; x < x0 + 4; x++) {
      if (!g.inBounds(x, y) || this.trod.has(g.idx(x, y))) continue;
      // Thick in some places, thin in others, so it doesn't stand in squares.
      shore = this.land.relief.toLake[g.idx(x, y)] < 3;
      const t = g.tileAt(x, y), lush = 0.5 + 0.5 * Math.sin(x * 0.9 + 1.7 * Math.sin(y * 0.6)) * Math.cos(y * 0.8 + x * 0.3), shade = this.land.shade[g.idx(x, y)] / 255;
      const n0 = t === Tile.Meadow ? 4 + Math.round(lush * 7) : t === Tile.Bog ? 7 : t === Tile.Forest ? Math.round((1 - shade) * 3 * lush) : 0;
      const n = Math.round(n0 * (1 - 0.45 * snow) * (slow ? 0.62 : 1) * (1 - 0.85 * this.worn(g.idx(x, y)))); // #141: grass trodden flat where you walk most
      // It stands in clumps with bare turf between, each clump of one height, all laid over by the same slow-turning wind, and coloured as the ground it grows from.
      for (let i = 0; i < n; i++) {
        const h = hashXY(x, y, 900 + i), c = hashXY(x, y, 880 + i % 3), gx = x + clamp(0.1 + (c & 255) / 319 + ((h & 255) / 255 - 0.5) * 0.5), gy = y + clamp(0.1 + ((c >>> 8) & 255) / 319 + (((h >>> 8) & 255) / 255 - 0.5) * 0.5);
        const s = (0.45 + ((h >>> 16) & 63) / 63 * 0.5 + ((c >>> 16) & 63) / 63 * 0.6) * (i % 3 === 2 ? 0.62 + 0.3 * snow : 1) * (0.35 + tall * 0.65), v = (0.78 + ((h >>> 5) & 63) / 63 * 0.4) * (1 - shade * 0.12), turn = 1.6 * Math.sin(gx * 0.23 + 1.4 * Math.sin(gy * 0.17)) + ((h >>> 22) / 1024 - 0.5) * 1.8;
        if (t === Tile.Bog) { const o = HAY[(c >>> 12) % HAY.length], fine = this.more && i % 5 > 1, k = fine ? 0.35 + 0.4 * s : s; add(!this.more ? 0 : fine ? this.more + 10 : this.more, gx, gy, turn, k * (fine ? 1.25 : 1), k * (1.2 + (fine ? 0.8 : 0.25) * snow), grassSinks(snow), v * 0.46 * o[0], v * 0.32 * o[1], v * 0.14 * o[2]); } // tussocks of sedge, and finer grass between
        else {
          // No meadow is one grass: a fine one thick as hair on the drier ground, a tall one in flower in drifts of its own, and each clump has died to a colour of its own, from straw to fox red, some still green at heart.
          const which = Math.sin(gx * 0.31 + 2.2 * Math.sin(gy * 0.23 + 0.7)) * Math.cos(gy * 0.27 - 1.1 * Math.sin(gx * 0.19)) + ((c >>> 22) % 16) / 16 - 0.5, woods = t === Tile.Forest, plumes = which > (woods ? 0.12 : 0.52), fescue = which < (woods ? -0.55 : -0.05), flowers = fescue && i % 4 === 3, kind = !this.more ? 0 : plumes || flowers ? this.more + 9 : fescue ? this.more + 10 : (c >>> 22) % 3 === 0 ? this.more : 0;
          const wood = woods ? 1 - 0.55 * snow : 0; // in the woods it reaches for the light: narrower, longer, thin enough to see through
          add(kind, gx, gy, turn, s * (flowers ? 0.72 : fescue ? 0.9 - 0.16 * tall : 1) * (1 - 0.22 * wood), s * (flowers ? 1 + 0.12 * tall : 1 + 0.28 * wood + (fescue ? 0.22 * tall : 0)) * (0.85 + ((h >>> 13) & 7) / 18 + (fescue ? 0.95 : 0.5) * snow), grassSinks(snow), ...this.straw(gx, gy, v, straw, c >>> 12));
        }
      }
      // Between the clumps the ground is never bare: low blades stand everywhere out of the matted grass, so the clumps rise out of a sward and not off a swept floor.
      if (this.more && !slow && t === Tile.Meadow) for (let i = 0, m = Math.round(SWARD * (1 - snow) * (1 - this.worn(g.idx(x, y)))); i < m; i++) {
        const h = hashXY(x, y, 1400 + i), gx = x + ((i & 1) + (h & 255) / 255) / 2, gy = y + ((i >> 1 & 1) + ((h >>> 8) & 255) / 255) / 2, k = 0.8 + ((h >>> 16) & 31) / 62;
        add(this.more + 13, gx, gy, h % 63 / 10, k, k * (0.7 + ((h >>> 21) & 15) / 20), 0, ...this.straw(gx, gy, 1.15 + ((h >>> 25) & 31) / 80, straw, h >>> 12));
      }
      if (t === Tile.Forest || t === Tile.Bog) for (let i = 0; i < 3; i++) {
        const h = hashXY(x, y, 940 + i), a = (h & 255) / 255, gx = x + ((h >>> 8) & 255) / 255, gy = y + ((h >>> 16) & 255) / 255, k = 0.7 + (h >>> 24) / 255 * 0.7;
        // Ferns in drifts, gone under once the snow is deep; young spruce where there's light.
        if (a < (slow ? 0.10 : 0.14) * lush && snow < 0.7 && t === Tile.Forest) { const v = 0.75 + ((h >>> 3) & 15) / 40, o = ((h >>> 10) & 31) / 31, gone = clamp(0.25 * o + 0.8 * straw); add(2, gx, gy, h % 63 / 10, k * (1 - snow * 0.4), k * (1 - 0.35 * gone) * (1 - snow * 0.6), 0.02, v * mix(0.82 + 0.25 * o, 0.62, gone), v * mix(0.92, 0.52, gone), v * mix(0.8, 0.6, gone)); }
        else if (a > 0.86 + shade * 0.08 + (slow ? 0.055 : 0)) { const v = 0.8 + ((h >>> 3) & 15) / 30, up = k * (0.8 + ((h >>> 5) & 15) / 15); add(3, gx, gy, h % 63 / 10, k * 0.3 + up * 0.5, up, 0.05 + 0.15 * snow * up, ...(this.more ? [v * 0.66, v * 0.66, v * 0.58] as const : [v, v, v * 0.95] as const)); }
      }
      // Along a creek, sedge and fine grass on the very lip of its banks, lying over toward the water and hanging down over it.
      if (this.more) { const R = this.land.relief, M = (u: number, v: number) => R.inBrook(u, v); if (Math.max(M(x + 0.5, y + 0.5), M(x, y), M(x + 1, y), M(x, y + 1), M(x + 1, y + 1)) > 0.03) for (let i = 0; i < (slow ? 9 : 18); i++) {
        const h = hashXY(x, y, 1300 + i), gx = x + (h & 255) / 255, gy = y + ((h >>> 8) & 255) / 255, m = M(gx, gy); if (m < 0.05 || m > 0.25 || ((h >>> 16) & 7) > 5) continue;
        const e = 0.12, dx = M(gx + e, gy) - M(gx - e, gy), dy = M(gx, gy + e) - M(gx, gy - e), v = 0.85 + ((h >>> 19) & 15) / 40, k = (0.38 + ((h >>> 23) & 31) / 31 * 0.5) * (0.35 + tall * 0.65), fine = (h >>> 28) > 6;
        add(fine ? this.more + 10 : this.more, gx, gy, Math.atan2(-dy, dx) + ((h >>> 12) & 15) / 15 - 0.5, k * 1.25, k * 1.05, 0.03 + grassSinks(snow), ...this.straw(gx, gy, v * 0.92, straw, h >>> 13));
      } }
      if (this.more) this.margin(x, y, snow, tall, slow, add);
      // Dead branches under the trees, thickest in deep woods, and here and there the mossy stump of a tree long gone.
      if (t === Tile.Forest && this.mats.bits) {
        const h = hashXY(x, y, 985), k = 0.7 + ((h >>> 8) & 15) / 25, gx = x + ((h >>> 12) & 31) / 31, gy = y + ((h >>> 17) & 31) / 31, bare = this.worn(g.idx(x, y)) < 0.3 && !g.s.structures.some((q) => Math.hypot(q.x + 0.5 - gx, q.y + 0.5 - gy) < 2.6);
        if (bare && (h & 255) < 34 + shade * 50 && snow < 0.8) { const v = 0.75 + ((h >>> 22) & 15) / 40; add(5, gx, gy, (h >>> 23) / 80, k, k, 0.01 + snow * 0.05, v, v * 0.97, v * 0.93); }
        else if (bare && (h & 255) > 251 && !g.objIndex.get(g.idx(x, y))?.length) { if (snow < 0.8) add(6, x + 0.5, y + 0.5, (h >>> 23) / 80, k, k, 0.04, 0.95, 0.95, 0.9); else heaps.push({ x: x + 0.5, y: y + 0.5, turn: h >>> 29, long: 0.72 * k, wide: 0.62 * k, high: 0.36 * k }); } // (deep snow buries it in a round hump)
      }
      // Cobbles all along the beach, and here and there a branch the lake has stripped, bleached and left.
      if (shore && this.more && t !== Tile.Water && heaped(snow) <= 0.6) for (let i = 0; i < (slow ? 2 : 5); i++) {
        const h = hashXY(x, y, 1070 + i), gx = x + ((h >>> 8) & 255) / 255, gy = y + ((h >>> 16) & 255) / 255; if (this.shingle(gx, gy) < 0.5) continue;
        const k = 0.3 + ((h >>> 4) & 15) / 26, v = ((h >>> 12) & 15) / 15;
        if (i === 0 && (h & 7) < 3) { const c = this.land.relief.at(gx, gy) < -0.06 ? [0.62, 0.5, 0.36] : [2.0, 2.2, 2.4]; add(5, gx, gy, (h >>> 23) / 80, 0.8 + v * 0.6, 0.8 + v * 0.3, 0.01 + snow * 0.05, c[0], c[1], c[2]); } // (what has sunk is brown, soaked through)
      }
      const st = heaped(snow) > 0.6 ? 0 : t === Tile.Sand ? 2 : t === Tile.Rock ? 2 : t === Tile.Water ? 1 : 0, broken = this.more && t === Tile.Rock ? this.more + 5 : 4;
      for (let i = 0; i < st; i++) { const h = hashXY(x, y, 970 + i); if ((h & 7) < 5 && !(st > 1 && g.objIndex.get(g.idx(x, y))?.length)) { const k = (0.6 + ((h >>> 4) & 15) / 11) * (this.more ? 0.62 : 1), v = ((h >>> 12) & 15) / 15; add(broken, x + ((h >>> 8) & 255) / 255, y + ((h >>> 16) & 255) / 255, (h >>> 24) / 40, k, k * (0.75 + ((h >>> 3) & 7) / 14), 0.03 + 0.07 * snow + 0.13 * heaped(snow), ...(this.more ? (broken === 4 ? [0.3 + v * 0.22, 0.29 + v * 0.19, 0.27 + v * 0.14] as const : [0.18 + v * 0.13, 0.175 + v * 0.115, 0.165 + v * 0.085] as const) : [1, 1, 1] as const)); } }
      if (mossK > 0.15 && snow < 0.35) { const c = mossClump(w.tiles, w.w, w.h, w.seed, x, y, dampOf(at, x, y)); if (c) { if (!this.more) add(1, c.x, c.y, c.x * 9, c.r * S * 1.4, mossK, 0.03, 1, 1, 1);
        // One cushion grown into the next, the biggest in the middle; some greener, some gone to gold.
        else for (let i = 0; i < (slow ? 3 : 6); i++) { const h = hashXY(x, y, 1330 + i), a = i * 2.4 + (h & 63) / 60, d = i ? c.r * (0.45 + i * 0.16 + ((h >>> 6) & 15) / 40) : 0, k = c.r * S * (i ? 1.5 - 0.17 * i + ((h >>> 10) & 15) / 20 : 2.0), v = 0.72 + ((h >>> 14) & 15) / 50, o = ((h >>> 18) & 15) / 15; add(1, c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, (h >>> 22) / 163, k, k * mossK * 0.85, 0.02, v * (0.60 + 0.32 * o), v * (0.72 + 0.1 * o), v * 0.75, k * (0.7 + ((h >>> 2) & 15) / 25)); } } }
      if (snow > 0.5 && (t === Tile.Forest || t === Tile.Bog)) for (let i = 0; i < 2; i++) {
        const h = hashXY(x, y, 1030 + i), long = (h & 15) < 4;
        if ((h >>> 4 & 255) / 255 > (0.16 + 0.42 * shade) * (DETAIL.least > 1 ? 0.55 : 1) * (1 - this.worn(g.idx(x, y)) * 3)) continue;
        const k = 0.45 + ((h >>> 12) & 31) / 31 * 0.6, mx = x + ((h >>> 17) & 31) / 31, my = y + ((h >>> 22) & 31) / 31;
        if (this.land.relief.inBrook(mx, my) > 0.27 || near.some((c) => !c.low && Math.hypot(c.x - mx * S, c.z - my * S) < c.r)) continue;
        heaps.push({ x: mx, y: my, turn: (h >>> 27) / 5, long: k * (long ? 1.9 : 1), wide: k * (long ? 0.55 : 0.85), high: (0.09 + ((h >>> 7) & 31) / 31 * 0.17) * clamp((snow - 0.5) / 0.4) });
      }
      if (this.more) this.undergrowth(x, y, t, lush, snow, add);
    }
    this.heaps.put(y0 / 4 * 1000 + x0 / 4, this.land.relief, heaps.filter((m) => !this.land.relief.boggy(Math.floor(m.x * 2), Math.floor(m.y * 2)))); // (a bog's cushions are humps enough, and one laid over them would cut through)
    return mats.map((m, i) => Float32Array.from([...m, ...cols[i]]));
  }

  /** How much of a shingle beach it is: only the lake's waves make one, a pond lies in peat. */
  private shingle(x: number, y: number) { return this.land.relief.beach(x, y); }
  /** How far out and up (metres of depth) the sedge round a pond reaches at a place: wide belts of it, and gaps where you can get to the water. */
  private reeds(x: number, y: number) { return ease(0.22, 0.62, 0.5 + 0.5 * Math.sin(x * 0.61 + 1.9 * Math.sin(y * 0.43 + 2)) * Math.cos(y * 0.53 - 1.5 * Math.sin(x * 0.37 + 1))); }
  /** The edge of a pond: sedge standing in the shallows and up over the wet bank, thinner as it gets deeper or drier, and cushions of wet moss between its feet. */
  private margin(x: number, y: number, snow: number, tall: number, slow: boolean, add: Add) {
    const R = this.land.relief; if (R.toLake[this.g.idx(x, y)] > 2 || R.soft(x + 0.5, y + 0.5) < 0.5) return;
    const z = [0, 1, 2, 3].map((i) => R.at(x + (i & 1), y + (i >> 1))); if (Math.min(...z) > 0.45 || Math.max(...z) < -0.5) return;
    for (let i = 0; i < (slow ? 12 : 30); i++) {
      const h = hashXY(x, y, 1400 + i), gx = x + (h & 255) / 255, gy = y + ((h >>> 8) & 255) / 255, d = R.at(gx, gy), b = this.reeds(gx, gy) * (d < 0 ? 1 - R.current(gx, gy) : 1), one = ((h >>> 16) & 31) / 31, v = 0.82 + ((h >>> 21) & 15) / 38;
      const wet = d < 0 ? 1 - ease(0.10 + 0.20 * b, 0.20 + 0.28 * b, -d) : 1 - ease(0.05 + 0.08 * b, 0.20 + 0.25 * b, d), o = HAY[(h >>> 25) % HAY.length];
      if (one < wet * (0.18 + 0.82 * b)) { const k = (0.62 + 0.5 * ((h >>> 3) & 31) / 31) * (0.4 + tall * 0.6); add(this.more, gx, gy, h % 628 / 100, k * 0.85, k * 1.25 + Math.max(0, -d) * 1.1, d < 0 ? 0.02 : 0.02 + grassSinks(snow), v * 0.66 * o[0], v * 0.47 * o[1], v * 0.19 * o[2]); }
      else if (i % 3 === 0 && snow < 0.35 && d > -0.03 && d < 0.30) { const k = 0.42 + 0.55 * one * one, q = ((h >>> 5) & 15) / 15; add(1, gx, gy, h % 628 / 100, k, k * 0.5, 0.02, v * (0.46 + 0.22 * q), v * (0.53 + 0.1 * q), v * 0.50, k * (0.7 + 0.5 * q)); }
    }
  }

  /** Whether a log or a boulder lies close by a place. */
  private lee(x: number, y: number) { const g = this.g; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) for (const o of g.objIndex.get(g.idx(Math.floor(x) + i, Math.floor(y) + j)) ?? []) if (o.type === 'deadfall' || o.type === 'rocks') { const s = this.spots.get(o.id); if (s && Math.hypot(s.x / S - x, s.z / S - y) < 0.7) return true; } return false; }
  /** Whether brush on a tile could hide something you might be after: what lies there, or mushrooms next to it. */
  private hides(x: number, y: number) {
    const g = this.g; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if (g.inBounds(x + i, y + j) && g.objIndex.get(g.idx(x + i, y + j))?.some((o) => o.type === 'mushroom' || !i && !j && !isTree(o.type))) return true;
    return false;
  }
  /** What only the Blender plants have: lingonberry in the woods, fireweed in the open, and birch leaves lying about the birches. */
  private undergrowth(x: number, y: number, t: Tile, lush: number, snow: number, add: Add) {
    const g = this.g, h = hashXY(x, y, 1010), a = (h & 255) / 255, gx = x + ((h >>> 8) & 255) / 255, gy = y + ((h >>> 16) & 255) / 255, turn = (h >>> 22) / 163, size = 0.75 + ((h >>> 4) & 31) / 50, bare = (1 - this.worn(g.idx(x, y))) * (DETAIL.least > 1 ? 0.6 : 1);
    if (t === Tile.Forest && a < (0.5 - 0.28 * lush) * bare && snow < 0.5) { const v = 0.8 + ((h >>> 12) & 15) / 40; add(this.more + 2, gx, gy, turn, size, size * (1 - snow * 0.5), 0.02, v * 1.6, v * 1.2, v * 1.5); }
    // The low carpet of dry and open ground: cushions of pale reindeer lichen, bearberry and blueberry turned red, and dark crowberry, each where the ground itself is painted with it (heath.ts), and a few all over.
    if (snow < 0.7 && t !== Tile.Water && t !== Tile.Deep && t !== Tile.Sand && !this.hides(x, y)) {
      const grow = this.land.heath.at(x + 0.5, y + 0.5), light = t === Tile.Forest ? 1 - 0.75 * this.land.shade[g.idx(x, y)] / 255 : t === Tile.Bog ? 0.35 : 1, sunk = 1 - 0.9 * ease(0.25, 0.7, snow), deep = 0.01 + 0.14 * snow, late = clamp((g.season - 7) / 8);
      for (let i = 0; i < (DETAIL.least > 1 ? 3 : 8); i++) {
        const q = hashXY(x, y, 1350 + i), p = (q & 255) / 255, lx = x + ((q >>> 8) & 255) / 255, ly = y + ((q >>> 16) & 255) / 255, one = (q >>> 24) / 255, v = 0.8 + 0.4 * ((q >>> 11) & 31) / 31, o = ((q >>> 3) & 31) / 31;
        const here = 0.5 + 0.5 * Math.sin(lx * 2.3 + 1.9 * Math.sin(ly * 1.7)) * Math.cos(ly * 2.1 - 1.4 * Math.sin(lx * 1.3)), much = light * bare * (0.10 + 2.0 * here ** 4) * (1 - 0.75 * ease(0.1, 0.6, snow)), pale = (t === Tile.Rock ? 0.24 : 0.03) + 0.72 * grow.lichen, red = 0.02 + 0.20 * grow.scrub + 0.06 * grow.crow, dark = 0.008 + 0.58 * grow.crow;
        if (p < pale * much) { const k = 0.34 + 0.42 * one; add(this.more + 1, lx, ly, one * 40, k, k * (0.8 + 0.4 * o) * sunk, 0.01, v * (0.62 - 0.05 * o), v * (0.59 - 0.03 * o), v * (0.47 - 0.09 * o), k * (0.8 + 0.4 * o)); }
        else { // (a mat is two or three patches of it run together; the red ones are wine in one and rust in the next)
          const wine = p > 1 - red * much; if (!wine && !(p > 0.4 && p < 0.4 + dark * much)) continue;
          for (let m = 0; m < 3; m++) {
            const w = hashXY(x * 8 + i, y, 1370 + m), a = (w & 255) / 40.6, d = m ? 0.10 + 0.14 * ((w >>> 8) & 31) / 31 : 0, k = (0.42 + 0.26 * ((w >>> 13) & 31) / 31) * (0.8 + 0.4 * one), c = v * (0.9 + 0.2 * ((w >>> 18) & 15) / 15); if (m === 2 && one < 0.5 || m && DETAIL.least > 1) break;
            if (wine) add(this.more + 11, lx + Math.cos(a) * d, ly + Math.sin(a) * d, a * 7, k, k * (1 + 0.35 * o) * sunk, deep, c * mix(0.56, 0.78, o) * (1 - 0.35 * late), c * mix(0.80, 1.7, o) * (1 + 0.35 * late), c * mix(0.70, 0.9, o) * (1 + 0.4 * late)); else add(this.more + 12, lx + Math.cos(a) * d, ly + Math.sin(a) * d, a * 7, k, k * (0.9 + 0.35 * o) * sunk, deep, c * 1.10, c * 0.76, c * 0.88);
          }
        }
      }
    }
    // Dwarf birch and blueberry, knee high and red as rust when the frosts come, bare twigs by the time the snow does: over bog and open ground in wide drifts, thinner under the trees.
    const open = BRUSHY(t, this.land.shade[g.idx(x, y)] / 255), thick = brushDrift(x, y);
    // Never where something lies that you might be after: it would hide it.
    if (open && snow < 0.85 && !this.hides(x, y)) for (let i = 0; i < (DETAIL.least > 1 ? 2 : 3); i++) {
      const q = hashXY(x, y, 1050 + i), fallen = clamp((g.season - 6) / 8) > ((q >>> 26) & 31) / 31, k = 0.62 + ((q >>> 3) & 15) / 26, c = brushTone(q);
      if ((q & 255) / 255 > open * thick * bare) continue;
      add(this.more + (fallen ? 7 : (q >>> 13) % 3 ? 6 : 8), x + ((q >>> 8) & 255) / 255, y + ((q >>> 16) & 255) / 255, (q >>> 22) / 163, k, k * (0.85 + ((q >>> 20) & 7) / 20), 0.02, ...(fallen ? c[1] : c[0]));
    }
    if ((t === Tile.Meadow || t === Tile.Bog) && lush < 0.45 && a < 0.2 * bare) add(this.more + 3, gx, gy, turn, size, size, 0.02 + 0.55 * size * snow, 1 - 0.3 * snow, 1 - 0.2 * snow, 1 - 0.1 * snow); // in deep snow only its dead stalks still stand out
    if (g.season < 2 || g.season > 16 || snow > 0.5 || t === Tile.Water || t === Tile.Deep) return;
    // Thickest under the birch itself, thinner a tile away: a few loose handfuls to a tile, each where chance has it, so no two tiles are alike.
    let off = 3;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const o of g.objIndex.get(g.idx(x + dx, y + dy)) ?? []) if (o.type === 'birch' && g.inBounds(x + dx, y + dy)) off = Math.min(off, Math.abs(dx) + Math.abs(dy));
    const v = 0.95 - 0.03 * g.season, lots = leafLots(off, DETAIL.least > 1);
    for (let i = 0; i < lots; i++) { const q = i ? hashXY(x, y, 1010 + 77 * i) : h; add(this.more + 4, x + ((q >>> 8) & 255) / 255, y + ((q >>> 16) & 255) / 255, (q >>> 22) / 163, 0.85 + ((q >>> 4) & 31) / 78, 1, 0, v, v * 0.96, v * 0.9); }
  }

  /** Where a fallen tree lies along the ground, as round patches (metres) one after another from end to end. */
  lying(sp: Spot): { x: number; z: number; r: number }[] {
    const geo = this.felled && this.kinds.get(`fallen_${fallenAs(sp.o.id)}`)?.meshes[0]?.geometry; if (!geo) return [{ x: sp.x, z: sp.z, r: 0.8 }];
    if (!geo.boundingBox) geo.computeBoundingBox(); const b = geo.boundingBox!, long = b.max.x - b.min.x > b.max.z - b.min.z, from = long ? b.min.x : b.min.z, to = long ? b.max.x : b.max.z, across = long ? (b.min.z + b.max.z) / 2 : (b.min.x + b.max.x) / 2, n = Math.max(1, Math.ceil((to - from) * sp.s / 0.9)), M = this.m.fromArray(sp.m), out = [];
    for (let i = 0; i <= n; i++) { const k = mix(from, to, i / n), p = this.p.set(long ? k : across, 0, long ? across : k).applyMatrix4(M); out.push({ x: p.x, z: p.z, r: 0.5 }); }
    return out;
  }
  /** Draws something up to `far` metres off from where it lies, towards (dx, dz). */
  shift(sp: Spot, dx: number, dz: number, far: number) {
    if (far <= 0) return;
    const x = sp.x + dx * far, z = sp.z + dz * far, R = this.land.relief; sp.m[12] = x; sp.m[13] = sp.y + R.at(x / S, z / S) - R.at(sp.x / S, sp.z / S); sp.m[14] = z;
  }

  /** The felled tree goes over, away from you, where there's most room for it between the others and `keep` (your camp). Gives how long till the middle of it is down (s). */
  fell(o: WorldObject, fromX: number, fromZ: number, keep: { x: number; z: number; r: number }[] = []): number {
    const sp = this.spots.get(o.id), g = this.g; if (!sp) return 0;
    const day = g.season, name = o.type === 'spruce' ? `spruce${sp.shape}` : o.type === 'snag' ? 'snag' : `birch${sp.shape ? 2 : ''}_${leafOn(day)}`, m = new THREE.Matrix4().fromArray(sp.m), up = Math.hypot(sp.m[4], sp.m[5], sp.m[6]), long = 8.4 * up, solid = [...keep], R = Math.ceil((long + 2) / S);
    for (let y = o.y - R; y <= o.y + R; y++) for (let x = o.x - R; x <= o.x + R; x++) if (g.inBounds(x, y)) for (const q of g.objIndex.get(g.idx(x, y)) ?? []) { const t = q === o ? undefined : this.spots.get(q.id); if (t && !this.hidden.has(q.id) && (isTree(q.type) ? g.amountOf(q) > 0 : q.type === 'rocks')) solid.push({ x: t.x, z: t.z, r: (q.type === 'rocks' ? 0.7 : 0.28) * t.s }); }
    const way = wayDown(sp.x, sp.z, Math.atan2(sp.z - fromZ, sp.x - fromX), long, solid), parts = this.kinds.get(name)!.near;
    const f = new Felled(o.type as Tree, parts.map((p, i) => ({ geo: p.geo, mat: p.mat, wood: !i })), m, sp.c, (y) => this.trunkAt(sp, y * up).r, way, (x, z) => Math.max(0, this.land.floor(x / S, z / S, g.lakeFrozen())) + this.banked(x / S, z / S), hashXY(o.x, o.y, 77), this.mats.plain);
    this.clearFelled(); this.group.add(f.group); this.falling.push({ f, o }); return f.hitsIn;
  }
  /** How deep the wind has heaped the snow at a place (tiles). Set by the world. */
  banked: (x: number, y: number) => number = () => 0;
  /** What you felled before has been cut up and carried off by the time you do the next thing. */
  clearFelled() { for (const { f } of this.falling) f.leave(); }
  /** A blow to a trunk, `k` (0..1) hard, along (dx, dz): it shivers all the way up. */
  struck(sp: Spot, dx: number, dz: number, k: number) {
    const l = Math.hypot(dx, dz) || 1, c = Math.cos(sp.r) / l, s = Math.sin(sp.r) / l; this.shaken = { t: 0, k: 0.0034 * k, x: dx * c - dz * s, z: dx * s + dz * c }; U.shake.value.set(sp.x, sp.z, 0, 0);
  }
  private shaken: { t: number; k: number; x: number; z: number } | null = null;
  private shiver(dt: number) {
    const K = this.shaken, V = U.shake.value; if (!K) return;
    K.t += dt; const a = K.k * Math.exp(-K.t * 4.2) * Math.sin(K.t * 34); if (K.t > 1.3) { this.shaken = null; V.z = V.w = 0; } else { V.z = K.x * a + 1e-9; V.w = K.z * a; }
  }
  private fallStep(dt: number) {
    this.shiver(dt);
    for (const q of [...this.falling]) {
      const { f, o } = q; for (const e of f.update(dt)) this.onFell?.(e, o, f.fall.way);
      // It lies there a good while, but not for ever, and it's gone sooner where nobody sees it go.
      if (f.lain > LIES || f.lain > 4 && this.key && !this.seen(f.mid.x / S, f.mid.z / S, 4)) f.leave();
      if (f.gone) { f.dispose(); this.falling.splice(this.falling.indexOf(q), 1); }
    }
  }

  dispose() {
    for (const { f } of this.falling) f.dispose(); this.falling = [];
    for (const k of this.kinds.values()) { for (const m of [...k.meshes, ...k.low ?? []]) { m.geometry.dispose(); m.dispose(); } k.pose?.dispose(); if (k.far) { k.far.mesh.geometry.dispose(); (k.far.mesh.material as THREE.Material).dispose(); k.far.mesh.dispose(); k.far.rt.dispose(); } }
    for (const m of [...this.small, ...this.smallLow, ...this.smallNear]) if (m) { m.geometry.dispose(); m.dispose(); } for (const m of this.twigs) if (m) { m.geometry.dispose(); m.dispose(); }
    this.mounds.dispose(); this.heaped.mesh.geometry.dispose(); this.rooted.geo.dispose(); onGround();
    for (const m of this.beyond) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); } for (const g of this.brushes) g.dispose();
    for (const m of Object.values(this.mats)) m.dispose();
  }
}

/** The spruces built in Blender (../art/blender/spruces.py): a narrow spire, a full one from the open, an old one bare below, and a thin ragged one. */
const SPRUCE_MODELS: Model[] = ['spruce', 'spruce2', 'spruce3', 'spruce4'];
/** Which of them one is, by how crowded it stands (`near`: trees within two tiles): in the open their skirts reach the ground, in a thicket the low boughs die in the shade. `q` 0..1 to pick by. */
export const spruceShape = (near: number, q: number) => { const k = clamp((near - 1) / 6), full = mix(0.5, 0.06, k), spire = mix(0.28, 0.38, k), old = mix(0.14, 0.28, k); return q < spire ? 0 : q < spire + full ? 1 : q < spire + full + old ? 2 : 3; };
/** The boughs and trunk of one; till it has come, the first, turned, stands in for it. Each whole, simpler for further off, and simplest for its shadow. */
export function spruceShapes(v: number): [THREE.BufferGeometry, string][] {
  const own = model(SPRUCE_MODELS[v]), s = own ?? model('spruce')!, bark = new THREE.Color('#d2d2c6');
  return [['trunk', 'bark'], ['boughs', 'needles']].map(([name, mat]) => {
    const g = s.groups.get(name)!, of = (end: string) => g.parts.filter((p) => p.name.endsWith(end)), shade = of('_shade'), low = of('_low'), whole = g.parts.filter((p) => !p.name.includes('_')), geo = new THREE.BufferGeometry(), n = (l: typeof whole) => l.reduce((a, p) => a + p.index[0].length, 0);
    for (const [k, a] of Object.entries(g.attributes)) geo.setAttribute(k, k === 'normal' ? new THREE.BufferAttribute(Float32Array.from(a.array, (q) => q / 127), 3) : a.clone());
    if (mat === 'bark') { const c = geo.attributes.color; for (let i = 0; i < c.count; i++) { const lit = (v: number) => 0.18 + 0.82 * v; c.setXYZ(i, lit(c.getX(i)) * bark.r, lit(c.getY(i)) * bark.g, lit(c.getZ(i)) * bark.b); } }
    if (!own) geo.rotateY(2.1 * v).scale(0.92, 0.97, 0.92);
    const index = Uint16Array.from([...whole, ...shade, ...low].flatMap((p) => [...p.index[0]]));
    geo.computeBoundingBox();
    tiered(geo, index, [[0, n(whole)], [n(whole), n(shade) + n(low)], [n(whole), n(shade)]]); return [mat === 'needles' ? ended(geo) : geo, mat];
  });
}

function put(m: THREE.InstancedMesh, sp: Spot) {
  if (m.count >= m.instanceMatrix.count) return;
  (m.instanceMatrix.array as Float32Array).set(sp.m, m.count * 16); (m.instanceColor!.array as Float32Array).set(sp.c, m.count * 3); m.count++;
}
/** Sends just the instances in use. */
function send(m: THREE.InstancedMesh) {
  m.visible = m.count > 0;
  if (!m.count) return;
  for (const [a, n] of [[m.instanceMatrix, 16], [m.instanceColor!, 3]] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, m.count * n); a.needsUpdate = true; }
}
/** The foot of a trunk of radius `r` (#176): it swells over `h` metres into `n` roots reaching `out` metres past it, no two alike, and on down into the ground. */
export function roots(r: number, h: number, n: number, out: number, seed: number): THREE.BufferGeometry {
  const deep = 0.35, g = new THREE.CylinderGeometry(1, 1, h + deep, n * 3, 4, true).translate(0, 0.5 * (h + deep), 0), p = g.attributes.position, uv = g.attributes.uv, u = rand(seed), size = Array.from({ length: n }, () => 0.55 + u() * 0.45), turn = u() * 6;
  for (let i = 0; i < p.count; i++) {
    // Rows crowd toward the ground, where the curve is.
    const y = Math.pow(clamp(p.getY(i) / (h + deep)), 1.5) * (h + deep) - deep, a = Math.atan2(p.getX(i), p.getZ(i)), at = ((a + turn) / 6.2832 * n % n + n) % n, k = Math.floor(at), ridge = Math.pow(Math.sin(Math.PI * (at - k)), 1.6) * size[k];
    const low = clamp(1 - y / h), R = r * (1 + 0.16 * low * low) + out * r * 2.2 * ridge * Math.pow(low, 3.2);
    p.setX(i, Math.sin(a) * R); p.setY(i, y); p.setZ(i, Math.cos(a) * R); uv.setXY(i, uv.getX(i), y / 1.5);
  }
  g.computeVertexNormals();
  return g;
}
/**
 * Bark's scales, cut in by the height its picture keeps (`gHigh`), close by. Which way the picture's own part of it (`gCut`, 0..1) slopes is asked of the picture at the next dot each way: read off
 * the four dots that are drawn together it's one answer for all four, and bark came out in little squares.
 */
const CARVED = `{ float deep = 0.022 * (1.0 - smoothstep(5.0, 13.0, length(vViewPosition)));
  if (uSheen > 0.5 && deep > 0.0005) {
    vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1);
    vec2 gx = dFdx(vMapUv), gy = dFdy(vMapUv); float at = texture2D(map, vMapUv).a, rest = gHigh - gCut * at;
    float hx = gCut * (texture2D(map, vMapUv + gx).a - at) + dFdx(rest), hy = gCut * (texture2D(map, vMapUv + gy).a - at) + dFdy(rest);
    normal = normalize(abs(det) * normal - sign(det) * deep * faceDirection * (hx * r1 + hy * r2));
  } }`;
/** And of one that stands: what lies up against its foot faces the sky, as the snow about it does. */
const STOOD = `${CARVED} normal = normalize(mix(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, 0.85 * gFoot));`;
/**
 * A log long down: moss and rot on top of it where it's damp, snow lying along it in winter.
 * The snow is a cap: it ends along a line that wanders slowly down the log's side, rounds over there (`gRim`: how far its face is turned down the
 * side, for CAPPED), and the bark just under it is in its shade. (Its edge was broken up by fine noise and stood up as one step, which close to the
 * camera came out in blocks.)
 */
const LYING = `{ gHigh = diffuseColor.a; float turf = 0.0, juts = 0.5;
  // The ground that came up in its roots (fallen() in logs.ts): the forest's own floor, seen from below: dark, damp and lumpy. Little stays lying on it but along its top.
  // The side it shows the trunk was the floor of the forest, and still is: litter and moss (turf).
  // (Its picture is laid by its own measure, in metres, round the rim and all: laid on by which way it faced, it was smeared down every side.)
  if (vColor.b < 0.0) {
    vec2 e = vMapUv, ex = dFdx(e), ey = dFdy(e); float lit = clamp(-vColor.r * 3.0, 0.12, 1.5), stone = step(vColor.g / vColor.r, 0.8), lump = vnoise(e * 4.3 + 3.0), old = smoothstep(0.35, 0.65, vnoise(e * 2.6 + 9.0) * 0.7 + vnoise(e * 9.0) * 0.3);
    vec4 d = texture2D(uGravel, e * 1.1), t = texture2D(uLitter, e * 0.8), c = texture2D(uMoss, e * 1.3); vec3 p = mix(d.rgb, t.rgb, old); float g = dot(p, vec3(0.33));
    diffuseColor.rgb = mix(vec3(g), p, 0.42) * g * mix(vec3(0.72, 0.465, 0.29), vec3(0.70, 0.565, 0.44), smoothstep(0.5, 0.75, d.a) * (1.0 - old)) * (0.55 + 0.75 * lump) * lit;
    turf = smoothstep(1.15, 1.5, vColor.g / vColor.r);
    // (that floor in patches, as it lay: moss, fallen leaves and needles, and bare damp soil where it tore)
    float grown = smoothstep(0.34, 0.50, vnoise(e * 3.9 + 3.7) + 0.45 * (c.a - 0.5)), h = dot(t.rgb, vec3(0.33));
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(mix(vec3(h), t.rgb, 0.9) * h * h * vec3(1.55, 1.0, 0.54), c.rgb * c.rgb * vec3(0.36, 0.35, 0.18), grown) * (0.45 + 0.75 * lump) * (0.45 + 0.9 * lit), turf);
    if (stone > 0.0) diffuseColor.rgb = mix(vec3(0.13, 0.085, 0.053), vec3(0.235, 0.21, 0.175), smoothstep(0.25, 0.6, vnoise(e * 14.0) * 0.6 + vnoise(e * 47.0) * 0.4)) * (0.6 + 0.7 * vnoise(e * 90.0)) * lit; // (with the soil still on it)
    vec4 a = vec4(texture2D(uGravel, (e + ex) * 1.1).a, texture2D(uGravel, (e + ey) * 1.1).a, texture2D(uLitter, (e + ex) * 0.8).a, texture2D(uLitter, (e + ey) * 0.8).a); vec2 m2 = vec2(texture2D(uMoss, (e + ex) * 1.3).a, texture2D(uMoss, (e + ey) * 1.3).a) - c.a;
    gEarth = mix(mix(a.xy - d.a, a.zw - t.a, old), m2, turf * grown) * (1.0 - stone); gHigh = 0.5; gCut = 0.0; juts = mix(mix(d.a, t.a, old), c.a, turf * grown) * 0.6 + lump * 0.4;
  }
  // Where it broke the wood shows, which its colours tell (redder than any bark): pale once and gone grey, with the years' fine lines along it.
  float wood = vColor.b < 0.0 ? 0.0 : smoothstep(1.75, 2.1, vColor.r / max(vColor.b, 0.004));
  if (wood > 0.0) {
    float years = mix(0.5, vnoise(vec2(vMapUv.x * 110.0, vMapUv.y * 4.0)) * 0.65 + vnoise(vec2(vMapUv.x * 260.0 + 4.0, vMapUv.y * 9.0)) * 0.35, smoothstep(0.5, 0.2, fwidth(vMapUv.x) * 110.0)); vec3 pale = vColor.rgb;
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(pale, vec3(dot(pale, vec3(0.4, 0.4, 0.2))) * vec3(1.10, 0.92, 0.74), 0.5) * (0.10 + 0.62 * years) * (1.0 - 0.5 * smoothstep(0.62, 0.72, years)), wood); gHigh = mix(gHigh, 0.35 + 0.5 * years, wood); gCut *= 1.0 - wood;
  }
  // A log has few sides, and across the last of them its smoothed normal turns on past the edge you see, down the far side: bark showed there, a dotted
  // line along the far edge of the snow. What lies on it goes by the side that's there to see.
  vec3 wn = normalize(vWN), eye = normalize(uEye - vWP); wn = normalize(wn - eye * min(0.0, dot(wn, eye)));
  float up = vColor.b < 0.0 ? wn.y - 0.42 * smoothstep(0.98, 0.62, wn.y) : wn.y, slow = vnoise(vWP.xz * 3.1), n = slow * 0.65 + vnoise(vWP.xz * 13.0) * 0.35, root = step(7.5, vMapUv.x), m = smoothstep(0.50, 0.66, up * 0.34 + n * 0.62 - 0.06 - 0.055 * root + (vColor.b < 0.0 ? 0.34 * turf - 0.10 : 0.0));
  float heart = vColor.b < 0.0 ? 1.0 : smoothstep(0.01, 0.07, vColor.r); // (nothing grows or lies in the hollow heart of a broken trunk, which is black)
  m *= (1.0 - 0.7 * wood) * heart * step(0.0, vColor.b); // (the earth in its roots has its own)
  // (Its picture lies on the log from above and from the side it turns to, the one standing higher at each spot showing: laid on from above alone it was combed down the sides in straight streaks.)
  if (m > 0.01) {
    float side = smoothstep(0.80, 0.45, wn.y); vec2 lie2 = vWP.xz * 1.45; vec4 c = texture2D(uMoss, lie2); if (side > 0.0) { vec4 s = texture2D(uMoss, vec2(dot(vWP.xz, abs(wn.x) > abs(wn.z) ? vec2(0.3, 1.0) : vec2(1.0, 0.3)), vWP.y * 1.1) * 1.45 + 0.37); c = mix(c, s, clamp((side * 2.0 - 1.0 + (s.a - c.a) * 0.9) * 3.0 + 0.5, 0.0, 1.0)); }
    float edge = m * (1.0 - m) * 4.0; m = smoothstep(0.30, 0.55, m * 0.75 + (c.a - 0.45) * 0.75); diffuseColor.rgb *= 1.0 - 0.35 * edge; /* (bark beside it is in its shade) */
    diffuseColor.rgb = mix(diffuseColor.rgb, c.rgb * c.rgb * vec3(0.50, 0.485, 0.26) * (0.72 + 0.55 * c.a) * (1.0 - 0.4 * root), m); gHigh = mix(gHigh, c.a * 1.5 + 0.35, m); gCut *= 1.0 - m;
  }
  if (uSnow > 0.25 || uRime > 0.0) {
    // (Near you its edge comes and goes by a hand's breadth: a dead branch is thinner than the slow swell of it, and had a white top as if ruled.)
    // Its edge is never a harder line than the screen can draw: on one drawn coarsely, as most phones' are, a hard line comes out in steps.
    float under = 0.0, deep = smoothstep(0.25, 0.6, uSnow), lie = smoothstep(0.26, 0.66, up - 0.22 * wood + (slow - 0.5) * 0.36 - (vColor.b < 0.0 ? 0.0 : 0.2 + (0.19 - 0.36 * vnoise(vMapUv.yx * vec2(17.0, 5.0)) - 0.06 * vnoise(vMapUv.yx * vec2(53.0, 17.0))) * smoothstep(16.0, 6.0, length(vViewPosition)))) * deep * heart, soft = clamp(fwidth(lie) * 1.5, 0.13, 0.45), cap = smoothstep(0.5 - soft, 0.5 + soft, lie); if (vColor.b < 1.5 * vColor.r && vColor.b < 0.0) { if (uSnow > 0.7) discard; cap = max(cap, smoothstep(0.5, 0.8, deep)); under = cap * (1.0 - smoothstep(-0.25, 0.85, wn.y)); } // (and clods on the ground are under it: low mounds, in shade down their sides, and then gone: the snow banked there is deeper than they are high)
    // The first snow is a dusting the bark shows through, in flecks (laid on evenly it made grey pipes of the roots); it's a cap, with shade under its edge, once there's enough of it.
    float set = smoothstep(0.4, 0.62, deep);
    // (frost takes what juts out and faces the sky: laid on evenly it turned every stump into a grey board)
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.87, 0.95), uRime * (0.05 + 0.4 * smoothstep(0.4, 0.75, vnoise(vec2(vMapUv.x * 37.0, vMapUv.y * 5.0))) * smoothstep(-0.1, 0.7, up)));
    // Earth that stands up holds no cap: frozen, it's paler than wet earth and its moss has lost its green. Snow blown at it sticks to what juts out and leans back, in clots, and hoar greys the rest.
    if (vColor.b < 0.0) {
      vec3 dry = diffuseColor.rgb; float clot = smoothstep(0.52, 0.64, juts * 0.52 + 0.36 * vnoise(vMapUv * 5.3 + 21.0) + 0.16 * vnoise(vMapUv * 19.0) + 0.34 * (wn.y - 0.15)) * deep;
      diffuseColor.rgb = mix(mix(dry, vec3(dot(dry, vec3(0.4, 0.45, 0.15))) * vec3(1.12, 1.0, 0.84), 0.55 * deep) * (1.0 + 0.5 * deep), vec3(0.72, 0.77, 0.84), deep * 0.16 * smoothstep(0.35, 0.75, juts));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.86, 0.94), clot); gEarth *= 1.0 - 0.6 * clot;
    }
    diffuseColor.rgb *= 1.0 - 0.38 * smoothstep(0.04, 0.42, lie) * (1.0 - cap) * set;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.83, 0.885, 0.96) * (1.0 - vec3(0.42, 0.36, 0.26) * under), max(cap, lie * (1.0 - set) * smoothstep(0.40, 0.60, 0.40 * vnoise(vWP.xz * 3.7) + 0.22 * vnoise(vWP.xz * 19.0) + 0.24 * vnoise(vWP.xz * 67.0 + vWP.y * 50.0) + 0.55 * (lie - 0.27))));
    // Smooth where the bark was rough, but for the soft lumps snow lies in (close by, on devices with time for it).
    gHigh = mix(gHigh, uSheen > 0.5 && length(vViewPosition) < 13.0 ? 0.5 + 0.9 * (vnoise(vWP.xz * 6.0 + 11.0) - 0.5) : 0.5, cap); gCut *= 1.0 - cap; gRim = cap * smoothstep(1.0, 0.5, lie) * deep;
  }
}`;
/**
 * A spruce that died on its feet. Its colours say how light it is (red, green) and how bare of bark (blue against them: art/blender/boughs/6_fallen.py); here its bark comes away
 * along a ragged edge, and the wood under it is silver, with grain and drying cracks that wind slowly up it.
 */
const STANDING = `{ vec3 skin = texture2D(map, vMapUv).rgb; gHigh = diffuseColor.a; vec2 q = vec2(vMapUv.x + vMapUv.y * 0.10, vMapUv.y);
  float tone = vColor.g, loose = vnoise(vMapUv * vec2(9.0, 6.0)) * 0.6 + vnoise(vMapUv * vec2(31.0, 19.0)) * 0.4, off = clamp(vColor.b / max(vColor.r, 0.004), 0.0, 1.0) + (loose - 0.5) * 0.55 - (gHigh - 0.5) * 0.30;
  float bare = smoothstep(0.50, 0.57, off), grain = 0.5, split = 0.0;
  if (uSheen > 0.5) { grain = vnoise(q * vec2(46.0, 3.0)) * 0.6 + vnoise(q * vec2(118.0, 7.0) + 9.0) * 0.4; split = smoothstep(0.74, 0.84, vnoise(q * vec2(21.0, 1.1) + 3.0)); }
  vec3 wood = mix(vec3(0.225, 0.212, 0.194), vec3(0.25, 0.180, 0.115), 0.75 * smoothstep(0.50, 0.75, vnoise(q * vec2(3.0, 1.3) + 21.0)) * smoothstep(1.05, 0.55, off)) * (0.62 + 0.66 * grain) * (1.0 - 0.72 * split);
  // Scales of bark, grey with crusts of lichen; and the shade under its edge, where it stands off the wood.
  vec3 rind = skin * mix(vec3(0.46, 0.41, 0.37), vec3(0.50, 0.55, 0.42), smoothstep(0.55, 0.8, vnoise(vMapUv * vec2(7.0, 5.0) + 40.0)));
  diffuseColor.rgb = mix(rind, wood * (1.0 - 0.55 * smoothstep(0.66, 0.56, off)), bare) * tone;
  gRelief = mix(gHigh + 0.7, 0.35 * grain - 0.6 * split, bare); gHigh = mix(gHigh - 0.1, 0.2, bare); gCut = 1.0 - bare;
}`;
/** And what snow its limbs and the stubs of them hold. */
const STANDING_SNOW = `{ float lie = smoothstep(0.42, 0.78, normalize(vWN).y + 0.25 * (vnoise(vWP.xz * 9.0) - 0.5)) * smoothstep(0.3, 0.7, uSnow) * (1.0 - 0.75 * uShed); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.86, 0.94), lie); gHigh = mix(gRelief, 0.5, lie); gCut *= 1.0 - lie; }`;
/** The edge of the snow on a log, turned down the log's side as a cap's edge is: it takes the light on the sunny side and is dull on the other. */
const CAPPED = `if (gRim > 0.005) { vec3 wn = normalize(vWN), down = vec3(0.0, -1.0, 0.0) + wn * wn.y; normal = normalize(normal + (viewMatrix * vec4(down, 0.0)).xyz * (faceDirection * 0.85 * gRim)); }`;
/** Round a trunk's foot: moss in the damp months, snow drifted against it in winter, and shade where it meets the ground. */
const FOOT: Pick<Patch, 'uniforms' | 'vpars' | 'vmain' | 'pars' | 'color'> = {
  uniforms: { uYard: YARD, uRoots: { value: 1 }, uGround: GROUND }, vpars: `uniform vec3 uYard; uniform float uRoots; uniform highp sampler2D uGround; varying float vLow; varying vec3 vStem; ${LAY}`, pars: `uniform vec3 uYard; varying float vLow; varying vec3 vStem; float gHigh = 0.5, gCut = 1.0, gFoot = 0.0;
    vec3 moss2(vec2 q) { return vec3(vnoise(q * 9.0), uSheen > 0.5 ? vnoise(q * 31.0) : 0.5, uSheen > 0.5 ? vnoise(q * 120.0) : 0.5); }`,
  vmain: `vLow = transformed.y; vStem = vec3(0.0, 1.0, 0.0);
          // Deep snow buries the spread of the roots (but not of a stump, whose cut would stand out over it like a cap: uRoots 0; nor is a stump ever in the way).
          // Down in the earth they run out a metre: on a slope the snow would lie below them, so there they're drawn in to the trunk altogether.
          float wide = length(transformed.xz); transformed.xz *= mix(1.0, min(1.0, 0.12 + 0.17 / max(wide, 0.01)), uRoots * smoothstep(0.55, 0.15, transformed.y) * smoothstep(0.4, 0.8, uSnow));
          #ifdef USE_INSTANCING
            // On a slope each root follows the ground down or up from the trunk: level all round, the ones downhill ended in the air, cut off straight.
            if (transformed.y < 0.9) { float high = length(instanceMatrix[1].xyz), d = clamp(lay((modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xz) - lay((modelMatrix * instanceMatrix[3]).xz), -1.1, 0.7) * smoothstep(0.9, 0.0, transformed.y); if (transformed.y < -0.3) d -= 0.5; /* (its lowest ring goes deep, for a bank cut away under it) */ transformed.y += d / high; wpp.y += d; }
            vLow *= length(instanceMatrix[1].xyz); vStem = (instanceMatrix * vec4(vStem, 1.0)).xyz;
          #endif
          vStem = (modelMatrix * vec4(vStem, 1.0)).xyz;`,
  color: `if (uSnow > 0.25 || uRime > 0.0) {
    // Blown snow sticks to the weather side in ragged streaks; frost only whitens what stands out.
    vec2 q = vec2(vWP.x - vWP.z, vWP.y), bent = q + (vec2(vnoise(q * vec2(11.0, 6.0) + 5.0), vnoise(q * vec2(8.0, 5.0) + 31.0)) - 0.5) * vec2(0.16, 0.5); /* (unbent, the noise's squares showed: a slab of snow with straight sides, like a notch in the trunk) */ float streak = 0.5 + 1.2 * ((vnoise(bent * vec2(7.0, 1.7)) - 0.5) * 0.42 + (vnoise(bent * vec2(18.0, 4.7) + 17.0) - 0.5) * 0.33 + (vnoise(q * vec2(41.0, 13.0)) - 0.5) * 0.25), side = dot(normalize(vWN), vec3(-0.83, 0.35, 0.42));
    float stuck = smoothstep(0.69, 0.91, streak * 0.95 + (uSheen > 0.5 ? (vnoise(q * vec2(90.0, 46.0)) - 0.5) * 0.34 : 0.0) + side * 0.24 + (gHigh - 0.5) * 0.42 + 0.06 * smoothstep(1.4, 0.2, vLow)) * smoothstep(0.3, 0.8, uSnow) * (1.0 - 0.75 * uShed);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.87, 0.95), uRime * (0.10 + 0.32 * smoothstep(0.4, 0.75, streak)));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.80, 0.88) * (0.80 + 0.30 * streak), 0.9 * stuck);
  }
  // In the moose's yard the bark has gone too from some, as high as they can get their front teeth in: pale wood, in grooves running up it.
  if (uYard.z > 0.0 && vLow > 0.7 && vLow < 2.7 && distance(vStem.xz, uYard.xy) < uYard.z && h21(floor(vStem.xz * 3.0)) < 0.36) {
    float round_ = atan(vWN.x, vWN.z) + h21(floor(vStem.xz * 3.0) + 9.0) * 6.28, at = round_ * 1.3 + vnoise(vec2(round_ * 2.0, vWP.y * 1.3)) * 1.4, gnawed = smoothstep(0.48, 0.60, vnoise(vec2(at, vWP.y * 1.1)) + 0.25 * vnoise(vec2(round_ * 9.0, vWP.y * 3.0)) - 0.12) * smoothstep(0.75, 1.1, vLow) * smoothstep(2.55, 2.1, vLow);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.40, 0.285, 0.17) * (0.62 + 0.6 * vnoise(vec2(round_ * 26.0, vWP.y * 6.0))), gnawed * 0.85);
  }
  if (vLow < 0.9) {
    // Laid on from the two sides it faces, one running into the other: where they met at an edge, patches of moss ended in a straight line down the trunk.
    float n = 0.5, fuzz = 0.5, lie = smoothstep(0.3, 0.75, uSnow), way = smoothstep(0.42, 0.58, abs(vWN.x) / (abs(vWN.x) + abs(vWN.z) + 0.001));
    { vec3 a = vec3(0.5), b = a; if (way < 1.0) a = moss2(vWP.xy); if (way > 0.0) b = moss2(vWP.zy + 7.0); vec3 m = mix(a, b, way); m.x = 0.5 + (m.x - 0.5) / sqrt(1.0 - 2.0 * way * (1.0 - way)); n = m.x * 0.6 + m.y * 0.4; fuzz = m.z; }
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.062, 0.078, 0.02) * (0.35 + 0.9 * n + 0.5 * fuzz), smoothstep(0.45, 0.0, vLow - n * 0.5) * smoothstep(0.47, 0.62, n + fuzz * 0.1) * 0.85 * (1.0 - lie));
    diffuseColor.rgb *= 0.7 + 0.3 * smoothstep(-0.05, 0.4, vLow);
    // The snow about it lies up against it in tongues, higher in the bark's hollows; it's lit as the ground is, or a white rim showed there, checkered by the finest noise and with a dark line under it.
    vec2 up = vec2(vWP.x - vWP.z, vWP.x + vWP.z) * 0.7; float tongue = vnoise(up * 7.0 + 3.0) * 0.6 + vnoise(up * 19.0 + 11.0) * 0.4;
    gFoot = smoothstep(0.035, -0.02, vLow - 0.01 - 0.20 * tongue * tongue + (gHigh - 0.5) * 0.14) * lie; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.70, 0.76, 0.84), gFoot); gCut *= 1.0 - gFoot; gHigh = mix(gHigh, 0.5, gFoot);
  }`,
};
/** A birch's trunk and limbs, which carry its leaves with them. */
const LIMBS: Sway = { ...BIRCHES, leaf: 0 };
/**
 * A birch's bark, standing or felled. An old one's foot is black and split like a spruce's, in tongues running up into the white, some to your knee and some past your waist; and higher up the white is
 * greyer where the limbs start. (The black is the other bark's own picture, `uRough`.)
 */
const birchBark = (rough: THREE.Texture, stub = false): Patch => ({ key: 'birch', sway: LIMBS, cut: true, tree: 'uRoots', shine: { wet: 0.5 }, ...FOOT, uniforms: { ...FOOT.uniforms, uRough: { value: rough }, ...stub && { uRoots: { value: 0 } } }, pars: `uniform sampler2D uRough; ${FOOT.pars}`, color: `gHigh = diffuseColor.a; float who = h21(floor(vStem.xz * 3.0) + 5.0);
  // White in name only: by a meter it's pale grey, cream or a little pink, each tree its own, and the sun does the rest. And the same picture once more, drawn out tall: the great black scars you still see from far off.
  float scar = smoothstep(0.17, 0.05, dot(texture2D(map, vec2(vMapUv.x + 0.37, vMapUv.y * 0.31 + who)).rgb, vec3(0.33)));
  diffuseColor.rgb *= mix(mix(vec3(0.70, 0.69, 0.66), vec3(0.78, 0.71, 0.63), fract(who * 7.0)), vec3(0.11, 0.10, 0.095), scar * step(0.6, vColor.g)) * (0.86 + 0.28 * vnoise(vec2(who * 90.0, vLow * 1.3)));
  if (vLow < 1.9) {
    float line = 0.12 + 0.62 * who * who + 0.5 * vnoise(vec2(vMapUv.x * 7.0, vMapUv.y * 1.2) + who * 40.0) + 0.16 * vnoise(vMapUv * vec2(31.0, 9.0)); vec4 c = texture2D(uRough, vMapUv * vec2(1.0, 1.1));
    float old = smoothstep(-0.05, 0.13, line - vLow + 0.30 * (c.a - 0.5)); diffuseColor.rgb = mix(diffuseColor.rgb * mix(vec3(1.0), vec3(0.80, 0.77, 0.72), smoothstep(0.5, 0.0, vLow - line)), vec3(dot(c.rgb, vec3(0.33))) * vec3(0.50, 0.46, 0.43), old); gHigh = mix(gHigh, 1.3 * c.a, old); gCut = 1.0 - old;
  }
${FOOT.color}`, bump: STOOD });
/** Snow and frost on spruce boughs (#137): a face you see from above takes snow, broken into clumps, less toward the trunk. */
const BOUGH_SNOW = `if (uSnow > 0.25 || uRime > 0.0) {
  vec3 fn = normalize(cross(dFdx(vWP), dFdy(vWP)));
  float top = fn.y * sign(dot(fn, uEye - vWP));
  float clump = smoothstep(0.32, 0.72, vnoise(vWP.xz * 2.6 + vWP.y * 1.9));
  float k = smoothstep(0.25, 0.75, uSnow) * (1.0 - uShed) * smoothstep(0.0, 0.45, top) * (0.3 + 0.7 * clump);
  #ifdef USE_COLOR
    k *= smoothstep(0.3, 0.9, dot(vColor.rgb, vec3(0.333)));
  #endif
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.85, 0.91), k * 0.88);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.87, 0.95), uRime * 0.34 * (0.4 + 0.6 * clump));
}`;
/** Boughs darken toward the trunk and pale at their tips, so a crown looks deep instead of flat. */
function crownShade(g: THREE.BufferGeometry) {
  const p = g.attributes.position, c = g.attributes.color, H = g.boundingBox!.max.y;
  for (let i = 0; i < p.count; i++) { const f = clamp(p.getY(i) / H), k = 0.42 + 0.85 * clamp(Math.hypot(p.getX(i), p.getZ(i)) / (1.75 * Math.pow(1 - f, 0.8) + 0.3)); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); }
}
/** Foliage lit as one soft crown: normals point out from the trunk and up, whatever way each card faces. */
function domeNormals(g: THREE.BufferGeometry): THREE.BufferGeometry {
  g.computeBoundingBox();
  const p = g.attributes.position, n = g.attributes.normal, H = g.boundingBox!.max.y, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.set(p.getX(i), 0.55 + 0.75 * (p.getY(i) / H), p.getZ(i)); v.x *= 0.75; v.z *= 0.75; v.normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return g;
}
function upNormals(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return g;
}
