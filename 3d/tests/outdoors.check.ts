/** What you do with your hands at an outdoor camp, and how the camp keeps up with it: a door goes with the hand, a cabin goes up as you build it, things stand the way they were set, and what's put out or put down is still there after. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Game, newGame } from '../../src/sim/game';
import type { Structure } from '../../src/sim/state';
import { Camp, swungTo } from '../src/camp';
import { CABIN_ROWS, HEAPED, stepOf } from '../src/eye';
import { dawnAfter } from '../src/firemarks';
import type { Puffs } from '../src/fx';
import { loadGear, loadRaised } from '../src/gear';
import { S } from '../src/kit';
import type { Land } from '../src/land';
import type { Textures } from '../src/paint';
import type { Plants } from '../src/plants';
import { PotUse, steamOff, steams } from '../src/pot';
import { loadScans } from '../src/scans';

const puffs = { add() {} } as unknown as Puffs, at = (id: number, type: Structure['type'], x: number, y: number, more: Partial<Structure> = {}) => ({ id, type, x, y, progress: 9999, built: true, fuel: 0, lastCheck: 0, ...more }) as Structure;
const camped = (...of: [Structure['type'], number, number, Partial<Structure>?][]) => {
  const g = new Game(newGame('camp', 0, ['pot'])), x = Math.floor(g.s.x), y = Math.floor(g.s.y); g.s.inv = {}; g.s.structures = of.map(([type, dx, dy, more], i) => at(900 + i, type, x + dx, y + dy, more));
  return { g, x, y, camp: stood(g) };
};
const stood = (g: Game, run = '', tex = {} as Textures) => new Camp(g, { relief: { at: () => 0 }, floor: () => 0 } as unknown as Land, { spots: new Map(), touch() {} } as unknown as Plants, tex, run);
const part = (camp: Camp, name: string) => (camp as unknown as { parts: Map<string, { o: THREE.Object3D }> }).parts.get(name)?.o, corners = (o?: THREE.Object3D) => { let n = 0; o?.traverse((c) => { if ((c as THREE.Mesh).isMesh) n += (c as THREE.Mesh).geometry.attributes.position.count; }); return n; };
const pass = (camp: Camp, seconds: number) => { for (let t = 0; t < seconds; t += 0.05) camp.animate(0.05, 0, puffs, puffs); };

describe('the camp outdoors', () => {
  beforeAll(async () => { vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } }); await loadGear(); await loadRaised(); await loadScans(); });

  it('puts up something more of a cabin with every tenth of the work, and of a heap of snow with every quarter', () => {
    const { g, camp } = camped(['cabin', 0, 0, { built: false, progress: 0 }]), st = g.s.structures[0], seen: string[] = [];
    for (let i = 0; i < 10; i++) { st.progress = 240 * i + 5; expect(stepOf(st)).toBe(i); camp.refresh(); seen.push(`${corners(part(camp, 'st900'))}`); st.progress += 200; camp.refresh(); expect(`${corners(part(camp, 'st900'))}`, 'nothing new to see in between').toBe(seen[i]); }
    expect(new Set(seen).size).toBe(10); CABIN_ROWS.forEach((r, i) => { if (i) expect(r[0] + r[1]).toBeGreaterThanOrEqual(CABIN_ROWS[i - 1][0] + CABIN_ROWS[i - 1][1]); }); expect(HEAPED[HEAPED.length - 1]).toBe(1);
    st.built = true; camp.refresh(); const done = corners(part(camp, 'st900')); camp.refresh(true); const fresh = stood(g); fresh.refresh(true); expect(corners(part(fresh, 'st900'))).toBe(done); fresh.dispose(); camp.dispose();
  });

  it('swings a door with the hand that has it, and by itself if none has', () => {
    const { g, camp } = camped(['cabin', 0, 0]), st = g.s.structures[0]; camp.refresh(); let leaf!: THREE.Object3D; camp.group.traverse((o) => { if (o.name === 'leaf') leaf = o; }); const open = () => Math.abs(leaf.rotation.y), wide = open(); expect(wide).toBeGreaterThan(1.8);
    // The hand is ahead of the rules: it's as good as shut by the time they say so, and nothing jumps when they do.
    camp.swing(900, true); pass(camp, 0.15); expect(open()).toBeLessThan(wide); expect(open()).toBeGreaterThan(0.2); pass(camp, 0.4); expect(open()).toBeLessThan(0.02); const built = part(camp, 'st900'); st.doorShut = true; camp.refresh(); expect(open()).toBeLessThan(0.02); expect(part(camp, 'st900'), 'the cabin is not built again for it').toBe(built); pass(camp, 0.05);
    // Nobody called: it goes by the rules, and still swings.
    st.doorShut = false; camp.refresh(); expect(open()).toBeLessThan(0.02); pass(camp, 0.3); expect(open()).toBeGreaterThan(0.1); expect(open()).toBeLessThan(wide); pass(camp, 1); expect(open()).toBeCloseTo(wide, 3);
    // The hand let go of it before the job was done.
    camp.swing(900, true); pass(camp, 1); expect(open()).toBeLessThan(0.02); pass(camp, 5); expect(open()).toBeCloseTo(wide, 3);
    for (const shut of [true, false]) { expect(swungTo(shut, shut ? 1 : 0, 0)).toBeCloseTo(shut ? 1 : 0, 6); expect(swungTo(shut, shut ? 1 : 0, 1)).toBeCloseTo(shut ? 0 : 1, 6); }
    const D = camp.doorAt(900)!; expect(Math.hypot(D.by.x - D.x, D.by.z - D.z)).toBeLessThan(1); expect(camp.doorAt(1)).toBeNull(); camp.dispose();
  });

  it('stands what you set by hand the way you faced, and what was there before the way it always stood', () => {
    vi.stubGlobal('localStorage', undefined); const { g, x, y } = camped(['tipup', 4, 0]), camp = stood(g); camp.yaw = () => 1.1; camp.refresh(); expect(part(camp, 'st900')!.rotation.y).toBeCloseTo(((900 * 37) % 62) / 10, 5);
    g.s.structures.push(at(901, 'tipup', x + 6, y), at(902, 'cairn', x + 8, y), at(903, 'rack', x + 10, y)); camp.refresh(); camp.yaw = () => -2; camp.refresh(true); for (const id of [901, 902, 903]) expect(part(camp, `st${id}`)!.rotation.y, 'and keeps to it').toBeCloseTo(1.1, 5);
    camp.facing(901, 2.5); expect(part(camp, 'st901')!.rotation.y).toBeCloseTo(2.5, 5); camp.dispose();
  });

  it('hides what your hands have, and leaves the hole it was set in', () => {
    const { camp } = camped(['tipup', 4, 0], ['cairn', 6, 0]); camp.refresh(); const shown = (n: string) => part(camp, n)!.visible; expect(corners(part(camp, 'ice900'))).toBeGreaterThan(0);
    camp.away(900); expect([shown('st900'), shown('ice900'), shown('st901')]).toEqual([false, true, true]); camp.refresh(true); expect(shown('st900'), 'built again meanwhile').toBe(false); camp.away(null); expect(shown('st900')).toBe(true); camp.dispose();
  });

  it('hangs a batch on the rack strip by strip, and knows where the rack is', () => {
    const { g, x, y, camp } = camped(['rack', 2, 0], ['campfire', 0, 0, { fuel: 200 }]); g.s.inv = { meat_dried: 200, meat_raw: 5000 }; camp.refresh(); const bare = corners(part(camp, 'st900')); camp.smoking = { fish: 0, meat: 5000 }; camp.refresh(); const full = corners(part(camp, 'st900')); expect(full).toBeGreaterThan(bare);
    const seen = [0, 1 / 3, 2 / 3, 1].map((k) => { camp.strung(k); return corners(part(camp, 'st900')); }); expect(seen[0], 'what was there stays').toBe(bare); expect(seen[3]).toBe(full); seen.forEach((n, i) => { if (i) expect(n).toBeGreaterThan(seen[i - 1]); });
    camp.smoking = null; camp.strung(0); camp.smoking = { fish: 0, meat: 5000 }; camp.refresh(); expect(corners(part(camp, 'st900')), 'the next batch, if nobody counts it up').toBe(full);
    const R = camp.rackAt(x + 0.5, y + 0.5)!; expect([R.x, R.z]).toEqual([(x + 2.5) * S, (y + 0.5) * S]); const front = (R.x - (x + 0.5) * S) * -Math.sin(R.turn) + (R.z - (y + 0.5) * S) * -Math.cos(R.turn); expect(front, 'it lies the way you face').toBeGreaterThan(0); expect(camp.rackAt(x + 9, y)).toBeNull(); camp.dispose();
  });

  it('has the pot close by its fire, steaming for whatever is cooked, and no blacker for what never touched it', () => {
    for (let id = 900; id < 912; id++) { const { g } = camped(['campfire', 1, 0, { fuel: 200 }]), camp = stood(g, '', { scans: new THREE.Texture() } as Textures); g.s.structures[0].id = id; camp.refresh(); const f = camp.fires[0].at, p = camp.potAt(g.s.structures[0])!; expect(Math.hypot(p.x - f.x, p.z - f.z)).toBeLessThan(0.78); expect(camp.potAt({ id: 1 })).toBeNull(); camp.dispose(); }
    expect([steamOff('boil'), steamOff('render'), steamOff('fry'), steamOff('bannock'), steamOff('chop')]).toEqual(['pot', 'pot', 'pan', 'pan', false]); expect(steams('fry')).toBe(true);
    const s = new Game(newGame('camp', 0, ['pot'])).s, u = new PotUse(), n = u.count(s); s.inputs!.push(['a', 'fry'] as never, ['a', 'bannock'] as never, ['a', 'render'] as never); expect(u.count(s)).toBe(n); s.inputs!.push(['a', 'boil'] as never); expect(u.count(s)).toBe(n + 1);
  });

  it('leaves the black patch of a fire you put out till the next morning', () => {
    const { g, camp } = camped(['campfire', 1, 0, { fuel: 200 }]), s = g.s; s.minute = 3 * 1440 + 900; camp.refresh(); const f = camp.fires[0].at.clone(); s.structures = []; camp.refresh(); expect(part(camp, 'burnt900')!.position.distanceTo(f)).toBeLessThan(0.01); expect(camp.fires).toHaveLength(0);
    camp.animate(0.1, 0, puffs, puffs); const lit = camp.glows()[0]?.power ?? 0; expect(lit, 'it goes out, but not in one frame').toBeGreaterThan(0); pass(camp, 1.6); expect(camp.glows()).toHaveLength(0);
    s.minute = dawnAfter(s.minute) - 1; camp.refresh(); expect(part(camp, 'burnt900')).toBeDefined(); s.minute += 1; camp.refresh(); expect(part(camp, 'burnt900')).toBeUndefined(); camp.dispose();
  });

  it('shows a pack let down in a camp where the rest is out of sight, and where it lies, till you take it up', () => {
    const { g, x, y, camp } = camped(['aframe', 0, 0]), s = g.s; s.inv = { hide: 4, pemmican: 6000 }; s.at = { x, y, kept: true } as never; s.heft = 'gear'; camp.refresh(); expect(camp.heapAt(s.x, s.y)).toBeNull();
    delete s.heft; camp.refresh(); const H = camp.heapAt(s.x, s.y)!; expect(H).toBeTruthy(); expect(Math.hypot(H.x - s.x * S, H.z - s.y * S)).toBeCloseTo(0.95, 2); expect(corners(part(camp, 'load'))).toBeGreaterThan(0);
    s.heft = 'gear'; camp.refresh(); expect(part(camp, 'load')).toBeUndefined(); expect(camp.heapAt(s.x, s.y)).toBeNull(); camp.dispose();
  });

  it('brings the cords down where your hands peg them', () => {
    const { g, camp } = camped(['aframe', 0, 0, { lashed: true }], ['debris', 8, 0, { lashed: true }], ['leanto', 16, 0, { lashed: true }], ['cabin', 24, 0]); camp.refresh(); camp.group.updateMatrixWorld(true); expect(camp.lashAt(903)).toBeNull();
    for (const id of [900, 901, 902]) {
      const st = g.s.structures.find((q) => q.id === id)!; g.s.x = st.x + 0.5; g.s.y = st.y + 0.5; const L = camp.lashAt(id)!, v = new THREE.Vector3(); let near = 9;
      part(camp, `st${id}`)!.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh || m.material !== camp.mats.plain) return; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { m.localToWorld(v.fromBufferAttribute(p, i)); if (v.y < 0.25) near = Math.min(near, Math.hypot(v.x - L.x, v.z - L.z)); } });
      expect(near, st.type).toBeLessThan(0.12);
    }
    camp.dispose();
  });
});
