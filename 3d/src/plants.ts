/**
 * Everything that grows or lies about: spruce, birch, snags, deadfall, bushes, mushrooms, rocks,
 * cattails, moss and grass. Each thing in the map's own object list is drawn from its amount left and
 * the season, near ones in full and far ones as pictures baked from the same models.
 */
import * as THREE from 'three';
import type { Game } from '../../src/sim/game';
import { Tile, dampOf, type WorldObject } from '../../src/sim/world';
import { hashXY } from '../../src/game/art/noise';
import { mossClump, mossShowing } from '../../src/game/art/moss';
import { groundLookFor } from '../../src/game/art/ground';
import { Build, S, U, clamp, patch, rand, type Patch } from './kit';
import type { Land } from './land';
import type { Textures } from './paint';

type V = [number, number, number];
/** One drawn thing: its place in metres, size and turn. */
export interface Spot { o: WorldObject; x: number; y: number; z: number; s: number; r: number; tint: number }
interface Kind { near: { geo: THREE.BufferGeometry; mat: THREE.Material; shadow: boolean }[]; far?: { mesh: THREE.InstancedMesh; w: number; h: number; rt: THREE.WebGLRenderTarget }; meshes: THREE.InstancedMesh[]; n: number }

/** Tiles drawn in full, and as far pictures. */
export const REACH = { near: 17, far: 62 };
const SMALL_REACH = 26;

export const isTree = (t: string) => t === 'spruce' || t === 'birch' || t === 'snag';

export class Plants {
  readonly group = new THREE.Group();
  readonly spots = new Map<number, Spot>();
  private kinds = new Map<string, Kind>();
  private mats: Record<string, THREE.Material>;
  private cells = new Map<number, Spot[]>();
  private key = '';
  private lookKey = '';
  private baked = '';
  private grass: THREE.InstancedMesh;
  private moss: THREE.InstancedMesh;
  /** Things standing under a shelter you built: not drawn, and not in your way. */
  hidden = new Set<number>();
  private falling: { g: THREE.Group; t: number; ax: number; az: number }[] = [];
  reach = REACH.far;

  constructor(private g: Game, private land: Land, private tex: Textures) {
    const lam = (o: THREE.MeshLambertMaterialParameters, p: Omit<Patch, 'key'> & { key: string }) => patch(new THREE.MeshLambertMaterial({ vertexColors: true, ...o }), p);
    const card = { alphaTest: 0.42, side: THREE.DoubleSide };
    this.mats = {
      bark: lam({ map: tex.bark }, { key: 'bark', sway: 0.0009, snow: true, cut: true }),
      birch: lam({ map: tex.birch }, { key: 'birch', sway: 0.0009, cut: true }),
      bough: lam({ map: tex.bough, ...card }, { key: 'bough', sway: 0.0012, snow: true, hold: 0.5, cut: true, soft: true }),
      leaves: lam({ map: tex.leaves, ...card }, { key: 'leaves', sway: 0.0012, cut: true, soft: true }),
      twigs: lam({ map: tex.twigs, ...card }, { key: 'twigs', sway: 0.0012, cut: true, soft: true, color: 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.8, 0.86), max(uRime * 0.7, smoothstep(0.4, 1.0, uSnow) * 0.35));' }),
      grass: lam({ map: tex.grass, ...card }, { key: 'grass', sway: 0.05, soft: true, color: 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.85, 0.9), clamp(uSnow * 0.5 + uRime * 0.5, 0.0, 0.8));' }),
      cattail: lam({ map: tex.cattail, ...card }, { key: 'cattail', sway: 0.03, soft: true }),
      plain: lam({}, { key: 'plain', snow: true }),
      rock: lam({}, { key: 'rock', snow: true, cut: true, color: '{ float n = vnoise(vWP.xz * 5.0 + vWP.y * 7.0) * 0.6 + vnoise(vWP.xz * 17.0 + vWP.y * 13.0) * 0.4; diffuseColor.rgb *= 0.65 + n * 0.7; }' }),
    };
    this.make();
    const w = g.world;
    for (const o of w.objects) {
      const h = hashXY(o.x, o.y, o.id), k = 0.27;
      const x = o.x + 0.5 + ((h & 15) / 15 - 0.5) * 2 * k, z = o.y + 0.5 + (((h >>> 4) & 15) / 15 - 0.5) * 2 * k;
      const s = isTree(o.type) ? 0.74 + (((h >>> 8) & 31) / 31) * 0.52 : 0.85 + (((h >>> 8) & 31) / 31) * 0.35;
      const sp: Spot = { o, x: x * S, z: z * S, y: land.relief.at(x, z) - 0.05, s, r: ((h >>> 13) & 63) / 63 * 6.283, tint: ((h >>> 20) & 31) / 31 };
      if (o.type === 'cattail') sp.y = Math.max(sp.y, -0.35);
      this.spots.set(o.id, sp);
      const c = this.cell(o.x, o.y), list = this.cells.get(c);
      if (list) list.push(sp); else this.cells.set(c, [sp]);
    }
    const gb = new Build();
    for (let i = 0; i < 3; i++) gb.card(this.mats.grass, [Math.cos(i * 2.1) * 0.15, -0.04, Math.sin(i * 2.1) * 0.15], 0.8, 0.46, 0xffffff, [0, i * 1.05, 0]);
    this.grass = this.inst(upNormals(gb.geo(this.mats.grass)), this.mats.grass, 1500, false);
    const mb = new Build();
    for (let i = 0; i < 7; i++) mb.ball(this.mats.plain, [Math.cos(i * 2.4) * 0.5 * (i / 7), 0, Math.sin(i * 2.4) * 0.5 * (i / 7)], [0.3, 0.13 + 0.05 * (i % 3), 0.28], i % 2 ? '#4d6b2a' : '#5f7d33', [0, 0, 0], 7);
    this.moss = this.inst(mb.geo(this.mats.plain), this.mats.plain, 300, false);
  }

  private cell(x: number, y: number) { return (y >> 3) * 64 + (x >> 3); }

  private inst(geo: THREE.BufferGeometry, mat: THREE.Material, n: number, cast: boolean) {
    const m = new THREE.InstancedMesh(geo, mat, n);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.setColorAt(0, new THREE.Color(1, 1, 1));
    m.frustumCulled = false; m.castShadow = cast; m.receiveShadow = true; m.count = 0;
    this.group.add(m);
    return m;
  }

  private kind(name: string, max: number, parts: [Build, string, boolean?][], far?: { w: number; h: number; max: number }) {
    const near = parts.map(([b, m, shadow = true]) => ({ geo: b.geo(this.mats[m]), mat: this.mats[m], shadow }));
    for (const p of near) if (p.mat === this.mats.bough || p.mat === this.mats.leaves || p.mat === this.mats.twigs) domeNormals(p.geo);
    const k: Kind = { near, meshes: near.map((p) => this.inst(p.geo, p.mat, max, p.shadow)), n: 0 };
    if (far) {
      const rt = new THREE.WebGLRenderTarget(192, 384, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4 });
      const b = new Build(), mat = patch(new THREE.MeshLambertMaterial({ map: rt.texture, alphaTest: 0.38, side: THREE.DoubleSide }), { key: 'far', soft: true, cut: true });
      for (let i = 0; i < 2; i++) b.card(mat, [0, 0, 0], far.w, far.h, 0xffffff, [0, i * Math.PI / 2, 0]);
      k.far = { mesh: this.inst(domeNormals(b.geo(mat)), mat, far.max, false), ...far, rt };
    }
    this.kinds.set(name, k);
  }

  /** The models. */
  private make() {
    const M = this.mats, r = rand(41);
    for (let v = 0; v < 2; v++) {
      const wood = new Build(), leaf = new Build(), H = 9;
      wood.log(M.bark, [0, -0.3, 0], [0, H * 0.96, 0], 0.17, '#8a7462', 0.02, 8);
      const tiers = v ? 13 : 15;
      for (let i = 0; i < tiers; i++) {
        const f = i / (tiers - 1), y = H * (0.1 + 0.86 * f), reach = (v ? 1.75 : 2.0) * Math.pow(1 - f, 0.82) + 0.28, n = f > 0.8 ? 4 : f > 0.45 ? 5 : 6;
        for (let k = 0; k < n; k++) {
          const a = (k / n) * 6.283 + i * 1.9 + (r() - 0.5) * 0.5, l = reach * (0.82 + r() * 0.36), drop = 1.72 + (1 - f) * 0.2 + (r() - 0.5) * 0.2, c = 0.72 + 0.4 * f + (r() - 0.5) * 0.22;
          // The bough's stem is at the trunk, its tip out and a little down.
          leaf.card(M.bough, [Math.sin(a) * 0.05, y, Math.cos(a) * 0.05], l * 1.02, l * 1.08, new THREE.Color(c, c, c), [drop, a, 0]);
        }
      }
      leaf.card(M.bough, [0, H * 0.9, 0], 0.6, 1.0, 0xffffff, [0, 0, 0]).card(M.bough, [0, H * 0.9, 0], 0.6, 1.0, 0xffffff, [0, 1.57, 0]);
      this.kind(`spruce${v}`, 420, [[wood, 'bark'], [leaf, 'bough']], { w: 4.6, h: 9.9, max: 3400 });
    }
    // Birch: a pale leaning trunk, rising limbs, and leaves that thin out with the season.
    const wood = new Build(), twig = new Build(), full = new Build(), thin = new Build();
    const trunk: V[] = [[0, -0.3, 0], [0.08, 2.4, 0.03], [-0.05, 4.8, 0.1], [0.06, 7.6, 0]];
    for (let i = 0; i < 3; i++) wood.log(M.birch, trunk[i], trunk[i + 1], [0.13, 0.1, 0.065][i], 0xffffff, [0.1, 0.065, 0.02][i], 8);
    for (let i = 0; i < 13; i++) {
      const y = 2.5 + i * 0.4, a = i * 2.4, l = 1.5 * (1 - Math.abs(i - 4) / 14), e: V = [Math.sin(a) * l, y + l * 0.85, Math.cos(a) * l];
      wood.log(M.birch, [0, y, 0.04], e, 0.032, '#b9ab9d', 0.012, 5);
      twig.card(M.twigs, [Math.sin(a) * l * 0.45, y + l * 0.35, Math.cos(a) * l * 0.45], 1.3, 1.5, 0xffffff, [0.55, a, 0]);
      for (let k = 0; k < 4; k++) {
        const c = new THREE.Color().setHSL(0.105 + r() * 0.035, 0.85, 0.42 + r() * 0.16), at: V = [e[0] * (0.55 + r() * 0.6) + (r() - 0.5) * 0.7, e[1] - 0.7 + r() * 0.9, e[2] * (0.55 + r() * 0.6) + (r() - 0.5) * 0.7];
        const b = k === 0 ? [thin, full] : [full];
        const rot: V = [r() * 3, r() * 6, r() * 3], sz = 1.05 + r() * 0.5;
        for (const t of b) t.card(M.leaves, at, sz, sz, c, rot);
      }
    }
    const f = { w: 4.4, h: 9, max: 1400 };
    this.kind('birch_full', 200, [[wood, 'birch'], [full, 'leaves']], f);
    this.kind('birch_thin', 200, [[wood, 'birch'], [twig, 'twigs'], [thin, 'leaves']], f);
    this.kind('birch_bare', 200, [[wood, 'birch'], [twig, 'twigs']], f);
    const snag = new Build();
    snag.log(M.bark, [0, -0.3, 0], [0.15, 4.2, 0.1], 0.17, '#b5aca2', 0.1).log(M.bark, [0.15, 4.2, 0.1], [0.05, 6.4, 0.3], 0.1, '#b5aca2', 0.03);
    for (let i = 0; i < 9; i++) { const y = 1.6 + i * 0.48, a = i * 2.4, l = 0.35 + r() * 0.9; snag.log(M.bark, [0.1, y, 0.06], [Math.sin(a) * l, y + 0.15 - r() * 0.35, Math.cos(a) * l], 0.035, '#a79d92', 0.01, 5); }
    this.kind('snag', 60, [[snag, 'bark']], { w: 2.6, h: 6.8, max: 200 });
    const stump = new Build();
    stump.log(M.bark, [0, -0.2, 0], [0, 0.38, 0], 0.22, '#86715f', 0.18, 9).ball(M.bark, [0, 0.385, 0], [0.18, 0.012, 0.18], '#e0c79b', [0, 0, 0], 9);
    this.kind('stump', 400, [[stump, 'bark']]);
    const dead = new Build();
    dead.log(M.bark, [-1.15, 0.13, 0.1], [1.2, 0.2, -0.18], 0.15, '#93836f', 0.1).log(M.bark, [-0.7, 0.32, -0.45], [0.75, 0.14, 0.62], 0.1, '#a08f7a', 0.06).log(M.bark, [-0.2, 0.1, 0.5], [1.0, 0.1, 0.55], 0.06, '#8a7a68', 0.04)
      .log(M.bark, [0.3, 0.2, 0], [0.75, 0.8, -0.35], 0.035, '#85745f', 0.01, 5).log(M.bark, [-0.6, 0.2, 0.1], [-0.85, 0.75, 0.3], 0.03, '#85745f', 0.01, 5);
    this.kind('deadfall', 300, [[dead, 'bark']]);
    for (const [name, hue, mat, berries] of [['bush_autumn', 0.01, 'leaves', 1], ['bush_berries', 0.03, 'twigs', 1], ['bush_bare', 0.03, 'twigs', 0]] as const) {
      const b = new Build(), red = new Build();
      for (let i = 0; i < 7; i++) b.card(M[mat], [(r() - 0.5) * 0.5, mat === 'leaves' ? -0.05 : 0, (r() - 0.5) * 0.5], 0.95, 0.95, mat === 'leaves' ? new THREE.Color().setHSL(hue + r() * 0.05, 0.75, 0.27 + r() * 0.12) : 0xffffff, [(r() - 0.5) * 0.7, i * 0.9, 0]);
      if (berries) for (let i = 0; i < 16; i++) red.ball(M.plain, [(r() - 0.5) * 0.9, 0.25 + r() * 0.55, (r() - 0.5) * 0.9], [0.032, 0.032, 0.032], '#c4161c', [0, 0, 0], 5);
      this.kind(name, 260, berries ? [[b, mat], [red, 'plain', false]] : [[b, mat]]);
    }
    const mush = new Build();
    for (let i = 0; i < 5; i++) { const x = (r() - 0.5) * 0.7, z = (r() - 0.5) * 0.7, h = 0.09 + r() * 0.12; mush.log(M.plain, [x, -0.03, z], [x, h, z], 0.022, '#e8dcc4', 0.018, 6).ball(M.plain, [x, h, z], [0.075 + r() * 0.04, 0.045, 0.085], i % 2 ? '#a9652e' : '#c08343', [0, 0, 0], 8); }
    this.kind('mushroom', 120, [[mush, 'plain', false]]);
    const rocks = new Build();
    rocks.ball(M.rock, [0.1, 0.18, 0], [0.62, 0.46, 0.52], '#827e77', [0, 0.4, 0.1], 11, 0.13, 3).ball(M.rock, [-0.58, 0.1, 0.34], [0.36, 0.28, 0.32], '#8c877e', [0, 1, 0], 9, 0.14, 7).ball(M.rock, [0.55, 0.06, 0.52], [0.26, 0.2, 0.24], '#76726c', [0, 2, 0], 8, 0.14, 9).ball(M.rock, [-0.2, 0.04, -0.55], [0.22, 0.17, 0.2], '#8a857d', [0, 0, 0], 8, 0.1, 5);
    this.kind('rocks', 260, [[rocks, 'rock']]);
    const cat = new Build();
    for (let i = 0; i < 4; i++) cat.card(M.cattail, [(r() - 0.5) * 0.7, -0.1, (r() - 0.5) * 0.7], 0.95, 1.75 + r() * 0.3, 0xffffff, [0, i * 0.8, 0]);
    this.kind('cattail', 160, [[{ geo: () => upNormals(cat.geo(M.cattail)) } as unknown as Build, 'cattail']]);
  }

  /** Which model a thing shows now, or null for nothing (as the 2D game's objTexture and refreshObject). */
  private modelOf(sp: Spot, day: number, runDay: number): string | null {
    const o = sp.o, left = this.g.amountOf(o);
    switch (o.type) {
      case 'spruce': return left <= 0 ? 'stump' : `spruce${sp.tint > 0.5 ? 1 : 0}`;
      case 'birch': return left <= 0 ? 'stump' : day > 9 ? 'birch_bare' : day > 4 ? 'birch_thin' : 'birch_full';
      case 'snag': return left <= 0 ? 'stump' : 'snag';
      case 'bush': return day > 15 || left <= 0 ? 'bush_bare' : day > 7 ? 'bush_berries' : 'bush_autumn';
      case 'cattail': return left <= 0 ? null : 'cattail';
      case 'mushroom': return left <= 0 || runDay > 14 ? null : 'mushroom';
      default: return left <= 0 ? null : o.type;
    }
  }

  /** Bakes the far pictures again when the snow or frost on them has changed. */
  bake(renderer: THREE.WebGLRenderer) {
    const key = `${Math.round(U.snow.value * 10)}|${Math.round(U.rime.value * 5)}`;
    if (key === this.baked) return;
    this.baked = key;
    const scene = new THREE.Scene(), was = renderer.getRenderTarget(), tone = renderer.toneMapping, shadows = renderer.shadowMap.enabled, wind = U.wind.value;
    const color = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
    const amb = new THREE.HemisphereLight(0xffffff, 0x8a8a8a, Math.PI);
    renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = false;
    U.cut.value = 0; U.wind.value = 0;
    for (const [name, k] of this.kinds) {
      if (!k.far) continue;
      scene.clear(); scene.add(amb);
      for (const p of k.near) scene.add(new THREE.Mesh(p.geo, p.mat));
      const cam = new THREE.OrthographicCamera(-k.far.w / 2, k.far.w / 2, k.far.h, 0, 0.1, 30);
      cam.position.set(0, 0, 12);
      renderer.setClearColor(name.startsWith('spruce') ? (U.snow.value > 0.5 ? 0x8a98a0 : 0x1c2a16) : name === 'birch_full' ? 0x9a6a12 : 0x6a6058, 0);
      renderer.setRenderTarget(k.far.rt); renderer.clear(); renderer.render(scene, cam);
    }
    renderer.setRenderTarget(was); renderer.setClearColor(color, alpha);
    renderer.toneMapping = tone; renderer.shadowMap.enabled = shadows; U.cut.value = 1; U.wind.value = wind;
  }

  /** Something was picked, cut or built on: draw it all again next frame. */
  touch() { this.key = ''; }

  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private p = new THREE.Vector3();
  private sc = new THREE.Vector3();
  private c = new THREE.Color();
  private up = new THREE.Vector3(0, 1, 0);

  /** Picks what to draw round the player (tiles) and the way the camera looks. */
  update(px: number, py: number, yaw: number, dt: number) {
    this.fallStep(dt);
    const g = this.g, look = `${g.season}|${Math.round(U.snow.value * 20)}`;
    if (look !== this.lookKey) { this.lookKey = look; this.key = ''; }
    const key = `${Math.round(px / 1.5)},${Math.round(py / 1.5)},${Math.round(yaw / 0.35)},${this.reach}`;
    if (key === this.key) return;
    this.key = key;
    for (const k of this.kinds.values()) { for (const m of k.meshes) m.count = 0; if (k.far) k.far.mesh.count = 0; }
    const R = this.reach, day = g.season, runDay = g.day, fx = Math.sin(yaw), fy = -Math.cos(yaw);
    const x0 = Math.floor((px - R) / 8), x1 = Math.floor((px + R) / 8), y0 = Math.floor((py - R) / 8), y1 = Math.floor((py + R) / 8);
    for (let cy = Math.max(0, y0); cy <= y1; cy++) for (let cx = Math.max(0, x0); cx <= x1; cx++) {
      // Whole blocks well behind the camera aren't drawn.
      const bx = cx * 8 + 4 - px, by = cy * 8 + 4 - py;
      if (Math.hypot(bx, by) > 24 && bx * fx + by * fy < -6) continue;
      for (const sp of this.cells.get(cy * 64 + cx) ?? []) {
        if (this.hidden.has(sp.o.id)) continue;
        const d = Math.hypot(sp.o.x + 0.5 - px, sp.o.y + 0.5 - py);
        const tree = isTree(sp.o.type);
        if (d > (tree ? R : SMALL_REACH)) continue;
        const name = this.modelOf(sp, day, runDay);
        if (!name) continue;
        const k = this.kinds.get(name)!;
        const far = k.far && d > REACH.near;
        this.q.setFromAxisAngle(this.up, sp.r);
        this.m.compose(this.p.set(sp.x, sp.y, sp.z), this.q, this.sc.setScalar(sp.s));
        const v = tree ? 0.78 + sp.tint * 0.4 : 0.9 + sp.tint * 0.2;
        this.c.setRGB(v, v * (tree ? 0.97 + sp.tint * 0.05 : 1), v);
        if (far) put(k.far!.mesh, this.m, this.c);
        else for (const m of k.meshes) put(m, this.m, this.c);
      }
    }
    this.scatter(px, py);
    for (const m of this.group.children) if ((m as THREE.InstancedMesh).isInstancedMesh) { const i = m as THREE.InstancedMesh; i.instanceMatrix.needsUpdate = true; i.instanceColor!.needsUpdate = true; i.visible = i.count > 0; }
  }

  /** Grass in the open and moss on the forest floor, close round you. */
  private scatter(px: number, py: number) {
    const g = this.g, w = g.world, R = 15, snow = U.snow.value;
    this.grass.count = 0; this.moss.count = 0;
    const tall = clamp(1 - snow * 0.75), day = g.season, mossK = mossShowing(groundLookFor(g.season).snow);
    const straw = clamp((day - 1) / 12);
    for (let y = Math.floor(py - R); y <= py + R; y++) for (let x = Math.floor(px - R); x <= px + R; x++) {
      if (!g.inBounds(x, y) || Math.hypot(x + 0.5 - px, y + 0.5 - py) > R) continue;
      // Thick in some places, thin in others, so it doesn't stand in squares.
      const t = g.tileAt(x, y), lush = 0.5 + 0.5 * Math.sin(x * 0.9 + 1.7 * Math.sin(y * 0.6)) * Math.cos(y * 0.8 + x * 0.3), n = t === Tile.Meadow ? 3 + Math.round(lush * 6) : t === Tile.Bog ? 4 : t === Tile.Forest ? 1 : 0;
      for (let i = 0; i < n; i++) {
        const h = hashXY(x, y, 900 + i);
        if (t === Tile.Forest && h % 3) continue;
        const gx = x + (h & 255) / 255, gy = y + ((h >>> 8) & 255) / 255, s = (0.6 + ((h >>> 16) & 63) / 63 * 0.8) * (0.35 + tall * 0.65);
        this.q.setFromAxisAngle(this.up, (h >>> 22) / 163);
        this.m.compose(this.p.set(gx * S, this.land.relief.at(gx, gy) - 0.02, gy * S), this.q, this.sc.set(s, s, s));
        const v = 0.5 + ((h >>> 5) & 63) / 63 * 0.35;
        if (t === Tile.Bog) this.c.setRGB(v * 0.55, v * 0.45, v * 0.22);
        else this.c.setRGB(v * (0.55 + 0.35 * straw), v * (0.62 + 0.02 * straw), v * 0.26);
        put(this.grass, this.m, this.c);
      }
      if (mossK > 0.15) {
        const c = mossClump(w.tiles, w.w, w.h, w.seed, x, y, dampOf((a, b) => g.tileAt(a, b), x, y));
        if (c) {
          this.q.setFromAxisAngle(this.up, c.x * 9);
          this.m.compose(this.p.set(c.x * S, this.land.relief.at(c.x, c.y) - 0.03, c.y * S), this.q, this.sc.set(c.r * S * 1.5, mossK, c.r * S * 1.3));
          put(this.moss, this.m, this.c.setRGB(1, 1, 1));
        }
      }
    }
  }

  /** The felled tree goes over, away from you, and settles into the brush. */
  fell(o: WorldObject, fromX: number, fromZ: number) {
    const sp = this.spots.get(o.id);
    if (!sp) return;
    const day = this.g.season, name = o.type === 'spruce' ? `spruce${sp.tint > 0.5 ? 1 : 0}` : o.type === 'snag' ? 'snag' : day > 9 ? 'birch_bare' : day > 4 ? 'birch_thin' : 'birch_full';
    const g = new THREE.Group();
    for (const p of this.kinds.get(name)!.near) { const m = new THREE.Mesh(p.geo, p.mat); m.castShadow = true; g.add(m); }
    g.position.set(sp.x, sp.y + 0.3, sp.z); g.scale.setScalar(sp.s);
    const dx = sp.x - fromX, dz = sp.z - fromZ, l = Math.hypot(dx, dz) || 1;
    this.group.add(g);
    this.falling.push({ g, t: 0, ax: dz / l, az: -dx / l });
  }
  private fallStep(dt: number) {
    for (const f of [...this.falling]) {
      f.t += dt;
      const a = Math.min(1.5, 1.5 * Math.pow(Math.min(1, f.t / 1.3), 2.6)) + (f.t > 1.3 ? Math.sin((f.t - 1.3) * 16) * 0.03 * Math.exp(-(f.t - 1.3) * 6) : 0);
      f.g.quaternion.setFromAxisAngle(this.p.set(f.ax, 0, f.az), a);
      if (f.t > 2.4) f.g.position.y -= dt * 1.1;
      if (f.t > 4) { this.group.remove(f.g); this.falling.splice(this.falling.indexOf(f), 1); }
    }
  }

  dispose() {
    for (const k of this.kinds.values()) { for (const m of k.meshes) { m.geometry.dispose(); m.dispose(); } if (k.far) { k.far.mesh.geometry.dispose(); (k.far.mesh.material as THREE.Material).dispose(); k.far.mesh.dispose(); k.far.rt.dispose(); } }
    for (const m of [this.grass, this.moss]) { m.geometry.dispose(); m.dispose(); }
    for (const m of Object.values(this.mats)) m.dispose();
  }
}

function put(m: THREE.InstancedMesh, at: THREE.Matrix4, c: THREE.Color) {
  if (m.count >= m.instanceMatrix.count) return;
  m.setMatrixAt(m.count, at); m.setColorAt(m.count, c); m.count++;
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
