/** Loose boughs on the shelters, the debris hut and the bed, and the fallen trees, as built in Blender (roofs.bin, fallen.bin): plain at first, then those, dry and in the ground where they should be. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Game, newGame } from '../../src/sim/game';
import type { Structure } from '../../src/sim/state';
import { Camp, boughBed, settled } from '../src/camp';
import { hullOf } from '../src/eye';
import { laid, laidReady, loadGear, loadRaised, type Laid } from '../src/gear';
import { Build, S, isHomely } from '../src/kit';
import type { Land } from '../src/land';
import { FALLEN, UPRIGHT, fallen, fallenAs, fallenReady } from '../src/logs';
import { loadModel } from '../src/models';
import type { Textures } from '../src/paint';
import type { Plants } from '../src/plants';
import { Room, RoomMats } from '../src/room';

type Slope = (x: number, y: number) => number;
const FLAT: Slope = () => 0, PICTURES = () => ({ thatch: new THREE.Texture(), eaves: new THREE.Texture() }) as unknown as Textures;
/** One shelter on a day of the run: its corners in each material, in the shelter's own metres (z back from the door is below nought). */
const camp = (type: Structure['type'], { day = 6, slope = FLAT, ...more }: Partial<Structure> & { day?: number; slope?: Slope } = {}) => {
  const g = new Game(newGame('roof', 0, [])); g.s.inv = {}; g.s.minute = (day - 1) * 1440 + 720;
  const st = { id: 900, type, x: Math.floor(g.s.x), y: Math.floor(g.s.y), progress: 9999, built: true, fuel: 0, lastCheck: 0, ...more } as Structure; g.s.structures = [st];
  const c = new Camp(g, { relief: { at: slope }, floor: slope } as unknown as Land, { spots: new Map(), touch() {} } as unknown as Plants, PICTURES()), M = c.mats, o = () => (c as unknown as { parts: Map<string, { o: THREE.Object3D }> }).parts.get('st900')!.o;
  c.refresh(true); c.group.updateMatrixWorld(true);
  const of = (...ms: (THREE.Material | undefined)[]) => { const out: THREE.Mesh[] = []; o().traverse((q) => { const m = q as THREE.Mesh; if (m.isMesh && ms.includes(m.material as THREE.Material)) out.push(m); }); return out; };
  const at = (...ms: (THREE.Material | undefined)[]) => of(...ms).flatMap((m) => { const p = m.geometry.attributes.position; return Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i)); });
  return { g, st, camp: c, M, o, of, at, count: (m: THREE.Material) => at(m).length };
};
const corners = (...names: Laid[]) => names.reduce((n, name) => n + laid(name).attributes.position.count, 0);
const ray = new THREE.Raycaster(), come = () => Promise.all([loadGear(), loadRaised(), loadModel('spruce'), loadModel('flora'), loadModel('fallen')]);
beforeAll(() => { vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } }); });

describe('boughs on the shelters, on a slow connection', () => {
  it('are there plain until the models are in, and then as they are', async () => {
    await loadGear(); const c = camp('aframe'), fringes = c.count(c.M.eaves);
    expect(laidReady()).toBe(false); expect(c.M.laid).toBeNull(); expect(fringes).toBeGreaterThan(100); expect(fallenReady()).toBe(false);
    await Promise.all([loadRaised(), loadModel('spruce'), loadModel('flora')]); expect(laidReady()).toBe(true);
    expect(c.camp.refresh()).toBe(true); expect(c.camp.refresh(), 'and only once').toBe(false);
    const { boughs, bracken, leaves, heap } = c.M.laid!;
    for (const m of [boughs, bracken, leaves, heap]) { expect(c.M.all, 'made ahead of being seen').toContain(m); expect(isHomely(m), "a shelter's drawn whole, so what's on it is too").toBe(true); }
    expect(c.count(c.M.eaves)).toBe(0); expect(c.count(boughs)).toBe(corners('aframe', 'aframemore') + (c.count(c.M.thatch) && corners('bed')) + 12 * corners('bed')); // (and those seen from inside: three lengths a side, one lapped over the other) c.camp.dispose();
    const d = camp('debris'); expect(d.count(d.M.laid!.heap)).toBe(corners('debris')); expect(d.count(d.M.laid!.leaves), 'single leaves over it').toBeGreaterThan(4000); expect(d.count(d.M.laid!.bracken)).toBe(corners('debrisleaves', 'debrisbrush')); d.camp.dispose();
    // One going up gets the same boughs as far as it has got, more of them later on, and none of the plain ones.
    for (const [type, early, mid, late] of [['aframe', 100, 250, 420], ['debris', 40, 95, 150]] as const) {
      const [a, b, e] = [early, mid, late].map((progress) => { const h = camp(type, { built: false, progress }), n = h.count(h.M.laid!.boughs), top = Math.max(0, ...h.at(h.M.laid!.boughs).map((p) => p.y)); expect(h.count(h.M.thatch) + h.count(h.M.bough) + h.count(h.M.eaves), type).toBe(0); expect(h.at(h.M.bark.mat).length).toBeGreaterThan(0); h.camp.dispose(); return { n, top }; });
      expect(a.n, 'a frame first').toBe(0); expect(b.n, type).toBeGreaterThan(200); expect(e.n, type).toBeGreaterThan(b.n); expect(e.top, type).toBeGreaterThan(b.top + 0.2); expect(e.top, 'not over its ridge yet').toBeLessThan(type === 'aframe' ? 2.35 : 1.45);
    }
    // (They're cut out of the roof by the dozen corners: each of its boughs has to be a dozen, one after another.)
    { const g = laid('aframe'), ix = g.index!; expect(g.attributes.position.count % 12).toBe(0); for (let i = 0; i < ix.count; i += 3) if (new Set([0, 1, 2].map((k) => Math.floor(ix.getX(i + k) / 12))).size > 1) throw new Error('boughs that hang together'); }
  });
});

describe('boughs laid on the shelters', () => {
  beforeAll(async () => { await come(); });

  it('keep to the shape the eye keeps out of', () => {
    for (const type of ['aframe', 'debris'] as const) {
      const c = camp(type), hull = hullOf(type, 3, 0, 0, 0, 0, -1)!; let n = 0, out = 0;
      for (const p of c.at(c.M.laid!.boughs, c.M.laid!.bracken)) if (p.y > 0.6) { n++; if (!hull.solid(p.x, -p.z, p.y, 0.25)) out++; }
      expect(n, type).toBeGreaterThan(300); expect(out / n, type).toBeLessThan(0.01); c.camp.dispose();
    }
  });

  it('so does the snow shelter, whose black is only down its crawl hole, and whose foot goes down with falling ground', () => {
    const c = camp('quinzhee', { day: 50 }), hull = hullOf('quinzhee', 3, 0, 0, 0, 0, -1)!, heap = c.of(c.M.heap)[0].geometry, p = heap.attributes.position, col = heap.attributes.color; let high = 0, out = 0;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (y > 0.6) { high++; if (!hull.solid(x, -z, y, 0.25)) out++; } if (col.getY(i) < 0.08) expect(Math.abs(x) < 0.6 && z > -2.1, `black at ${x}, ${y}, ${z}`).toBe(true); }
    expect(high).toBeGreaterThan(1000); expect(out / high).toBeLessThan(0.01); c.camp.dispose();
    const low = (c: ReturnType<typeof camp>) => Math.min(...c.at(c.M.heap).filter((q) => q.z < -4).map((q) => q.y)), flat = camp('quinzhee'), steep = camp('quinzhee', { slope: (x: number, y: number) => 0.4 * x - 0.3 * y }); expect(low(steep)).toBeLessThan(low(flat) - 0.3); flat.camp.dispose(); steep.camp.dispose();
  });

  it("the snow shelter's foot runs out into the snow it stands in: its rim is in the ground all round, as white as the ground, and it's dark down its way in", () => {
    const g = laid('snowheap'), p = g.attributes.position, c = g.attributes.color, ix = g.index!.array, key = (i: number) => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`, edges = new Map<string, [number, number, number]>();
    for (let i = 0; i < ix.length; i += 3) for (let j = 0; j < 3; j++) { const a = ix[i + j], b = ix[i + (j + 1) % 3], k = [key(a), key(b)].sort().join('|'); const e = edges.get(k); if (e) e[2]++; else if (key(a) !== key(b)) edges.set(k, [a, b, 1]); }
    const rim = [...edges.values()].filter(([a, b, n]) => n === 1 && Math.hypot(p.getX(a) - p.getX(b), p.getY(a) - p.getY(b), p.getZ(a) - p.getZ(b)) > 0.025).flatMap(([a, b]) => [a, b]); expect(rim.length).toBeGreaterThan(60); expect(Math.max(...rim.map((i) => p.getY(i)))).toBeLessThan(0.02);
    const out = rim.filter((i) => Math.abs(p.getX(i)) > 0.8); expect(Math.min(...out.map((i) => c.getY(i)))).toBeGreaterThan(0.85);
    const q = camp('quinzhee', { day: 50 }), dark = [...q.camp.footing()].filter((f) => f.dark > 0.8); expect(dark.length).toBe(2); q.camp.dispose(); const up = camp('quinzhee', { day: 50, built: false, progress: 60 }); expect([...up.camp.footing()].filter((f) => f.dark > 0.8).length, 'there is none before it is dug').toBe(0); up.camp.dispose();
  });

  it("no stick or bough of a snare's fence stands in its wire, whichever snare it is, and no two fences are alike", () => {
    const shapes = new Set<string>();
    for (let id = 1; id <= 60; id++) {
      const g = new Game(newGame('roof', 0, [])); g.s.minute = 6000; g.s.structures = [{ id, type: 'snare', x: Math.floor(g.s.x), y: Math.floor(g.s.y), progress: 9999, built: true, fuel: 0, lastCheck: 0 } as Structure];
      const c = new Camp(g, { relief: { at: FLAT }, floor: FLAT } as unknown as Land, { spots: new Map(), touch() {} } as unknown as Plants, PICTURES()); c.refresh(true); let all = 0;
      (c as unknown as { parts: Map<string, { o: THREE.Object3D }> }).parts.get(`st${id}`)!.o.traverse((q) => {
        const m = q as THREE.Mesh; if (!m.isMesh || (m.material !== c.mats.bark.mat && m.material !== c.mats.laid!.boughs)) return; const p = m.geometry.attributes.position, ix = m.geometry.index!.array; all += p.count;
        for (let i = 0; i < ix.length; i++) for (const t of [0, 0.25, 0.5, 0.75]) { const a = ix[i], b = ix[i % 3 === 2 ? i - 2 : i + 1], at = (f: (i: number) => number) => f(a) * (1 - t) + f(b) * t, x = at((i) => p.getX(i)), y = at((i) => p.getY(i)); expect(Math.hypot(x / 0.112, (y - 0.2) / 0.117) < 0.95, `snare ${id} at ${x.toFixed(2)}, ${y.toFixed(2)}`).toBe(false); }
        if (m.material === c.mats.laid!.boughs) { expect(p.count).toBe(14 * 15); shapes.add([...p.array.slice(0, 9)].map((v) => v.toFixed(3)).join()); }
      });
      expect(all).toBeGreaterThan(1500); c.dispose();
    }
    expect(shapes.size).toBe(60);
  });

  it("a cabin has a roof of moss over its poles, not boughs, and the moss keeps to that shape too", () => {
    const c = camp('cabin'), hull = hullOf('cabin', 3, 0, 0, 0, 0, -1)!; expect(c.count(c.M.laid!.boughs) + c.count(c.M.laid!.bracken)).toBe(0); for (const m of [c.M.sod, c.M.laid!.grass]) expect(c.M.all, 'made ahead of being seen').toContain(m);
    const moss = c.at(c.M.sod); expect(moss.length).toBeGreaterThan(300); expect(moss.filter((p) => !hull.solid(p.x, -p.z, p.y, 0.25)).length / moss.length).toBeLessThan(0.01); c.camp.dispose();
  });

  it("a cabin's gable logs are cut off under its roof, and it stands on stones", () => {
    const c = camp('cabin'), [u0, u1] = c.M.wood.strip, logs = c.of(c.M.wood.mat).flatMap((m) => { const p = m.geometry.attributes.position, uv = m.geometry.attributes.uv; return Array.from({ length: p.count }, (_, i) => i).filter((i) => p.getY(i) > 2.3 && uv.getX(i) >= u0 && uv.getX(i) <= u1).map((i) => new THREE.Vector3().fromBufferAttribute(p, i)); }); expect(logs.length).toBeGreaterThan(200);
    // The poles run from the ridge (3.33 up) to the eaves (2.0 up, 0.45 out past the wall): nothing of a log stands out through them, and each comes near.
    const w = 2.2, over = (p: THREE.Vector3) => 3.33 - 1.33 * Math.abs(p.x) / (w + 0.45) - p.y; expect(Math.min(...logs.map(over))).toBeGreaterThan(-0.12);
    expect(c.count(c.M.rock)).toBeGreaterThan(200); c.camp.dispose();
  });

  it('wear thin, lie under a tarp and under the snow', () => {
    const boughs = (wear: number) => { const c = camp('aframe', { wear }), n = c.count(c.M.laid!.boughs); c.camp.dispose(); return n; };
    expect(boughs(60)).toBe(boughs(0) - corners('aframemore'));
    // Seen from straight above, over a grid back from the front edge: the first thing you'd see.
    const above = (c: ReturnType<typeof camp>, ...ms: THREE.Material[]) => { const all = c.of(...ms), seen = new Map<THREE.Material, number>(); for (let x = -1.1; x <= 1.1; x += 0.1) for (let z = -0.9; z >= -2.6; z -= 0.1) { ray.set(c.o().localToWorld(new THREE.Vector3(x, 9, z)), new THREE.Vector3(0, -1, 0)); const h = ray.intersectObjects(all)[0]; if (h) { const m = (h.object as THREE.Mesh).material as THREE.Material; seen.set(m, (seen.get(m) ?? 0) + 1); } } return seen; };
    for (const type of ['aframe', 'debris'] as const) {
      const t = camp(type, { tarped: true } as Partial<Structure>), M = t.M, sheet = t.of(...M.all).map((m) => m.material as THREE.Material).filter((m) => ![M.laid!.boughs, M.laid!.bracken, M.bark.mat, M.thatch, M.duff].includes(m)), s = above(t, M.laid!.boughs, M.laid!.bracken, ...sheet), over = sheet.reduce((n, m) => n + (s.get(m) ?? 0), 0);
      expect(over, type).toBeGreaterThan(80); expect((s.get(M.laid!.boughs) ?? 0) / over, `${type}: boughs through the tarp`).toBeLessThan(0.02); t.camp.dispose();
      const w = camp(type, { day: 50, wear: 70 }), q = above(w, w.M.snow, w.M.laid!.boughs); expect((q.get(w.M.snow) ?? 0) / ((q.get(w.M.laid!.boughs) ?? 0) + (q.get(w.M.snow) ?? 0)), `${type}: under snow, and the snow turned face up`).toBeGreaterThan(0.8); w.camp.dispose();
    }
  });

  it("the debris hut's foot goes down with falling ground, and its top stays as it is", () => {
    expect(settled(0.2, 0.4), 'rising ground runs into it').toBe(0.2); expect(settled(1.3, -0.9)).toBe(1.3); expect(settled(-0.4, -0.5)).toBeCloseTo(-0.9, 6);
    for (let lie = 0; lie > -3; lie -= 0.1) for (let y = -0.4; y < 1.4; y += 0.1) expect(settled(y + 0.1, lie), 'nothing folds over').toBeGreaterThanOrEqual(settled(y, lie) - 1e-9);
    const flat = camp('debris'), top = Math.max(...flat.at(flat.M.laid!.heap).map((p) => p.y)); flat.camp.dispose();
    for (const slope of [(x: number, y: number) => 0.31 * x - 0.24 * y, (x: number, y: number) => 0.6 * x + 0.5 * y] as Slope[]) {
      const c = camp('debris', { slope }), o = c.o(), v = new THREE.Vector3(), all = c.at(c.M.laid!.heap);
      expect(Math.max(...all.map((p) => p.y))).toBeCloseTo(top, 1);
      for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283, side = all.filter((p) => p.x * Math.cos(a) + (p.z + 1.6) * Math.sin(a) > 0.75); expect(Math.min(...side.map((p) => { o.localToWorld(v.copy(p)); return v.y - slope(v.x / S, v.z / S); })), `its foot, ${k * 30} degrees round`).toBeLessThan(0.02); }
      c.camp.dispose();
    }
  });

  it('the bed is dry, lies on the ground as it goes, and is pressed flat under what you put on it', () => {
    const M = camp('aframe').M, make = (...more: [number?, number?, ((x: number, z: number) => number)?, number?]) => { const b = new Build(); boughBed(b, M, more[0] ?? 0.86, more[1] ?? 2.02, 3, 0.11, [0, 0, 0], more[2], more[3]); return b.geo(M.laid!.boughs); };
    const box = (g: THREE.BufferGeometry) => new THREE.Box3().setFromBufferAttribute(g.attributes.position as THREE.BufferAttribute), g = make(), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) expect(uv.getX(i)).toBeGreaterThanOrEqual(1.9);
    // The snow's switched off past 1.5 across the picture (../src/needles.ts); on a roof none of them is.
    const roof = laid('aframe').attributes.uv; for (let i = 0; i < roof.count; i++) if (roof.getX(i) >= 1.5) throw new Error('a dry bough on a roof');
    const free = box(g), down = box(make(0.86, 2.02, undefined, 0.1)), size = free.getSize(new THREE.Vector3()); expect(free.max.y).toBeGreaterThan(0.11); expect(down.max.y).toBeLessThan(0.1); expect(size.x).toBeGreaterThan(0.75); expect(size.x).toBeLessThan(1.3); expect(size.z).toBeGreaterThan(1.8); expect(size.z).toBeLessThan(2.5);
    const wide = box(make(2.2, 1.1)).getSize(new THREE.Vector3()); expect(wide.x, 'turned, if it is wider than it is long').toBeGreaterThan(wide.z);
    const lie = (x: number, z: number) => 0.3 * x - 0.2 * z, tilted = make(0.86, 2.02, lie).attributes.position; for (let i = 0; i < tilted.count; i++) expect(tilted.getY(i) - lie(tilted.getX(i), tilted.getZ(i))).toBeCloseTo(g.attributes.position.getY(i), 4);
  });

  it('in your shelter the bed keeps under the groundsheet, the pad and the bag', () => {
    const c = camp('cabin'), top = (kit: string[]) => {
      c.g.s.kit = kit as typeof c.g.s.kit; const room = new Room(c.g, c.st, c.M, PICTURES(), new RoomMats(PICTURES())); room.refresh(); let y = -9;
      room.scene.traverse((q) => { const m = q as THREE.Mesh; if (m.isMesh && m.material === c.M.laid!.boughs) { m.updateWorldMatrix(true, false); y = Math.max(y, new THREE.Box3().setFromObject(m, true).max.y); } }); room.dispose(); return y;
    };
    expect(top([])).toBeGreaterThan(0.11); for (const k of ['groundsheet', 'pad', 'bag']) { expect(top([k]), k).toBeLessThan(0.1025); expect(top([k]), k).toBeGreaterThan(0.05); } c.camp.dispose();
  });
});

describe('fallen trees', () => {
  beforeAll(async () => { await come(); });

  it('come in three kinds, a few of them with the ground standing up in their roots', () => {
    const n = { torn: 0, snapped: 0, sunk: 0 }; for (let id = 0; id < 1000; id++) n[fallenAs(id)]++; expect(n.torn).toBeGreaterThan(100); expect(n.torn).toBeLessThan(300); expect(Math.min(n.snapped, n.sunk)).toBeGreaterThan(300); expect(fallenAs(77)).toBe(fallenAs(77));
  });

  it('lie on the ground about their tile, simpler further off, with earth only on the roots that came up', () => {
    expect(fallenReady()).toBe(true);
    for (const name of FALLEN) {
      const g = fallen(name), p = g.attributes.position, col = g.attributes.color, box = g.boundingBox!, runs = g.userData.runs as [number, number][];
      expect(box.min.y, name).toBeGreaterThan(-0.6); expect(box.min.y, name).toBeLessThan(0); expect(box.max.x - box.min.x, name).toBeGreaterThan(3); expect(Math.max(box.max.x, -box.min.x, box.max.z, -box.min.z), name).toBeLessThan(3);
      expect(runs[1][1], `${name}: far off`).toBeLessThan(runs[0][1] * 0.6); expect(g.index!.count).toBe(runs[0][1] + runs[1][1]);
      const earth: number[] = []; for (let i = 0; i < p.count; i++) if (col.getZ(i) < 0) earth.push(i);
      if (name !== 'torn') { expect(earth, name).toEqual([]); continue; }
      expect(earth.length).toBeGreaterThan(50); expect(earth.length).toBeLessThan(p.count / 2); for (const i of earth) expect(p.getX(i), 'at the one end').toBeLessThan(-1);
      // Near and far alike, or the roots would turn to bark as you walk off.
      for (const [from, n] of runs) { let k = 0; for (let i = from; i < from + n; i++) if (col.getZ(g.index!.getX(i)) < 0) k++; expect(k).toBeGreaterThan(20); expect(k % 3).toBe(0); }
    }
    // What stands up at one end is where a tap looks for it.
    for (const [name, end] of Object.entries(UPRIGHT)) { const p = fallen(name as 'torn').attributes.position; let high = 0; for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i) - end.x, p.getZ(i)) < end.r) high = Math.max(high, p.getY(i)); expect(high, name).toBeGreaterThan(end.high * 0.85); }
  });
});
