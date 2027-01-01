/**
 * Which light throws the shadows after dark, what stands in its way, and how often that's drawn (#315; the shadows themselves are shade.ts). Near a fire that's the fire, anywhere else your
 * headlamp, and on a hunt the headlamp before all. From one to the next the shadow fades out and the other's fades in, and neither a step to and fro between two fires nor one at the
 * edge of a fire's light makes it change its mind.
 */
import * as THREE from 'three';
import { LIT, HOW, Shade, WIDE, BEAM } from './shade';
import { ranged } from './models';
import type { Glow } from './camp';
import type { Plants } from './plants';

/** Seconds for a shadow to fade out, or in. */
export const FADE = 0.33;
/** How far (metres) from a good fire its shadows still count for more than those of your headlamp; how much further than that you may go before they're given up; and how much nearer another fire must be to take over. */
export const BY_FIRE = 10, GIVE = 2.5, NEARER = 1.5;
/** A fainter fire counts less far, and with your lamp out one counts from further off. */
export const heeds = (power: number, lamp: boolean) => (lamp ? 1 : 2.5) * Math.min(BY_FIRE + 1, BY_FIRE * Math.sqrt(Math.max(0, power) / 16));

/** The light that leads: the place of a fire, your headlamp, or none. */
export class Lead {
  by: { x: number; z: number } | 'lamp' | null = null;
  /** How much of its shadow shows, 0..1. */
  k = 0;
  private held(fires: readonly Glow[]) { const by = this.by; return by && by !== 'lamp' ? fires.findIndex((f) => Math.hypot(f.x - by.x, f.z - by.z) < 0.5) : -1; }
  private want(me: { x: number; z: number }, fires: readonly Glow[], lamp: boolean, hunting: boolean): number | 'lamp' | null {
    if (hunting && lamp) return 'lamp';
    const off = fires.map((f) => Math.hypot(f.x - me.x, f.z - me.z)), had = this.held(fires); let best = -1;
    fires.forEach((f, i) => { if (off[i] < heeds(f.power, lamp) && (best < 0 || off[i] < off[best])) best = i; });
    if (had >= 0 && off[had] < heeds(fires[had].power, lamp) + GIVE && (best < 0 || off[had] - off[best] < NEARER)) return had;
    return best >= 0 ? best : lamp ? 'lamp' : null;
  }
  /** `fires`: what gives light round you. Hands back which of them leads just now, or -1 if none does. */
  step(dt: number, me: { x: number; z: number }, fires: readonly Glow[], lamp: boolean, hunting: boolean): number {
    const want = this.want(me, fires, lamp, hunting), had = this.held(fires), now = this.by === 'lamp' ? (lamp ? 'lamp' : null) : had < 0 ? null : had;
    if (now !== null && now === want) this.k = Math.min(1, this.k + dt / FADE);
    else if ((this.k = now === null ? 0 : Math.max(0, this.k - dt / FADE)) === 0) this.by = typeof want === 'number' ? { x: fires[want].x, z: fires[want].z } : want; // (one that has gone out took its shadows with it)
    return this.held(fires);
  }
  /** Nobody's about to see it: it fades in again from nothing. */
  rest() { this.k = 0; }
}

/**
 * Whether the map is drawn on this frame, at so much shadow (pace.ts), for which light (`HOW`): the headlamp's every frame, as it goes with your every turn; a fire's every other one, for it stays
 * where it is and its shadows are soft (#323); at half shadows every other one for both (those on which the sun's isn't); or never.
 */
export const castNow = (frame: number, shadows: 0 | 1 | 2, how: number) => shadows > 0 && (shadows === 2 && how === HOW.beam || frame % 2 === 1);
/** How many dots across each view of a fire is. */
export const finenessOf = (shadows: 0 | 1 | 2) => [0, 256, 512][shadows];
/** A flame is never still, and nor is where its light comes from (metres off its middle, `t` in seconds). */
export function stir(t: number, out: THREE.Vector3): THREE.Vector3 {
  return out.set(0.011 * Math.sin(t * 7.3) + 0.008 * Math.sin(t * 12.1 + 1.7), 0.008 * Math.sin(t * 9.7 + 0.6), 0.011 * Math.sin(t * 6.1 + 2.4) + 0.008 * Math.sin(t * 13.9));
}

/** How far from the light what grows still throws a shadow (metres): trees; and stones, fallen wood and bushes. */
const TALL = 12, LOW = 8;
/** Softness of the edges, as a share of the map: a flame is wide, a lamp small. */
const SOFT = { [HOW.round]: 0.0052, [HOW.hearth]: 0.0055, [HOW.beam]: 0.0022 } as Record<number, number>;

export class Casts {
  readonly shade = new Shade(); readonly lead = new Lead();
  /** Stand-ins for what grows near the light, drawn into the map alone: for each shape a mesh to each view, with only the few that are in it. The woods' own meshes hold every tree in sight, and would be drawn whole in all four. */
  readonly stands = new THREE.Group();
  private made = new Map<THREE.InstancedMesh, { geo: THREE.BufferGeometry; views: (THREE.InstancedMesh | null)[] }>();
  private live = false; private laid = ''; private drawn = ''; private v = new THREE.Vector3();
  constructor() {
    this.shade.onView = (i) => {
      for (const [m, k] of this.all()) m.visible = k === i && m.count > 0;
      // You're most of what's to draw, and three.js, that doesn't know where a figure's limbs are, would have you in every view.
      if (!this.you) return; this.room.center.copy(this.you.position).y += 0.95; const on = this.shade.getFrustum(i).intersectsSphere(this.room); if (on !== this.shown) mark(this.you, on ? this.shade.at : null); this.shown = on;
    };
  }
  private you: THREE.Object3D | null = null; private shown = false; private room = new THREE.Sphere(new THREE.Vector3(), 1.25);
  private *all(): Iterable<[THREE.InstancedMesh, number]> { for (const { views } of this.made.values()) for (let i = 0; i < 4; i++) { const m = views[i]; if (m) yield [m, i]; } }

  /**
   * Has the map drawn with the next picture if it's time (true), and sets how dark its shadows are. `how`, `at`, `turn`: which light it is and where; `k`: how dark, 0..1; `now`: whether its turn has come;
   * `you`: yourself; `among`: groups of what else may stand in its way, each thing in them in its own place; `woods`: what grows there.
   */
  draw(how: number, at: THREE.Vector3, turn: THREE.Quaternion | null, k: number, now: boolean, you: THREE.Object3D | null, among: readonly THREE.Object3D[], woods: Plants | null = null, wander = 0): boolean {
    const S = this.shade, key = `${how}|${how === HOW.beam ? '' : `${at.x.toFixed(1)},${at.z.toFixed(1)}`}`; S.intensity = k;
    if (k <= 0) { this.drawn = ''; return false; }
    if (!now && key === this.drawn && S.map) return false; // (the map still holds another light's)
    // By a fire that stands as it did, among things that stand as they did, the map would come out as it is: it's drawn again only once something in it has moved, and now and then for what this doesn't see.
    if (how !== HOW.beam) {
      if (woods && this.lay(woods, at, null, how)) this.drawn = '';
      const moved = !!wander || this.still.moved(you, among); if (!moved && key === this.drawn && S.map && ++this.kept < KEPT) return false;
      this.kept = 0;
    }
    // Trees move in this light too, if their shadow is drawn often enough to go with them; if not they stand still in it.
    const live = how === HOW.beam || !!wander; if (live !== this.live) { this.live = live; for (const [like, { views }] of this.made) for (const m of views) if (m) m.customDepthMaterial = live ? like.customDepthMaterial : undefined; }
    this.drawn = key; S.how = how; S.radius = SOFT[how]; S.at.copy(at); if (turn) S.turn.copy(turn); if (wander) S.at.addScaledVector(stir(wander, this.v), 1);
    for (const g of among) for (const o of g.children) mark(o, at);
    if ((this.you = you)) mark(you!, at); this.shown = true;
    if (woods && how === HOW.beam) this.lay(woods, at, turn, how);
    S.needsUpdate = true; return true;
  }
  private still = new Still(); private kept = 0;
  /** Picks out what grows near the light, for each view. True if that's not what it was. */
  private lay(woods: Plants, at: THREE.Vector3, turn: THREE.Quaternion | null, how: number): boolean {
    const one = how === HOW.beam, way = this.v.set(0, 0, -1); if (turn) way.applyQuaternion(turn);
    const key = `${woods.picked}|${how}|${Math.round(at.x * 2)},${Math.round(at.z * 2)}|${one ? Math.atan2(way.x, way.z).toFixed(1) : ''}`; if (key === this.laid) return false; this.laid = key; // (every half metre or few degrees: it takes in a little more than shows)
    for (const [m] of this.all()) m.count = 0;
    for (const [like, { views }] of this.made) if (!like.parent) { this.free(views); this.made.delete(like); } // a better shape has come in its place
    const flat = Math.hypot(way.x, way.z) || 1, fx = way.x / flat, fz = way.z / flat, reach = one ? 16 : TALL;
    for (const { sp, tall, meshes } of woods.near(at.x, at.z, reach)) {
      const x = sp.x - at.x, z = sp.z - at.z, r = tall ? 2 * sp.s : 1.1 * sp.s; if (!tall && Math.hypot(x, z) > (one ? 12 : LOW)) continue;
      const inView = (tx: number, tz: number, wide: number) => { const on = x * tx + z * tz, off = Math.abs(x * tz - z * tx); return on > -r && off < Math.max(0, on) * wide + r * Math.hypot(1, wide); };
      for (let i = 0; i < (one ? 1 : 4); i++) if (one ? inView(fx, fz, BEAM * 1.3) : inView(WAYS[i][0], WAYS[i][1], WIDE)) for (const m of meshes) this.put(m, i, sp.m);
    }
    for (const [m] of this.all()) if (m.count) { m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, m.count * 16); m.instanceMatrix.needsUpdate = true; }
    return true;
  }
  private put(like: THREE.InstancedMesh, view: number, m: Float32Array) {
    let own = this.made.get(like); if (own && own.geo !== like.geometry) { this.free(own.views); own = undefined; }
    if (!own) this.made.set(like, own = { geo: like.geometry, views: [null, null, null, null] });
    let to = own.views[view];
    if (!to || to.count >= to.instanceMatrix.count) {
      const more = new THREE.InstancedMesh(like.geometry, like.material, to ? to.count * 2 : 16); more.castShadow = true; more.customDepthMaterial = this.live ? like.customDepthMaterial : undefined; more.frustumCulled = false; more.layers.set(LIT); more.count = 0; more.visible = false; more.instanceColor = like.instanceColor; // (never looked at, but without it there'd be a shader of its own)
      if (like.geometry.userData.runs) ranged(more, () => 9);
      if (to) { (more.instanceMatrix.array as Float32Array).set(to.instanceMatrix.array as Float32Array); more.count = to.count; this.free([to]); }
      own.views[view] = to = more; this.stands.add(more);
    }
    (to.instanceMatrix.array as Float32Array).set(m, to.count * 16); to.count++;
  }
  private free(views: (THREE.InstancedMesh | null)[]) { for (const m of views) if (m) { m.removeFromParent(); m.instanceColor = null; m.dispose(); } }
  /** The graphics were lost, and the map with them. */
  stale() { this.drawn = this.laid = ''; }
  dispose() { this.stale(); for (const { views } of this.made.values()) this.free(views); this.made.clear(); this.shade.dispose(); }
}
/** For so many turns at most the map of a fire is kept as it is; and how far a limb of yours may stir before it isn't (metres): less than a dot of the map, so not for a breath. */
const KEPT = 5, STIR = 0.025;
/** Whether you, or anything else that throws a shadow, has moved since it was last found to have. By where they were in the picture before, so a frame late. */
class Still {
  private you: THREE.Object3D | null = null; private limbs: THREE.Object3D[] = []; private were: number[] = []; private sum = 0;
  moved(you: THREE.Object3D | null, among: readonly THREE.Object3D[]): boolean {
    if (you !== this.you) { this.you = you; this.limbs = []; this.were = []; you?.traverse((o) => { if ((o as THREE.Bone).isBone) this.limbs.push(o); }); if (you && !this.limbs.length) this.limbs.push(you); }
    let far = this.were.length !== this.limbs.length * 3;
    if (!far) for (let i = 0; i < this.limbs.length && !far; i++) { const m = this.limbs[i].matrixWorld.elements, w = i * 3; far = Math.abs(m[12] - this.were[w]) + Math.abs(m[13] - this.were[w + 1]) + Math.abs(m[14] - this.were[w + 2]) > STIR; }
    // What's in your hands and on your back goes with you, but may come and go; of all else it's just where it is.
    let sum = 0; const add = (v: number) => { sum = (Math.imul(sum, 31) + Math.round(v * 500)) | 0; };
    you?.traverseVisible((o) => { if ((o as THREE.Mesh).isMesh && o.castShadow) add(o.id); });
    for (const g of among) g.traverseVisible((o) => { if (!(o as THREE.Mesh).isMesh || !o.castShadow) return; const m = o.matrixWorld.elements; add(o.id); add((o as THREE.InstancedMesh).count ?? 0); for (const k of [0, 1, 2, 4, 5, 6, 12, 13, 14]) add(m[k]); });
    if (sum !== this.sum) far = true;
    if (far) { this.sum = sum; this.limbs.forEach((o, i) => { const m = o.matrixWorld.elements; for (let k = 0; k < 3; k++) this.were[i * 3 + k] = m[12 + k]; }); }
    return far;
  }
}
const WAYS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/** Puts whatever throws a shadow in `o` among what's drawn into the map, if it's near enough to matter; and takes it out again if not. What you see through throws none. */
function mark(o: THREE.Object3D, at: THREE.Vector3 | null) {
  const p = o.position, near = !!at && (!p.x && !p.z || Math.hypot(p.x - at.x, p.z - at.z) < 20);
  o.traverse((q) => { const m = q as THREE.Mesh; if (!m.isMesh) return; if (near && m.castShadow && !(m.material as THREE.Material).transparent) m.layers.enable(LIT); else m.layers.disable(LIT); });
}
