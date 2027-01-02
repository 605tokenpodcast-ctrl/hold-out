/** Snow that's pushed down for real (pressed.ts): how deep things go, where they may, and that the ground and its pieces never both draw a square. Looks only. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Game, newGame } from '../../src/sim/game';
import { packTrail } from '../../src/sim/winter';
import { Tile } from '../../src/sim/world';
import { begin } from '../src/acts';
import { ACTS } from '../src/acts/index';
import { Creature, beastsReady, loadBeasts } from '../src/beasts';
import { Marks } from '../src/fx';
import { Grooves, type Groove } from '../src/grooves';
import { patch } from '../src/kit';
import { Land } from '../src/land';
import { Person } from '../src/people';
import type { Textures } from '../src/paint';
import { Layer, Pressed, loose, lying, pressedGround } from '../src/pressed';
import { EDGE, FAR, LEFT_FLAT, P } from '../src/snowmap';
import { Tracks, Over } from '../src/tracks';
import type { PrintKind } from '../src/fx';

const DAY = 1440, game = (day = 45) => { const g = new Game(newGame('pressed', 0, [])); g.s.minute = (day - 1) * DAY + 720; g.s.structures = []; return g; };
/** Open meadow all over, with what's asked for put in it. */
const meadow = (day = 45, put: (g: Game) => void = () => {}) => { const g = game(day); g.world.tiles.fill(Tile.Meadow); put(g); return g; };
const on = (g: Game, other: (x: number, y: number) => boolean = () => false) => { const land = new Land(g.world, {} as Textures), P3 = new Pressed(g, land, other); P3.on = true; return { land, P3, l: P3.layer() as Layer }; };

describe('how deep the loose snow is', () => {
  it('none without snow, more as more lies, and as deep as the rules have it once it has to be waded', () => {
    expect(loose(meadow(3), 40.5, 40.5)).toBe(0); const some = loose(meadow(20), 40.5, 40.5), more = loose(meadow(45), 40.5, 40.5);
    expect(some).toBeGreaterThan(0.03); expect(more).toBeGreaterThan(some); expect(more).toBeLessThanOrEqual(0.45);
    expect(lying(0.25)).toBeCloseTo(0.045, 6); expect(lying(1)).toBeCloseTo(0.21, 6); expect(lying(2)).toBe(lying(1));
  });
  it('less where trees keep it off, hardly any on a crust, and little where you have packed it', () => {
    const g = meadow(45), open = loose(g, 40.5, 40.5); expect(loose(g, 40.5, 40.5, 1)).toBeCloseTo(open * 0.6, 6);
    for (let i = 0; i < 20; i++) packTrail(g, 40, 40); expect(loose(g, 40.5, 40.5)).toBeLessThanOrEqual(0.03); expect(loose(g, 42.5, 40.5)).toBe(open);
    const c = meadow(45); c.crust = () => true; expect(loose(c, 40.5, 40.5)).toBe(0.012); expect(loose(c, -5, 40)).toBe(0);
  });
});

describe('where it may be pushed down', () => {
  it('not in water, on ice, at the edge of the map or on ground drawn by someone else; and by the water only as far as keeps it out', () => {
    const g = meadow(45, (q) => { for (let y = 30; y < 50; y++) for (let x = 50; x < 60; x++) q.world.tiles[y * q.world.w + x] = Tile.Water; });
    const { land, P3 } = on(g, (x) => x < 20), R = land.relief;
    expect(P3.room(110, 80)).toBe(0); expect(P3.room(0, 80)).toBe(0); expect(P3.room(30, 80)).toBe(0); expect(P3.room(70, 80)).toBe(9);
    // Most of a shore is cut finer than its squares: there it goes by the very spot, and so do broken rock and a creek's banks.
    let near = 0, fine = 0; for (let j = 2; j < g.world.h * 2 - 2; j++) for (let i = 42; i < g.world.w * 2 - 2; i++) {
      const v = P3.room(i, j); expect(v).toBeGreaterThanOrEqual(0); if (!v) continue;
      if (!R.cuts.has(i, j)) { if (v < 9) { near++; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) expect(R.grid[(j + b) * R.n + i + a] - v, 'over the water still').toBeGreaterThan(0.05); } continue; }
      for (const [a, b] of [[0.2, 0.3], [0.7, 0.6]]) { const x = i + a, z = j + b, u = P3.roomAt(i, j, x - 0.1, z - 0.1, x + 0.1, z + 0.1); expect(u).toBeGreaterThanOrEqual(0); if (u && u < 9) { fine++; expect(R.at(x / 2, z / 2) - u, 'over the water still').toBeGreaterThan(0.05); } }
    }
    expect(near + fine).toBeGreaterThan(50); expect(fine).toBeGreaterThan(0);
  });
  it('a mark goes as deep as the shallowest square it touches, and lies flat if that is none', () => {
    const { P3, l } = on(meadow()); P3.room = (i) => (i === 80 ? 0.1 : i === 82 ? 0 : 9);
    expect(l.take(79.5, 40.5, 0.2)).toBe(9); expect(l.take(79.9, 40.5, 0.2)).toBe(0.1); expect(l.at.size).toBe(2); expect(l.take(81.9, 40.5, 0.2)).toBe(0); expect(l.at.size, 'and no square is asked for').toBe(2);
    l.begin(); expect(l.at.size).toBe(0); P3.on = false; expect(l.take(79.5, 40.5, 0.2)).toBe(0);
  });
});

describe('the ground and its pieces', () => {
  /** What the ground still draws of its squares, and what `hole` has to give back. */
  const faces = (land: Land) => (land as unknown as { fine: THREE.BufferGeometry[] }).fine.map((f) => Array.from(f.index!.array));
  it('each square left out of the ground is put back just as it was', () => {
    const g = meadow(), { land } = on(g), W = g.world.w * 2, was = faces(land), some = [0, 1, W - 1, 80 * W + 81, 47 * W + 48, 48 * W + 47, W * (g.world.h * 2 - 1) + W - 1];
    for (const s of some) land.hole(s, true); const now = faces(land); let gone = 0; now.forEach((f, c) => f.forEach((v, k) => { if (v !== was[c][k]) gone++; }));
    expect(gone).toBeGreaterThanOrEqual(some.length * 5); expect(gone).toBeLessThanOrEqual(some.length * 6);
    for (const s of some) land.hole(s, false); expect(faces(land)).toEqual(was);
  });
  it('a square takes the very three corners of each half that the ground drew there', () => {
    const g = game(), { land } = on(g), W = g.world.w * 2, fine = (land as unknown as { fine: THREE.BufferGeometry[] }).fine, D = new Float32Array(12);
    for (const [i, j] of [[80, 81], [47, 48], [161, 30]]) {
      const was = faces(land); land.hole(j * W + i, true); const c = faces(land), seen: string[] = [];
      c.forEach((f, n) => f.forEach((v, k) => { if (v !== was[n][k]) { const p = fine[n].attributes.position, q = was[n][k]; seen.push([p.getX(q), p.getY(q), p.getZ(q)].map((e) => e.toFixed(4)).join()); } })); land.hole(j * W + i, false);
      for (const at of new Set(seen)) { const [x, y, z] = at.split(',').map(Number); land.corner(Math.round(x), Math.round(z), D, 0); expect(D[0], at).toBeCloseTo(y, 3); expect(Math.hypot(D[1], D[2], D[3])).toBeCloseTo(1, 2); }
      expect(new Set(seen).size).toBeGreaterThanOrEqual(3);
    }
  });
  it('ground that is cut finer is left out of its piece at every step of detail, told point for point as it was drawn, and put back just as it was', () => {
    const g = meadow(45, (q) => { for (let y = 30; y < 50; y++) for (let x = 50; x < 110; x++) q.world.tiles[y * q.world.w + x] = x < 80 ? Tile.Water : Tile.Rock; }), { land } = on(g), W = g.world.w * 2, R = land.relief; land.setSeason(45); const C = (land as unknown as { cut: THREE.Mesh[][] }).cut.flat(), now = () => C.map((m) => Array.from(m.geometry.index!.array)), lies = () => C.map((m) => [...m.geometry.attributes.position.array, ...m.geometry.attributes.normal.array]), lay = lies(), was = now(), plain = faces(land);
    const all: number[] = []; for (let j = 4; j < g.world.h * 2 - 4; j++) for (let i = 4; i < W - 4; i++) if (R.cuts.has(i, j)) all.push(j * W + i); const some = [0.1, 0.35, 0.6, 0.9].map((k) => all[Math.floor(all.length * k)]), D = new Float32Array(12 * 81); expect(all.length).toBeGreaterThan(100);
    for (const s of some) {
      const i = s % W, j = Math.floor(s / W); land.hole(s, true); land.hole(s, true); expect(land.points(s, D)).toBe(true); let gone = 0;
      now().forEach((f, c) => { const P = C[c].geometry.attributes.position; f.forEach((v, k) => { const q = was[c][k]; if (v === q) return; gone++; expect(P.getX(q)).toBeGreaterThanOrEqual(i - 1e-3); expect(P.getX(q)).toBeLessThanOrEqual(i + 1.001); expect(P.getZ(q)).toBeGreaterThanOrEqual(j - 1e-3); expect(P.getZ(q)).toBeLessThanOrEqual(j + 1.001); }); });
      expect(gone, 'all three steps of detail').toBeGreaterThanOrEqual((64 + 16 + 4) * 6 - 6);
      for (let q = 0; q < 9; q++) for (let p = 0; p < 9; p++) { const o = (q * 9 + p) * 12; expect(D[o], `${p},${q}`).toBeCloseTo(R.at((i + Math.min(p / 8, 0.9999)) / 2, (j + Math.min(q / 8, 0.9999)) / 2), 2); expect(D[o + 4] + D[o + 5] + D[o + 6] + D[o + 7]).toBeGreaterThan(5.9); }
      land.hole(s, false); expect(now()).toEqual(was); expect(lies(), 'steps in rock back at their brinks').toEqual(lay);
    }
    expect(faces(land), 'and nothing of the coarser ground is drawn there').toEqual(plain);
  });
  it('draws the squares near you that have marks in them, hands back those you leave, and never more than there is room for', () => {
    const g = meadow(), { land, P3, l } = on(g), was = faces(land), at = (x: number, z: number) => new THREE.Vector3(x, 0, z);
    const r = { extensions: { has: () => true }, getRenderTarget: () => null, setRenderTarget: vi.fn(), getClearColor: (c: THREE.Color) => c, getClearAlpha: () => 1, setClearColor: vi.fn(), clear: vi.fn(), render: vi.fn(), autoClear: true } as unknown as THREE.WebGLRenderer;
    P3.on = false; expect(P3.set(r, 0, false)).toBe(true); expect(P3.set(r, 0, false)).toBe(false);
    for (let x = 60; x < 100; x += 0.5) l.take(x, 80, 0.15); P3.draw(r, at(80, 80), at(80, 84), 1, 0, ''); const n = P3.count; expect(n).toBeGreaterThan(18); expect(n).toBeLessThan(60); expect(P.here.value.z).toBe(1);
    P3.draw(r, at(140, 80), at(140, 84), 2, 0, ''); expect(P3.count).toBe(0); expect(faces(land)).toEqual(was);
    for (let z = 60; z < 100; z += 0.5) for (let x = 60; x < 100; x += 0.5) l.take(x, z, 0.1); P3.stale(); P3.draw(r, at(80, 80), at(80, 84), 3, 0, ''); expect(P3.count).toBeGreaterThan(200); expect(P3.count).toBeLessThanOrEqual(480);
    // A slower device, or one that can't: all of it is the ground's own again, and the prints lie flat.
    expect(P3.set(r, 3, false)).toBe(true); expect(P3.count).toBe(0); expect(P.here.value.z).toBe(0); expect(faces(land)).toEqual(was); expect(l.take(80, 80, 0.1)).toBe(0);
    P3.set(r, 2, false); expect(P3.on).toBe(true); P3.set(r, 0, true); expect(P3.on, 'nor in a hurry').toBe(false); P3.dispose();
  });
  it('its shader can be made with all the others at the start, whatever step of the pace that is at: later, its first use would stop the game', () => {
    const { P3 } = on(meadow()), r = { extensions: { has: () => true } } as unknown as THREE.WebGLRenderer, made = () => { const all: THREE.Mesh[] = []; P3.group.traverse((o) => { if ((o as THREE.Mesh).material === P3.material) all.push(o as THREE.Mesh); }); return all; };
    for (const level of [5, 0, 2, 4]) {
      P3.set(r, level, false); expect(made().length, `step ${level}`).toBeGreaterThan(0); expect(made().every((m) => m.receiveShadow)).toBe(true);
      if (level > 2) expect(made().some((m) => m.visible)).toBe(false);
    }
    P3.dispose();
  });
  it('the far picture holds all of it out to where prints lie flat', () => { expect(FAR / 2 - 1).toBeGreaterThan(EDGE[1]); expect(LEFT_FLAT).toContain(EDGE[1].toFixed(2)); });
});

describe('what the shaders are made of', () => {
  const shader = (M: THREE.Material) => { const sh = { uniforms: {} as Record<string, unknown>, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader }; M.onBeforeCompile(sh as never, null as never); return sh; };
  it('the pieces\' light: each of the places it is worked in was found (a new three.js may word them otherwise), and the loops still go round', () => {
    const { land, P3 } = on(meadow()), f = shader(pressedGround(land.spec)), a = f.fragmentShader, direct = THREE.ShaderChunk.lights_fragment_begin.split('RE_Direct( directLight,').length - 1;
    expect(direct).toBeGreaterThan(1); expect(a.split('directLight.color *= past(').length - 1).toBe(direct); expect(a).toContain('gOcc.x = min(gOcc.x, gSky'); expect(a.indexOf('float past(')).toBeLessThan(a.indexOf('past(directLight')); expect(a.indexOf('gSky += 1.0')).toBeLessThan(a.indexOf('gOcc.x = min(gOcc.x, gSky'));
    for (const u of ['uDown', 'uWin', 'uWinFar', 'uHere', 'uLies']) expect(f.uniforms[u], u).toBeDefined(); expect(P3.material.customProgramCacheKey()).not.toBe('');
    // A device need allow no more than 16 pictures and 16 sorts of number a corner: two of them are the shadows of the sun and the headlamp, and a corner has its place, its direction and its colour besides.
    const pics = new Set([...a.matchAll(/uniform (?:lowp |mediump |highp )?sampler2D(?:Array)? ([^;]+);/g)].flatMap((m) => m[1].split(',').map((s) => s.trim()))), own = [...f.vertexShader.matchAll(/attribute (vec\d|mat4) (sq[^;]*);/g)].reduce((n, m) => n + m[2].split(',').length * (m[1] === 'mat4' ? 4 : 1), 0);
    expect(pics.size, [...pics].join()).toBeLessThanOrEqual(14); expect(own).toBeLessThanOrEqual(9);
  });
  it('the ground\'s relief is read from its pictures, never from how a height differs from one dot to the next: that comes two dots square, as dark specks along every leaf', () => {
    const { land, P3 } = on(meadow()), f = shader(pressedGround(land.spec)).fragmentShader; expect(f).toContain('normal - (viewMatrix * vec4(gLie.x'); expect(f).not.toMatch(/dFd[xy]\(g[A-Z]\w*\)/); P3.dispose();
  });
  it('what grows low goes down with the snow; a tree does not', () => {
    const low = shader(patch(new THREE.MeshLambertMaterial(), { key: 'pressed-low', fade: [20, 29] })), tree = shader(patch(new THREE.MeshLambertMaterial(), { key: 'pressed-tree' }));
    expect(low.vertexShader).toContain('float sunk = min(pressed('); expect(low.vertexShader).toContain('-pressed(instanceMatrix[3].xz, 0.5)'); expect(low.uniforms.uDown).toBe(P.down); expect(tree.vertexShader).not.toContain('pressed(');
  });
});

describe('what leaves marks in it', () => {
  const tex = { prints: { lie: null, hide: null } } as unknown as Textures;
  it('prints: as deep as they are, or as there is room; flat where no one pushes it down', () => {
    const m = new Marks(tex, () => 0, 8), press = (m.inks.geometry as THREE.BufferGeometry).attributes.press; m.add('boot', 10, 10, 0, 0.3, 1, true, false, 0.12); expect(press.getX(0)).toBe(0);
    const snow = m.snow = { on: true, begin: vi.fn(), take: () => 0.05, rise: () => {} }; m.clear(); expect(snow.begin).toHaveBeenCalled(); m.add('boot', 10, 10, 0, 0.3, 1, true, false, 0.12, 0.4); m.add('boot', 10, 10, 0, 0.3, 1, true, false, 0.02); m.add('boot', 10, 10, 0, 0.3, 1, true);
    expect(press.getX(0)).toBeCloseTo(0.05, 6); expect(press.getY(0)).toBeCloseTo(0.4, 6); expect(press.getX(1)).toBeCloseTo(0.02, 6); expect(press.getX(2)).toBe(0); m.done(); expect(m.inks.count).toBe(3); m.dispose();
  });
  it('furrows too', () => {
    const G = new Grooves(() => 0), bed = [0, 0.4, 0.8].map((x) => ({ x, z: 3, deep: 0.3 })), cut = (G.inks.geometry as THREE.BufferGeometry).attributes.cut, lay = () => G.lay([{ at: bed, half: 0.2, rim: 0.05, rough: 0.3, worn: 0 } as never]);
    lay(); expect(cut.getW(0)).toBe(0); G.snow = { on: true, begin: vi.fn(), take: () => 0.1, rise: () => {} }; lay(); expect(cut.getW(0)).toBe(1); expect((G.inks.geometry as THREE.BufferGeometry).attributes.place.getZ(0)).toBeCloseTo(0.1, 6); G.dispose();
  });
});

describe('animals in the snow', () => {
  beforeAll(async () => { await loadBeasts(); await vi.waitUntil(() => beastsReady('moose')); });
  const marks = () => { const laid: { kind: PrintKind; into: number }[] = []; return { laid, clear: () => { laid.length = 0; }, done: () => {}, add: (kind: PrintKind, _x: number, _y: number, _a: number, _l: number, _d: number, _s: boolean, _left = false, into = 0) => { laid.push({ kind, into }); } }; };
  it('each goes in by its weight and its feet: a moose to the bottom, a hare hardly at all; and nowhere when it isn\'t drawn so', () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} }); const M = marks(), t = new Tracks(meadow(), M as never, '', () => false); expect(t.beastIn('moose', 40, 40)).toBe(0);
    t.loose = () => 0.2; const [moose, deer, wolf, fox, hare] = ['moose', 'deer', 'wolf', 'fox', 'hare'].map((k) => t.beastIn(k, 40, 40)); expect(moose).toBeGreaterThan(0.17); expect(moose).toBeLessThanOrEqual(0.2); for (const [a, b] of [[moose, deer], [deer, wolf], [wolf, fox], [fox, hare]]) expect(a).toBeGreaterThan(b); expect(hare).toBeGreaterThan(0); expect(t.beastIn('owl', 40, 40)).toBe(0);
  });
  it('one that stands in it stands that much lower, every frame alike, and is let down once it lies or falls', () => {
    const m = new Creature('moose', true); const at = () => { m.root.position.set(4, 1, 4); m.update(0.04, 0); return m.root.position.y; };
    m.ground = () => 1; expect(at()).toBe(1); m.sinks = () => 0.2; expect(at(), 'at once, when it is first told').toBeCloseTo(0.8, 6); for (let i = 0; i < 50; i++) at(); expect(at()).toBeCloseTo(0.8, 6);
    m.bed(1); for (let i = 0; i < 60; i++) { at(); m.bed(1); } expect(at()).toBeCloseTo(1, 2); m.bed(0); for (let i = 0; i < 60; i++) at(); expect(at()).toBeCloseTo(0.8, 2);
    for (let i = 0; i < 60; i++) { m.root.rotation.z = 1.5; at(); } expect(m.sunk).toBeCloseTo(0, 2); m.dispose();
  });
  it('a foot comes down at the bottom of its hole, and the snow it throws up is at the top', () => {
    const m = new Creature('moose', true), ys: number[] = []; m.ground = () => 1; m.sinks = () => 0.2; let x = 4; for (let i = 0; i < 120; i++) { x -= 0.05; m.root.position.set(4, 1, x); m.update(0.04, 0.05); for (let k = 1; k < m.fell.length; k += 3) ys.push(m.fell[k]); }
    expect(ys.length).toBeGreaterThan(4); for (const y of ys) expect(y).toBeCloseTo(1, 5); m.dispose();
  });
});

describe('kneeling in it', () => {
  it('presses a trough under the shin that lies in the snow, once for each place, and none where it stands on top', () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} }); let laid: Groove[] = [];
    const g = meadow(), M = { clear() {}, done() {}, add() {} }, t = new Tracks(g, M as never, '', () => false, { tick() {}, lay: (all: Groove[]) => { laid = [...all]; } } as never), at = { x: g.s.x * 3, z: g.s.y * 3 };
    const act = ACTS['skin-moose'], p = new Person('you'), doing = begin('skin-moose', act, 4000), down = 0.05; p.root.position.set(at.x, -down, at.z);
    const kneel = (sec: number, top: number) => { for (let i = 0; i < sec * 30; i++) { p.update(1 / 30, i * 33.3, { stride: null, speed: 0, act: { doing, ms: Math.min(1500, i * 33.3) } }); for (const s of p.kneeling()) { expect(s[0].y, 'not under the ground').toBeGreaterThan(-down - 0.08); t.kneel(s.map((q) => ({ x: q.x, z: q.z, deep: top - q.y }))); } t.update(0.2); } };
    kneel(2, 0); expect([...p.kneeling()].length).toBeGreaterThan(0); expect(laid, 'where no snow is pressed down').toHaveLength(0);
    t.loose = () => 0.2; kneel(2, -0.2); expect(laid, 'over the snow').toHaveLength(0);
    kneel(3, 0); const n = [...p.kneeling()].length; expect(laid.length).toBeGreaterThanOrEqual(n); expect(laid.length).toBeLessThanOrEqual(n + 2); for (const k of laid) { const most = Math.max(...k.at.map((q) => q.deep)); expect(most).toBeGreaterThan(0.03); expect(most).toBeLessThanOrEqual(0.18); }
    p.dispose();
  });
});

describe('prints laid one over another', () => {
  it('fades the older under the newer, and leaves alone those that only lie side by side', () => {
    const O = new Over(); expect(O.plain(0, 0, 0, 0.84)).toBe(1); expect(O.plain(0, 0.3, 0, 0.84), 'the other foot').toBe(1); expect(O.plain(0.75, 0.05, 0, 0.84), 'a stride on').toBe(1);
    expect(O.plain(0.1, 0.1, 0.9, 0.84), 'turned on the spot').toBeLessThan(0.45); const o = new Over(); let sum = 0; for (let k = 0; k < 8; k++) for (const side of [-0.15, 0.15]) sum += o.plain(-Math.sin(k * 0.8) * side, Math.cos(k * 0.8) * side, k * 0.8, 0.84);
    expect(sum, 'sixteen prints turning about come to little more than the two').toBeLessThan(5);
    const b = new Over(); let walk = 0; for (let k = 0; k < 20; k++) walk += b.plain(k * 0.7, k % 2 ? 0.1 : -0.1, 0, 0.36); expect(walk).toBe(20);
  });
});
