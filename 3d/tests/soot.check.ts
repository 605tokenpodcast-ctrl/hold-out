/** A cabin's chimney and hearth blacken with the fires burned there (#256). Looks only. */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Game, newGame } from '../../src/sim/game';
import type { Structure } from '../../src/sim/state';
import { Camp } from '../src/camp';
import { CHIMNEY } from '../src/eye';
import { gear, loadGear } from '../src/gear';
import type { Land } from '../src/land';
import type { Textures } from '../src/paint';
import type { Plants } from '../src/plants';
import { Room, RoomMats } from '../src/room';
import { HearthUse, stainOf, sootyChimney, sootyHearth } from '../src/soot';

const DAY = 1440;
const cabined = (day = 30) => {
  const g = new Game(newGame('soot', 0, [])), s = g.s, x = Math.floor(s.x), y = Math.floor(s.y); s.inv = {}; s.minute = (day - 1) * DAY;
  s.structures = [{ id: 900, type: 'cabin', x, y, progress: 9999, built: false, fuel: 0, lastCheck: 0 } as Structure, { id: 901, type: 'campfire', x, y, progress: 99, built: true, fuel: 0, lastCheck: 0 } as Structure];
  return { g, s, cabin: s.structures[0], fire: s.structures[1] };
};
/** Lets `min` minutes go by, a step at a time, with the fire kept in or let go out. */
const pass = (use: HearthUse, o: ReturnType<typeof cabined>, min: number, lit: boolean, by = 10) => { for (let t = 0; t < min; t += by) { o.fire.fuel = lit ? 200 : 0; use.watch(); o.s.minute += by; o.fire.fuel = lit ? 200 - by : 0; use.watch(); } };
const light = (g: THREE.BufferGeometry, inside: (x: number, y: number, z: number) => boolean) => { const p = g.getAttribute('position'), c = g.getAttribute('color'); let sum = 0, n = 0; for (let i = 0; i < p.count; i++) if (inside(p.getX(i), p.getY(i), p.getZ(i))) { sum += c ? c.getX(i) + c.getY(i) + c.getZ(i) : 3; n++; } expect(n).toBeGreaterThan(20); return sum / n; };

describe('soot on a cabin (#256)', () => {
  let kept: Map<string, string>;
  beforeAll(async () => { vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } }); await loadGear(); });
  beforeEach(() => { kept = new Map(); vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) }); });

  it('builds slowly: a few days of fires barely show, a long stay plainly, and it never ends at more than 1', () => {
    expect(stainOf(0)).toBe(0); expect(stainOf(3 * 700)).toBeLessThanOrEqual(0.25); expect(stainOf(3 * 700)).toBeGreaterThan(0); expect(stainOf(35 * 700)).toBeGreaterThan(0.8); expect(stainOf(1e9)).toBe(1);
    for (let m = 0; m < 60000; m += 200) expect(stainOf(m + 200)).toBeGreaterThanOrEqual(stainOf(m)); expect(new Set(Array.from({ length: 400 }, (_, i) => stainOf(i * 200))).size, 'in few steps, so the stones are seldom made again').toBeLessThan(14);
  });

  it('counts only while the fire in the cabin burns', () => {
    const o = cabined(), use = new HearthUse(o.g, ''); use.watch(); o.cabin.built = true; use.watch(); expect(use.of(900)).toBe(0);
    pass(use, o, 600, false); expect(use.minutes(900)).toBe(0); pass(use, o, 600, true); expect(use.minutes(900)).toBe(600); pass(use, o, 3000, false); expect(use.minutes(900)).toBe(600);
    // Asleep while it burned down: as long as its wood lasted, no longer.
    o.fire.fuel = 120; use.watch(); o.s.minute += 480; o.fire.fuel = 0; use.watch(); expect(use.minutes(900)).toBe(720);
    // Nor has mending the walls anything to do with it.
    o.cabin.wear = 60; use.watch(); o.cabin.wear = 0; use.watch(); expect(use.minutes(900)).toBe(720);
  });

  it('is kept on this device with the run, and picks up where it was', () => {
    const o = cabined(); let use = new HearthUse(o.g, 'r1'); use.watch(); o.cabin.built = true; pass(use, o, 5000, true); const n = use.minutes(900); expect(n).toBe(5000);
    use = new HearthUse(o.g, 'r1'); expect(use.minutes(900)).toBeGreaterThan(n - 60); expect(use.minutes(900)).toBeLessThanOrEqual(n); use.watch(); expect(use.minutes(900)).toBe(n);
    const was = JSON.stringify(o.s); use.watch(); expect(JSON.stringify(o.s), 'the run knows nothing of it').toBe(was);
  });

  it('a cabin finished while you play starts clean, and is still clean after a reload before its first fire has burned long (#258)', () => {
    for (const other of [false, true]) {
      const o = cabined(20), run = `new${other}`; if (other) o.s.structures.push({ ...o.cabin, id: 902, x: o.cabin.x + 9, built: true }); // with an older cabin by it, too
      const use = new HearthUse(o.g, run); use.watch(); o.cabin.built = true; use.watch(); expect(new HearthUse(o.g, run).minutes(900), 'as soon as it is up').toBe(0);
      pass(use, o, 15, true, 5); expect(new HearthUse(o.g, run).of(900)).toBe(0); if (other) expect(new HearthUse(o.g, run).of(902), 'the older one keeps its guess').toBeGreaterThan(0.2);
    }
  });
  it('the last few minutes are kept as you leave the game', () => {
    const o = cabined(20), camp = new Camp(o.g, { relief: { at: () => 0 }, floor: () => 0 } as unknown as Land, { spots: new Map(), touch() {} } as unknown as Plants, {} as Textures, 'left'); camp.refresh(); o.cabin.built = true; camp.refresh();
    pass(camp.hearths, o, 20, true, 5); camp.dispose(); expect(new HearthUse(o.g, 'left').minutes(900)).toBe(20);
  });

  it('a cabin this device has not seen before has had fires for about half the days of the run', () => {
    const young = cabined(8), old = cabined(70); young.cabin.built = old.cabin.built = true; kept.set('3d.soot.bad', 'nonsense');
    const a = new HearthUse(young.g, ''), b = new HearthUse(old.g, 'bad'); expect(a.of(900)).toBeLessThanOrEqual(0.25); expect(b.of(900)).toBeGreaterThan(0.6);
  });

  it('stains the chimney from its mouth down, and the hearth from the fire up; clean stones are left as they are, and none goes black', () => {
    const same = sootyChimney(0), black = sootyChimney(1), half = sootyChimney(0.5), rim = (_x: number, y: number) => y > CHIMNEY.top - 0.18, low = (_x: number, y: number) => y < CHIMNEY.top - 1.6;
    // The stones as they were made, stood up where the cabin's are: their mouth over its ridge (#278), and still down to the ground.
    const clean = gear('chimney'), a = new THREE.Box3().setFromBufferAttribute(clean.getAttribute('position') as THREE.BufferAttribute), b = new THREE.Box3().setFromBufferAttribute(same.getAttribute('position') as THREE.BufferAttribute), k = (b.max.y - b.min.y) / (a.max.y - a.min.y);
    expect(b.max.y).toBeGreaterThan(CHIMNEY.top - 0.1); expect(b.max.y).toBeLessThan(CHIMNEY.top + 0.12); expect(b.min.y, 'and down into the roof').toBeLessThan(2.42); clean.scale(k, k, k).translate(0, b.max.y - a.max.y * k, 0);
    expect(light(same, rim)).toBeCloseTo(light(clean, rim), 5); expect(light(half, rim)).toBeLessThan(light(clean, rim) * 0.75); expect(light(black, rim)).toBeLessThan(light(half, rim)); expect(light(black, rim)).toBeGreaterThan(light(clean, rim) * 0.08);
    expect(light(black, low), 'well down its side').toBeGreaterThan(light(clean, low) * 0.9);
    const h = gear('hearth'), full = sootyHearth(1), back = (x: number, y: number, z: number) => Math.abs(x) < 0.35 && y > 0.4 && y < 0.8 && z < -0.55, foot = (x: number, y: number, z: number) => Math.abs(x) > 0.55 && y < 0.5 && z > -0.5;
    expect(light(sootyHearth(0), back)).toBeCloseTo(light(h, back), 5); expect(light(full, back)).toBeLessThan(light(h, back) * 0.4); expect(light(full, back)).toBeGreaterThan(0); expect(light(full, foot)).toBeGreaterThan(light(h, foot) * 0.9);
  });

  it('shows on the cabin outside and in, each made again only as the stain changes', () => {
    const o = cabined(), camp = new Camp(o.g, { relief: { at: () => 0 }, floor: () => 0 } as unknown as Land, { spots: new Map(), touch() {} } as unknown as Plants, {} as Textures); camp.refresh(); o.cabin.built = true; o.fire.fuel = 200; camp.refresh();
    const stones = () => { let g!: THREE.BufferGeometry; camp.group.traverse((c) => { if ((c as THREE.Mesh).material === camp.mats.gear!.stone) g = (c as THREE.Mesh).geometry; }); return g; }, rim = (_x: number, y: number) => y > CHIMNEY.top - 0.7;
    const room = new Room(o.g, o.cabin, camp.mats, {} as Textures, new RoomMats({} as Textures), [0, -1], () => camp.hearths.of(900)), shell = () => (room as unknown as { shell: THREE.Object3D }).shell;
    const was = light(stones(), rim), in1 = shell(), n = camp.built; for (let i = 0; i < 6; i++) { o.s.minute += 10; camp.refresh(); room.refresh(); } expect(camp.built, 'an hour changes nothing').toBe(n); expect(shell()).toBe(in1);
    for (let i = 0; i < 20 * 72; i++) { o.s.minute += 10; o.fire.fuel = 200; camp.refresh(); }
    expect(camp.built - n).toBeGreaterThan(2); expect(camp.built - n).toBeLessThan(12); expect(light(stones(), rim)).toBeLessThan(was * 0.7);
    room.refresh(); expect(shell()).not.toBe(in1); room.dispose(); camp.dispose();
  });
});
