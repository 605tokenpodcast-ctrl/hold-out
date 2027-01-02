/** The cabin's floor of split poles (#275), and the frost that creeps in from its corners (#276). */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Game, newGame } from '../../src/sim/game';
import type { Structure } from '../../src/sim/state';
import { frostLevel, roomHeat } from '../../src/game/room-look';
import { Camp } from '../src/camp';
import type { Land } from '../src/land';
import type { Textures } from '../src/paint';
import type { Plants } from '../src/plants';
import { Room, RoomMats } from '../src/room';

const g = new Game(newGame('floor', 0, [])), at = { x: Math.floor(g.s.x), y: Math.floor(g.s.y) };
const camp = new Camp(g, { relief: { at: () => 0 }, floor: () => 0 } as unknown as Land, { spots: new Map(), touch() {} } as unknown as Plants, {} as Textures);
const home = (id: number, type = 'cabin') => ({ id, type, ...at, progress: 9999, built: true, fuel: 0, lastCheck: 0 }) as Structure;
/** A corner of the floor, and how light it is there. */
interface Spot { x: number; y: number; z: number; light: number }
/** The triangles underfoot in a cabin, of wood and of earth. */
function underfoot(id: number) {
  const st = home(id); g.s.structures = [st];
  const own = new RoomMats({} as Textures), room = new Room(g, st, camp.mats, {} as Textures, own), wood: Spot[][] = [], earth: Spot[][] = [];
  (room as unknown as { shell: THREE.Group }).shell.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh || (m.material !== own.wall && m.material !== own.floor)) return;
    const p = m.geometry.attributes.position, c = m.geometry.attributes.color, ix = m.geometry.index!;
    for (let i = 0; i < ix.count; i += 3) { const t = [0, 1, 2].map((k) => { const j = ix.getX(i + k); return { x: p.getX(j), y: p.getY(j), z: p.getZ(j), light: c.getX(j) + c.getY(j) + c.getZ(j) }; }); if (t.every((s) => s.y < 0.02)) (m.material === own.wall ? wood : earth).push(t); }
  });
  room.dispose(); return { wood, earth };
}
type Floor = ReturnType<typeof underfoot>;
/** What's uppermost at a place: how high it lies, how light it is, and whether it's wood. */
function top(f: Floor, x: number, z: number): { y: number; light: number; wood: boolean } | null {
  let best: { y: number; light: number; wood: boolean } | null = null;
  for (const [list, wood] of [[f.wood, true], [f.earth, false]] as const) for (const [a, b, c] of list) {
    const d = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z); if (Math.abs(d) < 1e-9) continue;
    const u = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / d, v = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / d, w = 1 - u - v; if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
    const y = a.y * u + b.y * v + c.y * w; if (!best || y > best.y) best = { y, light: a.light * u + b.light * v + c.light * w, wood };
  }
  return best;
}
/** The faces of the poles you'd cross going from wall to wall at `z`: where each starts and ends. Between them it's lower than you'd tread. */
function across(f: Floor, z: number): [number, number][] {
  const out: [number, number][] = []; let from: number | null = null;
  for (let x = -2.1; x <= 2.1; x += 0.004) { const t = top(f, x, z), on = !!t && t.wood && t.y > -0.0135; if (on && from === null) from = x; if (!on && from !== null) { out.push([from, x]); from = null; } }
  return out;
}

describe('the floor of a cabin (#275)', () => {
  const floors = [900, 17, 341].map(underfoot), f = floors[0];

  it('is of poles split by hand: some twice as wide as others, their edges wandering', () => {
    for (const q of floors) {
      const row = across(q, 0.9).filter(([a, b]) => a > -2.05 && b < 2.05), wide = row.map(([a, b]) => b - a);
      expect(row.length).toBeGreaterThan(8); expect(Math.max(...wide) / Math.min(...wide)).toBeGreaterThan(1.6);
      // The same gaps, followed along: none of them runs straight.
      const mids = [0.5, 0.7, 0.9, 1.1, 1.3].map((z) => across(q, z)), gap = (r: [number, number][], x: number) => { let best = 9; for (const [, b] of r) if (Math.abs(b - x) < Math.abs(best - x)) best = b; return best; };
      const strays = row.map(([, b]) => { const at = mids.map((r) => gap(r, b)); return Math.max(...at) - Math.min(...at); }).sort((a, b) => a - b); expect(strays[strays.length >> 1]).toBeGreaterThan(0.008);
    }
  });

  it('lies a little uneven, but no more than you could walk on without looking: nothing stands off it or sinks in it', () => {
    for (const q of floors) {
      const ys: number[] = [];
      for (let x = -1.88; x <= 1.88; x += 0.093) for (let z = -1.7; z <= 1.9; z += 0.117) { const t = top(q, x, z)!; expect(t, `a hole at ${x.toFixed(2)}, ${z.toFixed(2)}`).toBeTruthy(); expect(t.y).toBeLessThan(0.0045); expect(t.y).toBeGreaterThan(-0.05); ys.push(t.y); }
      ys.sort((a, b) => a - b); expect(ys[Math.floor(ys.length * 0.15)], 'most of it is a sole\'s thickness from level').toBeGreaterThan(-0.014); expect(ys[Math.floor(ys.length * 0.8)] - ys[Math.floor(ys.length * 0.25)]).toBeGreaterThan(0.002);
      // Under what's set down in the middle, by the hearth, along the wall and by the bed: something to stand on within its own breadth, and nothing through it.
      for (const [x, z, half] of [[0.3, 0.4, 0.09], [0.1, 0.54, 0.05], [0.65, 0.3, 0.04], [0, 0.28, 0.08], [0.4, 0.12, 0.09], [0.35, 0.72, 0.07], [-0.73, -0.9, 0.09], [-0.59, -1.32, 0.1], [-1.7, 0.4, 0.2], [0.73, -0.2, 0.07], [1.35, -0.75, 0.3]]) {
        let hi = -1; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) hi = Math.max(hi, top(q, x + i / 3 * half, z + j / 3 * half)!.y); expect(hi, `at ${x}, ${z}`).toBeGreaterThan(-0.0085); expect(hi).toBeLessThan(0.0045);
      }
      // And no way through to nothing under the walls or at the sill.
      for (let x = -2.25; x <= 2.25; x += 0.15) for (const z of [-2.12, 2.1]) expect(top(q, x, z)).toBeTruthy();
      for (const x of [-2.25, 2.25]) for (let z = -2.1; z <= 2.1; z += 0.15) expect(top(q, x, z)).toBeTruthy();
    }
  });

  it('has poles that end where they end, and bare trodden earth before the hearth', () => {
    for (const q of floors) {
      const ends = new Set<number>(); // the ends of poles out in the room: a corner row lower than its face
      for (const t of q.wood) for (const s of t) if (s.y < -0.02 && Math.abs(s.x) < 2 && s.z > -0.9 && s.z < 1.7) { const over = top(q, s.x, s.z); if (over && !over.wood) ends.add(Math.round(s.z * 20)); }
      expect(ends.size).toBeGreaterThan(3);
      for (const x of [-1.7, -1.35, -1]) expect(top(q, x, -0.55)!.wood, 'under the edge of the fire').toBe(false);
      expect(top(q, 0.4, -1)!.wood || top(q, 0.46, -1)!.wood).toBe(true);
    }
  });

  it('is darker where you walk, from the door to the hearth and the bed', () => {
    for (const q of floors) {
      const mean = (at: [number, number][]) => { let n = 0, sum = 0; for (const [x, z] of at) for (let dx = -0.12; dx <= 0.12; dx += 0.03) { const t = top(q, x + dx, z)!; if (t.wood) { sum += t.light; n++; } } return sum / n; };
      const way = mean([[0, 1.5], [0, 1.2], [-0.05, 0.9], [-0.35, 0.2], [0.4, 0.1]]), off = mean([[-1.3, 1.5], [1.4, 1.5], [-1.2, 1.0], [1.5, 1.0], [-1.0, 1.3]]); expect(way).toBeLessThan(off * 0.85);
    }
  });

  it('is the same each time for the same cabin, another for another, and no heavier than the boards were', () => {
    const sum = (q: Floor) => [...q.wood, ...q.earth].flat().reduce((s, v) => s + v.x * 3 + v.y * 5 + v.z * 7 + v.light, 0);
    expect(sum(underfoot(900))).toBe(sum(f)); expect(sum(floors[1])).not.toBeCloseTo(sum(f), 2);
    for (const q of floors) expect(q.wood.length + q.earth.length).toBeLessThan(1500); // 1,294 as boards
  });
});

describe('frost in a cabin (#276)', () => {
  type Fire = Structure & { coals?: number };
  /** A cold night in a cabin whose fire went out `ago` minutes back. */
  const cold = (id: number, ago: number, type = 'cabin') => {
    const st = home(id, type), fire = { id: id + 1, type: 'campfire', ...at, progress: 9999, built: true, fuel: 0, lastCheck: 0 } as Fire; g.s.structures = [st, fire];
    for (let d = 40; d < 80; d++) { g.s.minute = d * 1440 + 5 * 60; if (g.air < 15) break; } expect(g.air).toBeLessThan(15);
    fire.lastCheck = g.s.minute; st.warmUntil = g.s.minute - ago; const own = new RoomMats({} as Textures);
    return { st, fire, own, room: new Room(g, st, camp.mats, {} as Textures, own), want: () => frostLevel(roomHeat(g, st), g.air) };
  };

  it('is there as you come in, and doesn\'t race over the walls while you watch', () => {
    const c = cold(900, 600); expect(c.want()).toBeGreaterThan(0.9); c.room.update(1 / 30); expect(c.own.frost.value).toBeCloseTo(c.want(), 5); c.room.dispose();
  });

  it('goes little by little once a fire is lit, till there\'s none', () => {
    const c = cold(900, 600); c.room.update(1 / 30); c.fire.fuel = 200; c.fire.lastCheck = g.s.minute; expect(c.want()).toBe(0);
    let was = c.own.frost.value, most = 0; for (let i = 0; i < 30 * 12; i++) { c.room.update(1 / 30); most = Math.max(most, Math.abs(c.own.frost.value - was)); was = c.own.frost.value; }
    expect(most).toBeLessThan(0.01); expect(was).toBe(0); c.room.dispose();
    const lit = cold(900, 0); lit.fire.fuel = 200; lit.fire.lastCheck = g.s.minute; lit.room.dispose(); const again = new Room(g, lit.st, camp.mats, {} as Textures, lit.own); expect(lit.own.frost.value, 'none with the fire going').toBe(0); again.update(1 / 30); expect(lit.own.frost.value).toBe(0); again.dispose();
  });

  it('knows a cabin\'s corners and its hearth, and lies evenly in a hut as it did', () => {
    const c = cold(900, 600); expect(c.own.lie.value.toArray()).toEqual([2.2, 2, -1.35, -1.2]); c.room.dispose();
    const hut = cold(902, 600, 'aframe'); expect(hut.own.lie.value.x).toBe(0); hut.room.dispose();
  });

  it('is in the walls, the chinking, the roof and the floor by one sum, with no shader of its own', () => {
    const own = new RoomMats({} as Textures), of = (m: THREE.Material) => { const sh = { uniforms: {} as Record<string, unknown>, vertexShader: '', fragmentShader: '#include <common>\n#include <color_fragment>' }; m.onBeforeCompile(sh as never, null as never); return sh; };
    for (const m of [own.wall, own.pack, own.bough, own.heap, own.floor]) { const sh = of(m); expect(sh.uniforms.uFrost).toBe(own.frost); expect(sh.uniforms.uLie).toBe(own.lie); expect(sh.fragmentShader.match(/hoar\(/g)!.length).toBe(2); }
    const mats = Object.values(own).filter((m) => (m as THREE.Material | null)?.isMaterial); expect(mats.length, 'with the lamp\'s flame (#273), stale air (#268), the ground round a hut and the leaves over one').toBe(11); own.dispose();
  });
});
