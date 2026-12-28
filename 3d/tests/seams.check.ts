/** Firelight at night through the gaps of a cabin whose chinking has worn out, seen from outside (#254). Looks only. */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Game, newGame } from '../../src/sim/game';
import type { Structure } from '../../src/sim/state';
import { Camp } from '../src/camp';
import type { Puffs } from '../src/fx';
import type { Land } from '../src/land';
import type { Textures } from '../src/paint';
import type { Plants } from '../src/plants';
import { BODY } from '../src/eye';
import { seamGlow, seamsOf } from '../src/seams';

const cabin = (wear: number, fuel: number, id = 900) => {
  const g = new Game(newGame('seams', 0, [])), x = Math.floor(g.s.x), y = Math.floor(g.s.y); g.s.inv = {};
  g.s.structures = [{ id, type: 'cabin', x, y, progress: 9999, built: true, fuel: 0, lastCheck: 0, wear } as Structure, { id: 950, type: 'campfire', x, y, progress: 99, built: true, fuel, lastCheck: 0 } as Structure];
  const camp = new Camp(g, { relief: { at: () => 0 }, floor: () => 0 } as unknown as Land, { spots: new Map(), touch() {} } as unknown as Plants, {} as Textures), puffs = { add() {} } as unknown as Puffs;
  const mesh = () => { let m: THREE.Mesh | null = null; camp.group.traverse((o) => { if ((o as THREE.Mesh).material === camp.mats.seam) m = o as THREE.Mesh; }); return m as THREE.Mesh | null; };
  /** How much light comes out of the walls, by the shapes and their colours, once the evening is this dark. */
  const glow = (dark: number) => { camp.refresh(); camp.animate(0, dark, puffs, puffs); const m = mesh(), c = m?.geometry.getAttribute('color'); if (!m || !c || !camp.mats.seam.visible) return 0; let sum = 0; for (let i = 0; i < c.count; i++) sum += c.getX(i); return sum * camp.mats.seam.color.r; };
  /** The corners of the lit shapes in the cabin's own space. */
  const points = () => { camp.refresh(); const p = mesh()?.geometry.getAttribute('position'); return p ? Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p as THREE.BufferAttribute, i)) : []; };
  return { g, camp, home: g.s.structures[0], fire: g.s.structures[1], glow, points };
};

describe('firelight through a worn cabin (#254)', () => {
  it('shows only while a fire burns in it, only once it has worn, and only as it gets dark', () => {
    expect(cabin(60, 200).glow(1)).toBeGreaterThan(0); expect(cabin(60, 0).glow(1), 'no fire').toBe(0); expect(cabin(0, 200).glow(1), 'fresh chinking').toBe(0); expect(cabin(30, 200).glow(1), 'sound yet').toBe(0); expect(cabin(60, 200).glow(0), 'by day').toBe(0);
    const c = cabin(60, 200); let last = 0; for (const dark of [0, 0.2, 0.4, 0.6, 0.8, 1]) { const now = c.glow(dark); expect(now).toBeGreaterThanOrEqual(last * 0.8); last = now; } expect(c.glow(0.5)).toBeLessThan(last);
  });

  it('grows with the wear, each light staying where it was; re-chinked it stops; a shut door changes nothing', () => {
    const c = cabin(41, 200); let last = 0, had: string[] = []; const key = (p: THREE.Vector3) => p.toArray().map((v) => v.toFixed(3)).join(), counts = new Set<number>();
    for (const wear of [41, 43, 45, 47, 49, 55, 80]) { c.home.wear = wear; const now = c.glow(1), at = c.points().map(key); expect(now, `${wear}`).toBeGreaterThanOrEqual(last * 0.9); const here = new Set(at.map((k) => k.split(',')[1])); for (const k of had) expect(here.has(k.split(',')[1])).toBe(true); expect(at.length).toBeGreaterThanOrEqual(had.length); last = now; had = at; counts.add(at.length); }
    expect(counts.size, 'by degrees').toBeGreaterThan(2);
    const before = c.points().map(key); c.home.doorShut = true; expect(c.points().map(key)).toEqual(before); expect(c.glow(1)).toBeGreaterThan(0);
    c.home.wear = 0; expect(c.glow(1)).toBe(0); expect(c.points()).toEqual([]);
  });

  it("doesn't build the cabin again for each day of wear", () => {
    const c = cabin(38, 200); c.camp.refresh(); const n = c.camp.built; for (let w = 38; w < 60; w += 0.25) { c.home.wear = w; c.camp.refresh(); } expect(c.camp.built - n).toBeLessThan(8);
    const out = cabin(38, 0); out.camp.refresh(); const m = out.camp.built; for (let w = 38; w < 49; w += 0.25) { out.home.wear = w; out.camp.refresh(); } expect(out.camp.built, 'nor at all with no fire in').toBe(m);
  });

  it('lies as short broken lines between the logs, on both sides, the back and the front, clear of the doorway, the window and the corners', () => {
    const { half: w, near, far } = BODY.cabin, sides = { left: 0, right: 0, back: 0, front: 0 };
    for (const id of [1, 7, 900, 4242]) {
      const all = seamsOf(id); expect(seamsOf(id)).toEqual(all); expect(all.length).toBeGreaterThan(40); expect(all.length).toBeLessThan(140);
      for (const q of all) {
        expect(q.len).toBeGreaterThan(0.08); expect(q.len).toBeLessThan(0.9); expect(q.y).toBeGreaterThan(0.2); expect(q.y).toBeLessThan(2.05);
        if (q.side === 'left' || q.side === 'right') { sides[q.side]++; expect(q.at + q.len / 2).toBeLessThan(-near - 0.15); expect(q.at - q.len / 2).toBeGreaterThan(-far + 0.15); } else {
          sides[q.side]++; const a = q.at - q.len / 2, b = q.at + q.len / 2; expect(Math.max(Math.abs(a), Math.abs(b))).toBeLessThan(w - 0.15);
          if (q.side === 'front') { if (q.y < 1.95) expect(b < -0.55 || a > 0.55, `door ${a} ${b}`).toBe(true); if (q.y > 0.9 && q.y < 1.62) expect(b < 0.68 || a > 2.1, `window ${a} ${b}`).toBe(true); }
        }
      }
    }
    for (const [k, n] of Object.entries(sides)) expect(n, k).toBeGreaterThan(20); expect(seamsOf(1)).not.toEqual(seamsOf(2));
  });

  it('is fainter than the light at the window, even as the fire flares', () => {
    const c = cabin(80, 200); c.camp.refresh(); c.camp.animate(0, 1, { add() {} } as unknown as Puffs, { add() {} } as unknown as Puffs); let seam = 0, pane = 0, most = 0; for (let t = 0; t < 20; t += 0.02) { seamGlow(c.camp.mats.seam, 1, t); most = Math.max(most, c.camp.mats.seam.color.r); }
    c.camp.group.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const k = m.geometry.getAttribute('color'); let top = 0, sum = 0; if (k) for (let i = 0; i < k.count; i++) { top = Math.max(top, k.getX(i)); sum += k.getX(i); } if (m.material === c.camp.mats.seam) seam = top * most; if (m.material === c.camp.mats.void) pane = Math.max(pane, top); void sum; });
    expect(seam).toBeGreaterThan(0.1); expect(seam).toBeLessThan(pane);
  });
});
