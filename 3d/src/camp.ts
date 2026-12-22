/**
 * Everything you build and everything you leave lying about: fires, shelters in their build stages
 * and weathered looks, racks, caches, traps, ice holes, the woodpile, a kill, the beaver lodge. The
 * rules for what shows come from the 2D game's own look helpers, so both games read the same way.
 */
import * as THREE from 'three';
import type { Game } from '../../src/sim/game';
import type { Structure } from '../../src/sim/state';
import { HEARTHS, SHELTER_TYPES } from '../../src/sim/data';
import { snowCover } from '../../src/sim/climate';
import { LATE_GAME_DAY } from '../../src/sim/balance';
import { Tile } from '../../src/sim/world';
import { lodgeOf } from '../../src/sim/country';
import { companion } from '../../src/sim/carving';
import { buildStage, shelterLook, structKey, STAGED, type ShelterLook } from '../../src/game/struct-look';
import { coalStep, fireKey, fireLook, FIRE_SIZE, fireTier } from '../../src/game/fire-look';
import { boneStep, lastBigGame, rackLoad, stickStep, storeSpots, woodStep } from '../../src/game/camp-stores';
import { CAMP_SEEN, carcassStage } from '../../src/game/camp-birds';
import { PLACE_KILL, PLACE_LODGE, type TapKind } from '../../src/game/tap';
import { plumeFor } from '../../src/game/plume';
import { Build, S, dispose, patch, rand, trs } from './kit';
import { facing } from './animals';
import { Creature, beastsReady } from './beasts';
import { toolShape } from './figure';
import { Flame, type Puffs } from './fx';
import type { Land } from './land';
import { rock, rockMat, scan, scanMat, type Scan } from './scans';
import type { Plants } from './plants';
import type { Textures } from './paint';

type V = [number, number, number];
/** Something a tap can land on: an upright capsule. */
export interface Target { kind: TapKind; id: number; at: { x: number; y: number }; x: number; y0: number; y1: number; z: number; r: number }
/** Something you can't walk through: a circle on the ground (metres). */
export interface Solid { x: number; z: number; r: number }
export interface Glow { x: number; y: number; z: number; color: number; power: number; reach: number; flicker: number }

/** A fire on the floor of the A-frame or cabin over it: drawn inside, not on the ground out here. */
export function inHearth(g: Game, st: Structure): boolean {
  const c = g.coverFor(st);
  return !!c && HEARTHS.includes(c.type) && c.x === st.x && c.y === st.y;
}
const DIRS: [number, number][] = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
/** Each shelter's body behind its doorstep: half its width, how far back it starts and ends (metres). */
const BODY: Record<string, { half: number; near: number; far: number }> = {
  leanto: { half: 1.4, near: 0.2, far: 2.3 }, debris: { half: 1.15, near: 0.5, far: 3.3 }, aframe: { half: 1.6, near: 0.6, far: 4.1 },
  quinzhee: { half: 1.9, near: 0.7, far: 4.3 }, cabin: { half: 2.3, near: 0.8, far: 5.0 },
};

export class CampMats {
  readonly bark; readonly bough; readonly plain; readonly cloth; readonly snow; readonly cut; readonly ember; readonly window; readonly rock; readonly scan; readonly indoors; readonly all: THREE.Material[];
  constructor(tex: Textures) {
    const lam = (o: THREE.MeshLambertMaterialParameters, key: string, snow = true, color?: string) => patch(new THREE.MeshLambertMaterial({ vertexColors: true, ...o }), { key, snow, cut: true, color });
    this.bark = lam({ map: tex.bark }, 'c-bark');
    this.bough = patch(new THREE.MeshLambertMaterial({ vertexColors: true, map: tex.bough, alphaTest: 0.42, side: THREE.DoubleSide }), { key: 'c-bough', snow: true, cut: true });
    this.plain = lam({}, 'c-plain');
    this.cloth = lam({ side: THREE.DoubleSide }, 'c-cloth');
    this.snow = lam({}, 'c-snow', false, 'diffuseColor.rgb *= 0.93 + 0.1 * vnoise(vWP.xz * 3.0);');
    this.cut = lam({}, 'c-cut', false);
    this.ember = new THREE.MeshBasicMaterial({ color: 0xff5a1c, toneMapped: false });
    this.window = new THREE.MeshBasicMaterial({ color: 0x0c0e12 });
    this.rock = rockMat(tex, 'c-rock', false);
    /** Scanned things, outside and in a shelter; null when they didn't come. */
    this.scan = scanMat(tex, 'camp'); this.indoors = scanMat(tex, 'in');
    this.all = [this.bark, this.bough, this.plain, this.cloth, this.snow, this.cut, this.ember, this.window, this.rock, ...(this.scan && this.indoors ? [this.scan, this.indoors] : [])];
  }
}
/** A scanned thing, `size` times its own size. */
export const placeScan = (b: Build, m: THREE.Material, name: Scan, at: V, turn: number, size = 1, color = '#ffffff') => b.add(m, scan(name), color, trs(at, [0, turn, 0], [size, size, size]));
/** A scanned stone, by its width, height and depth (metres). */
export const stone = (b: Build, m: THREE.Material, i: number, at: V, size: V, color: string, turn: V) => b.add(m, rock(((i % 4) + 4) % 4), color, trs(at, turn, [size[0], size[1] / 0.6, size[2]]));
const WOOD = '#8f7358', PALE = '#c9a77a', SNOW = '#d7e2f0', DARK = '#0b0a09';

interface Fire { st: Structure; at: THREE.Vector3; flames: Flame[]; ember: THREE.Mesh | null; smoke: number; spark: number; hidden: boolean; high: number }

export class Camp {
  readonly group = new THREE.Group();
  targets: Target[] = [];
  solids: Solid[] = [];
  fires: Fire[] = [];
  readonly mats: CampMats;
  private dirs = new Map<number, number>();
  private lastFuel = new Map<number, number>();
  private key = '';
  smoking: { fish: number; meat: number } | null = null;
  private trophyMemo = { n: -1, v: null as 'moose' | 'deer' | null };
  private kills: Creature[] = [];
  readonly beasts = new THREE.Group();
  /** Chimneys and smoke holes with a fire under them. */
  private vents: THREE.Vector3[] = [];

  constructor(private g: Game, private land: Land, private plants: Plants, tex: Textures) { this.mats = new CampMats(tex); }

  /** What the camp looks like, so it's only built again when something shows differently. */
  look(): string {
    const g = this.g, s = g.s, cover = snowCover(g.season), load = this.rackNow(), home = storeSpots(s.structures, s.x, s.y, CAMP_SEEN, () => false).home;
    return s.structures.map((st) => `${st.id}${st.type === 'campfire' ? (st.built ? fireKey(st.fuel, st.coals) : 'n') : st.type === 'tipup' && g.tipupFlag(st) ? 't' : structKey(st, cover, st.type === 'gillnet' && g.netFrozen(st)) ?? '-'}${st.built && SHELTER_TYPES.includes(st.type) && g.fireInside(st) ? 'L' : ''}`).join()
      + (s.carcass ? `k${s.carcass.x},${s.carcass.y},${carcassStage(s.carcass.kcal, s.carcass.kind, g.season >= LATE_GAME_DAY)}` : '') + (s.carcass || s.wolfKill ? `b${beastsReady()}` : '') + (s.wolfKill ? `w${carcassStage(s.wolfKill.kcal, 'moose', true)}` : '')
      + `|${s.iceHoles.map((h) => h + (g.holeOpen(h) ? 'o' : 'x')).join()}|${woodStep(g.count('log'))}${stickStep(g.count('stick'))}${load.fish}${load.meat}${boneStep(g.count('bone'))}${this.trophy() ?? '-'}${home ? `${home.x},${home.y}` : ''}${companion(g) ? 'c' : ''}`;
  }
  /** Builds the camp again if it looks different (or always, with `force`). */
  refresh(force = false): boolean {
    const k = this.look();
    if (k === this.key && !force) return false;
    this.key = k; this.build();
    return true;
  }
  rackNow() { const inv = this.g.s.inv; return rackLoad(inv.fish_dried ?? 0, inv.meat_dried ?? 0, this.smoking); }
  private trophy() { const l = this.g.s.log; if (l.length !== this.trophyMemo.n) this.trophyMemo = { n: l.length, v: lastBigGame(l) }; return this.trophyMemo.v; }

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
          cost += Math.abs(this.land.relief.at(x, y) - y0) * 0.9;
        }
        if (cost < best) { best = cost; k = i; }
      });
      this.dirs.set(st.id, k);
    }
    const [dx, dy] = DIRS[k], l = Math.hypot(dx, dy);
    return [dx / l, dy / l];
  }

  private build() {
    const g = this.g, s = g.s, cover = snowCover(g.season), M = this.mats;
    for (const f of this.fires) for (const x of f.flames) x.dispose();
    for (const c of [...this.group.children]) dispose(c);
    this.fires = []; this.targets = []; this.solids = []; this.vents = [];
    const hidden = new Set<number>();
    const put = (b: Build, x: number, y: number, z: number, rot = 0, scale = 1) => { const o = b.group(); o.position.set(x, y, z); o.rotation.y = rot; o.scale.setScalar(scale); this.group.add(o); return o; };
    for (const st of s.structures) {
      const cx = (st.x + 0.5) * S, cz = (st.y + 0.5) * S, wet = [Tile.Water, Tile.Deep].includes(g.tileAt(st.x, st.y)), y = wet ? Math.max(0.01, this.land.relief.at(st.x + 0.5, st.y + 0.5)) : this.land.relief.at(st.x + 0.5, st.y + 0.5);
      const at = { x: st.x + 0.5, y: st.y + 0.5 }, target = (r: number, h: number, x = cx, z = cz) => this.targets.push({ kind: 'st', id: st.id, at, x, z, y0: y - 0.2, y1: y + h, r });
      if (SHELTER_TYPES.includes(st.type)) {
        const [dx, dy] = this.dirOf(st), body = BODY[st.type], mid = (body.near + body.far) / 2;
        const bx = cx + dx * mid, bz = cz + dy * mid;
        // Built level, at the middle of the ground it covers; its walls run down past the low side.
        const ground = (this.land.relief.at(bx / S, bz / S) + y) / 2;
        const lit = st.built && !!g.fireInside(st), look = shelterLook(st, cover), stage = st.built ? 3 : STAGED.includes(st.type) ? buildStage(st) : 0;
        const b = new Build();
        shelter(b, M, st.type, stage, look, lit, st.id);
        if (st.type === 'quinzhee' && st.built && st.vented) b.ball(M.cut, [0.3, 1.86, -2.4], [0.09, 0.03, 0.09], DARK, [0, 0, 0], 8);
        put(b, cx, ground, cz, facing(dx, dy));
        for (let d = body.near + body.half * 0.7; d <= body.far - body.half * 0.4; d += body.half * 0.8) if (st.type !== 'leanto' || d > 1.2) this.solids.push({ x: cx + dx * d, z: cz + dy * d, r: body.half * 0.92 });
        target(body.half * 0.95, st.type === 'cabin' ? 2.9 : st.type === 'debris' ? 1.3 : 2, bx, bz);
        for (const sp of this.plants.spots.values()) {
          const rx = sp.x - cx, rz = sp.z - cz; if (Math.abs(rx) > 7 || Math.abs(rz) > 7) continue;
          const f = rx * dx + rz * dy, w = Math.abs(-rx * dy + rz * dx);
          if (f > body.near - 0.4 && f < body.far + 0.4 && w < body.half + 0.45) hidden.add(sp.o.id);
        }
        if (lit) {
          const v = st.type === 'cabin' ? new THREE.Vector3(1.75, 3.5, -3.6) : st.type === 'aframe' ? new THREE.Vector3(0, 2.3, -1.3) : new THREE.Vector3(0, 1.2, -1.2);
          this.vents.push(v.applyAxisAngle(new THREE.Vector3(0, 1, 0), facing(dx, dy)).add(new THREE.Vector3(cx, ground, cz)));
        }
        continue;
      }
      if (st.type === 'campfire') {
        if (inHearth(g, st)) continue;
        const b = new Build(); campfire(b, M, st); put(b, cx, y, cz, st.id);
        this.solids.push({ x: cx, z: cz, r: 0.62 }); target(0.55, 0.7);
        if (st.built) this.fires.push(this.fire(st, new THREE.Vector3(cx, y, cz)));
        continue;
      }
      const b = new Build();
      let h = 0.6, r = 0.5;
      if (!st.built) { for (let i = 0; i < 5; i++) b.log(M.bark, [-0.5 + i * 0.22, 0.05 + (i % 2) * 0.07, -0.45], [-0.45 + i * 0.2, 0.05 + (i % 2) * 0.07, 0.5], 0.05, WOOD); }
      else switch (st.type) {
        case 'rack': rack(b, M, this.rackNow()); h = 1.5; r = 0.75; this.solids.push({ x: cx, z: cz, r: 0.6 }); break;
        case 'cache': cache(b, M); h = 3.3; r = 0.9; this.solids.push({ x: cx, z: cz, r: 0.85 }); break;
        case 'cairn': cairn(b, M, cover, st.id); h = 1.15; r = 0.45; this.solids.push({ x: cx, z: cz, r: 0.38 }); break; // #145
        case 'snare': snare(b, M, st); h = 0.7; r = 0.4; break;
        case 'tipup': tipup(b, M, g.tipupFlag(st)); h = 0.8; r = 0.45; break;
        case 'gillnet': gillnet(b, M, st, g.netFrozen(st)); h = 0.4; r = 1.1; break;
        default: break;
      }
      const turn = st.type === 'gillnet' ? 0.5 : st.type === 'rack' ? this.rackTurn(st) : ((st.id * 37) % 62) / 10;
      put(b, cx, st.type === 'gillnet' && !g.netFrozen(st) ? 0 : y, cz, turn); target(r, h);
    }
    for (const c of this.kills.splice(0)) c.dispose();
    // A kill too big to carry in one trip, and the moose the wolves pulled down.
    const kill = (x: number, y: number, kind: string, stage: number) => { const whole = stage < 2 && beastsReady(), b = new Build(), k = kind === 'moose' ? 1.45 : 1; carcass(b, M, kind, stage, whole);
      if (whole) { // the animal itself, on its side; its shape is shared, so it isn't freed with the rest
        const m = new Creature(kind === 'moose' ? 'moose' : 'deer'), at = this.land.floor(x + 0.5, y + 0.5, g.lakeFrozen()); m.lay(); m.root.rotation.set(0, x * 1.7 + y + 0.4, 1.42, 'YXZ'); m.root.position.set((x + 0.5) * S, at + (kind === 'moose' ? 0.27 : 0.14), (y + 0.5) * S);
        m.root.translateY(kind === 'moose' ? -1.35 : -0.85); this.beasts.add(m.root); this.kills.push(m);
      }
      put(b, (x + 0.5) * S, this.land.floor(x + 0.5, y + 0.5, g.lakeFrozen()), (y + 0.5) * S, x * 1.7 + y, k); };
    if (s.carcass) kill(s.carcass.x, s.carcass.y, s.carcass.kind, carcassStage(s.carcass.kcal, s.carcass.kind, g.season >= LATE_GAME_DAY));
    if (s.wolfKill) { const w = s.wolfKill; kill(w.x, w.y, 'moose', carcassStage(w.kcal, 'moose', true)); this.targets.push({ kind: 'place', id: PLACE_KILL, at: { x: w.x + 0.5, y: w.y + 0.5 }, x: (w.x + 0.5) * S, z: (w.y + 0.5) * S, y0: this.land.relief.at(w.x + 0.5, w.y + 0.5), y1: this.land.relief.at(w.x + 0.5, w.y + 0.5) + 0.9, r: 1.1 }); }
    const lg = lodgeOf(g);
    if (lg) {
      const b = new Build(), r = rand(77); b.ball(M.bark, [0, -0.2, 0], [1.6, 1.15, 1.45], '#6b5641', [0, 0, 0], 14, 0.07, 3);
      for (let i = 0; i < 46; i++) { const a = r() * 6.28, d = 0.35 + r() * 1.15, h = 0.95 * Math.sqrt(Math.max(0, 1 - (d / 1.65) ** 2)), t = a + 1.2 + r(); b.log(M.bark, [Math.cos(a) * d, h - 0.1, Math.sin(a) * d], [Math.cos(a) * d + Math.cos(t) * 0.7, h - 0.12 + r() * 0.25, Math.sin(a) * d + Math.sin(t) * 0.7], 0.03, i % 3 ? '#8a6f55' : '#b79c7c', 0.02, 5); }
      put(b, (lg.x + 0.5) * S, 0, (lg.y + 0.5) * S); this.targets.push({ kind: 'place', id: PLACE_LODGE, at: { x: lg.x + 0.5, y: lg.y + 0.5 }, x: (lg.x + 0.5) * S, z: (lg.y + 0.5) * S, y0: 0, y1: 1.1, r: 1.4 }); this.solids.push({ x: (lg.x + 0.5) * S, z: (lg.y + 0.5) * S, r: 1.3 });
    }
    for (const h of s.iceHoles) {
      const t = g.tileXY(h), open = g.holeOpen(h), b = new Build();
      b.ball(M.cut, [0, 0.0, 0], [0.24, 0.012, 0.24], open ? '#04090d' : '#8fa6b4', [0, 0, 0], 12);
      for (let i = 0; i < 9; i++) b.ball(M.snow, [Math.cos(i * 0.7) * 0.31, 0.02, Math.sin(i * 0.7) * 0.31], [0.07, 0.04, 0.06], '#bcd0de', [0, i, 0], 6, 0.1, i + 1);
      put(b, (t.x + 0.5) * S, 0.03, (t.y + 0.5) * S);
    }
    this.stores(put, cover);
    this.plants.hidden = hidden; this.plants.touch();
  }

  /** The rack stands across from the nearest fire, so its smoke goes through it. */
  private rackTurn(st: Structure) { const f = this.g.s.structures.filter((x) => x.type === 'campfire').sort((a, b) => Math.hypot(a.x - st.x, a.y - st.y) - Math.hypot(b.x - st.x, b.y - st.y))[0]; return f ? facing(f.x - st.x, f.y - st.y) : 0; }

  /** The woodpile, a drying hide and fish bones, by the camp you're nearest. */
  private stores(put: (b: Build, x: number, y: number, z: number, rot?: number) => unknown, cover: number) {
    const g = this.g, s = g.s, M = this.mats, OK = [Tile.Meadow, Tile.Forest, Tile.Sand, Tile.Bog];
    const free = (x: number, y: number) => g.inBounds(x, y) && OK.includes(g.tileAt(x, y)) && !g.objIndex.get(g.idx(x, y))?.some((o) => g.amountOf(o) > 0) && !this.solids.some((o) => Math.hypot(o.x - (x + 0.5) * S, o.z - (y + 0.5) * S) < o.r + 0.8);
    const spots = storeSpots(s.structures, s.x, s.y, CAMP_SEEN, free);
    if (!spots.home) return;
    const at = (t: { x: number; y: number }): V => [(t.x + 0.5) * S, this.land.relief.at(t.x + 0.5, t.y + 0.5), (t.y + 0.5) * S];
    const wood = woodStep(g.count('log')), sticks = stickStep(g.count('stick')), r = rand(9);
    if (spots.wood && (wood || sticks)) {
      const b = new Build(), rows = [0, 1, 2, 4][wood];
      for (let j = 0; j < rows; j++) for (let i = 0; i < 6 - j * (wood === 1 ? 3 : 1); i++) b.log(M.bark, [-0.65 + i * 0.25 + j * 0.12, 0.12 + j * 0.21, -0.65], [-0.65 + i * 0.25 + j * 0.12, 0.12 + j * 0.21, 0.65], 0.115, '#8b7460', 0.115, 8).log(M.cut, [-0.65 + i * 0.25 + j * 0.12, 0.12 + j * 0.21, 0.645], [-0.65 + i * 0.25 + j * 0.12, 0.12 + j * 0.21, 0.66], 0.105, PALE, 0.105, 8);
      for (let i = 0; i < sticks * 6; i++) { const x = 0.85 + r() * 0.35; b.log(M.bark, [x, 0.03 + r() * 0.12, -0.6 + r() * 0.2], [x + (r() - 0.5) * 0.3, 0.05 + r() * 0.15, 0.6], 0.022, '#7d6650', 0.014, 5); }
      if (M.scan) for (let i = 0; i < 3; i++) placeScan(b, M.scan, i % 2 ? 'bark2' : 'bark1', [0.5 + r() * 0.5 - i * 0.5, -0.01, 0.95 + r() * 0.2], r() * 6, 0.6);
      if (cover > 0.4 && rows) b.box(M.snow, [-0.02 + rows * 0.02, 0.16 + rows * 0.21, 0], [1.45 - rows * 0.12, 0.07, 1.36], SNOW);
      put(b, ...at(spots.wood), 0.3);
    }
    const trophy = this.trophy();
    if (spots.hide && trophy) {
      const b = new Build(), k = trophy === 'moose' ? 1.25 : 1;
      b.log(M.bark, [-0.9 * k, -0.2, 0], [-0.8 * k, 2 * k, 0], 0.045, WOOD).log(M.bark, [0.9 * k, -0.2, 0], [0.8 * k, 2 * k, 0], 0.045, WOOD).log(M.bark, [-1 * k, 1.85 * k, 0], [1 * k, 1.9 * k, 0], 0.04, WOOD).log(M.bark, [-1 * k, 0.35, 0], [1 * k, 0.35, 0], 0.04, WOOD)
        .ball(M.cloth, [0, 1.1 * k, 0], [0.6 * k, 0.68 * k, 0.02], trophy === 'moose' ? '#6d4b34' : '#a5764c', [0, 0, 0], 12);
      put(b, ...at(spots.hide), 0.8);
    }
    const bones = boneStep(g.count('bone')), fire = this.fires.find((f) => Math.hypot(f.st.x - spots.home!.x, f.st.y - spots.home!.y) <= 4);
    if (fire && bones) { const b = new Build(); for (let i = 0; i < bones * 3; i++) { const a = 0.6 + i * 0.5; b.log(M.plain, [Math.cos(a) * 0.95, 0.03, Math.sin(a) * 0.95], [Math.cos(a) * 0.95 + 0.17, 0.035, Math.sin(a) * 0.95 + 0.06], 0.011, '#e7e0cf', 0.005, 5); } put(b, fire.at.x, fire.at.y, fire.at.z); }
    if (fire && M.scan && s.kit.includes('pot')) { const b = new Build(), a = fire.st.id + 2.2; placeScan(b, M.scan, 'pot', [0, 0, 0], a, 1); put(b, fire.at.x + Math.cos(a) * 0.86, fire.at.y, fire.at.z + Math.sin(a) * 0.86); }
    if (companion(g)) {
      const homes = s.structures.filter((h) => h.built && SHELTER_TYPES.includes(h.type)), near = (f: Fire) => Math.min(99, ...homes.map((h) => Math.hypot(h.x - f.st.x, h.y - f.st.y)));
      const f = [...this.fires].sort((a, b) => near(a) - near(b))[0];
      if (f) { const b = new Build(); b.log(M.cut, [0, 0, 0], [0, 0.17, 0], 0.045, PALE, 0.035, 8).ball(M.cut, [0, 0.21, 0], [0.036, 0.043, 0.036], '#d8bb90', [0, 0, 0], 8).log(M.cut, [-0.05, 0.13, 0.02], [0.05, 0.13, 0.02], 0.014, PALE); put(b, f.at.x + 0.75, f.at.y + 0.02, f.at.z + 0.4, 2.4); }
    }
  }

  private fire(st: Structure, at: THREE.Vector3): Fire {
    const f: Fire = { st, at, flames: [], ember: null, smoke: 0, spark: 0, hidden: false, high: 0 };
    if (st.fuel > 0) for (let i = 0; i < 3; i++) { const x = new Flame(st.id * 3 + i); x.mesh.position.copy(at).add(new THREE.Vector3([0, 0.14, -0.13][i], 0.1, [0, 0.08, -0.06][i])); this.group.add(x.mesh); f.flames.push(x); }
    return f;
  }

  /** Flames, smoke and sparks. `far`: too far off to matter. */
  animate(dt: number, dark: number, puffs: Puffs, sparks: Puffs) {
    for (const k of this.kills) k.fur();
    const g = this.g, s = g.s, w = g.climate.weather, grey = 0.86 - dark * 0.62;
    const smoke = (x: number, y: number, z: number, L: { smokeEnd: number; smokeA: number }, tall: number) => puffs.add(x + (Math.random() - 0.5) * 0.15, y, z + (Math.random() - 0.5) * 0.15, (Math.random() - 0.5) * 0.12, 0.75 + Math.random() * 0.45, (Math.random() - 0.5) * 0.12, 5 + tall * 5, 0.3, 1.2 + L.smokeEnd * 3.2, L.smokeA * 1.15, [grey * 0.94, grey * 0.96, grey]);
    for (const f of this.fires) {
      const L = fireLook(f.st.fuel, f.st.coals), burning = f.st.fuel > 0;
      if (burning) {
        const k = FIRE_SIZE[fireTier(f.st.fuel)], n = 1 + Math.sin(performance.now() / 110 + f.st.id) * 0.05;
        f.flames[0]?.set(0.95 * k, 1.35 * k * n, 1); f.flames[1]?.set(0.6 * k, 0.95 * k, 0.8); f.flames[2]?.set(0.62 * k, 0.8 * k, 0.8);
      }
      if (Math.hypot(f.at.x - s.x * S, f.at.z - s.y * S) > 70) continue;
      const last = this.lastFuel.get(f.st.id);
      if (last !== undefined && f.st.fuel > last + 20) for (let i = 0; i < 26; i++) spark(sparks, f.at);
      this.lastFuel.set(f.st.id, f.st.fuel);
      const plume = plumeFor(L, burning, w, dark);
      if (L.smokeEvery) { f.smoke += dt * 1000; while (f.smoke > L.smokeEvery) { f.smoke -= L.smokeEvery; smoke(f.at.x, f.at.y + (burning ? 0.9 : 0.3), f.at.z, L, plume.thick); } }
      // #145: in calm or middling wind a burning fire's smoke climbs on up past the treetops as a thin
      // column, so you can find your way back to camp by it (the wind lays it over, see Puffs.update).
      if (burning && plume.thick > 0 && w !== 'wind') {
        f.high += dt;
        while (f.high > 0.45) {
          f.high -= 0.45;
          puffs.add(f.at.x + (Math.random() - 0.5) * 0.3, f.at.y + 2.2, f.at.z + (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.1, 1.55 + Math.random() * 0.35, (Math.random() - 0.5) * 0.1, 13 + Math.random() * 3, 0.9, 4.6, 0.36 * plume.thick, [grey * 0.95, grey * 0.97, grey]);
        }
      }
      if (L.sparkEvery) { f.spark += dt * 1000; while (f.spark > L.sparkEvery) { f.spark -= L.sparkEvery; spark(sparks, f.at); } }
    }
    for (const v of this.vents) if (Math.random() < dt * 5) smoke(v.x, v.y, v.z, { smokeEnd: 0.8, smokeA: 0.3 }, 0.8);
  }

  /** The lights your camp gives off, brightest first round you. */
  glows(): Glow[] {
    const g = this.g, out: Glow[] = [];
    for (const f of this.fires) {
      const L = fireLook(f.st.fuel, f.st.coals);
      if (L.r > 0) out.push({ x: f.at.x, y: f.at.y + (f.st.fuel > 0 ? 0.9 : 0.35), z: f.at.z, color: f.st.fuel > 0 ? 0xff9a45 : 0xff5a24, power: L.a * (f.st.fuel > 0 ? 34 : 7) * (L.r / 90), reach: 8 + L.r / 6, flicker: L.flicker });
    }
    for (const st of g.s.structures) {
      if (!st.built || !SHELTER_TYPES.includes(st.type) || !g.fireInside(st) || !HEARTHS.includes(st.type)) continue;
      const [dx, dy] = this.dirOf(st);
      out.push({ x: (st.x + 0.5) * S - dx * 0.1, y: this.land.relief.at(st.x + 0.5, st.y + 0.5) + 1.1, z: (st.y + 0.5) * S - dy * 0.1, color: 0xffb060, power: 11, reach: 10, flicker: 0.12 });
    }
    return out;
  }
  dispose() { for (const c of this.kills) c.dispose(); for (const f of this.fires) for (const x of f.flames) x.dispose(); for (const c of [...this.group.children]) dispose(c); for (const m of this.mats.all) m.dispose(); }
}
function spark(p: Puffs, at: THREE.Vector3) { p.add(at.x + (Math.random() - 0.5) * 0.3, at.y + 0.4, at.z + (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.9, 1.6 + Math.random() * 1.6, (Math.random() - 0.5) * 0.9, 0.7 + Math.random() * 0.8, 0.05, 0.02, 1, [1, 0.6, 0.2], 0.5); }

export function campfire(b: Build, M: CampMats, st: Structure) {
  if (!st.built) { for (let i = 0; i < 4; i++) b.log(M.bark, [-0.3 + i * 0.18, 0.04, -0.3], [-0.25 + i * 0.18, 0.06, 0.32], 0.03, WOOD); return; }
  for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283; stone(b, M.rock, i * 3 + 1, [Math.cos(a) * (0.52 + 0.03 * Math.sin(i * 5)), 0.055, Math.sin(a) * (0.52 + 0.03 * Math.sin(i * 5))], [0.29 + 0.05 * Math.sin(i * 7), 0.2 + 0.04 * Math.cos(i * 3), 0.23], ['#5f5b56', '#76716a', '#4c4945'][i % 3], [0, i * 2.4, 0]); }
  b.ball(M.cut, [0, 0.0, 0], [0.45, 0.035, 0.45], '#1b1816', [0, 0, 0], 12);
  const burning = st.fuel > 0, coals = coalStep(st.coals), n = burning ? 3 + fireTier(st.fuel) : coals ? 2 : 1;
  for (let i = 0; i < n; i++) { const a = i * 2.2 + 0.4, l = 0.38; b.log(M.cut, [Math.cos(a) * l, 0.05, Math.sin(a) * l], [Math.cos(a + 2.9) * l * 0.4, 0.13 + i * 0.045, Math.sin(a + 2.9) * l * 0.4], 0.052, burning && i > 2 ? '#5e4632' : '#1d1613', 0.045, 7); }
  if (burning || coals) for (let i = 0; i < (burning ? 12 : coals * 3); i++) { const a = i * 2.4, d = 0.06 + (i % 5) * 0.05; b.ball(M.ember, [Math.cos(a) * d, 0.045, Math.sin(a) * d], [0.04, 0.025, 0.04], 0xffffff, [0, 0, 0], 6); }
}
function rack(b: Build, M: CampMats, load: { fish: number; meat: number }) {
  for (const x of [-0.75, 0.75]) for (const z of [-1, 1]) b.log(M.bark, [x, -0.15, z * 0.42], [x * 0.97, 1.45, -z * 0.06], 0.036, WOOD, 0.028);
  for (const [y, z] of [[1.36, 0], [0.92, 0.16], [0.92, -0.16]] as const) b.log(M.bark, [-0.85, y, z], [0.85, y, z], 0.024, WOOD, 0.02);
  for (let i = 0; i < load.fish + load.meat; i++) {
    const x = -0.6 + i * 0.235, fish = i < load.fish;
    if (fish) b.ball(M.plain, [x, 1.13, 0], [0.05, 0.2, 0.025], '#a86b43', [0, 0, 0], 8).log(M.plain, [x, 0.95, 0], [x, 0.87, 0], 0.02, '#8d5836', 0.055, 5);
    else b.box(M.plain, [x, 1.14, 0], [0.09, 0.38, 0.018], '#5d251d', [0, 0.2, 0.05]);
  }
}
function cache(b: Build, M: CampMats) {
  for (const x of [-0.65, 0.65]) for (const z of [-0.55, 0.55]) b.log(M.bark, [x * 1.1, -0.3, z * 1.1], [x, 2.3, z], 0.085, WOOD, 0.07);
  for (let i = 0; i < 8; i++) b.log(M.bark, [-0.9, 2.3, -0.65 + i * 0.185], [0.9, 2.3, -0.65 + i * 0.185], 0.07, '#8b7460');
  for (let j = 0; j < 3; j++) { for (const z of [-0.55, 0.55]) b.log(M.bark, [-0.78, 2.45 + j * 0.16, z], [0.78, 2.45 + j * 0.16, z], 0.08, '#94795f'); for (const x of [-0.65, 0.65]) b.log(M.bark, [x, 2.45 + j * 0.16, -0.66], [x, 2.45 + j * 0.16, 0.66], 0.08, '#94795f'); }
  for (let i = 0; i < 6; i++) b.log(M.bark, [-0.95, 2.98 + 0.03 * Math.sin(i), -0.62 + i * 0.25], [0.95, 2.98, -0.62 + i * 0.25], 0.075, '#7d6650');
  b.log(M.bark, [1.0, -0.1, 0.9], [0.75, 2.4, 0.5], 0.035, WOOD).log(M.bark, [1.0, -0.1, 0.45], [0.75, 2.4, 0.1], 0.035, WOOD);
  for (let i = 1; i < 7; i++) b.log(M.bark, [1.0 - i * 0.036, i * 0.35, 0.9 - i * 0.057], [1.0 - i * 0.036, i * 0.35, 0.45 - i * 0.05], 0.022, WOOD);
}
/** #145: flat stones stacked smaller to the top, about knee-high: a mark you can pick out across open ground. */
function cairn(b: Build, M: CampMats, cover: number, id: number) {
  const r = rand(id * 7 + 3), sizes = [0.42, 0.34, 0.27, 0.2, 0.13];
  let y = 0;
  sizes.forEach((w, i) => {
    const h = w * (0.42 + r() * 0.14), sh = 0.52 + r() * 0.12;
    stone(b, M.rock, i + id, [(r() - 0.5) * 0.06, y + h * 0.82, (r() - 0.5) * 0.06], [w * 2.05, h * 2, w * (1.65 + r() * 0.4)], i % 2 ? '#6d6a63' : '#827d74', [0, r() * 6, (r() - 0.5) * 0.12]);
    if (cover > 0.3) b.ball(M.snow, [0, y + h * 1.55, 0], [w * 0.72, h * 0.32 * Math.min(1, cover * 1.5), w * 0.62], '#eef3f8', [0, 0, 0], 8);
    y += h * 1.55 * sh / 0.58;
  });
}
function snare(b: Build, M: CampMats, st: Structure) {
  b.log(M.bark, [-0.4, -0.05, 0], [-0.36, 0.55, 0], 0.025, WOOD).log(M.bark, [0.4, -0.05, 0], [0.36, 0.5, 0], 0.025, WOOD).log(M.bark, [-0.45, 0.46, 0], [0.45, 0.44, 0], 0.022, WOOD);
  for (let i = 0; i < 7; i++) { const x = (i < 4 ? -0.75 : 0.45) + (i % 4) * 0.12; b.log(M.bark, [x, -0.02, 0.05], [x + 0.05, 0.3 + (i % 3) * 0.1, -0.02], 0.014, '#7d6650', 0.008, 5); }
  if (st.result === 'lost') { b.log(M.plain, [0, 0.44, 0], [0.06, 0.2, 0.05], 0.007, '#d6b26a'); return; }
  let p: V = [0, 0.44, 0];
  for (let i = 0; i <= 12; i++) { const a = -Math.PI / 2 + i / 12 * 6.283, q: V = [Math.cos(a) * 0.115, 0.2 - Math.sin(a) * 0.115, 0]; b.log(M.plain, p, q, 0.006, '#e2b85e', 0.006, 4); p = q; }
  if (st.baited) for (let i = 0; i < 3; i++) b.ball(M.plain, [0.05 * i - 0.05, 0.03, 0.12], [0.028, 0.028, 0.028], '#a3161c', [0, 0, 0], 6);
}
function tipup(b: Build, M: CampMats, flag: boolean) {
  b.ball(M.cut, [0, 0.01, 0], [0.2, 0.012, 0.2], '#04090d', [0, 0, 0], 12).log(M.bark, [-0.4, 0.05, 0], [0.4, 0.05, 0], 0.024, WOOD).log(M.bark, [0, 0.04, -0.3], [0, 0.08, 0.3], 0.022, WOOD);
  if (flag) b.log(M.plain, [0, 0.06, 0], [0, 0.78, 0], 0.011, '#c9c2b2').box(M.cloth, [0.11, 0.69, 0], [0.22, 0.15, 0.01], '#e2541c'); else b.log(M.plain, [0, 0.06, 0], [0.62, 0.14, 0.05], 0.011, '#c9c2b2').box(M.cloth, [0.55, 0.12, 0.05], [0.18, 0.02, 0.12], '#a8421a');
}
function gillnet(b: Build, M: CampMats, st: Structure, frozen: boolean) {
  const n = 9;
  for (let i = 0; i < n; i++) b.ball(M.plain, [-1.7 + i * 0.425, frozen ? 0.05 : 0.02, Math.sin(i) * 0.1], [0.06, 0.05, 0.05], i % 4 ? '#d6d0c0' : '#c2481f', [0, 0, 0], 7);
  for (let i = 0; i < n - 1; i++) b.log(M.plain, [-1.7 + i * 0.425, 0.03, Math.sin(i) * 0.1], [-1.275 + i * 0.425, 0.03, Math.sin(i + 1) * 0.1], 0.01, '#6f7a70');
  for (let i = 0; i < Math.min(3, st.foul ?? 0) * 4; i++) b.ball(M.plain, [-1.5 + ((i * 0.77) % 3), 0.0, (i % 3) * 0.09 - 0.1], [0.14, 0.02, 0.07], '#4c5a2a', [0, i, 0], 7);
  for (const x of [-1.8, 1.8]) b.log(M.bark, [x, -1.2, 0], [x, 0.38, 0], 0.03, WOOD);
}
/** What's left of a kill; `whole` when the animal itself is drawn and only the cuts are wanted. */
function carcass(b: Build, M: CampMats, kind: string, stage: number, whole: boolean) {
  const c = kind === 'moose' ? '#3b2a1f' : '#8a6544';
  if (whole) { if (stage) b.ball(M.cut, [0.2, 0.01, 0.1], [0.75, 0.02, 0.85], '#4a1a15', [0, 0, 0], 12).ball(M.cut, [0.05, 0.27, 0.06], [0.2, 0.13, 0.27], '#5a1713', [0, 0, 0], 12, 0.12, 3); return; }
  if (stage < 2) {
    b.ball(M.plain, [0, 0.2, 0.05], [0.29, 0.24, 0.72], c, [0, 0, 0], 12, 0.05, 2).log(M.plain, [0, 0.2, -0.55], [0.1, 0.12, -0.95], 0.13, c, 0.08, 8).ball(M.plain, [0.14, 0.1, -1.08], [0.09, 0.09, 0.19], c, [0, -0.4, 0], 9);
    for (const [z, a] of [[-0.42, 0.3], [-0.28, -0.1], [0.5, 0.15], [0.62, -0.25]]) b.log(M.plain, [0.15, 0.15, z], [0.8, 0.05, z + a], 0.05, c, 0.022, 6);
  }
  if (stage > 0) {
    b.ball(M.cut, [0.1, 0.24, 0.05], [0.2, 0.17, 0.4], '#5a1713', [0, 0, 0], 10).ball(M.cut, [0.2, 0.01, 0.1], [0.75, 0.02, 0.85], '#4a1a15', [0, 0, 0], 12);
    for (let i = 0; i < 7; i++) { let p: V = [0, 0.36, -0.36 + i * 0.12]; for (let k = 1; k <= 4; k++) { const a = k * 0.5, q: V = [Math.sin(a) * 0.3, 0.12 + Math.cos(a) * 0.24, -0.36 + i * 0.12]; b.log(M.plain, p, q, 0.014, '#e2d9c6', 0.012, 5); p = q; } }
    if (stage > 1) b.log(M.plain, [0, 0.34, -0.7], [0, 0.34, 0.75], 0.035, '#ddd3bf', 0.03, 7).ball(M.plain, [0.05, 0.12, -1.0], [0.08, 0.08, 0.19], '#e6ddcb', [0, -0.3, 0], 9);
  }
}

/** A shelter in its own space: doorstep at the origin, its body running back along -z. `stage` 3 is finished. */
export function shelter(b: Build, M: CampMats, type: string, stage: number, L: ShelterLook, lit: boolean, seed: number) {
  const r = rand(seed * 31 + 5), done = stage === 3, B = BODY[type], w = B.half, z0 = -B.near, z1 = -B.far, len = z0 - z1, zm = (z0 + z1) / 2;
  const thatch = (at: V, size: number, rot: V, k = 1) => { if (L.gaps && done && r() < 0.3) return; const c = (0.42 + r() * 0.3) * k; b.card(M.bough, at, size, size * 1.05, new THREE.Color(c, c * 0.97, c * 0.9), rot); };
  /** Snow on a roof slope, thicker the longer it's been left. */
  const depth = [0, 0.07, 0.16, 0.28][done ? L.snow : 0];
  if (type === 'leanto') {
    const back = z1 + 0.15, top = 1.72;
    for (const x of [-w, w]) b.log(M.bark, [x, -0.3, z0 - 0.1], [x, top + 0.12, z0 - 0.15], 0.05, WOOD);
    b.log(M.bark, [-w - 0.25, top, z0 - 0.14], [w + 0.25, top, z0 - 0.14], 0.05, WOOD);
    for (let i = 0; i < (done ? 5 : 2 + stage); i++) { const x = -w + i * w / 2; b.log(M.bark, [x, top + 0.02, z0 - 0.14], [x, -0.05, back], 0.032, WOOD); }
    if (stage > 0) {
      const n = 10, k = done ? 1 : stage * 0.4, g = new THREE.PlaneGeometry(w * 2 + 0.3, 1, n, n), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), v = (0.5 - p.getY(i)) * k, sag = Math.sin(v * Math.PI) * (0.05 + 0.04 * Math.cos(x * 2.4)); p.setXYZ(i, x, top + 0.07 - v * (top + 0.05) - sag, z0 - 0.1 + v * (back - z0)); }
      g.computeVertexNormals(); b.add(M.cloth, g, '#2f5f86');
      if (done) for (const x of [-w, w]) b.log(M.plain, [x, top, z0 - 0.1], [x * 1.35, 0, z0 + 1.0], 0.008, '#d9d2bf').log(M.bark, [x * 1.35, 0.15, z0 + 1.05], [x * 1.35, -0.2, z0 + 1.0], 0.02, WOOD);
    }
    if (done) for (let i = 0; i < 22; i++) thatch([(r() - 0.5) * w * 1.8, 0.05, z0 - 0.5 - r() * 1.2], 0.8, [1.45 + r() * 0.2, r() * 6, 0], 1.1);
    return;
  }
  if (type === 'debris') {
    const top = 1.25;
    b.log(M.bark, [-0.4, -0.2, z0 + 0.05], [0.08, top + 0.15, z0 - 0.02], 0.05, WOOD).log(M.bark, [0.4, -0.2, z0 + 0.05], [-0.08, top + 0.15, z0 - 0.02], 0.05, WOOD).log(M.bark, [0, top, z0 + 0.25], [0, 0.15, z1], 0.06, WOOD);
    const n = done ? 11 : 5 + stage * 3;
    for (let i = 0; i < n; i++) { const t = i / (n - 1), y = top - t * (top - 0.2), z = z0 - t * len * 0.96; for (const s of [-1, 1]) b.log(M.bark, [0, y, z], [s * (w * (1 - t * 0.45)), -0.05, z], 0.026, WOOD, 0.02, 5); }
    if (stage > 0) {
      const f = done ? 1 : stage * 0.42;
      if (done) {
        const g = new THREE.SphereGeometry(1, 22, 14), p = g.attributes.position;
        for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), t = (1 - z) / 2, lump = 1 + 0.07 * Math.sin(x * 9 + z * 7 + seed) + 0.05 * Math.sin(y * 13 + x * 5); p.setXYZ(i, x * w * (1.05 - t * 0.35) * lump, Math.max(-0.2, y * (top + 0.12 - t * (top - 0.42)) * lump), z0 - 0.12 - t * (len - 0.1)); }
        g.computeVertexNormals(); b.add(M.bark, g, '#5b4a30');
        b.ball(M.cut, [0, 0.42, z0 - 0.1], [0.44, 0.6, 0.2], lit ? '#3a1a08' : DARK, [0, 0, 0], 14);
      }
      for (let i = 0; i < 90 * f; i++) { const t = r() * f, s = r() < 0.5 ? -1 : 1, u = r(), y = (top + 0.14 - t * (top - 0.4)) * (1 - u) + 0.12; thatch([s * u * w * (1.05 - t * 0.4), y, z0 - 0.15 - t * len * 0.95], 0.62 + r() * 0.3, [2.5 + u * 0.55, s * 1.57 + (r() - 0.5) * 0.7, 0], 0.95); }
    }
    if (depth) b.ball(M.snow, [0, 0.72, zm + 0.35], [w * 0.8, 0.6 + depth, len * 0.42], SNOW, [-0.27, 0, 0], 16, 0.05, seed);
    tarpOver(b, M, L, done, w * 0.98, top + 0.2, 0.05, z0 - 0.2, z1 + 0.7, 0.5);
    return;
  }
  if (type === 'aframe') {
    const top = 2.35;
    for (const z of [z0, zm, z1]) for (const s of [-1, 1]) b.log(M.bark, [s * w, -0.4, z], [-s * 0.14, top + 0.25, z], 0.07, WOOD, 0.05);
    b.log(M.bark, [0, top, z0 + 0.4], [0, top - 0.02, z1 - 0.25], 0.075, WOOD);
    const rows = done ? 7 : 2 + stage * 2;
    for (let i = 1; i <= rows; i++) { const t = i / 8; for (const s of [-1, 1]) b.log(M.bark, [s * w * t, top * (1 - t), z0 + 0.12], [s * w * t, top * (1 - t), z1 - 0.12], 0.04, WOOD); }
    if (stage > 0) {
      const f = done ? 1 : stage * 0.4, slope = Math.atan2(w, top);
      if (done) {
        for (const s of [-1, 1]) b.box(M.bark, [s * w * 0.5, top * 0.5, zm], [0.1, Math.hypot(w, top) * 1.02, len - 0.05], '#4b3d28', [0, 0, s * slope]);
        b.add(M.bark, tri(w * 0.98, top * 0.98, z1 + 0.06), '#4b3d28');
        b.add(M.cut, tri(w * 0.86, top * 0.88, z0 - 0.45), lit ? '#4a2009' : DARK);
      }
      for (let j = 0; j < 8 * f; j++) for (let i = 0; i < 9; i++) for (const s of [-1, 1]) {
        const t = 0.02 + j / 8, z = z0 + 0.05 - (i + r() * 0.8) / 9 * (len + 0.05);
        thatch([s * (w * t + 0.09), top * (1 - t) + 0.12, z], 0.78 + r() * 0.2, [Math.PI - slope + (r() - 0.5) * 0.18, s * 1.57 + (r() - 0.5) * 0.45, 0]);
      }
      if (done) for (let i = 0; i < 14; i++) { const t = r(); thatch([(r() - 0.5) * w * 1.5 * t, top * (1 - t) + 0.2, z1 - 0.05], 0.7, [3.0, (r() - 0.5) * 0.6, 0]); }
    }
    if (depth) for (const s of [-1, 1]) b.box(M.snow, [s * w * 0.46, top * 0.56 + depth * 0.5, zm], [depth, Math.hypot(w, top) * 0.82, len + 0.06], SNOW, [0, 0, s * Math.atan2(w, top)]);
    if (depth) b.ball(M.snow, [0, top + depth * 0.4, zm], [0.2 + depth, 0.12 + depth * 0.6, len / 2 + 0.05], SNOW, [0, 0, 0], 12);
    tarpOver(b, M, L, done, w * 0.8, top + 0.14, 0.55, z0, z1, 1);
    lash(b, M, L, done, w, top, z0, z1);
    return;
  }
  if (type === 'quinzhee') {
    const k = done ? 1 : 0.45 + stage * 0.22;
    b.ball(M.snow, [0, -0.15, zm], [w * k, 2.0 * k, len / 2 * k], SNOW, [0, 0, 0], 22, 0.03, seed);
    if (done) { b.ball(M.cut, [0, 0.32, z0 - 0.05], [0.42, 0.5, 0.42], '#1c2b3a', [0, 0, 0], 14); for (let i = 0; i < 7; i++) b.ball(M.snow, [Math.cos(i * 0.52) * 0.6, Math.sin(i * 0.52) * 0.62 + 0.2, z0 + 0.08], [0.17, 0.15, 0.24], SNOW, [0, i, 0], 8, 0.08, i + 1); b.box(M.snow, [0.95, 0.15, z0 + 0.2], [0.55, 0.42, 0.4], SNOW, [0, 0.4, 0]); }
    else for (let i = 0; i < 5; i++) b.log(M.bark, [Math.cos(i * 1.3) * w * 0.5 * k, 1.1 * k, zm + Math.sin(i * 1.3) * 0.8 * k], [Math.cos(i * 1.3) * w * 0.75 * k, 1.75 * k, zm + Math.sin(i * 1.3) * 1.2 * k], 0.018, WOOD);
    return;
  }
  // The cabin: notched logs, chinked with moss, a pole roof under boughs, a stone chimney.
  const wall = 2.0, peak = 3.15, R = 0.125, rows = done ? 8 : [2, 4, 7][stage], door = 0.48;
  for (let j = -2; j < rows; j++) {
    const y = R + j * 0.25, c = j % 2 ? '#8d7259' : '#9b7f63';
    for (const x of [-w, w]) b.log(M.bark, [x, y, z0 + 0.28], [x, y, z1 - 0.28], R, c, R, 8);
    b.log(M.bark, [-w - 0.28, y + 0.1, z1], [w + 0.28, y + 0.1, z1], R, c, R, 8);
    if (j < 7 && j >= 0) { b.log(M.bark, [-w - 0.28, y + 0.1, z0], [-door, y + 0.1, z0], R, c, R, 8).log(M.bark, [door, y + 0.1, z0], [w + 0.28, y + 0.1, z0], R, c, R, 8); } else b.log(M.bark, [-w - 0.28, y + 0.1, z0], [w + 0.28, y + 0.1, z0], R, c, R, 8);
  }
  const hgt = rows * 0.25;
  // Moss between the logs, and the dark behind the open door.
  for (const x of [-w, w]) b.box(M.cut, [x * 0.985, hgt / 2 - 0.2, zm], [0.1, hgt + 0.35, len], L.gaps && done ? '#17120d' : '#565b33');
  b.box(M.cut, [0, hgt / 2 - 0.2, z1 + 0.02], [w * 2, hgt + 0.35, 0.1], L.gaps && done ? '#17120d' : '#565b33');
  for (const s of [-1, 1]) b.box(M.cut, [s * (w + door) / 2, hgt / 2 - 0.2, z0 - 0.02], [w - door, hgt + 0.35, 0.1], '#565b33');
  for (const x of [-door, door]) b.box(M.bark, [x, 0.95, z0], [0.09, 1.95, 0.3], '#7a6048');
  if (!done) { if (stage === 2) for (let i = 0; i < 4; i++) for (const s of [-1, 1]) b.log(M.bark, [s * (w + 0.3), wall, z0 - i * len / 3], [0, peak, z0 - i * len / 3], 0.05, WOOD); return; }
  // A plank door standing ajar, a window that glows with a fire in.
  b.box(M.bark, [-door - 0.3, 0.92, z0 + 0.3], [0.72, 1.75, 0.055], '#87694c', [0, 0.95, 0]).box(M.cut, [0, 0.92, z0 - 0.3], [door * 2, 1.9, 0.04], lit ? '#a24f17' : '#090807');
  b.box(lit ? M.ember : M.window, [1.4, 1.25, z0 + 0.13], [0.62, 0.5, 0.03], lit ? '#ffb45c' : 0xffffff).box(M.bark, [1.4, 1.25, z0 + 0.15], [0.05, 0.52, 0.04], '#6d553f').box(M.bark, [1.4, 1.25, z0 + 0.15], [0.64, 0.045, 0.04], '#6d553f').box(M.bark, [1.4, 0.97, z0 + 0.17], [0.78, 0.07, 0.12], '#6d553f').box(M.bark, [1.4, 1.53, z0 + 0.17], [0.78, 0.07, 0.08], '#6d553f');
  // Gables, roof poles, boughs.
  for (const z of [z0, z1]) for (let j = 0; j < 5; j++) { const t = 1 - (j + 0.5) / 5; b.log(M.bark, [-w * t, wall + 0.12 + j * 0.23, z], [w * t, wall + 0.12 + j * 0.23, z], 0.12, '#94785d', 0.12, 8); }
  const out = w + 0.45, rise = peak - wall + 0.18, sl = Math.atan2(rise, out), sLen = Math.hypot(rise, out);
  for (const s of [-1, 1]) {
    b.box(M.bark, [s * out / 2, wall + 0.02 + rise / 2, zm], [sLen, 0.12, len + 0.9], '#5a4833', [0, 0, -s * sl]);
    for (let j = 0; j < 7; j++) for (let i = 0; i < 9; i++) { const t = 0.04 + j / 7.2, z = z0 + 0.42 - (i + r() * 0.7) / 9 * (len + 0.8); thatch([s * out * t, peak + 0.2 - t * rise, z], 0.8 + r() * 0.2, [Math.PI / 2 + sl * 0.75 + r() * 0.12, s * 1.57 + (r() - 0.5) * 0.5, 0]); }
    for (let i = 0; i < 6; i++) b.log(M.bark, [s * 0.05, peak + 0.24, z0 + 0.35 - i * (len + 0.7) / 5], [s * (out + 0.06), wall + 0.16, z0 + 0.35 - i * (len + 0.7) / 5], 0.035, WOOD);
    if (depth) b.box(M.snow, [s * out * 0.5, wall + 0.12 + rise / 2 + depth / 2, zm], [sLen * 0.98, depth, len + 0.82], SNOW, [0, 0, -s * sl]);
  }
  b.log(depth ? M.snow : M.bark, [0, peak + 0.22 + depth * 0.7, z0 + 0.46], [0, peak + 0.22 + depth * 0.7, z1 - 0.46], 0.09 + depth * 0.5, depth ? SNOW : WOOD);
  for (let i = 0; i < 26; i++) { const y = i * 0.14 - 0.2; for (const [x, z] of [[-0.2, -0.16], [0.2, -0.16], [0.2, 0.16], [-0.2, 0.16]]) stone(b, M.rock, i + (x > 0 ? 1 : 0) + (z > 0 ? 2 : 0), [w * 0.76 + x + (r() - 0.5) * 0.05, y, z1 + 1.35 + z], [0.42, 0.22, 0.38], ['#6a665f', '#7c766d', '#5a564f'][i % 3], [0, r() * 6, 0]); }
  tarpOver(b, M, L, done, out * 0.95, peak + 0.33, wall + 0.25, z0 + 0.2, z1 - 0.2, 1);
  lash(b, M, L, done, out, peak + 0.2, z0, z1);
}
function tri(w: number, h: number, z: number) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-w, -0.05, z, w, -0.05, z, 0, h, z], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 1]); return g; }
/** Your tarp stretched over the roof. */
function tarpOver(b: Build, M: CampMats, L: ShelterLook, done: boolean, w: number, top: number, low: number, z0: number, z1: number, back: number) {
  if (!done || !L.tarp) return;
  const g = new THREE.PlaneGeometry(1, 1, 12, 8), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = p.getX(i) * 2, v = p.getY(i) + 0.5, drop = 1 - (1 - v) * (1 - back); p.setXYZ(i, u * w, (low + (top - low) * (1 - Math.abs(u))) * drop + 0.06 + 0.03 * Math.sin(u * 9 + v * 7), z1 + v * (z0 - z1)); }
  g.computeVertexNormals(); b.add(M.cloth, g, '#2f5f86');
}
function lash(b: Build, M: CampMats, L: ShelterLook, done: boolean, w: number, top: number, z0: number, z1: number) {
  if (!done || !L.lashed) return;
  for (const z of [z0 - 0.25, z1 + 0.25]) for (const s of [-1, 1]) b.log(M.plain, [0, top + 0.12, z], [s * (w + 0.7), -0.05, z], 0.012, '#d5bb86').log(M.bark, [s * (w + 0.7), 0.2, z], [s * (w + 0.66), -0.2, z], 0.025, WOOD);
}
