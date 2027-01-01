/** The day-1 plane takes off, and the medics' craft come down, where there's room for them at their real size (src/depart.ts). */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Game, newGame } from '../../src/sim/game';
import { Tile } from '../../src/sim/world';
import { ARRIVE, LEAD, planPickup, rideAt, type P } from '../../src/game/pickup';
import { departAt, departure, roomFor, type Site } from '../src/depart';
import { S, treeGone } from '../src/kit';
import { isTree } from '../src/plants';

const run = (code: string, slot: number) => {
  const g = new Game(newGame(code, slot, [])), on = (x: number, y: number) => (g.objIndex.get(g.idx(x, y)) ?? []).filter((o) => g.amountOf(o) > 0);
  const site: Site = { w: g.world.w, h: g.world.h, tile: (x, y) => g.tileAt(x, y), blocked: (x, y) => on(x, y).length > 0, tall: (x, y) => on(x, y).some((o) => isTree(o.type)) };
  /** Metres from a place to the nearest trunk. */
  const clear = (p: P) => { let w = 9; for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const x = Math.floor(p.x) + i, y = Math.floor(p.y) + j; if (site.tall(x, y)) w = Math.min(w, Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y)); } return w * S; };
  const wet = (p: P) => [Tile.Water, Tile.Deep].includes(g.tileAt(Math.floor(p.x), Math.floor(p.y)));
  return { you: { x: g.s.x, y: g.s.y }, site, clear, wet };
};
const STARTS = Array.from({ length: 16 }, (_, i) => run(`depart${i}`, i % 12));
/** Half its wings, or its blades (metres). */
const WING = 5.8, BLADE = 4.8;

describe('the floatplane on day 1', () => {
  it('takes off from open water clear of the trees and of you, or else goes by in front of you, over them', () => {
    let over = 0, touched = 0;
    for (const { you, site, clear, wet } of STARTS) {
      const f = departure(site, you, { x: 0.6, y: -0.8 });
      if (f.up) { over++; for (let t = 0; t < 20; t++) expect(departAt(f, t)!.alt).toBeGreaterThan(13); expect((f.start.x - you.x) * 0.6 - (f.start.y - you.y) * 0.8).toBeGreaterThan(10); continue; }
      expect(wet(f.start)).toBe(true); expect(Math.hypot(f.start.x - you.x, f.start.y - you.y)).toBeGreaterThan(4);
      let hit = false;
      for (let t = 0; t < 8; t += 0.2) { const p = departAt(f, t)!; if (p.alt < 9 && clear(p) < WING) hit = true; if (p.alt < 4) expect(Math.hypot(p.x - you.x, p.y - you.y) * S).toBeGreaterThan(5); }
      if (hit) touched++;
    }
    expect(touched).toBeLessThanOrEqual(1); expect(over).toBeLessThan(STARTS.length * 0.6);
  });
  it('climbs away for good', () => {
    const { you, site } = STARTS[0], f = departure(site, you, { x: 1, y: 0 }); let high = 0;
    for (let t = 0; t < 23.9; t += 0.5) { const p = departAt(f, t)!; expect(p.alt).toBeGreaterThanOrEqual(high - 1e-6); high = p.alt; expect(Math.abs(p.bank)).toBeLessThanOrEqual(0.55); }
    expect(high).toBeGreaterThan(28); expect(departAt(f, 24)).toBeNull();
  });
});

describe("the medics' ride", () => {
  const touches = (r: typeof STARTS[number], p: ReturnType<typeof roomFor>) => { const half = p.ride === 'plane' ? WING : BLADE, top = p.ride === 'plane' ? 19 : 17; for (let t = 0; t < LEAD + ARRIVE; t += 0.05) { const a = rideAt(p, t); if (a.alt * top < 9 && r.clear(a) < half) return true; } return false; };
  it('leaves a boat to the plan both games share', () => {
    for (const r of STARTS) { const p = planPickup(r.site, r.you, 3, 'medical', 'x'); if (p.ride === 'boat') expect(roomFor(r.site, p, () => 0, false)).toBe(p); }
  });
  it('lands the plane on the ice with its wings clear, and sends the helicopter where it has no room', () => {
    let was = 0, now = 0;
    for (const r of STARTS) {
      const old = planPickup(r.site, r.you, 40, 'medical', 'x'), p = roomFor(r.site, old, () => 0, true); if (touches(r, old)) was++; if (touches(r, p)) now++;
      if (p.ride === 'plane') { expect(touches(r, p)).toBe(false); expect(r.wet(p.stop)).toBe(true); expect(r.wet(p.touch)).toBe(true); }
      const d = Math.hypot(p.stop.x - r.you.x, p.stop.y - r.you.y); expect(d).toBeGreaterThan(3.5); expect(d).toBeLessThan(10.5); expect(Math.hypot(p.meet.x - r.you.x, p.meet.y - r.you.y)).toBeCloseTo(1.1, 5);
    }
    expect(now).toBeLessThan(was / 2);
  });
  it('keeps the helicopter off open water, creeks and steep ground', () => {
    let steep = 0;
    for (const r of STARTS) {
      const p = roomFor(r.site, planPickup(r.site, r.you, 22, 'medical', 'x'), (x) => (x > r.you.x ? x * 3 : 0), false); expect(p.ride).toBe('heli');
      expect([Tile.Water, Tile.Deep, Tile.Creek]).not.toContain(r.site.tile(Math.floor(p.stop.x), Math.floor(p.stop.y))); if (p.stop.x > r.you.x + 0.7) steep++;
    }
    expect(steep).toBeLessThan(4);
  });
});

describe('a tree between you and the camera', () => {
  it('goes whole, by where its foot stands, and no other does', () => {
    const eye = new THREE.Vector3(0, 3, 0), me = new THREE.Vector3(10, 0, 0);
    expect(treeGone(5, 0.5, eye, me)).toBe(true); expect(treeGone(5, -1.1, eye, me)).toBe(true);
    expect(treeGone(5, 2, eye, me)).toBe(false); expect(treeGone(11, 0, eye, me)).toBe(false); expect(treeGone(-3, 0, eye, me)).toBe(false);
  });
});
