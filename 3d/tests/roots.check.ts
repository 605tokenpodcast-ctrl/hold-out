/** Roots and fallen sticks about the trees near you (src/roots.ts). */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { droppedBy, Roots, rootsOf } from '../src/roots';
import { S } from '../src/kit';

const land = { at: (x: number, y: number) => 0.4 * Math.sin(x * 1.3) + 0.3 * Math.cos(y * 0.9) }, tree = { id: 41, x: 20.5, y: 31.2, r: 0.18 };
const spots = (all: THREE.BufferGeometry[]) => all.flatMap((g) => { const p = g.attributes.position; return Array.from({ length: p.count }, (_, i) => [p.getX(i), p.getY(i), p.getZ(i)]); });

describe('roots over the forest floor', () => {
  it('run along the ground, never far over it, and end in it', () => {
    const all = rootsOf(land, tree, 6); expect(all.length).toBeGreaterThan(4);
    for (const [x, y, z] of spots(all)) { const up = y - land.at(x / S, z / S); expect(up).toBeLessThan(0.16); expect(up).toBeGreaterThan(-0.3); }
    for (const g of all) { const p = g.attributes.position, n = p.count; let top = -1; for (let i = n - 7; i < n; i++) top = Math.max(top, p.getY(i) - land.at(p.getX(i) / S, p.getZ(i) / S)); expect(top).toBeLessThan(0.012); }
  });
  it('are the same every time, and keep out of a camp', () => {
    expect(spots(rootsOf(land, tree, 6))).toEqual(spots(rootsOf(land, tree, 6)));
    const c = { x: 21, y: 31.2, r: 0.6 }; for (const [x, , z] of spots([...rootsOf(land, tree, 6, [c]), ...droppedBy(land, tree, [c])])) expect(Math.hypot(x / S - c.x, z / S - c.y)).toBeGreaterThan(c.r - 0.45);
  });
  it('have dead sticks about them, lying on the ground', () => {
    const all = droppedBy(land, tree); expect(all.length).toBeGreaterThan(12);
    for (const g of all) { const p = g.attributes.position; let low = 9; for (let i = 0; i < p.count; i++) low = Math.min(low, p.getY(i) - land.at(p.getX(i) / S, p.getZ(i) / S)); expect(low).toBeLessThan(0.02); expect(low).toBeGreaterThan(-0.05); }
  });
  it('know where their tree stands, to go down into the ground when it is taken out of the picture, but not a stump\'s, nor fallen sticks', () => {
    const at = (stands: boolean) => { const r = new Roots(land, [{ ...tree, stands: () => stands }]); r.update(20, 31, 0); return { s: r.geo.attributes.aStem, n: rootsOf(land, tree, 6).reduce((n, g) => n + g.attributes.position.count, 0) }; }, { s, n } = at(true);
    for (const i of [0, n - 1]) { expect(s.getX(i)).toBeCloseTo(tree.x * S, 4); expect(s.getY(i)).toBeCloseTo(tree.y * S, 4); } expect([s.getX(n), s.getY(n)]).toEqual([0, 0]); expect(at(false).s.getX(0)).toBe(0);
  });
  it('are drawn for the trees near you only, and not under deep snow', () => {
    const r = new Roots(land, [tree, { ...tree, id: 7, x: 60 }]); r.update(20, 31, 0); const n = r.geo.drawRange.count; expect(n).toBeGreaterThan(900); expect(n).toBeLessThan(60000);
    const to = r.geo.index!.array.slice(0, n), pos = r.geo.attributes.position; for (const i of to) expect(Math.abs(pos.getX(i) / S - 20)).toBeLessThan(4);
    // Walking on, those you come to are worked out a few at a time.
    const row = new Roots(land, Array.from({ length: 30 }, (_, i) => ({ ...tree, id: i, x: i * 2 }))); row.update(20, 31, 0); const first = row.geo.index!.version; row.update(23, 31, 0); expect(row.geo.index!.version).toBe(first);
    let calls = 1; while (row.geo.index!.version === first && calls < 9) { row.update(23, 31, 0); calls++; } expect(calls).toBeGreaterThan(1); expect(calls).toBeLessThan(6);
    r.update(20, 31, 1); expect(r.geo.drawRange.count).toBe(0); r.update(20, 31, 0); expect(r.geo.drawRange.count).toBe(n); r.update(40, 31, 0); expect(r.geo.drawRange.count).toBe(0);
  });
});
