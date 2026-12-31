/** The snow on a cabin's roof and its chimney (#278), as they're built. Looks only. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Game, newGame } from '../../src/sim/game';
import type { Structure } from '../../src/sim/state';
import { shedNow } from '../../src/game/winter-look';
import { Camp } from '../src/camp';
import { BODY, CHIMNEY } from '../src/eye';
import type { Puffs } from '../src/fx';
import { loadGear } from '../src/gear';
import type { Land } from '../src/land';
import type { Plants } from '../src/plants';
import type { Textures } from '../src/paint';
import { Room, RoomMats } from '../src/room';

/** A cabin on flat ground on a day of the run, seen from above and from all round. */
const cabin = (day: number, more: Partial<Structure> = {}, fuel = 0, hour = 12) => {
  const g = new Game(newGame('roof', 0, [])), x = Math.floor(g.s.x), y = Math.floor(g.s.y); g.s.inv = {}; g.s.minute = (day - 1) * 1440 + hour * 60;
  g.s.structures = [{ id: 900, type: 'cabin', x, y, progress: 9999, built: true, fuel: 0, lastCheck: 0, ...more } as Structure, { id: 950, type: 'campfire', x, y, progress: 99, built: true, fuel, lastCheck: 0 } as Structure];
  const camp = new Camp(g, { relief: { at: () => 0 }, floor: () => 0 } as unknown as Land, { spots: new Map(), touch() {} } as unknown as Plants, { thatch: new THREE.Texture(), eaves: new THREE.Texture() } as unknown as Textures);
  camp.refresh(true); camp.group.updateMatrixWorld(true);
  const o = (camp as unknown as { parts: Map<string, { o: THREE.Object3D }> }).parts.get('st900')!.o, of = (...m: (THREE.Material | undefined)[]) => { const out: THREE.Mesh[] = []; o.traverse((c) => { if (m.includes((c as THREE.Mesh).material as THREE.Material)) out.push(c as THREE.Mesh); }); return out; };
  const ray = new THREE.Raycaster();
  /** How high the first of these is under a place on the roof (the cabin's own metres), or nothing there. */
  const top = (lx: number, lz: number, ms: THREE.Mesh[]) => { const p = o.localToWorld(new THREE.Vector3(lx, 9, lz)); ray.set(p, new THREE.Vector3(0, -1, 0)); return ray.intersectObjects(ms)[0]?.point.y ?? null; };
  const M = camp.mats, snow = () => of(M.snow), roof = () => of(M.sod, M.bark.mat);
  /** How deep the snow lies there over the moss, 0 where it shows; nothing past the moss's own edge, which is drawn in under the snow's. */
  const deep = (lx: number, lz: number) => { const s = top(lx, lz, snow()), r = top(lx, lz, of(M.sod)); return s === null ? 0 : r === null ? NaN : Math.max(0, s - r); };
  return { g, camp, o, of, top, deep, snow, roof, M };
};
const { near, far } = BODY.cabin, OUT = 2.75, zs = Array.from({ length: 24 }, (_, i) => -near + 0.3 - i * (far - near + 0.6) / 23), xs = Array.from({ length: 27 }, (_, i) => -2.6 + i * 0.2);
/** Away from the chimney. */
const clear = (x: number, z: number, k = 0) => Math.abs(x - CHIMNEY.x) > CHIMNEY.half[0] + k || Math.abs(z - CHIMNEY.z) > CHIMNEY.half[1] + k;
const mean = (all: number[]) => { const of = all.filter((v) => !Number.isNaN(v)); expect(of.length, 'most of the roof has moss on it').toBeGreaterThan(all.length * 0.8); return of.reduce((a, b) => a + b, 0) / of.length; };

describe("a cabin's roof in the snow (#278)", () => {
  beforeAll(async () => { vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } }); await loadGear(); });

  it('lies as one load all over the roof, with no bare gap and nothing of the roof coming through, thin at the ridge and thick at the eaves', () => {
    for (const [day, wear] of [[20, 0], [40, 0], [40, 30], [40, 70]] as const) {
      const c = cabin(day, { wear }), snow = c.snow(); let bare = 0, n = 0;
      for (const x of xs) for (const z of zs) if (clear(x, z, 0.02)) { n++; const s = c.top(x, z, snow), r = c.top(x, z, c.roof()); if (s === null || s < (r ?? 0) - 0.03) bare++; }
      expect(n).toBeGreaterThan(550); expect(bare / n, `day ${day}, wear ${wear}: roof showing`).toBeLessThan(0.01);
      const at = (t: number) => mean([-1, 1].flatMap((s) => zs.filter((z) => clear(s * t * OUT, z, 0.6)).map((z) => c.deep(s * t * OUT, z)))), [high, mid, low] = [at(0.25), at(0.55), at(0.9)];
      expect(mid, `day ${day}, wear ${wear}`).toBeGreaterThan(high); expect(low).toBeGreaterThan(mid); expect(low).toBeGreaterThan(0.1); expect(low).toBeLessThan(0.75);
      c.camp.dispose();
    }
  });

  it('has a soft lip that overhangs the moss a little, and an under side to it', () => {
    const c = cabin(40, { wear: 30 }), [snow] = c.snow(), box = new THREE.Box3().setFromBufferAttribute(snow.geometry.attributes.position as THREE.BufferAttribute), moss = new THREE.Box3(); for (const m of c.of(c.M.sod)) moss.union(new THREE.Box3().setFromBufferAttribute(m.geometry.attributes.position as THREE.BufferAttribute));
    expect(box.max.x).toBeGreaterThan(OUT + 0.12); expect(box.max.x).toBeLessThan(OUT + 0.5); expect(box.min.x).toBeLessThan(-OUT - 0.12); expect(box.min.y, 'not down the wall').toBeGreaterThan(1.7);
    expect(moss.max.x, 'the moss stays in under it').toBeLessThan(box.max.x - 0.1); expect(moss.min.z).toBeGreaterThan(box.min.z); expect(moss.max.z).toBeLessThan(box.max.z);
    // From the ground under the eaves you look up at snow, not through it.
    const ray = new THREE.Raycaster(); let seen = 0; for (const z of zs) { ray.set(c.o.localToWorld(new THREE.Vector3(OUT + 0.04, 0, z)), new THREE.Vector3(0, 1, 0)); if (ray.intersectObject(snow).length) seen++; } expect(seen / zs.length).toBeGreaterThan(0.75);
    c.camp.dispose();
  });

  it('grows with the snow of the year and with the weeks, and is built again only for that', () => {
    const load = (day: number, wear: number) => { const c = cabin(day, { wear }), v = mean([1.2, 1.8, 2.3].flatMap((x) => zs.map((z) => c.deep(x, z)))); c.camp.dispose(); return v; };
    expect(load(10, 0)).toBe(0); const first = load(19, 0), full = load(40, 0), weeks = load(40, 30), long = load(40, 70); expect(first).toBeGreaterThan(0.03); expect(full).toBeGreaterThan(first * 1.15); expect(weeks).toBeGreaterThan(full * 1.15); expect(long).toBeGreaterThan(weeks * 1.15);
    const c = cabin(12), had = c.camp.built; for (let h = 0; h < 24 * 24; h++) { c.g.s.minute += 60; c.camp.refresh(); } expect(c.camp.built - had, 'from bare to deep').toBeGreaterThan(2); expect(c.camp.built - had).toBeLessThan(9); c.camp.dispose();
  });

  it('is melted back round the chimney while a fire burns inside, and lies up against it when none does', () => {
    const by = (fuel: number) => { const c = cabin(40, { wear: 30 }, fuel), a = CHIMNEY.half[0] + 0.12, near2 = [[a, 0], [-a, 0], [a, 0.2], [-a, -0.2]].map(([x, z]) => c.deep(CHIMNEY.x + x, CHIMNEY.z + z)), off = c.deep(-1.4, -2.4); c.camp.dispose(); return { near: mean(near2), off }; };
    const cold = by(0), warm = by(200); expect(cold.near).toBeGreaterThan(0.08); expect(warm.near).toBeLessThan(cold.near * 0.35); expect(warm.off).toBeCloseTo(cold.off, 5);
  });

  it('lets go of the ridge in the thaw and slides to the eaves, and the next snow covers it again', () => {
    const g = cabin(40).g; let day = 41; while (day < 130 && shedNow(g.s.seed, day, 12, g.sky) < 0.99) day++; expect(day).toBeLessThan(130); let after = day; while (shedNow(g.s.seed, after, 23, g.sky) > 0) after++;
    const at = (d: number, x: number) => { const c = cabin(d, { wear: 30 }), v = mean(zs.map((z) => c.deep(x, z))); c.camp.dispose(); return v; }, before = day - 4;
    expect(at(before, 0.5)).toBeGreaterThan(0.08); expect(at(day, 0.5), 'near the ridge').toBeLessThan(0.01); expect(at(day, 2.4), 'low down').toBeGreaterThan(0.1); expect(at(after + 1, 0.5)).toBeCloseTo(at(before, 0.5), 5);
  });
});

describe("a cabin's chimney (#278)", () => {
  beforeAll(async () => { await loadGear(); });
  const stack = (c: ReturnType<typeof cabin>) => new THREE.Box3().setFromBufferAttribute(c.of(c.M.gear!.stone)[0].geometry.attributes.position as THREE.BufferAttribute);

  it('is the one there is: well over the ridge and the deepest snow on it, its foot down in the roof, over the hearth as you see it inside', () => {
    const c = cabin(40, { wear: 70 }), box = stack(c), ridge = Math.max(...zs.map((z) => c.top(0, z, [...c.snow(), ...c.roof()])!)); expect(c.of(c.M.gear!.stone)).toHaveLength(1);
    expect(box.max.y - ridge).toBeGreaterThan(0.8); expect(box.max.y).toBeCloseTo(CHIMNEY.top, 0);
    for (const x of [box.min.x, box.max.x]) for (const z of [box.min.z, box.max.z]) expect(box.min.y, 'no daylight under it').toBeLessThan(c.top(x, z, c.of(c.M.sod))! - 0.05);
    expect(box.min.x).toBeGreaterThan(CHIMNEY.x - CHIMNEY.half[0] - 0.02); expect(box.max.x).toBeLessThan(CHIMNEY.x + CHIMNEY.half[0] + 0.02);
    const room = new Room(c.g, c.g.s.structures[0], c.M, {} as Textures, new RoomMats({} as Textures), [0, -1], () => 0), fire = (room as unknown as { plan: { fire: number[] } }).plan.fire; expect(Math.abs(fire[0] - CHIMNEY.x), 'on the same side').toBeLessThan(0.3); room.dispose(); c.camp.dispose();
  });

  it('smokes from its mouth, blackens there, and is solid to the eye all the way up', () => {
    const c = cabin(70, { wear: 0 }, 200), puffs = { add() {} } as unknown as Puffs; c.camp.animate(1 / 60, 0, puffs, puffs);
    const from = c.o.worldToLocal(c.camp.plumes[0].at.clone()), box = stack(c); expect(from.x).toBeCloseTo(CHIMNEY.x, 5); expect(from.z).toBeCloseTo(CHIMNEY.z, 5); expect(from.y).toBeGreaterThan(box.max.y - 0.25); expect(from.y).toBeLessThan(box.max.y + 0.1);
    const g = c.of(c.M.gear!.stone)[0].geometry, p = g.attributes.position, col = g.attributes.color, light = (lo: number, hi: number) => { const v: number[] = []; for (let i = 0; i < p.count; i++) if (p.getY(i) > lo && p.getY(i) < hi) v.push(col.getX(i)); return mean(v); };
    expect(light(CHIMNEY.top - 0.25, 9)).toBeLessThan(light(0, CHIMNEY.top - 1.7) * 0.75);
    const hull = c.camp.hulls[0]; expect(hull.solid(CHIMNEY.x, -CHIMNEY.z, CHIMNEY.top - 0.1, 0)).toBe(true); expect(hull.solid(-CHIMNEY.x, -CHIMNEY.z, CHIMNEY.top - 0.1, 0)).toBe(false); c.camp.dispose();
  });

  it('wears a cap of snow while there is no fire under it, and none when there is', () => {
    const cap = (day: number, fuel: number) => { const c = cabin(day, { wear: 30 }, fuel); let high = 0; for (const m of c.snow()) { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) high = Math.max(high, p.getY(i)); } c.camp.dispose(); return high - CHIMNEY.top; };
    expect(cap(40, 0)).toBeGreaterThan(0.08); expect(cap(40, 0)).toBeLessThan(0.35); expect(cap(40, 200)).toBeLessThan(-0.5); expect(cap(10, 0)).toBeLessThan(-0.5);
  });
});
