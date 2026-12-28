/**
 * What you carry, as it's seen (#293; the rules are ../../src/sim/load.ts): how far it bends you, how full the pack is, the logs on your shoulder;
 * and what's set down round you or left somewhere, a small heap on the ground by what's in it. Nothing here ever says a number.
 */
import * as THREE from 'three';
import * as B from '../../src/sim/balance';
import { snowCover } from '../../src/sim/climate';
import { RESOURCES } from '../../src/sim/data';
import type { Game } from '../../src/sim/game';
import { loaded, type Heap } from '../../src/sim/load';
import { frozen } from '../../src/sim/frozen';
import { gear } from './gear';
import { Build, clamp, mix, rand, trs, type Stuff } from './kit';
import type { CampMats } from './camp';

type Inv = Record<string, number>;
const LOGS = ['log', 'green_birch', 'green_spruce'] as const, WOOD = new Set<string>([...LOGS, 'stick', 'bough', 'moss', 'stone', 'toboggan']);
const pounds = (inv: Inv, of: (k: string) => boolean) => Object.entries(inv).reduce((a, [k, n]) => a + (of(k) ? (B.WEIGHT[k] ?? 0.2) * n : 0), 0);

/** `load`: how loaded down you are, as the rules have it (0..1.3); `pack`: how full your pack is, 0 slack to 1 bursting; `logs`: which are on your shoulder, by kind. */
export interface Bearing { load: number; pack: number; logs: string[] }
/** Most logs drawn on your shoulder: the next one is one too many for anybody. */
const MOST = 4;
export function bearing(g: Game): Bearing {
  const s = g.s, slides = (s.inv.toboggan ?? 0) >= 1 && !s.gear.sledbroke && snowCover(g.season) >= 0.3, kit = s.kit.reduce((a, k) => a + (B.KIT_WEIGHT[k] ?? 0), 0);
  const packed = (inv: Inv) => (slides ? 0.3 : clamp((kit + pounds(inv, (k) => !WOOD.has(k))) / 85));
  const logs = (most: number) => (slides ? [] : armful(s.inv, most));
  if (!s.at && s.heaps) return { load: loaded(g), pack: packed(s.inv), logs: logs(Infinity) };
  if (!s.heft) return { load: 0, pack: 0.3, logs: [] };
  const wood = s.heft === 'wood';
  return { load: loaded(g), pack: wood ? 0.3 : packed(s.inv), logs: wood ? logs(B.LOAD_FULL - kit) : [] };
}

/** The logs you'd have on your shoulder of what's there, taking `most` pounds of them. */
function armful(inv: Inv, most: number): string[] { const out: string[] = []; for (const k of LOGS) for (let i = 1; i <= (inv[k] ?? 0) && out.length < MOST; i++) if ((most -= B.WEIGHT[k]) >= 0) out.push(k); return out; }
const HIDES = ['robe', 'pelt', 'rawhide', 'hide', 'pelt_raw', 'hide_raw'];
/** What a job has to lift or let down (`Job.load` in acts/index.ts): the logs, by kind, that go up on your shoulder or are on it now; and whether there's a hide, and food, to go in the pack. */
export function lifting(g: Game, id: string): { logs: string[]; hide: boolean; meat: boolean } {
  const s = g.s, kit = s.kit.reduce((a, k) => a + (B.KIT_WEIGHT[k] ?? 0), 0), food = Object.keys(s.inv).reduce((a, k) => a + (RESOURCES[k]?.food ? s.inv[k] : 0), 0);
  // (Wood that goes on the sled is lifted onto it all the same.)
  return { logs: id === 'shoulder-wood' ? armful(s.inv, B.LOAD_FULL - kit) : bearing(g).logs, hide: HIDES.some((k) => (s.inv[k] ?? 0) >= 1), meat: food >= 100 };
}

/** How big the pack is that full (x its own size across, up and down, and back). */
export const packSize = (k: number): [number, number, number] => (k < 0.45 ? [mix(0.94, 1, k / 0.45), mix(0.93, 1, k / 0.45), mix(0.76, 1, k / 0.45)] : [mix(1, 1.12, (k - 0.45) / 0.55), mix(1, 1.17, (k - 0.45) / 0.55), mix(1, 1.42, (k - 0.45) / 0.55)]);

const BARK: Record<string, [string, string, string]> = { log: ['#7b7264', '#4d463c', '#c9ab7c'], green_birch: ['#c6beae', '#4f473d', '#d3b682'], green_spruce: ['#6d5946', '#43362b', '#dfc596'] };
/** A log with its bark on, along z, `long` metres with its middle at 0: coloured corner by corner, since it's drawn with what your tools are. */
export function stem(kind: string, r: number, long: number, seed: number): THREE.BufferGeometry {
  const any = rand(seed), N = 11, M = 13, g = new THREE.CylinderGeometry(r * 0.9, r, long, N, M, true).rotateX(Math.PI / 2), p = g.attributes.position, col = new Float32Array(p.count * 3), [pale, dark] = BARK[kind].map((c) => new THREE.Color(c)), c = new THREE.Color(), bend = (any() - 0.5) * 0.05, ring: number[] = [], shade: number[] = [];
  for (let i = 0; i < N; i++) { ring.push(1 + (any() - 0.5) * 0.12); shade.push(any()); }
  for (let j = 0, i = 0; j <= M; j++) for (let a = 0; a <= N; a++, i++) {
    const k = ring[a % N] * (1 + (j * 7 + a * 3) % 5 * 0.012), z = p.getZ(i) / long; p.setXYZ(i, p.getX(i) * k + bend * (0.25 - z * z) * 4, p.getY(i) * k, p.getZ(i));
    const t = kind === 'green_birch' ? ((j * 5 + (a % N) * 7) % 13 < 2 ? 0.85 : 0.3 * shade[a % N] * shade[j % N]) : clamp(0.25 + 0.6 * shade[a % N] + 0.25 * Math.sin(j * 2.3 + (a % N) * 1.7)); c.copy(pale).lerp(dark, t); col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  return g;
}
/**
 * Logs on the left shoulder, held to it by the left hand, in the chest's own space (its joint at 0): two side by side and the rest on top of them, their
 * back ends swung out clear of the bedroll. `RESTS` is where they lie on the shoulder: they stay near level over it however you bend. `HOLDS`: where the hand is.
 */
export const HOLDS = new THREE.Vector3(-0.185, 0.335, -0.34), RESTS = new THREE.Vector3(-0.24, 0.2, 0);
export function shouldered(mat: THREE.Material, logs: readonly string[]): Build {
  const b = new Build(), lay = [[-0.225, 0.262], [-0.345, 0.235], [-0.285, 0.365], [-0.165, 0.375]], r = [0.062, 0.054, 0.056, 0.05];
  logs.slice(0, MOST).forEach((k, i) => {
    if (!k) return; // (not that one: an act moves each on its own)
    const long = 1.32 - (i * 0.37 % 0.3), at = trs([lay[i][0], lay[i][1], 0.06 + (i * 0.31 % 0.2)], [(i % 3 - 1) * 0.02, -0.115 + i % 2 * 0.035, i * 2.1]);
    b.add(mat, stem(k, r[i], long, 31 + i * 7), 0xffffff, at);
    for (const e of [-1, 1]) for (const [w, c] of [[0.92, BARK[k][2]], [0.45, BARK[k][2]]] as const) b.add(mat, new THREE.CircleGeometry(r[i] * (e > 0 ? 1 : 0.9) * w, 11).rotateY(e < 0 ? Math.PI : 0).translate(0, 0, e * (long / 2 + (w < 0.6 ? 0.002 : 0))), new THREE.Color(c).multiplyScalar(w < 0.6 ? 0.78 : 1), at);
  });
  return b;
}
const LAID = new THREE.Vector3(-0.5, -0.205, 0.28), LIES = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.2), _m = new THREE.Matrix4(), _n = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
/**
 * Lets the logs down off the shoulder while you're at something else, `k` of the way (0..1) to the ground at your left, and takes them up from there again. `logs` hang from the `chest` joint of
 * the figure `root`, and have been put as they lie on the shoulder. `ground`: how high it is there (PersonState).
 */
export function lay(logs: THREE.Object3D, chest: THREE.Object3D, root: THREE.Object3D, k: number, ground?: (dx: number, dz: number) => number) {
  chest.updateWorldMatrix(true, false); const a = root.rotation.y, c = Math.cos(a), s = Math.sin(a), x = LAID.x - 0.28, z = LAID.z;
  _p.copy(LAID).setY(LAID.y + (ground ? clamp(ground(x * c + z * s, z * c - x * s), -0.5, 0.5) : 0)); _n.compose(_p, LIES, _s.set(1, 1, 1)); _m.copy(chest.matrixWorld).invert().multiply(root.matrixWorld).multiply(_n).decompose(_p, _q, _s);
  // Out from under your head first, then down.
  const out = Math.sin(Math.PI * k) * 0.12; logs.position.lerp(_p, k * k); logs.quaternion.slerp(_q, k * k); logs.position.x -= out;
}
/** What won't go in a full pack: a rolled hide lashed under it, and a food bag tied on at its left (the pack's joint at 0). */
export function lashed(mat: THREE.Material): Build {
  const b = new Build();
  b.add(mat, new THREE.CylinderGeometry(0.066, 0.07, 0.44, 12, 3).rotateZ(Math.PI / 2).translate(-0.01, -0.425, 0.115), '#5b4632');
  for (const x of [-0.13, 0.12]) b.add(mat, new THREE.TorusGeometry(0.071, 0.006, 5, 14).rotateY(Math.PI / 2).translate(x, -0.425, 0.115), '#33271c');
  for (const e of [-1, 1]) b.add(mat, new THREE.TorusGeometry(0.036, 0.013, 5, 12).rotateY(Math.PI / 2).translate(e * 0.214 - 0.01, -0.425, 0.115), '#8d7657');
  b.ball(mat, [-0.225, -0.27, 0.1], [0.055, 0.115, 0.075], '#756a50', [0, 0, 0.08], 12, 0.12, 4).ball(mat, [-0.214, -0.15, 0.1], [0.024, 0.032, 0.028], '#66593f', [0, 0, 0.08], 7);
  return b;
}

// ---------- What's set down ----------

/** What a heap is seen to be made of, in steps: logs, sticks, bundles of gear, bags of food, whole fish and joints lying on it, whether that's frozen, and whether something has been at it. */
export interface Pile { logs: number; sticks: number; bundles: number; bags: number; meat: number; stiff: boolean; robbed: boolean }
const step = (n: number, at: number[]) => at.filter((x) => n >= x).length;
const GEAR = ['robe', 'lamp', 'pelt', 'rawhide', 'hide', 'feather', 'bone', 'cordage', 'pitch', 'bark', 'pelt_raw', 'hide_raw', 'snowshoes', 'spear', 'bow'], RAW = ['fish_raw', 'meat_raw', 'organ'];
export function pileOf(g: Game, inv: Inv, robbed = false): Pile {
  const has = (k: string) => inv[k] ?? 0, raw = RAW.reduce((a, k) => a + has(k), 0), food = Object.keys(inv).reduce((a, k) => a + (RESOURCES[k]?.food && !RAW.includes(k) ? has(k) : 0), 0);
  const p: Pile = { logs: step(LOGS.reduce((a, k) => a + has(k), 0), [1, 2, 4, 7]), sticks: step(has('stick'), [4, 15]), bundles: step(GEAR.reduce((a, k) => a + (B.WEIGHT[k] ?? 0.2) * has(k), 0), [1, 14]), bags: step(food, [100, 4500, 14000]), meat: step(raw, [300, 5000]), stiff: raw > 0 && RAW.some((k) => has(k) > 0 && frozen(g, k)), robbed };
  if (!p.logs && !p.sticks && !p.bundles && !p.bags && !p.meat) p.bundles = 1;
  return p;
}
export const pileKey = (p: Pile) => `${p.logs}${p.sticks}${p.bundles}${p.bags}${p.meat}${p.stiff ? 'f' : ''}${p.robbed ? 'r' : ''}`;
/** Pounds of things before there's a heap to see. */
const LEAST = 3;
/**
 * Every heap there is to draw, and where (tiles): what you've left lying, and what's set down round you, but for what you've taken up. In a shelter it's all inside,
 * and by a fire you've built the wood is on the woodpile (camp.ts), so there only the bags and bundles are seen.
 */
export function heapsSeen(g: Game): { x: number; y: number; pile: Pile }[] {
  const s = g.s, near = (h: { x: number; y: number }, r: number, of: (t: string) => boolean) => s.structures.some((st) => st.built && of(st.type) && Math.hypot(st.x - h.x, st.y - h.y) <= r);
  const all: Heap[] = [...(s.heaps ?? [])]; if (s.at) all.push({ ...s.at, inv: Object.fromEntries(Object.entries(s.inv).filter(([k]) => !s.heft || WOOD.has(k) !== (s.heft === 'wood'))) });
  const out: { x: number; y: number; pile: Pile }[] = [];
  for (const h of all) {
    if (near(h, B.LOAD_REACH, (t) => t === 'cache' || ROOFS.has(t))) continue;
    const inv = near(h, B.LOAD_REACH, (t) => t === 'campfire') ? Object.fromEntries(Object.entries(h.inv).filter(([k]) => !WOOD.has(k))) : h.inv;
    if (pounds(inv, (k) => k !== 'toboggan') >= LEAST) out.push({ x: h.x, y: h.y, pile: pileOf(g, inv, !!h.raided) });
  }
  return out;
}
const ROOFS = new Set(['leanto', 'debris', 'aframe', 'quinzhee', 'cabin']);

/** Where a heap is stacked (metres from the middle of its tile): a step off from where you stand, on clear ground (`free`), as near its own tile as may be. `you`: where that is, the same way. */
export function stackSpot(you: { x: number; z: number }, free: (x: number, z: number) => boolean): [number, number] {
  let best: [number, number] = [0, 0], least = Infinity;
  for (let r = 0; r < 5; r++) for (let i = 0; i < (r ? 12 : 1); i++) {
    const a = i / 12 * Math.PI * 2 + r * 0.3, x = Math.round(Math.sin(a) * r * 70) / 100, z = Math.round(Math.cos(a) * r * 70) / 100, d = Math.hypot(x - you.x, z - you.z);
    const cost = r * 0.3 + Math.max(0, 1.1 - d) * 4 + (d < 6 ? Math.max(0, d - 1.5) * 0.25 : 0) + (free(x, z) ? 0 : 9);
    if (cost < least - 1e-6) { least = cost; best = [x, z]; }
  }
  return best;
}

/** Draws one, its middle at 0: firewood along the back of it, bundles and bags leant on that, and what's raw on top in the cold. */
export function heap(b: Build, M: CampMats, p: Pile, seed: number) {
  b.home = true; // low, and never in the way of seeing you: the cutaway leaves it whole
  const r = rand(seed * 13 + 3), any = (k: number) => (r() - 0.5) * k, wide = p.robbed ? 1.5 : 1, G = M.gear, n = [0, 1, 3, 5, 7][p.logs], bed = n > 3 ? 4 : n;
  for (let i = 0; i < n; i++) { const up = i >= 4 ? 1 : 0, z = -0.36 + (up ? 0.09 + (i - 4) * 0.17 : i * 0.17) * (n < 3 ? 1.2 : 1), R = 0.075 + r() * 0.025; b.log(M.bark, [-0.55 + any(0.14), 0.075 + up * 0.145, z + any(0.05)], [0.52 + any(0.14), 0.08 + up * 0.145 + any(0.02), z + any(0.06)], R, ['#aaa69e', '#8f8a80', '#a6977c'][i % 3], R * 0.92, 9); }
  for (let i = 0; i < p.sticks * 9; i++) { const z = 0.42 + any(0.26), t = 0.009 + r() * 0.012; b.log(M.bark, [-0.5 + any(0.3), 0.02 + r() * 0.1, z], [0.35 + any(0.35), 0.03 + r() * 0.12, z + any(0.3)], t, ['#8d8a82', '#6f6a60', '#a0927c'][i % 3], t * 0.6, 5); }
  const back = bed ? 0.12 + bed * 0.05 : 0;
  // A bundle: a hide or a tarp drawn up round your things and roped both ways.
  for (let i = 0; i < p.bundles; i++) {
    const x = (i ? 0.33 : -0.2) * wide + any(0.08), z = back + (i ? 0.03 : -0.02) + any(0.06), k = i ? 0.82 : 1, turn = any(0.7), h = 0.155 * k;
    b.ball(M.cut, [x, h * 0.92, z], [0.25 * k, h, 0.17 * k], ['#6d6047', '#57503f'][i], [any(0.08), turn, any(0.08)], 14, 0.16, seed + i);
    for (const [q, sx] of [[-0.1, 0], [0.1, 0], [0, 1]]) b.add(M.cut, new THREE.TorusGeometry(1, 0.035, 4, 18).scale(sx ? 0.253 * k : 0.172 * k, h * 1.02, 0.17).rotateY(sx ? 0 : Math.PI / 2), '#b9a67e', trs([x + Math.cos(turn) * q * k, h * 0.93, z - Math.sin(turn) * q * k], [0, turn, 0]));
  }
  for (let i = 0; i < p.bags; i++) {
    const x = [0.24, 0.52, 0.42][i] * wide + any(0.05), z = back + [0.26, 0.12, 0.42][i] + any(0.05) * wide, k = 1.7 + r() * 0.35, c = ['#c9b48a', '#8f6b48', '#b8a27c'][(i + seed) % 3], over = p.robbed ? 1.35 : 0.1;
    if (G) b.add(p.stiff ? G.food : G.cool, gear('sack'), c, trs([x, p.robbed ? 0.09 : -0.01, z], [over * (i % 2 ? 1 : 0.6), r() * 6.28, any(0.2)], [k, k, k]));
    else b.ball(M.cloth, [x, 0.1 * k, z], [0.09 * k, 0.11 * k, 0.085 * k], c, [over, r() * 6, 0], 10);
  }
  // Fish and joints laid out before it; frozen, they're stood against it like so many sticks of wood.
  for (let i = 0; i < p.meat * 2; i++) {
    const x = (-0.42 + i * 0.19) * wide + any(0.05), z = back + 0.45 + any(0.1) * wide, fish = i % 2 === 0, up = p.stiff && !p.robbed && back > 0;
    if (G) { const o = gear(fish ? 'fishraw' : 'joint').translate(0, fish ? 0.172 : 0.135, 0), k = fish ? 1.15 : 1.05; b.add(G.food, o, 0xffffff, up ? trs([x, 0.17, back + 0.06 + 0.16], [-0.55 + any(0.2), any(0.6), any(0.25)], [k, k, k]) : trs([x, fish ? 0.03 : 0.045, z], [Math.PI / 2, 0, any(1.1)], [k, k, k])); }
    else b.ball(M.plain, [x, 0.05, z], [0.05, 0.04, 0.16], fish ? '#8f9693' : '#7b3a30', [0, any(1), 0], 9);
  }
}
