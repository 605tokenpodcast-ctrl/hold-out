/**
 * Your toboggan (../../src/game/far-look.ts says whether it's at camp or behind you): thin birch boards bent up in front, with crossbars
 * lashed on and a line to pull it by. It comes along behind you as a thing on a line does: it takes the short way round a bend, lies as the
 * ground lies, and stays where it is while you stand. At camp it's stood up in the snow by your shelter, so it won't freeze down.
 * It never comes or goes where you can see it: only out of the picture does it change places, and then it slides up behind you.
 */
import * as THREE from 'three';
import { LADEN, packedAt, sledPlace } from '../../src/game/far-look';
import type { Game } from '../../src/sim/game';
import type { LogEntry } from '../../src/sim/state';
import type { CampMats, Solid } from './camp';
import type { Patch } from './contact';
import { Build, S, clamp, mix, patch, trs, type Grain } from './kit';
import { groupShape, model, modelReady, picture, relief } from './models';
import type { Post } from './ways';

/** How long and wide it is, how far apart the middles of its three boards are, and how thick they are; the bend of its front (metres). */
const LONG = 2.05, WIDE = 0.4, BOARD = 0.134, THICK = 0.008, CURL = 0.165;
/** Where its crossbars are, from its middle back (metres). */
const BARS = [0.92, 0.36, -0.2, -0.76];
/** The line, from your back to its front (metres); how fast you haul it in when it's longer; and how far behind the camera it starts out. */
const LINE = 1.75, HAUL = 1.9, BEHIND = 3.6;
/** Seconds you stand still by your shelter before you let go of the line. */
const LET_GO = 1.2;

/** The three boards, bent up and over in front. */
function boards(k: Grain): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [], path: [number, number, number, number][] = [], c = new THREE.Color(), front = -LONG / 2 + CURL * 0.55;
  for (const z of [LONG / 2, 0.45, -0.25, front]) path.push([z, z === LONG / 2 ? 0.012 : 0, 0, 1]);
  for (let i = 1; i <= 11; i++) { const a = i / 11 * 3.75, r = CURL * (1 - 0.018 * i); path.push([front - Math.sin(a) * r, CURL - Math.cos(a) * r, Math.sin(a), Math.cos(a)]); } // (where it is, and which way is up out of the board)
  for (let b = -1; b <= 1; b++) {
    const [u0, u1] = k.strip, u = u0 + (u1 - u0) * (0.12 + 0.28 * (b + 1)), w = (u1 - u0) * 0.16, h = BOARD / 2 - 0.004, base = pos.length / 3; let far = b * 0.37; c.set(['#d9c39c', '#cdb68d', '#dcc8a4'][b + 1]);
    path.forEach(([z, y, nz, ny], i) => {
      if (i) far += Math.hypot(z - path[i - 1][0], y - path[i - 1][1]);
      for (const [x, t, e] of [[-h, 1, 0], [h, 1, 1], [h, 1, 1], [h, 0, 1.1], [h, 0, 1.1], [-h, 0, 0], [-h, 0, 0], [-h, 1, -0.1]]) { pos.push(b * BOARD + x, y + ny * THICK * t, z + nz * THICK * t); uv.push(u + w * e, far * 0.6); const f = (t ? 1 : 0.72) * (i > 6 ? 0.92 : 1); col.push(c.r * f, c.g * f, c.b * f); }
      if (i) for (let f = 0; f < 8; f += 2) { const p = base + (i - 1) * 8 + f, q = base + i * 8 + f; idx.push(p, p + 1, q, p + 1, q + 1, q); }
    });
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  g.computeVertexNormals(); g.userData.laid = true;
  return g;
}
const CORD = '#b8a988';
/** Drawn over the prints in the snow under it. */
const OVER = { polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 };
/**
 * All of it, its front forward (-z), standing on the ground; and what's tied on it when it's loaded: as bent here in code, for when the one built
 * in Blender (../art/blender/sled) doesn't come. That one has the measures above, so if they change, make it again.
 */
export function toboggan(k: Grain, hide: THREE.Material): { sled: THREE.Group; load: THREE.Group } {
  const b = new Build().add(k, boards(k)), e = WIDE / 2 - 0.004, y = THICK + 0.012, lash = (x: number, z: number, r = 0.0165) => b.add(k, new THREE.TorusGeometry(r, 0.004, 3, 7).rotateY(Math.PI / 2).scale(2.6, 1, 1), CORD, trs([x, y - 0.002, z], [0, 0.25, 0]));
  for (const z of BARS) { b.log(k, [-e, y, z], [e, y + 0.002, z + 0.004], 0.0125, '#c9b58f', 0.0115, 6); for (const x of [-BOARD, 0, BOARD]) lash(x, z); }
  // A cord along each side from bar to bar, to tie a load down to; and the front held in its bend.
  for (const s of [-1, 1]) for (let i = 1; i < BARS.length; i++) b.log(k, [s * (e - 0.012), y + 0.012, BARS[i - 1]], [s * (e - 0.012), y + 0.012, BARS[i]], 0.0035, CORD, 0.0035, 4);
  const lip = -LONG / 2 + CURL * 1.1, top = CURL * 1.62; b.log(k, [-e, top, lip], [e, top, lip], 0.0115, '#c9b58f', 0.011, 6);
  for (const s of [-1, 1]) b.log(k, [s * 0.13, top, lip], [s * 0.13, y, BARS[3]], 0.0035, CORD, 0.0035, 4);
  const L = new Build(), lay: [number, number, number, number, number][] = [[0.02, 0.62, 0.17, 0.12, 0.27], [-0.02, 0.06, 0.18, 0.14, 0.29], [0.01, -0.46, 0.16, 0.115, 0.24]];
  lay.forEach(([x, z, w, h, l], i) => {
    L.ball(hide, [x, y + h * 0.86, z], [w, h, l], ['#54483d', '#463c33', '#5b4e42'][i], [0.05 * (i - 1), 0.16 * (i - 1), 0], 14, 0.3, 5 + i);
    for (const d of [-0.42, 0.38]) L.add(k, new THREE.TorusGeometry(1, 0.03, 4, 14).scale(w * 0.93, h * 0.96, 1).scale(1, 1, 0.16), CORD, trs([x, y + h * 0.86, z + d * l]));
  });
  const parts = [b.group(), L.group()]; for (const g of parts) g.traverse((o) => { o.castShadow = o.receiveShadow = true; });
  return { sled: parts[0], load: parts[1] };
}

/** The points of the line, and how thick it is. */
const POINTS = 17, THIN = 0.0055;
class Line {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>; readonly at = Array.from({ length: POINTS }, () => new THREE.Vector3());
  constructor(mat: THREE.Material, u: number) {
    const g = new THREE.BufferGeometry(), n = POINTS * 3, idx: number[] = [], c = new THREE.Color(CORD), col = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { c.toArray(col, i * 3); uv[i * 2] = u; uv[i * 2 + 1] = Math.floor(i / 3) * 0.05; }
    for (let i = 1; i < POINTS; i++) for (let k = 0; k < 3; k++) { const a = (i - 1) * 3 + k, b = (i - 1) * 3 + (k + 1) % 3; idx.push(a, b, a + 3, b, b + 3, a + 3); }
    for (const [k, a] of [['position', new Float32Array(n * 3)], ['normal', new Float32Array(n * 3)], ['color', col]] as const) g.setAttribute(k, new THREE.BufferAttribute(a, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.castShadow = true;
  }
  private d = new THREE.Vector3(); private a = new THREE.Vector3(); private b = new THREE.Vector3();
  /** Once `at` is set. */
  done() {
    const P = this.mesh.geometry.attributes.position as THREE.BufferAttribute, N = this.mesh.geometry.attributes.normal as THREE.BufferAttribute, { d, a, b, at } = this;
    for (let i = 0; i < POINTS; i++) {
      d.subVectors(at[Math.min(POINTS - 1, i + 1)], at[Math.max(0, i - 1)]).normalize(); a.set(-d.z, 0, d.x); if (a.lengthSq() < 1e-6) a.set(1, 0, 0); a.normalize(); b.crossVectors(d, a);
      for (let k = 0; k < 3; k++) { const c = Math.cos(k * 2.094), s = Math.sin(k * 2.094), x = a.x * c + b.x * s, y = a.y * c + b.y * s, z = a.z * c + b.z * s; N.setXYZ(i * 3 + k, x, y, z); P.setXYZ(i * 3 + k, at[i].x + x * THIN, at[i].y + y * THIN, at[i].z + z * THIN); }
    }
    P.needsUpdate = N.needsUpdate = true;
  }
}

/** What it needs to know of the world about it. */
export interface Yours {
  floor(x: number, y: number): number;
  /** What it has to go round, near a place (metres). */
  posts(x: number, z: number): Post[];
  /** What stands at camp. */
  solids(): Solid[];
  /** Whether there's ground there to stand it in. */
  dry(x: number, z: number): boolean;
  /** The shelter on a tile: which way it runs back from there, how far off its front and its back are, and half its width (metres); null for a mere fire. */
  shelter(x: number, y: number): { dx: number; dz: number; near: number; far: number; half: number } | null;
  mats(): CampMats;
  /** It has been drawn to a place (metres). */
  slid(x: number, z: number): void;
}
/** You, as it sees you: where you stand and the way you face, how high your hip is over the ground there, whether you're walking, and whether you're out of its sight altogether (indoors, or hunting). */
export interface Puller { x: number; y: number; z: number; yaw: number; hip: number; walking: boolean; away: boolean }

export class Sled {
  readonly group = new THREE.Group();
  /** On its line behind you; let go of where it is; or stood up at camp. */
  private how: 'behind' | 'left' | 'camp' | null = null;
  private made: { sled: THREE.Group; load: THREE.Group; line: Line } | null = null;
  /** Its front and its back end on the ground (metres), and how much line is out. */
  private front = { x: 0, z: 0 }; private back = { x: 0, z: 0 }; private out = LINE; private still = 0; private was = { x: NaN, z: NaN }; private low = 0; private stood: { x: number; z: number; yaw: number } | null = null; private loaded: { at: number; log?: LogEntry } = { at: -1 }; private home = -1;

  /** It's across your knees just now, being lashed again: it isn't drawn where it stood (camp.ts has the same for what's built, `away`). */
  away = false;
  constructor(private g: Game, private w: Yours) {}

  /** What it's drawn with. */
  wood(): Grain { return this.own ??= Sled.birch(this.w.mats()); } private own: Grain | null = null;
  /** Its own wood: as the camp's, but shaved white; no snow settles on it, and what's printed in the snow under it doesn't show through (fx.ts, Marks). */
  private static birch(M: CampMats): Grain { const t = M.wood.mat as THREE.MeshLambertMaterial; return { ...M.wood, mat: patch(new THREE.MeshLambertMaterial({ vertexColors: true, map: t.map, normalMap: t.normalMap, normalScale: new THREE.Vector2(0.45, 0.45), ...OVER }), { key: 'sled', shine: { wet: 0.6, grain: 0.009 }, color: 'diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.35, 0.45, 0.2))) * vec3(1.06, 1.0, 0.86), diffuseColor.rgb, 0.7); diffuseColor.rgb = pow(diffuseColor.rgb, vec3(0.62)) * 0.94;' }) }; }
  /** The one built in Blender, on its own picture, once that's in. Like the wood it takes no snow, and stands clear of what's printed under it. */
  built(): THREE.Material | null {
    if (!model('sled')) return null;
    return this.look ??= patch(new THREE.MeshLambertMaterial({ map: picture('sled'), ...relief('sled_n'), ...OVER }), { key: 'sled-built', shine: { wet: 0.6 } });
  }
  private look: THREE.Material | null = null;
  private make() {
    const M = this.w.mats(), k = this.wood(), mat = this.built(), line = new Line(k.mat, (k.strip[0] + k.strip[1]) / 2);
    const part = (name: string) => { const o = new THREE.Mesh(groupShape(model('sled')!.groups.get(name)!), mat!); o.castShadow = o.receiveShadow = true; return new THREE.Group().add(o); };
    const { sled, load } = mat ? { sled: part('sled'), load: part('load') } : toboggan(k, M.hide);
    sled.add(load); this.group.add(sled, line.mesh); this.made = { sled, load, line };
  }

  update(dt: number, me: Puller, cam: THREE.PerspectiveCamera) {
    const place = sledPlace(this.g); if (!place || !this.made && !modelReady('sled')) { this.group.visible = false; this.how = null; return; }
    if (!this.made) this.make();
    const d = this.made!, jump = Math.hypot(me.x - this.was.x, me.z - this.was.z); this.was = { x: me.x, z: me.z };
    // Just begun, or carried off to somewhere else altogether: it's there already.
    if (!this.how || !(jump < 5)) { if (place === 'camp') this.stand(me); else this.take(me, LINE); }
    this.still = me.walking ? 0 : this.still + dt;
    if (place === 'camp' && this.how === 'behind' && (me.away || this.still > LET_GO)) this.how = 'left';
    if (place === 'camp' && this.how === 'left') { const at = this.spot(); if (me.away || !this.seen(this.front, cam) && !this.seen(this.back, cam) && !(at && this.seen(at, cam))) this.stand(me); }
    if (place === 'behind' && this.how !== 'behind') {
      const near = Math.hypot(me.x - this.front.x, me.z - this.front.z), far = Math.hypot(cam.position.x - me.x, cam.position.z - me.z) + BEHIND, s = Math.sin(me.yaw), c = Math.cos(me.yaw);
      if (this.how === 'left' && near < LINE * 2) { this.how = 'behind'; this.out = Math.max(near, LINE); }
      else if (me.away || !this.seen(this.front, cam) && !this.seen(this.back, cam) && !this.seen({ x: me.x + s * far, z: me.z + c * far }, cam) && !this.seen({ x: me.x + s * (far + LONG), z: me.z + c * (far + LONG) }, cam)) this.take(me, me.away ? LINE : far);
    }
    this.group.visible = !me.away && !this.away;
    if (this.how === 'behind') this.follow(dt, me);
    this.pack();
    d.load.visible = this.how !== 'camp' && this.laden();
    if (this.how === 'camp') this.upright(); else this.lie(dt, me);
  }
  /** The shade under it. */
  *footing(): Iterable<Patch> {
    if (!this.group.visible || !this.how) return;
    const { front: F, back: B } = this, turn = Math.atan2(B.x - F.x, B.z - F.z);
    if (this.how === 'camp') yield { x: B.x, z: B.z, long: 0.3, wide: 0.3, turn: 0, dark: 0.5 }; else yield { x: (F.x + B.x) / 2, z: (F.z + B.z) / 2, long: LONG * 0.62, wide: WIDE * 0.75, turn, dark: 0.6 };
  }
  /** Where it is and how, for a check. */
  about() { return { how: this.how, front: { ...this.front }, back: { ...this.back }, line: this.out, loaded: !!this.made?.load.visible, at: this.made?.sled.position.clone(), turn: this.made?.sled.rotation.clone(), rope: this.made?.line.at }; }

  /** Behind you, on so much line. */
  private take(me: Puller, line: number) {
    const s = Math.sin(me.yaw), c = Math.cos(me.yaw); this.how = 'behind'; this.out = line;
    this.front = { x: me.x + s * line, z: me.z + c * line }; this.back = { x: me.x + s * (line + LONG), z: me.z + c * (line + LONG) };
  }
  private follow(dt: number, me: Puller) {
    const F = this.front, B = this.back, x = F.x, z = F.z; if (me.walking) this.out = Math.max(LINE, this.out - HAUL * dt);
    let dx = F.x - me.x, dz = F.z - me.z, l = Math.hypot(dx, dz); if (l > this.out) { F.x = me.x + dx / l * this.out; F.z = me.z + dz / l * this.out; }
    // Off trunks and stones it slides by, and out from under your feet.
    for (const [p, k] of [[F, 0], [B, 1], [F, 0.5]] as const) {
      const px = mix(F.x, B.x, k), pz = mix(F.z, B.z, k); let ox = 0, oz = 0; const off = (x: number, z: number, r: number, most: number) => { const ex = px - x, ez = pz - z, d = Math.hypot(ex, ez) || 1; if (d < r) { const by = Math.min(most, r - d); ox += ex / d * by; oz += ez / d * by; } };
      for (const q of this.w.posts(px, pz)) off(q.x, q.z, q.r + WIDE * 0.55, 0.1); if (l < LINE) off(me.x, me.z, 0.42, dt * 1.6);
      p.x += ox; p.z += oz;
    }
    dx = B.x - F.x; dz = B.z - F.z; l = Math.hypot(dx, dz) || 1; B.x = F.x + dx / l * LONG; B.z = F.z + dz / l * LONG;
    if (F.x !== x || F.z !== z) this.w.slid(mix(F.x, B.x, 0.8), mix(F.z, B.z, 0.8));
  }
  /** Lying on the ground, however that goes, its line to your back or dropped in the snow. */
  private lie(dt: number, me: Puller) {
    const { sled, line } = this.made!, F = this.front, B = this.back, at = (k: number, side = 0) => { const x = mix(F.x, B.x, k) - (B.z - F.z) / LONG * side, z = mix(F.z, B.z, k) + (B.x - F.x) / LONG * side; return this.w.floor(x / S, z / S); };
    const f = at(0.08), b = at(0.95), mid = at(0.5), over = Math.max(0, mid - (f + b) / 2), roll = Math.atan2(at(0.5, WIDE / 2) - at(0.5, -WIDE / 2), WIDE);
    sled.position.set((F.x + B.x) / 2, (f + b) / 2 + over * 0.8 + 0.006, (F.z + B.z) / 2); sled.rotation.set(Math.atan2(f - b, LONG * 0.87), Math.atan2(B.x - F.x, B.z - F.z), clamp(-roll, -0.4, 0.4), 'YXZ'); sled.updateMatrixWorld();
    // From both ends of the bar in its front to a knot, and from there on in one.
    const P = line.at, e = WIDE / 2 - 0.03, lip = -LONG / 2 + CURL * 1.1, top = CURL * 1.62, L = P[0].set(-e, top, lip).applyMatrix4(sled.matrixWorld), R = P[4].set(e, top, lip).applyMatrix4(sled.matrixWorld), tied = this.how === 'behind';
    const hx = tied ? me.x + Math.sin(me.yaw) * 0.13 : F.x - Math.sin(sled.rotation.y) * 1.1 + 0.25, hz = tied ? me.z + Math.cos(me.yaw) * 0.13 : F.z - Math.cos(sled.rotation.y) * 1.1, hy = tied ? me.y + me.hip : this.w.floor(hx / S, hz / S) + 0.012;
    const mx = (L.x + R.x) / 2, my = (L.y + R.y) / 2, mz = (L.z + R.z) / 2, d = Math.hypot(hx - mx, hy - my, hz - mz), slack = Math.max(0, (tied ? this.out + 0.35 : 1.5) - d), sag = 0.05 + 0.62 * Math.sqrt(slack * Math.max(d, 0.3) * 0.5);
    this.low += (sag - this.low) * Math.min(1, dt * 8);
    const hang = (k: number, to: THREE.Vector3) => { to.set(mix(mx, hx, k), mix(my, hy, k) - this.low * 4 * k * (1 - k), mix(mz, hz, k)); to.y = Math.max(to.y, this.w.floor(to.x / S, to.z / S) + 0.01); return to; };
    const knot = clamp(0.42 / Math.max(d, 0.5), 0, 0.6), J = hang(knot, P[2]); P[1].lerpVectors(L, J, 0.5); P[3].lerpVectors(R, J, 0.5); P[5].copy(P[3]); P[6].copy(J);
    for (let i = 7; i < POINTS; i++) hang(mix(knot, 1, (i - 6) / (POINTS - 7)), P[i]);
    line.done();
  }

  /** Stood up in the snow by your shelter. */
  private stand(me: Puller) { const at = this.spot(); if (!at) { this.take(me, LINE); this.how = 'left'; return; } this.how = 'camp'; this.stood = at; this.home = this.g.s.minute; this.front = { x: at.x, z: at.z }; this.back = { x: at.x, z: at.z }; }
  /** By the door if there's wall enough beside it, else round the corner; clear of everything else that stands there. `yaw`: straight out from the wall. */
  private spot(): { x: number; z: number; yaw: number } | null {
    const a = this.g.haulAnchor(); if (!a) return null;
    const X = (a.x + 0.5) * S, Z = (a.y + 0.5) * S, B = this.w.shelter(a.x, a.y), own = (s: Solid) => { if (!B) return false; const x = s.x - X, z = s.z - Z, on = x * B.dx + z * B.dz; return on > B.near && on < B.far && Math.abs(z * B.dx - x * B.dz) < B.half * 0.5; };
    const solids = this.w.solids().filter((s) => !own(s)), at: [number, number, number, number][] = []; // (how far to its side and back along it, and which way is out)
    if (B) { const o = B.half + 0.42; if (B.half > 2) at.push([B.half - 0.3, B.near - 0.42, 0, -1], [0.3 - B.half, B.near - 0.42, 0, -1]); for (const b of [0.7, 1.5, 2.3]) if (B.near + b < B.far) at.push([o, B.near + b, 1, 0], [-o, B.near + b, -1, 0]); }
    else for (let i = 0; i < 8; i++) { const t = i * 0.785; at.push([Math.sin(t) * 2.2, Math.cos(t) * 2.2, Math.sin(t), Math.cos(t)]); }
    const dx = B?.dx ?? 0, dz = B?.dz ?? 1;
    for (const [side, on, os, oo] of at) {
      const x = X + dx * on - dz * side, z = Z + dz * on + dx * side;
      if (this.w.dry(x, z) && !solids.some((s) => Math.hypot(s.x - x, s.z - z) < s.r + 0.25) && !this.w.posts(x, z).some((p) => Math.hypot(p.x - x, p.z - z) < p.r + 0.35)) return { x, z, yaw: Math.atan2(dx * oo - dz * os, dz * oo + dx * os) };
    }
    return null;
  }
  private upright() {
    const { sled, line } = this.made!, at = this.stood!, y = this.w.floor(at.x / S, at.z / S);
    // Its back end a foot down in the snow, its bottom to the wall, leaning on nothing much.
    sled.position.set(at.x, y + LONG / 2 - 0.32, at.z); sled.rotation.set(Math.PI / 2 - 0.13, at.yaw, 0.05, 'YXZ'); sled.updateMatrixWorld();
    const P = line.at, e = WIDE / 2 - 0.03, lip = -LONG / 2 + CURL * 1.1, top = CURL * 1.62;
    // Its line hung over the front bar.
    for (let i = 0; i < POINTS; i++) { const k = i / (POINTS - 1), side = k < 0.5 ? -1 : 1, down = Math.sin(k * Math.PI); P[i].set(side * e * (1 - 0.7 * down) + 0.02 * Math.sin(k * 9), top + 0.03 + 0.02 * down, lip + 0.02 + down * 0.95 - 0.04 * (1 - down)).applyMatrix4(sled.matrixWorld); }
    line.done();
  }

  private laden() { return this.loaded.at > this.home && this.g.s.minute - this.loaded.at < LADEN; }
  /** What's sliding along behind you, for its sound. */
  get drags(): 'empty' | 'loaded' | null { return this.how !== 'behind' ? null : this.laden() ? 'loaded' : 'empty'; }
  /** Whether you loaded it just lately: the log says when you packed meat out. */
  private pack() {
    const L = this.g.s.log, last = L[L.length - 1]; if (last === this.loaded.log) return; this.loaded.log = last;
    this.loaded.at = packedAt(this.g) ?? this.loaded.at;
  }
  private p = new THREE.Vector3();
  /** Whether any of it would be in the picture there. */
  private seen(at: { x: number; z: number }, cam: THREE.PerspectiveCamera): boolean {
    const p = this.p.set(at.x, this.w.floor(at.x / S, at.z / S) + 0.5, at.z), d = p.distanceTo(cam.position); if (d > 70) return false; if (d < 1.6) return true;
    p.applyMatrix4(cam.matrixWorldInverse); const t = Math.tan(cam.fov * Math.PI / 360), room = 1.4;
    return -p.z > -room && Math.abs(p.x) < Math.max(0, -p.z) * t * cam.aspect + room * 1.3 && Math.abs(p.y) < Math.max(0, -p.z) * t + room * 1.3;
  }
  dispose() { this.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); }); this.own?.mat.dispose(); this.look?.dispose(); }
}
