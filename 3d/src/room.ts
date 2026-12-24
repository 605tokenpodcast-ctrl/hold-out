/**
 * The inside of a debris hut, an A-frame or a cabin, laid out from what you really have: your bedding,
 * the fire, the woodpile, food hung to dry, tools, comforts. You see it as an open doll's house: walls
 * between you and the camera aren't drawn. Looks only, as in the 2D game: the rules still have you
 * standing by the shelter.
 */
import * as THREE from 'three';
import type { Game } from '../../src/sim/game';
import type { Structure } from '../../src/sim/state';
import { darkness, dayOf, hourOf, snowCover } from '../../src/sim/climate';
import { coalStep, fireKey, fireLook, FIRE_SIZE, fireTier } from '../../src/game/fire-look';
import { frostLevel, roomAir, roomHeat, warmth, wetPatches } from '../../src/game/room-look';
import { Build, TIMBER, clamp, dispose, patch, rand, trs, type Grain } from './kit';
import { boughBed, campfire, type CampMats, duffMat, placeScan, stone, WEATHERED } from './camp';
import { bowAt, cards, cup, carvedMan, harmonica, journal, pan, rod, shovel, spear, spoon } from './things';
import { view } from '../../src/game/textures';
import { bowSaw, toolShape } from './figure';
import { Flame, PUFF, Puffs } from './fx';
import { gear, gearReady, type Gear, tool, toolsReady } from './gear';
import { PotUse, sootOf, sootyPot } from './pot';
import type { Textures } from './paint';

type V = [number, number, number];
type Kind = 'debris' | 'aframe' | 'cabin';
interface Plan { w: number; d: number; h: number; fire: V; bed: V; wood: V; food: V; tools: V; comfort: V }
const PLANS: Record<Kind, Plan> = {
  cabin: { w: 4.4, d: 4.0, h: 2.0, fire: [-1.35, 0, -1.2], bed: [1.35, 0, -0.75], wood: [-1.7, 0, 0.45], food: [0.1, 1.75, -1.6], tools: [2.05, 0, 0.9], comfort: [0.3, 0, 0.4] },
  aframe: { w: 3.2, d: 3.6, h: 2.3, fire: [0, 0, 0.55], bed: [0.1, 0, -1.0], wood: [-0.98, 0, 0.8], food: [0, 1.5, -1.0], tools: [1.02, 0, 0.4], comfort: [0.72, 0, 1.0] },
  debris: { w: 2.3, d: 3.0, h: 1.2, fire: [0, 0, 1.75], bed: [0.1, 0, -0.4], wood: [-0.72, 0, 0.75], food: [0, 0.85, 0.1], tools: [0.75, 0, 0.7], comfort: [-0.55, 0, 0.35] },
};

/** What a room's walls, roof and floor are made of, and its flames. One set lasts a run, so going in again, or putting on a log, has no shaders to make. */
export class RoomMats {
  readonly frost = { value: 0 }; readonly wet = { value: 0 };
  readonly wall: THREE.Material; readonly pack: THREE.Material; readonly bough: THREE.Material; readonly floor: THREE.Material;
  private flames: Flame[] = [];
  constructor(private tex: Textures) {
    const rime = { uniforms: { uFrost: this.frost, uDamp: this.wet }, pars: 'uniform float uFrost; uniform float uDamp;' };
    const frosted = 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.86, 0.95), uFrost * smoothstep(0.42, 0.75, vnoise(vWP.xz * 5.0 + vWP.y * 6.0) * 0.6 + vnoise(vWP.zx * 19.0 + vWP.y * 17.0) * 0.5));';
    this.wall = patch(new THREE.MeshLambertMaterial({ map: tex.timber, normalMap: tex.timberN, vertexColors: true, side: THREE.FrontSide }), { ...rime, key: 'room-wall', color: 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))) * vec3(1.04, 1.0, 0.94), 0.45);' + frosted }); // gone grey with smoke and age
    this.pack = duffMat(tex, 'room-pack', { ...rime, snow: false, color: frosted }); this.pack.side = THREE.FrontSide;
    // The boughs' undersides, dried brown by the fire.
    this.bough = patch(new THREE.MeshLambertMaterial({ map: tex.thatch, normalMap: tex.thatchN, vertexColors: true, side: THREE.FrontSide }), { ...rime, key: 'room-bough', color: frosted });
    this.floor = duffMat(tex, 'room-floor', { ...rime, snow: false, color: 'diffuseColor.rgb *= 1.0 - 0.6 * uDamp * smoothstep(0.55, 0.75, vnoise(vWP.xz * 1.6 + 9.0));' });
  }
  flame(i: number) { return this.flames[i] ??= new Flame(i + 1, this.tex.flame); }
  dispose() { this.wall.dispose(); this.pack.dispose(); this.bough.dispose(); this.floor.dispose(); for (const f of this.flames) f.dispose(); }
}

export class Room {
  readonly scene = new THREE.Scene();
  readonly pos = { x: 0, z: 0 };
  /** There's a flame in here. */
  burning = false;
  private plan: Plan; private kind: Kind;
  private shell: THREE.Group;
  private stuff = new THREE.Group();
  private key = ''; private come = '';
  private flames: Flame[] = []; private film: THREE.Texture | null;
  private smoke: Puffs; private sparks: Puffs;
  private fireLight = new THREE.PointLight(0xffb478, 0, 9, 1.6);
  private lamp = new THREE.PointLight(0xdfe8ff, 0, 5, 1.6);
  private day = new THREE.DirectionalLight(0xdfe9f5, 0);
  private hemi = new THREE.HemisphereLight(0xc6d4e6, 0x54432f, 0.5);
  private puffT = 0;
  /** Something's boiling or cooking (#160), and how sooty the pot is by now. */
  steaming = false; private boil = 0; private use = new PotUse();
  private soot() { return this.g.s.kit.includes('pot') ? sootOf(this.use.count(this.g.s)) : 0; }
  readonly spin: { yaw: number; pitch: number; dist: number };

  constructor(private g: Game, readonly st: Structure, private mats: CampMats, private tex: Textures, private own: RoomMats) {
    this.film = tex.flame; own.frost.value = 0;
    this.kind = st.type as Kind; const P = this.plan = PLANS[this.kind];
    this.pos.z = P.d / 2 - 0.35;
    this.spin = { yaw: 0.45, pitch: 0.72, dist: this.kind === 'debris' ? 4.6 : 6.6 };
    this.scene.background = new THREE.Color(0x07080a);
    this.shell = this.build(); this.scene.add(this.shell, this.stuff);
    const fog = { near: 50, far: 60, color: new THREE.Color(0) };
    this.smoke = new Puffs(90, tex.puff, fog); this.sparks = new Puffs(40, null, fog);
    this.fireLight.position.set(P.fire[0], 0.6, P.fire[2]);
    // three.js makes every shader again for another number of lights or shadows, or no haze: a second's stop on a slow laptop, the first time in. So a
    // room has just what the world has with its lamps lit (World3D), though in here that shadow, that haze and the last light do nothing.
    this.day.castShadow = true; this.day.shadow.intensity = 0; this.day.shadow.autoUpdate = false;
    this.scene.fog = new THREE.Fog(0, 1e4, 2e4);
    this.day.position.set(1.5, 2.6, P.d); this.scene.add(this.fireLight, this.lamp, this.day, this.hemi, new THREE.SpotLight(0, 0), this.smoke.points, this.sparks.points);
    this.refresh();
  }
  private fireOf(): Structure | null { const g = this.g; return g.s.structures.find((f) => f.type === 'campfire' && f.built && g.coverFor(f)?.id === this.st.id) ?? null; }

  /** Walls and roof with only their inward faces, the floor, and the poles. */
  private build(): THREE.Group {
    const b = new Build(), M = this.mats, { w, d, h } = this.plan, r = rand(this.st.id * 7 + 3);
    const W: Grain = { mat: this.own.wall, strip: TIMBER.wood, end: 1, ends: '#ffffff' }, K: Grain = { ...W, strip: TIMBER.bark, end: 0 }, tint = () => WEATHERED[Math.floor(r() * 5)];
    /** Packed duff over a four-cornered patch, lumpy by `lump` metres. */
    const face = (pts: V[], col: THREE.ColorRepresentation, lump = 0, mat = this.own.pack) => {
      const [a, q, c, e] = pts.map((p) => new THREE.Vector3(...p)), g = new THREE.PlaneGeometry(1, 1, 18, 10), p = g.attributes.position, t = new THREE.Vector3(), s = new THREE.Vector3(), n = new THREE.Vector3().subVectors(q, a).cross(new THREE.Vector3().subVectors(e, a)).normalize();
      for (let i = 0; i < p.count; i++) { const x = p.getX(i) + 0.5, y = p.getY(i) + 0.5; t.lerpVectors(a, q, x); s.lerpVectors(e, c, x); t.lerp(s, y).addScaledVector(n, -lump * (0.5 + 0.5 * Math.sin(x * 19 + y * 7) * Math.cos(y * 13 + x * 5))); p.setXYZ(i, t.x, t.y, t.z); }
      g.computeVertexNormals();
      if (mat !== this.own.pack) { const uv = g.attributes.uv, wide = a.distanceTo(q), high = a.distanceTo(e); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * wide / 1.5, uv.getY(i) * high / 1.5); }
      b.add(mat, g, col);
    };
    if (this.kind === 'cabin') {
      const o = 0.12;
      // A floor of split logs, flat side up, with the dark showing between.
      b.add(this.own.floor, new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), '#2a2018', new THREE.Matrix4().makeTranslation(0, -0.03, 0));
      for (let i = 0, n = 17; i < n; i++) { const pw = (w + 0.12) / n; b.plank(W, [-w / 2 - 0.06 + (i + 0.5) * pw, -0.02, -0.08 + (r() - 0.5) * 0.02], [pw * (0.93 + r() * 0.05), d + 0.16, 0.04], tint(), [Math.PI / 2 + (r() - 0.5) * 0.004, 0, 0]); }
      const course = (from: V, to: V) => { const t = 0.94 + r() * 0.12; b.log(W, from, to, 0.125 * t, tint(), 0.125 * (2 - t), 10); };
      for (let j = 0; j < 8; j++) course([-w / 2, 0.125 + j * 0.25, -d / 2 - o], [w / 2, 0.125 + j * 0.25, -d / 2 - o]);
      face([[-w / 2, 0, -d / 2 - o], [w / 2, 0, -d / 2 - o], [w / 2, h, -d / 2 - o], [-w / 2, h, -d / 2 - o]], '#5f5b38');
      const inward = (x: number, z: number, nx: number, nz: number, len: number) => {
        // Half-round courses: only the side toward the room, so the camera looks through from outside.
        const X = new THREE.Vector3(nx, 0, nz), Y = new THREE.Vector3(-nz, 0, nx), Z = new THREE.Vector3().crossVectors(X, Y);
        for (let j = 0; j < 8; j++) {
          const g = new THREE.CylinderGeometry(0.125, 0.125, len, 7, 1, true, 0, Math.PI), uv = g.attributes.uv, v = r(); for (let i = 0; i < uv.count; i++) uv.setY(i, v + uv.getY(i) * len * 0.63);
          b.add(W, g, tint(), new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(x - nx * 0.06, 0.125 + j * 0.25, z - nz * 0.06));
        }
        const m = new THREE.PlaneGeometry(len, h); b.add(this.own.pack, m, '#5f5b38', new THREE.Matrix4().makeBasis(Y.clone().negate(), new THREE.Vector3(0, 1, 0), X).setPosition(x - nx * 0.03, h / 2, z - nz * 0.03));
      };
      inward(-w / 2, 0, 1, 0, d); inward(w / 2, 0, -1, 0, d);
      const dw = 0.5, side = (w - dw * 2) / 2;
      inward(-dw - side / 2, d / 2, 0, -1, side); inward(dw + side / 2, d / 2, 0, -1, side);
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) b.log(K, [s * w / 2, h + 0.05, -d / 2 + i * d / 4], [0, h + 1.0, -d / 2 + i * d / 4], 0.055, '#a08a72', 0.045, 7);
      for (let j = 0; j < 4; j++) { const t = 1 - (j + 0.4) / 4; course([-w / 2 * t, h + 0.125 + j * 0.25, -d / 2 - o], [w / 2 * t, h + 0.125 + j * 0.25, -d / 2 - o]); }
      face([[-w / 2, h, -d / 2 - o], [w / 2, h, -d / 2 - o], [0.02, h + 1.05, -d / 2 - o], [-0.02, h + 1.05, -d / 2 - o]], '#5f5b38');
      // The hearth: a stone bay and its chimney, laid in clay.
      const F = this.plan.fire;
      if (M.gear) b.add(M.gear.stone, gear('hearth'), 0xffffff, trs([F[0], 0, F[2]]));
      else b.box(this.own.pack, [F[0], 1.05, F[2] - 0.62], [0.95, 2.1, 0.3], '#5f5243');
      if (!M.gear) for (let i = 0; i < 46; i++) { const y = (i % 12) * 0.17, k = Math.floor(i / 12), x = F[0] + [-0.55, 0.55, -0.25, 0.25][k], z = k > 1 ? F[2] - 0.52 : F[2] - 0.3; if (k < 2 && y > 1.0) continue; stone(b, M.rock, i, [x + (r() - 0.5) * 0.08, 0.08 + y, z], [0.46, 0.25, 0.44], ['#6a665f', '#7c766d', '#5a564f', '#77695a'][Math.floor(r() * 4)], [0, r() * 6, 0]); }
    } else {
      b.add(this.own.floor, new THREE.PlaneGeometry(w, d, 12, 12).rotateX(-Math.PI / 2), '#5c5145');
      const tex = this.tex, top = h, frame = this.kind === 'aframe', back = frame ? top : 0.35, mat = tex.thatch ? this.own.bough : this.own.pack, col = tex.thatch ? new THREE.Color(1.9, 1.25, 0.72) : '#a5834f';
      for (const s of [-1, 1]) {
        const lo: V[] = s < 0 ? [[-w / 2, 0, d / 2], [-w / 2, 0, -d / 2], [0, back, -d / 2], [0, top, d / 2]] : [[w / 2, 0, -d / 2], [w / 2, 0, d / 2], [0, top, d / 2], [0, back, -d / 2]];
        face(lo, col, 0.06, mat);
        for (let i = 0; i < 9; i++) { const t = i / 8, z = d / 2 - t * d, y = top + (back - top) * t; b.log(K, [s * w / 2 * 0.985, 0, z], [s * 0.02, y - 0.03, z + (r() - 0.5) * 0.08], 0.036, i % 3 ? '#a08a72' : '#b9a78f', 0.026, 6); }
        // Boughs poking through between the poles, tips down.
        if (!tex.thatch) for (let i = 0; i < (frame ? 46 : 22); i++) { const t = r(), u = 0.22 + r() * 0.7, y = (top + (back - top) * t) * u, x = s * w / 2 * (1 - u) * 1.0, c = 0.4 + r() * 0.35, brown = r() < 0.25; b.card(M.bough, [x, y, d / 2 - t * d], 0.42, 0.4, brown ? new THREE.Color(c * 1.4, c * 0.85, c * 0.45) : new THREE.Color(c, c, c * 0.85), [Math.PI - 0.12 - (frame ? 0.6 : 0.8), s * 1.57 + (r() - 0.5) * 0.7, 0]); }
      }
      b.log(K, [0, top - 0.02, d / 2], [0, back - 0.02, -d / 2], 0.05, '#a08a72', 0.045, 7);
      if (frame) face([[-w / 2, 0, -d / 2], [w / 2, 0, -d / 2], [0.02, top, -d / 2], [-0.02, top, -d / 2]], col, 0.05, mat);
    }
    // The corners keep some dark, and the smoke has browned the top.
    b.tone((x, y, z) => { const e = Math.min(w / 2 - Math.abs(x) + (this.kind === 'cabin' ? 0.1 : y * 0.5), d / 2 - Math.abs(z) + 0.1); return (0.55 + 0.45 * clamp(e / 0.35)) * (0.62 + 0.38 * clamp(1.6 - y * 0.55)); });
    const g = b.group(); g.traverse((o) => { o.castShadow = false; });
    return g;
  }

  /** Lays the room out again when what's in it has changed. */
  refresh() {
    const g = this.g, s = g.s, inv = s.inv, f = this.fireOf(), has = (k: string) => s.kit.includes(k), n = (k: string) => Math.min(6, Math.ceil(inv[k] ?? 0));
    const food = ['fish_raw', 'fish_cooked', 'fish_dried', 'meat_raw', 'meat_cooked', 'meat_dried', 'salted', 'fat', 'berries', 'mushrooms', 'roots', 'bannock', 'flour', 'trailmix', 'pemmican', 'bars'].map((k) => Math.min(3, Math.ceil(inv[k] ?? 0)));
    const key = [f ? fireKey(f.fuel, f.coals) : '-', Math.min(12, g.count('log')), Math.min(8, g.count('stick')), food.join(''), g.count('water') > 0, g.count('spear') > 0, g.count('snowshoes') > 0, g.count('cordage') > 0, g.count('firstaid') > 0, (s.carved ?? []).join(), this.soot(), gearReady() ? 'm' : '', toolsReady() ? 't' : ''].join('|');
    if (key === this.key) return;
    const come = `${gearReady()}${toolsReady()}`;
    if (this.come !== come && this.key) { dispose(this.shell); this.shell = this.build(); this.scene.add(this.shell); } // they came while you were in here
    this.key = key; this.come = come;
    for (const x of this.flames) x.mesh.removeFromParent(); this.flames = [];
    for (const c of [...this.stuff.children]) dispose(c);
    const M = this.mats, P = this.plan, b = new Build(), r = rand(this.st.id + 11), [bx, , bz] = P.bed, G = M.gear?.cool;
    if (f) {
      const fb = new Build(); campfire(fb, M, f); const o = fb.group(); o.position.set(P.fire[0], 0.02, P.fire[2]); o.scale.setScalar(0.92); this.stuff.add(o);
      if (f.fuel > 0) for (let i = 0; i < (this.film ? 2 : 3); i++) { const x = this.own.flame(i); x.mesh.position.set(P.fire[0] + [0, 0.13, -0.12][i], this.film ? 0.02 : 0.1, P.fire[2] + [0, 0.07, 0.05][i]); this.stuff.add(x.mesh); this.flames.push(x); }
    }
    // The bed: boughs, then whatever you brought to put on them.
    const L = 1.9, along = this.kind === 'aframe' ? 1.57 : 0;
    const bed = new Build();
    if (this.tex.thatch) boughBed(bed, M, 0.86, L + 0.12, this.st.id, 0.11);
    else for (let i = 0; i < 60; i++) { const c = 0.5 + r() * 0.35; bed.card(M.bough, [(r() - 0.5) * 0.75, 0.04 + r() * 0.05, (r() - 0.5) * L], 0.55, 0.55, new THREE.Color(c, c, c * 0.9), [1.35 + r() * 0.2, r() * 6, 0]); }
    if (has('groundsheet')) bed.box(M.cloth, [0, 0.11, 0], [0.98, 0.015, L + 0.05], '#3d5a49');
    const lift = has('pad') ? 0.155 : 0.11;
    if (G) {
      if (has('pad')) bed.add(G, gear('pad'), 0xffffff, trs([0, 0.115, 0]));
      if (has('bag')) bed.add(G, gear('bag'), 0xffffff, trs([0, lift, 0]));
      if (has('blanket')) bed.add(G, gear('blanket'), 0xffffff, trs([0, lift, 0], [0, 0, 0], [1, has('bag') ? 1 : 0.35, 1]));
    } else {
      if (has('pad')) bed.box(M.cloth, [0, 0.145, 0], [0.62, 0.06, L - 0.05], '#d8752a');
      if (has('bag')) bed.ball(M.cloth, [0, 0.23, 0.08], [0.36, 0.12, 0.86], '#27496d', [0, 0, 0], 16).ball(M.cloth, [0, 0.24, -0.78], [0.25, 0.1, 0.2], '#3c6a96', [0, 0, 0], 12);
      if (has('blanket')) bed.box(M.cloth, [0.02, has('bag') ? 0.33 : 0.17, 0.35], [0.86, 0.05, 1.05], '#8f2f2a').box(M.cloth, [0.02, has('bag') ? 0.337 : 0.177, 0.6], [0.87, 0.045, 0.1], '#e4d9c2');
    }
    const bo = bed.group(); bo.position.set(bx, 0, bz); bo.rotation.y = along; this.stuff.add(bo);
    // Wood, stacked against the wall.
    const logs = Math.min(12, g.count('log')), [wx, , wz] = P.wood;
    for (let i = 0; i < logs; i++) { const row = i < 5 ? 0 : i < 9 ? 1 : 2, k = i - [0, 5, 9][row]; b.log(M.bark, [wx - 0.18, 0.09 + row * 0.16, wz - 0.34 + k * 0.18 + row * 0.09], [wx + 0.28, 0.09 + row * 0.16, wz - 0.34 + k * 0.18 + row * 0.09], 0.085, '#a08b75', 0.08, 9); }
    for (let i = 0; i < Math.min(8, g.count('stick')); i++) b.log(M.bark, [wx - 0.1 + i * 0.03, 0.02, wz + 0.62 + (i % 3) * 0.04], [wx + 0.05 + i * 0.03, 0.55 + (i % 4) * 0.08, wz + 0.5], 0.014, '#7d6650', 0.01, 5);
    // Food on a line under the roof.
    const [fx, fy, fz] = P.food, items: [string, V, Gear][] = [];
    for (let i = 0; i < n('fish_raw') + n('fish_cooked'); i++) items.push(['#9fb0b3', [0.045, 0.15, 0.02], 'fishraw']);
    for (let i = 0; i < Math.min(5, Math.ceil(((inv.fish_dried ?? 0) + (inv.meat_dried ?? 0) + (inv.salted ?? 0)) / 900)); i++) items.push(['#9a5b38', [0.045, 0.15, 0.015], i % 2 === ((inv.fish_dried ?? 0) > 0 ? 0 : 1) || !((inv.meat_dried ?? 0) + (inv.salted ?? 0)) ? 'fishdry' : 'strip']);
    for (let i = 0; i < Math.min(4, n('meat_raw') + n('meat_cooked') + n('fat')); i++) items.push(['#7c241c', [0.06, 0.13, 0.03], 'joint']);
    if (items.length) { b.log(M.plain, [fx - 0.75, fy, fz], [fx + 0.75, fy, fz], 0.006, '#d5bb86', 0.006, 4); items.slice(0, 9).forEach(([c, sz, what], i, a) => G ? b.add(G, gear(what), 0xffffff, trs([fx - 0.62 + (i + 0.5) * 1.24 / a.length, fy, fz], [0, what === 'joint' || what === 'fishraw' ? i * 1.3 : 0, 0])) : b.ball(M.plain, [fx - 0.62 + (i + 0.5) * 1.24 / a.length, fy - 0.17, fz], sz, c, [0, i, 0], 8)); }
    // Tools lean by the wall.
    const [tx, , tz] = P.tools, lean = -Math.sign(tx) * 0.14; let k = 0;
    const slot = () => tz - 0.45 + k++ * 0.17;
    if (has('axe') || has('hatchet')) {
      const z = slot(), big = has('axe'), h = big ? 0.8 : 0.42; // head down, the handle against the wall
      b.add(M.tool ?? M.cut, M.tool ? tool(big ? 'axe' : 'hatchet') : toolShape(big ? 'axe' : 'hatchet', big ? 1.22 : 1.45, [0, 0, 0]), 0xffffff, new THREE.Matrix4().makeTranslation(tx + lean * 0.55, h * 0.5, z).multiply(new THREE.Matrix4().makeRotationZ(-lean * 1.4)).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)));
    }
    if (has('saw')) { const at = new THREE.Matrix4().makeTranslation(tx + lean, 0.72, slot()).multiply(new THREE.Matrix4().makeRotationZ(-lean * 1.4)).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)); if (M.tool) b.add(M.tool, tool('saw'), 0xffffff, at); else bowSaw(b, M.cut, at); } // on its nose against the wall
    if (has('bow')) { const z = slot(); bowAt(b, M, [tx + lean, 0.01, z], [tx + lean * 0.05, 1.24, z], [Math.sign(lean) * 0.96, 0, 0.28]); }
    if (has('line')) { const z = slot(); rod(b, M, [tx + lean, 0, z], [tx, 1.5, z]); }
    if (has('shovel')) { const z = slot(); shovel(b, M, [tx + lean, 0.02, z], [tx, 0.72, z], Math.sign(lean)); }
    if (g.count('spear') > 0) { const z = slot(); spear(b, M, [tx + lean, 0, z], [tx, 1.6, z]); }
    if (g.count('snowshoes') > 0) { const z = slot() + 0.06; for (const q of [0, 0.05]) if (G) b.add(G, gear('snowshoe'), 0xffffff, new THREE.Matrix4().makeTranslation(tx + lean + q, 0, z).multiply(new THREE.Matrix4().makeRotationZ(lean > 0 ? 0.16 : -0.16)).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2))); else b.ball(M.cut, [tx + lean * 0.5 + q, 0.4, z], [0.012, 0.4, 0.13], '#a88452', [0, 0, lean > 0 ? 0.18 : -0.18], 12); }
    // Odds and ends within reach.
    const [cx, , cz] = P.comfort;
    if (has('pot') && M.indoors) b.add(M.indoors, sootyPot(this.soot()), 0xffffff, trs([P.fire[0] + 0.62, 0.02, P.fire[2] + 0.3], [0, 0.7, 0]));
    else if (has('pot')) b.log(M.cut, [P.fire[0] + 0.62, 0.02, P.fire[2] + 0.3], [P.fire[0] + 0.62, 0.19, P.fire[2] + 0.3], 0.11, new THREE.Color(0x6b7278).lerp(new THREE.Color(0x1c1a19), this.soot() * 0.8), 0.115, 14).log(M.cut, [P.fire[0] + 0.62, 0.185, P.fire[2] + 0.3], [P.fire[0] + 0.62, 0.19, P.fire[2] + 0.3], 0.1, g.count('water') > 0 ? '#24404d' : '#1b1e21', 0.1, 14);
    if (has('pan')) pan(b, M, [P.fire[0] + 0.76, 0.012, P.fire[2] - 0.12], -0.35);
    if (has('journal')) journal(b, M, [cx, 0.004, cz], 0.4);
    if (has('harmonica')) harmonica(b, M, [cx + 0.27, 0.004, cz + 0.12], -0.5);
    if (has('cards')) cards(b, M, [cx - 0.2, 0.004, cz + 0.14], 0.7);
    if (g.count('firstaid') > 0 && M.indoors) placeScan(b, M.indoors, 'kit', [cx + 0.1, 0, cz - 0.28], 0.2, 0.55);
    else if (g.count('firstaid') > 0) b.box(M.cut, [cx + 0.1, 0.06, cz - 0.28], [0.22, 0.1, 0.15], '#c1272d').box(M.cut, [cx + 0.1, 0.112, cz - 0.28], [0.09, 0.005, 0.025], '#fff').box(M.cut, [cx + 0.1, 0.112, cz - 0.28], [0.025, 0.005, 0.09], '#fff');
    ['trailmix', 'pemmican', 'bars', 'flour', 'bannock'].filter((q) => (inv[q] ?? 0) > 0).forEach((_, i) => { const c = ['#b89a5e', '#7b4a2c', '#486a86', '#e2dccb', '#c89a5a'][i]; if (G) b.add(G, gear('sack'), c, trs([bx - 0.62, 0, bz + 0.35 + i * 0.2], [0, i * 2.1, 0])); else b.ball(M.cloth, [bx - 0.62, 0.09, bz + 0.35 + i * 0.2], [0.08, 0.1, 0.075], c, [0, 0, 0], 9); });
    if ((inv.berries ?? 0) + (inv.mushrooms ?? 0) + (inv.roots ?? 0) > 0) { if (M.indoors) placeScan(b, M.indoors, 'bowl', [cx - 0.3, 0, cz - 0.12], 1, 0.85); else b.log(M.cut, [cx - 0.3, 0.0, cz - 0.12], [cx - 0.3, 0.07, cz - 0.12], 0.09, '#a5814f', 0.12, 12); for (let i = 0; i < 26; i++) { const d = 0.062 * Math.sqrt((i + 0.4) / 26), k = 0.0085 + r() * 0.004; b.ball(M.cut, [cx - 0.3 + Math.cos(i * 2.4) * d, 0.078 + 0.014 * (1 - d / 0.062) + r() * 0.004, cz - 0.12 + Math.sin(i * 2.4) * d], [k, k * 0.95, k], ['#7d1418', '#9c1b1d', '#5e1016', '#8a2a20'][i % 4], [0, 0, 0], 6); } }
    const carved = s.carved ?? [];
    if (carved.includes('figure')) carvedMan(b, M, [cx + 0.35, 0, cz - 0.1], 0.5);
    if (carved.includes('spoon')) spoon(b, M, [cx + 0.05, 0.002, cz + 0.32], -0.15);
    if (carved.includes('cup')) cup(b, M, [cx + 0.42, 0, cz + 0.2], 0.8);
    if (carved.includes('pieces')) for (let i = 0; i < 6; i++) b.log(M.cut, [cx - 0.35 + (i % 3) * 0.05, 0, cz + 0.32 + (i > 2 ? 0.06 : 0)], [cx - 0.35 + (i % 3) * 0.05, 0.05, cz + 0.32 + (i > 2 ? 0.06 : 0)], 0.013, i % 2 ? '#c9a77a' : '#5b3d25', 0.009, 7);
    this.stuff.add(b.group());
  }

  /** Walks you round the room; true once you've gone out by the door. */
  walk(mx: number, mz: number, k: number, dt: number): boolean {
    const l = Math.hypot(mx, mz);
    if (!l) return false;
    const P = this.plan, v = 1.35 * k * dt / l; let x = this.pos.x + mx * v, z = this.pos.z + mz * v;
    const door = Math.abs(x) < 0.5;
    if (z > P.d / 2 - 0.25 && door && !(this.kind === 'debris' && this.fireOf() && z > P.d / 2 + 0.05)) { if (z > P.d / 2 + 0.1) return true; } else z = Math.min(z, P.d / 2 - 0.25);
    if (this.kind === 'debris' && z > P.d / 2 - 0.02) return true;
    z = Math.max(z, -P.d / 2 + (this.kind === 'debris' ? 0.9 : 0.3));
    const hw = P.w / 2 - (this.kind === 'cabin' ? 0.32 : this.kind === 'aframe' ? 0.85 : 0.7); x = clamp(x, -hw, hw);
    const [fx, , fz] = P.fire, d = Math.hypot(x - fx, z - fz);
    if (this.fireOf() && d < 0.62) { x = fx + (x - fx) / (d || 1) * 0.62; z = fz + (z - fz) / (d || 1) * 0.62; }
    this.pos.x = x; this.pos.z = z;
    return false;
  }
  /** Fills in the air (°F) you breathe in here, for your breath. */
  air = 40;
  /** How dark it is outside, 0..1, by the clock: the sky itself isn't kept up while you're in here. */
  dark = 0;

  update(dt: number) {
    const g = this.g, f = this.fireOf(), heat = roomHeat(g, this.st), warm = warmth(heat), dark = this.dark = darkness(dayOf(g.s.minute), hourOf(g.s.minute)), t = performance.now();
    this.refresh();
    this.air = roomAir(g.air, warm);
    const want = frostLevel(heat, g.air); this.own.frost.value += clamp(want - this.own.frost.value, -dt * 0.12, dt * 0.5); this.own.wet.value = this.kind === 'cabin' ? 0 : wetPatches(g.groundDamp(this.st)) / 3;
    const L = fireLook(f?.fuel ?? 0, f?.coals), burning = this.burning = !!f && f.fuel > 0;
    if (burning) { const k = FIRE_SIZE[fireTier(f!.fuel)] * 0.8; if (this.film) { this.flames[0]?.set(0.82 * k, 1.2 * k, 1); this.flames[1]?.set(0.62 * k, 0.85 * k, 0.85); } else { this.flames[0]?.set(0.95 * k, 1.25 * k, 1); this.flames[1]?.set(0.65 * k, 0.9 * k, 0.9); this.flames[2]?.set(0.6 * k, 0.75 * k, 0.9); } }
    const fl = 1 + (Math.sin(t / 90) * 0.05 + Math.sin(t / 37) * 0.03 + Math.random() * 0.03) * (1 + 2 * L.flicker);
    this.fireLight.color.set(burning ? 0xffb478 : 0xff5a24); this.fireLight.intensity = (burning ? 17 * L.a : f && coalStep(f.coals) ? 2.2 * L.a : 0) * fl;
    const snow = snowCover(g.season);
    this.day.intensity = (1 - dark) * (1.1 + 0.4 * snow); this.hemi.intensity = 0.34 + (1 - dark) * 0.6; this.hemi.color.set(this.own.frost.value > 0.3 ? 0xa9c2e6 : 0xc6d4e6);
    this.lamp.intensity = dark > 0.3 && !burning ? dark * 5 : 0; this.lamp.position.set(this.pos.x, 1.6, this.pos.z);
    if (L.smokeEvery && this.kind !== 'cabin') { this.puffT += dt * 1000; if (this.puffT > L.smokeEvery) { this.puffT = 0; const [x, , z] = this.plan.fire; this.smoke.add(x, 0.6, z, (Math.random() - 0.5) * 0.1, 0.5, (Math.random() - 0.5) * 0.1, 3, 0.2, 1.1, L.smokeA * 0.8, [0.5, 0.48, 0.46], 0, PUFF.smoke); if (burning && Math.random() < 0.4) this.sparks.add(x, 0.4, z, (Math.random() - 0.5) * 0.5, 1.2, (Math.random() - 0.5) * 0.5, 0.8, 0.03, 0.01, 1, [1, 0.6, 0.2], 0.4); } }
    if (this.steaming) { // off the pot, or off the fire if that's all there is
      const [x, , z] = this.plan.fire, pot = this.g.s.kit.includes('pot');
      this.boil += dt * 11 * (view.dpr === 1 && view.canBeSharp ? 0.5 : 1);
      for (; this.boil > 1; this.boil--) this.smoke.add(x + (pot ? 0.62 : 0) + (Math.random() - 0.5) * 0.1, pot ? 0.24 : 0.5, z + (pot ? 0.3 : 0) + (Math.random() - 0.5) * 0.1, (Math.random() - 0.5) * 0.06, 0.4 + Math.random() * 0.2, (Math.random() - 0.5) * 0.06, 1.7, 0.08, 0.5, 0.6, [0.9, 0.9, 0.88], 0, PUFF.wisp);
    }
    this.smoke.update(dt, 0); this.sparks.update(dt, 0);
  }
  camera(cam: THREE.PerspectiveCamera, aspect: number) {
    const s = this.spin, far = s.dist * (aspect < 1 ? clamp(0.5 / aspect + 0.4, 1, 1.5) : 0.92), y = this.plan.h * 0.3;
    cam.position.set(-Math.sin(s.yaw) * Math.cos(s.pitch) * far, y + Math.sin(s.pitch) * far, Math.cos(s.yaw) * Math.cos(s.pitch) * far);
    cam.lookAt(0, y, 0);
  }
  setPx(px: number) { this.smoke.px.value = this.sparks.px.value = px; }
  dispose() {
    for (const f of this.flames) f.mesh.removeFromParent(); dispose(this.shell); dispose(this.stuff); this.smoke.dispose(); this.sparks.dispose(); this.fireLight.dispose(); this.day.dispose();
  }
}
