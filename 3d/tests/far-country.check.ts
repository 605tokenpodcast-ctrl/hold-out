/** The far country in deep winter as the 3D game shows it: it's drawn where the rules say it is, it lies on the ground, and nothing of it comes or goes in sight. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { Game } from '../../src/sim/game';
import { DEEP_SNOW_DAY, HAUL_FREE_TILES, YARD_NEAR } from '../../src/sim/balance';
import { sunTimes } from '../../src/sim/climate';
import { runways } from '../../src/sim/trapline';
import { Tile } from '../../src/sim/world';
import { yardOf } from '../../src/sim/yard';
import { SHOD, mooseAbout, ravensOver, runwayPrints, wadeDepth, yardSigns } from '../../src/game/far-look';
import { at, campOn, ground, pack, plainDay, put, step, when } from '../../tests/winter-camp';
import type { Animals } from '../src/animals';
import { Creature, loadBeasts } from '../src/beasts';
import { Camp } from '../src/camp';
import { Contact } from '../src/contact';
import { FarCountry } from '../src/far3d';
import type { Marks } from '../src/fx';
import { CUTS, Grooves, type Groove } from '../src/grooves';
import { Herd } from '../src/herd';
import { S } from '../src/kit';
import { Land, Relief } from '../src/land';
import type { Textures } from '../src/paint';
import type { Plants } from '../src/plants';
import { Ravens, larger } from '../src/ravens3d';
import { loadModel, model } from '../src/models';
import { Sled, toboggan, type Puller, type Yours } from '../src/sled3d';
import { PX, Tracks } from '../src/tracks';
import { sunkBy } from '../src/wading';
import { Way, type Post } from '../src/ways';
import { TROD, Trodden, heaps, hoofprints, troddenShape } from '../src/yard3d';

const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
/** Trees and stones about where they stand (metres). */
const posts = (g: Game): Post[] => g.world.objects.filter((o) => ['spruce', 'birch', 'snag', 'rocks'].includes(o.type)).map((o) => ({ x: (o.x + 0.5) * S, z: (o.y + 0.5) * S, r: o.type === 'rocks' ? 0.75 : 0.18 }));
const looking = (from: [number, number, number], to: [number, number, number], fov = 56, aspect = 1.6) => { const c = new THREE.PerspectiveCamera(fov, aspect, 0.12, 1200); c.position.set(...from); c.lookAt(...to); c.updateMatrixWorld(); c.updateProjectionMatrix(); return c; };
const inPicture = (p: THREE.Vector3, c: THREE.PerspectiveCamera) => { const q = p.clone().project(c); return q.z < 1 && Math.abs(q.x) < 1 && Math.abs(q.y) < 1; };

const g = campOn(55, 12), day = plainDay(g, 55), yd = yardOf(g)!, signs = yardSigns(g.world, 0), all = posts(g), relief = new Relief(g.world), T = new Trodden(g.world, yd, signs, relief, all);
beforeAll(async () => { vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } }); await Promise.all([loadBeasts(), loadModel('sled')]); });

describe('the moose yard, trodden into the ground', () => {
  it('sinks along every trail, goes round what stands there, and leaves the rest of the snow alone', () => {
    let deep = 0, n = 0;
    for (const way of T.ways) for (const p of way.at) {
      const t = g.world.tiles[Math.floor(p.z / S) * g.world.w + Math.floor(p.x / S)]; if (t === Tile.Rock || t === Tile.Creek) continue;
      n++; if (T.at(p.x / S, p.z / S) > TROD.trail * 0.45) deep++;
      for (const q of all) if (Math.abs(q.x - p.x) < 1 && Math.abs(q.z - p.z) < 1) expect(far(p, q)).toBeGreaterThan(q.r + 0.4);
    }
    expect(deep / n).toBeGreaterThan(0.9);
    const on = [...T.ways.flatMap((w) => w.at), { x: (yd.x + 0.5) * S, z: (yd.y + 0.5) * S }];
    for (let i = 0; i < 3000; i++) { const p = { x: (yd.x - 30 + (i * 37 % 600) / 10) * S, z: (yd.y - 30 + (i * 91 % 600) / 10) * S }; if (on.every((q) => far(p, q) > (q === on.at(-1) ? 14 : 2))) expect(T.at(p.x / S, p.z / S)).toBe(0); }
  });
  it('is the ground you walk on: its shape, its floor and its shade are one, and its edge meets the rest without a step', () => {
    const land = new Land(g.world, {} as Textures), at = (x: number, y: number) => land.floor(x, y, false), p = T.ways[0].at[60], before = at(p.x / S, p.z / S); land.setSeason(day);
    expect(land.finer(p.x / S, p.z / S)).toBe(false); land.tread(T); expect(land.finer(p.x / S, p.z / S)).toBe(true);
    expect(before - at(p.x / S, p.z / S)).toBeCloseTo(T.at(p.x / S, p.z / S), 5); expect(T.at(p.x / S, p.z / S)).toBeGreaterThan(0.15);
    const shape = troddenShape(T, land), pos = shape.attributes.position, cov = shape.attributes.cover, sides = new Map<string, number>(), ix = shape.index!;
    for (let i = 0; i < pos.count; i += 7) {
      const x = pos.getX(i) / S, y = pos.getZ(i) / S, down = T.at(x, y), sum = cov.getX(i) + cov.getY(i) + cov.getZ(i) + cov.getW(i);
      expect(pos.getY(i)).toBeCloseTo(at(x, y), 3); if (down > 0.2) expect(sum).toBeGreaterThan(1.1); else if (down <= 0) expect(sum).toBeLessThan(1.01);
    }
    for (let i = 0; i < ix.count; i += 3) for (let k = 0; k < 3; k++) { const e = [ix.getX(i + k), ix.getX(i + (k + 1) % 3)].sort((a, b) => a - b).join(); sides.set(e, (sides.get(e) ?? 0) + 1); }
    for (const [e, n] of sides) if (n === 1) for (const i of e.split(',').map(Number)) expect(pos.getY(i)).toBeCloseTo(land.relief.at(pos.getX(i) / S, pos.getZ(i) / S), 3);
    // Shade under a leg in the trench lies in the trench.
    const shade = new Contact((x, y) => at(x, y), new THREE.Fog(0, 10, 200), (x, y) => (land.finer(x, y) ? 4 : 0)); shade.move([{ x: p.x, z: p.z, long: 0.3, wide: 0.3, turn: 0, dark: 0.6 }]);
    const sheet = shade.group.children[1] as THREE.Mesh, q = sheet.geometry.attributes.position, m = sheet.geometry.drawRange.count; expect(m).toBeGreaterThan(24);
    for (let i = 0; i < m; i++) expect(q.getY(i) - at(q.getX(i) / S, q.getZ(i) / S)).toBeCloseTo(0.004, 3);
    shade.dispose(); shape.dispose();
  });
  it('has its hoof prints and droppings down in it, and beds that lie nearly level on a slope', () => {
    const prints = hoofprints(T); expect(prints.length).toBeGreaterThan(signs.prints.length);
    expect(prints.filter((p) => T.at(p.x / PX, p.y / PX) > 0.1).length / prints.length).toBeGreaterThan(0.85);
    const dung = heaps(T); expect(dung.length).toBeGreaterThan(200); for (const d of dung) expect(T.at(d.x / S, d.z / S)).toBeGreaterThan(-0.06);
    const floor = (x: number, y: number) => relief.at(x, y) - T.at(x, y);
    for (const b of signs.beds) {
      const ends = [-1, 1].map((k) => [b.x + Math.cos(b.a) * k * 0.28, b.y + Math.sin(b.a) * k * 0.28]), [r0, r1] = ends.map(([x, y]) => relief.at(x, y)), [f0, f1] = ends.map(([x, y]) => floor(x, y));
      expect(T.at(b.x, b.y)).toBeGreaterThan(TROD.yard); if (Math.abs(r1 - r0) > 0.25) expect(Math.abs(f1 - f0)).toBeLessThan(Math.abs(r1 - r0) * 0.75);
    }
  });
});

describe('the moose in it', () => {
  const calm = () => { when(g, day, 12); at(g, yd.x + YARD_NEAR + 3, yd.y); g.s.yard = undefined; };
  const heard: { x: number; y: number; off: boolean }[] = [];
  const herd = () => new Herd(g, { clearest: (_x: number, _y: number, dx: number, dy: number) => Math.atan2(dy, dx) } as unknown as Animals, (x, y) => relief.at(x, y) - T.at(x, y), all, (x, y, off) => heard.push({ x, y, off }));
  const cam = looking([(yd.x + YARD_NEAR + 5) * S, 14, yd.y * S], [yd.x * S, 8, yd.y * S]), run = (h: Herd, secs: number, hunting = false) => { for (let t = 0; t < secs; t += 0.1) h.update(0.1, hunting, cam); };
  it('stand, feed and lie where the rules have them, and none is there while you hunt', () => {
    calm(); const h = herd(), now = mooseAbout(g); expect(now.length).toBe(3); run(h, 40);
    const about = h.about(); expect(about.length).toBe(3);
    for (const m of now) { const it = about.find((a) => Math.hypot(a.x - m.x, a.y - m.y) < 0.5); expect(it?.pose).toBe(m.pose); expect(it!.lain).toBe(m.pose === 'lie' ? 1 : 0); expect(it!.show).toBe(1); }
    expect([...h.footing()].length).toBe(3);
    run(h, 0.1, true); expect(h.about()).toEqual([]); expect(h.group.children.length).toBe(0); expect([...h.footing()].length).toBe(0); h.dispose();
  });
  it('go off on foot when they have heard you, thinning out only a long way off, and come back in on foot', () => {
    calm(); const h = herd(); heard.length = 0; run(h, 40); expect(heard.some((q) => q.off)).toBe(false);
    step(g, yd.x + YARD_NEAR - 2, yd.y); expect(mooseAbout(g)).toEqual([]); run(h, 0.5); expect(h.about().length).toBe(3);
    // Each is heard once as it makes off, from where it stood.
    const left = heard.filter((q) => q.off); expect(left.length).toBe(3); for (const q of left) expect(h.about().some((a) => Math.hypot(a.x - q.x, a.y - q.y) < 1)).toBe(true);
    let last = h.about();
    for (let t = 0; t < 60 && last.length; t += 0.1) { h.update(0.1, false, cam); const now = h.about(); for (const a of now) { const b = last.reduce((p, q) => (Math.hypot(p.x - a.x, p.y - a.y) < Math.hypot(q.x - a.x, q.y - a.y) ? p : q)); expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(0.25); if (a.show < 1 && t < 15) expect(Math.hypot(a.x - g.s.x, a.y - g.s.y)).toBeGreaterThan(24); } last = now; }
    expect(last).toEqual([]);
    g.s.yard!.heard = g.s.minute - 99999; g.s.yard!.near = true; const back = mooseAbout(g); expect(back.length).toBeGreaterThan(0); run(h, 0.4);
    for (const a of h.about()) expect(Math.min(...back.map((m) => Math.hypot(a.x - m.x, a.y - m.y)))).toBeGreaterThan(3.5);
    run(h, 40); for (const m of back) expect(h.about().some((a) => Math.hypot(a.x - m.x, a.y - m.y) < 0.6)).toBe(true); h.dispose();
  });
  it('one lying down has its belly on the snow, its legs under it and its head up', () => {
    const m = new Creature('moose', true), y = () => { m.root.updateMatrixWorld(true); const v = new THREE.Vector3(), out: number[] = []; m.root.traverse((o) => { if ((o as THREE.Bone).isBone) out.push(o.getWorldPosition(v).y); }); return out; };
    for (let i = 0; i < 20; i++) m.update(0.1, 0); const up = y(); m.update(0.1, 0); m.bed(1); const down = y();
    expect(Math.max(...up)).toBeGreaterThan(1.6); expect(Math.max(...down)).toBeLessThan(Math.max(...up) - 0.5); expect(Math.max(...down)).toBeGreaterThan(0.9); expect(Math.min(...down)).toBeGreaterThan(-0.25); m.dispose();
  });
});

describe('the ravens over it at first light', () => {
  const flock = (shape: 'wide' | 'phone') => {
    const home = g.world.drops[0]; when(g, day, sunTimes(day).rise + 0.3); at(g, home.x, home.y); g.s.yard = undefined;
    const over = ravensOver(g)!, me = { x: g.s.x * S, z: g.s.y * S }, eye = relief.at(g.s.x, g.s.y) + 2.7, dx = over.x * S - me.x, dz = over.y * S - me.z, l = Math.hypot(dx, dz), cam = looking([me.x, eye, me.z], [me.x + dx / l * 6, eye - 6 * Math.tan(0.2), me.z + dz / l * 6], shape === 'wide' ? 56 : 68, shape === 'wide' ? 1.6 : 0.46); cam.setViewOffset(480, 480, 0, 30, 480, 480); // (over the buttons)
    return { over, me, l, cam, r: new Ravens((x, y) => relief.at(x, y), () => all.map((p) => ({ x: p.x, z: p.z, h: 9.5 })), new THREE.Fog(0, 60, 400)) };
  };
  it('two to four of them circle the way the yard lies, over the treetops and in the picture as you walk', () => {
    for (const shape of ['wide', 'phone'] as const) for (const begun of [0, 0.25, 0.5, 0.75]) {
      const luck = vi.spyOn(Math, 'random').mockReturnValue(begun), { over, me, l, cam, r } = flock(shape); luck.mockRestore(); let seen = 0, out = 0, n = 0;
      for (let t = 0; t < 60; t += 0.1) {
        r.update(0.1, over, day, cam); if (t < 12) continue;
        for (const p of r.where()) { n++; const off = Math.atan2(p.x - me.x, p.z - me.z) - Math.atan2(over.x * S - me.x, over.y * S - me.z); expect(Math.abs(Math.atan2(Math.sin(off), Math.cos(off)))).toBeLessThan(0.35); if (!inPicture(p, cam)) out++; else if (p.y > relief.at(p.x / S, p.z / S) + 9.5) seen++; }
      }
      expect(r.where().length).toBeGreaterThanOrEqual(2); expect(r.where().length).toBeLessThanOrEqual(4); expect(l).toBeGreaterThan(70); expect(seen / n).toBeGreaterThan(0.6); expect(out / n).toBeLessThan(0.05);
      // They drop into the trees when it's over, and are gone.
      const high = r.where().map((p) => p.y); r.update(0.1, null, day, cam); expect(r.where().length).toBe(high.length); for (let t = 0; t < 40; t += 0.1) r.update(0.1, null, day, cam); expect(r.where().length).toBe(0); expect(r.mesh.visible).toBe(false); r.dispose();
    }
  });
  it('look larger than life only from far off', () => { expect(larger(15)).toBe(1); expect(larger(100)).toBeGreaterThan(1.7); });
});

/** What Tracks has drawn, without drawing it. */
function trailOf(g: Game) {
  const prints: { kind: string; x: number; y: number; dark: number }[] = []; let grooves: Groove[] = [];
  const marks = { clear: () => { prints.length = 0; }, add: (kind: string, x: number, y: number, _a: number, _l: number, dark: number) => { prints.push({ kind, x, y, dark }); }, done() {} } as unknown as Marks, t = new Tracks(g, marks, '', () => false, { tick() {}, lay: (all: Groove[]) => { grooves = [...all]; } } as unknown as Grooves);
  const walk = (x: number, y: number, n: number, shoe = false) => { for (let i = 0; i < n; i++) t.add(x + i * 0.35, y + (i % 2 ? 0.04 : -0.04), 0, false, shoe); g.s.x = x + n * 0.35 - 0.1; g.s.y = y; t.update(1); };
  return { t, prints, walk, grooves: () => grooves };
}
describe('wading', () => {
  const lie = (d: number) => { const p = ground(g, Tile.Forest); when(g, d, 12); g.s.trail = {}; at(g, p.x, p.y); return { x: p.x + 0.1, y: p.y + 0.5 }; };
  it('goes to over the knee in boots and over the ankles on snowshoes, and nowhere else', () => {
    lie(day); delete g.s.inv.snowshoes; const bare = sunkBy(wadeDepth(g), false); g.s.inv.snowshoes = 1; const shod = sunkBy(wadeDepth(g), false); delete g.s.inv.snowshoes;
    expect(wadeDepth(g)).toBe(1); expect(bare).toBeGreaterThan(0.35); expect(bare).toBeLessThan(0.6); expect(shod).toBeGreaterThan(0.1); expect(shod).toBeLessThan(0.2); expect(shod).toBeCloseTo(sunkBy(SHOD, false), 5);
    expect(sunkBy(1, true)).toBeLessThan(0.1); pack(g, { x: g.tx, y: g.ty }, { x: g.tx, y: g.ty }); expect(sunkBy(wadeDepth(g), false)).toBe(0);
  });
  it('leaves a furrow in place of prints, a trough with prints in it on snowshoes, and prints alone on a packed path or before the deep snow', () => {
    let p = lie(day), a = trailOf(g); a.walk(p.x, p.y, 6);
    expect(a.prints.filter((m) => m.kind === 'boot')).toHaveLength(0); expect(a.grooves()).toHaveLength(1); const f = a.grooves()[0]; expect(f.half).toBe(CUTS.plough.half); expect(Math.max(...f.at.map((q) => q.deep))).toBeGreaterThan(0.25);
    for (const q of f.at) { expect(Math.abs(q.z - p.y * S)).toBeLessThan(0.15); expect(q.x).toBeGreaterThan(p.x * S - 0.1); expect(q.x).toBeLessThan(g.s.x * S + 0.05); } expect(f.at.at(-1)!.deep).toBeLessThan(0.1); // it closes round your legs
    // What's broken about it stays where it is as you go on.
    const mark = f.at[2]; a.t.add(p.x + 6 * 0.35, p.y, 0, false); g.s.x += 0.35; a.t.update(1); const same = a.grooves()[0].at.find((q) => Math.abs(q.x - mark.x) < 0.01)!; expect(same.far).toBeCloseTo(mark.far!, 5);
    p = lie(day); a = trailOf(g); a.walk(p.x, p.y, 6, true); expect(a.prints.filter((m) => m.kind === 'snowshoe')).toHaveLength(6); expect(a.grooves()[0].half).toBe(CUTS.trough.half); expect(Math.max(...a.grooves()[0].at.map((q) => q.deep))).toBeLessThan(0.2);
    p = lie(day); pack(g, { x: g.tx - 1, y: g.ty }, { x: g.tx + 4, y: g.ty }); a = trailOf(g); a.walk(p.x, p.y, 6); expect(a.prints.filter((m) => m.kind === 'boot')).toHaveLength(6); expect(a.grooves()).toHaveLength(0);
    p = lie(DEEP_SNOW_DAY - 3); a = trailOf(g); a.walk(p.x, p.y, 6); expect(a.prints.filter((m) => m.kind === 'boot')).toHaveLength(6); expect(a.grooves()).toHaveLength(0);
  });
  it('is laid on the ground as it is, one row after another', () => {
    const up = (x: number, y: number) => x * 0.3 + y * 0.1, G = new Grooves(up, 60); G.lay([{ ...CUTS.plough, at: [0, 1, 2, 3].map((i) => ({ x: i * 0.7, z: i * 0.2, deep: 0.3 })) }]);
    const pos = G.mesh.geometry.attributes.position, n = G.mesh.geometry.drawRange.count; expect(n).toBeGreaterThan(100); expect(G.mesh.visible).toBe(true);
    for (let i = 0; i < n; i++) { const k = G.mesh.geometry.index!.getX(i); expect(pos.getY(k) - up(pos.getX(k) / S, pos.getZ(k) / S)).toBeCloseTo(0.012, 4); }
    G.lay([]); expect(G.mesh.visible).toBe(false); G.dispose();
  });
});

describe('the toboggan', () => {
  const slope = (x: number) => x * S * 0.25, slid: { x: number; z: number }[] = [];
  const mats = { wood: { mat: new THREE.MeshLambertMaterial(), strip: [0.4, 0.7], end: 1, ends: '#fff' }, hide: new THREE.MeshLambertMaterial() } as unknown as Camp['mats'];
  const rig = (floor = (_x: number, _y: number) => 0) => {
    const h = campOn(day, 12), home = h.haulAnchor()!; h.s.inv.toboggan = 1; slid.length = 0;
    const world: Yours = { floor, posts: () => [], solids: () => [], dry: () => true, mats: () => mats, slid: (x, z) => { slid.push({ x, z }); }, shelter: () => ({ dx: 0, dz: 1, near: 0.6, far: 5, half: 2.4 }) };
    const sled = new Sled(h, world), me: Puller = { x: 0, y: 0, z: 0, yaw: 0, hip: 0.98, walking: false, away: false };
    // You, seen from behind, going a way (metres) or standing; `back`: looking the other way.
    const go = (secs: number, vx = 0, vz = 0, back = false) => { let cam!: THREE.PerspectiveCamera; for (let t = 0; t < secs; t += 0.05) { h.s.x += vx * 0.05 / S; h.s.y += vz * 0.05 / S; me.walking = !!(vx || vz); if (me.walking) me.yaw = Math.atan2(-vx, -vz); me.x = h.s.x * S; me.z = h.s.y * S; me.y = floor(h.s.x, h.s.y); const s = Math.sin(me.yaw) * (back ? -1 : 1), c = Math.cos(me.yaw) * (back ? -1 : 1); cam = looking([me.x + s * 6, me.y + 2.7, me.z + c * 6], [me.x, me.y + 1.5, me.z]); sled.update(0.05, me, cam); } return cam; };
    return { h, home, sled, me, go };
  };
  it('is the one built in Blender, tied where the line expects it, and drawn as bent in code if that never comes', async () => {
    const sizes = (s: { sled: THREE.Object3D; load: THREE.Object3D }) => [s.sled, s.load].map((o) => new THREE.Box3().setFromObject(o)), code = sizes(toboggan(mats.wood, mats.hide)), { groups } = model('sled')!;
    const made = ['sled', 'load'].map((n) => new THREE.Box3().setFromBufferAttribute(groups.get(n)!.attributes.position));
    for (const [i, a] of made.entries()) for (const k of ['min', 'max'] as const) for (const x of ['x', 'y', 'z'] as const) expect(Math.abs(a[k][x] - code[i][k][x]), `${['sled', 'load'][i]} ${k} ${x}`).toBeLessThan(0.09);
    // Its boards are flat to their edges: lit as if they were round, they looked like split canes.
    const { position: P, normal: N } = groups.get('sled')!.attributes; let flat = 0; for (let i = 0; i < P.count; i++) if (P.getZ(i) > -0.5 && P.getY(i) > 0.0075 && P.getY(i) < 0.0095 && N.getY(i) > 0.5) { flat++; expect(N.getY(i), `corner ${i}`).toBeGreaterThan(0.98); } expect(flat).toBeGreaterThan(30);
    const { h, home, sled, go } = rig(); at(h, home.x + 20, home.y); go(0.1); const tris = () => { let n = 0; sled.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) n += m.geometry.index!.count / 3; }); return n; };
    expect(sled.built()).toBeTruthy(); expect(tris()).toBeGreaterThan(3500); expect(tris()).toBeLessThan(4500); sled.dispose();
  });
  it('comes along behind you on its line, cuts the corners, lies as the ground lies, and stays put when you stand', () => {
    const { h, home, sled, me, go } = rig((x) => slope(x)); at(h, home.x + 20, home.y); go(3, 1.4, 0);
    let a = sled.about(); expect(a.how).toBe('behind'); expect(far(a.front, me)).toBeCloseTo(a.line, 2); expect(far(a.front, a.back)).toBeCloseTo(2.05, 2); expect(a.front.x).toBeLessThan(me.x); expect(a.back.x).toBeLessThan(a.front.x);
    expect(a.turn!.x).toBeCloseTo(Math.atan(0.25), 1); expect(a.at!.y).toBeCloseTo((slope(a.front.x / S) + slope(a.back.x / S)) / 2, 1); // nose up the hill
    const x = a.front.x; go(1.2, 0, 1.4); a = sled.about(); expect(a.front.x).toBeGreaterThan(x); expect(a.front.x).toBeLessThan(me.x); expect(a.front.z).toBeLessThan(me.z);
    expect(slid.length).toBeGreaterThan(20);
    const stood = { ...a.front }, taut = Math.min(...a.rope!.slice(6).map((p) => p.y)), n = slid.length; h.s.y -= 0.35; go(0.05); go(3); a = sled.about(); expect(a.front).toEqual(stood); expect(slid.length).toBe(n);
    expect(Math.min(...a.rope!.slice(6).map((p) => p.y))).toBeLessThan(taut); // the line hangs slack
    sled.dispose();
  });
  it('is stood by the door only once you look away, and slides up from behind the camera when you leave', () => {
    const { h, home, sled, go } = rig(); at(h, home.x + HAUL_FREE_TILES + 1, home.y); go(1, -1.4, 0); expect(sled.about().how).toBe('behind');
    go(8, -1.4, 0); expect(sled.about().how, 'still pulling').toBe('behind'); go(2); expect(sled.about().how, 'let go of').toBe('left'); const left = sled.about().front;
    go(1); expect(sled.about().front).toEqual(left); go(1, -1.4, 0); expect(sled.about().how, 'still in sight').toBe('left');
    // Once you've gone by, it's behind the camera, and so is camp.
    for (let i = 0; i < 240 && sled.about().how !== 'camp'; i++) { const cam = go(0.05, -1.4, 0), now = sled.about(); if (now.how === 'camp') for (const p of [left, now.front]) expect(inPicture(new THREE.Vector3(p.x, 1, p.z), cam)).toBe(false); } expect(sled.about().how).toBe('camp'); expect(sled.about().at!.y).toBeGreaterThan(0.4);
    let came = 0; for (let i = 0; i < 400; i++) { const was = sled.about(), cam = go(0.05, -1.4, 0), now = sled.about(); if (was.how !== now.how) { came++; for (const p of [now.front, now.back]) expect(inPicture(new THREE.Vector3(p.x, 0.1, p.z), cam)).toBe(false); expect(now.line).toBeGreaterThan(6); } else if (now.how === 'behind') expect(far(was.front, now.front)).toBeLessThan(0.25); }
    expect(came).toBe(1); expect(sled.about().line).toBeCloseTo(1.75, 2); sled.dispose();
  });
  it('is loaded after meat has been packed out, till you are back; and there is none without one', () => {
    const { h, home, sled, go } = rig(); at(h, home.x + 20, home.y); go(0.2); expect(sled.about().loaded).toBe(false);
    for (let i = 0; i < 210; i++) h.log(`Day ${i}.`); go(0.1); // (the log keeps its last 200 lines)
    h.log('Packed the last 40,000 calories of the moose.', 'good'); go(0.1); expect(sled.about().loaded).toBe(true); expect(sled.drags).toBe('loaded');
    h.s.minute += 3000; go(0.1); expect(sled.about().loaded).toBe(false); expect(sled.drags).toBe('empty'); expect(sled.group.visible).toBe(true); delete h.s.inv.toboggan; go(0.1); expect(sled.group.visible).toBe(false); expect(sled.drags).toBeNull(); expect([...sled.footing()]).toEqual([]); sled.dispose();
  });
  it('leaves a flat track, which smooths over the prints it has gone across and not the ones after', () => {
    const p = ground(g, Tile.Forest); when(g, day, 12); g.s.trail = {}; pack(g, { x: p.x - 1, y: p.y }, { x: p.x + 5, y: p.y }); const a = trailOf(g); a.walk(p.x, p.y + 0.5, 12); const fresh = Math.max(...a.prints.filter((m) => m.kind === 'boot').map((m) => m.dark));
    g.s.minute += 1; for (let i = 0; i < 12; i++) a.t.slid((p.x + i * 0.2) * S, (p.y + 0.5) * S); a.t.update(1);
    const over = a.prints.filter((m) => m.kind === 'boot' && m.x < p.x + 2), past = a.prints.filter((m) => m.kind === 'boot' && m.x > p.x + 2.5); for (const m of over) expect(m.dark).toBeLessThan(fresh * 0.5); expect(past.length).toBeGreaterThan(0); for (const m of past) expect(m.dark).toBeGreaterThan(fresh * 0.9);
    expect(a.grooves().filter((q) => q.half === CUTS.sled.half)).toHaveLength(1);
  });
});

describe('its track, kept on the device', () => {
  it('goes with the run: one begun again at the same place without a toboggan has none left of the last', () => {
    const kept = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
    const h = campOn(day, 12), marks = { clear() {}, add() {}, done() {} } as unknown as Marks, of = (k: Game) => new Tracks(k, marks, 'again', () => false), a = of(h);
    for (let i = 0; i < 9; i++) a.slid(h.s.x * S + i * 0.5, h.s.y * S); a.save(); expect(kept.has('3d.sled.again')).toBe(true);
    of(campOn(3, 9)).save(); expect(kept.has('3d.sled.again')).toBe(false); vi.unstubAllGlobals(); vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } });
  });
});

describe("the hares' runways", () => {
  const line = runways(g.world, 0).lines[2], way = new Way(line, all, { wander: 0.3, room: 0.16 }, 7);
  it('go where the rules have them, round the trunks, with the prints down in them', () => {
    for (const p of way.at) { expect(line.some((l) => far(p, { x: (l.x + 0.5) * S, z: (l.y + 0.5) * S }) < 1.6)).toBe(true); for (const q of all) if (far(p, q) < 2) expect(far(p, q)).toBeGreaterThan(q.r + 0.1); }
    for (const p of runwayPrints(line).map((q) => way.carry(q, 0.2))) expect(Math.min(...way.at.map((q) => far(q, { x: p.x / PX * S, z: p.y / PX * S })))).toBeLessThan(0.2);
  });
  it('take the place of the prints there were before the deep snow', () => {
    const kinds = (d: number) => { const h = campOn(d, 12), seen = new Set<string>(); for (let y = 20; y < h.world.h; y += 40) for (let x = 20; x < h.world.w; x += 40) { at(h, x, y); const a = trailOf(h); a.t.update(1); for (const m of a.prints) seen.add(m.kind); } return seen; };
    expect(kinds(DEEP_SNOW_DAY - 4).has('hare')).toBe(true); expect(kinds(DEEP_SNOW_DAY + 1).has('hare')).toBe(false);
  });
});

describe('a cord snare', () => {
  it('is another noose than a wire one, and stands across the runway it hangs over', () => {
    const h = campOn(day, 12), camp = new Camp(h, { relief: { at: () => 0 }, floor: () => 0 } as unknown as Land, { spots: new Map(), touch() {} } as unknown as Plants, {} as Textures, ''), st = put(h, 'snare', h.tx + 5, h.ty), shape = () => { let n = 0; camp.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) n += (o as THREE.Mesh).geometry.index!.count; }); return n; };
    camp.refresh(); const wire = shape(); expect(camp.refresh()).toBe(false);
    st.cord = true; camp.refresh(true); const cord = shape(); expect(cord).not.toBe(wire); st.result = 'lost'; expect(camp.refresh()).toBe(true); expect(shape()).toBeLessThan(cord);
    camp.runway = () => ({ x: 4, z: 6, turn: 1.1 }); camp.refresh(true); expect(camp.group.children.some((o) => o.position.x === 4 && o.position.z === 6 && o.rotation.y === 1.1)).toBe(true); camp.dispose();
  });
});

describe('all of it together', () => {
  const world = (h: Game) => {
    const land = { relief, tread: vi.fn(), wears: () => [1, 0, 0, 0, 1, 1, 1] }, spots = new Map(h.world.objects.map((o) => [o.id, { x: (o.x + 0.5) * S, y: 0, z: (o.y + 0.5) * S, s: 1, r: 0, o }])), plants = { spots, tread: vi.fn() }, tracks = { tread: vi.fn(), slid() {} }, camp = { solids: [], mats: null, runway: null, dirOf: () => [0, 1] };
    const f = new FarCountry(h, land as unknown as Land, plants as unknown as Plants, tracks as unknown as Tracks, { clearest: () => 0 } as unknown as Animals, camp as unknown as Camp, (x, y) => relief.at(x, y), () => [], new THREE.Fog(0, 60, 400)), cam = looking([0, 5, 0], [0, 5, 10]);
    return { f, land, plants, tracks, camp, turn: () => f.update(0.1, cam, { x: h.s.x * S, y: 0, z: h.s.y * S, yaw: 0, hip: 1, walking: false, away: false }, false) };
  };
  it("isn't there before its season, is laid once when you come near, and is all taken away again", () => {
    const h = campOn(20, 12), a = world(h); a.turn(); expect(a.f.group.children).toHaveLength(0); expect(a.f.coming()).toEqual([]); expect(a.f.lay()).toBe(false);
    when(h, day, 12); at(h, 2, 2); if (Math.hypot(yd.x - 2, yd.y - 2) > 110) expect(a.f.lay()).toBe(false); at(h, yd.x + 30, yd.y);
    // A part of the work a frame as you come near it; all at once when you begin there.
    let n = 0; while (!a.f.lay()) expect(++n).toBeLessThan(8); expect(n).toBeGreaterThan(1); expect(a.f.lay()).toBe(false); expect(a.land.tread).toHaveBeenCalledTimes(1); const b = world(h); expect(b.f.lay()).toBe(true); b.f.dispose();
    a.turn(); expect(a.f.group.children.length).toBeGreaterThan(3); const small = a.plants.tread.mock.lastCall![0] as Set<number>; for (const t of yd.trod) expect(small.has(t)).toBe(true); for (const t of runways(h.world, 0).on) expect(small.has(t)).toBe(true); expect(new Set(a.f.trod())).toEqual(yd.trod);
    at(h, yd.x + 3, yd.y); a.turn(); const kinds = (a.tracks.tread.mock.lastCall![0] as { kind: string }[]).map((k) => k.kind); expect(kinds).toContain('hoof'); a.f.dispose();
  });
  it('writes nothing into your run', () => {
    const h = campOn(day, 9.5); h.s.inv.toboggan = 1; at(h, yd.x + 16, yd.y); const a = world(h); a.camp.mats = { wood: { mat: new THREE.MeshLambertMaterial(), strip: [0.4, 0.7], end: 1, ends: '#fff' }, hide: new THREE.MeshLambertMaterial() } as never; const was = JSON.stringify(h.s); a.f.lay(); for (let i = 0; i < 50; i++) a.turn(); expect(JSON.stringify(h.s)).toBe(was); a.f.dispose();
  });
});
