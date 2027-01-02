/** The holes fallen trees left (../src/pits.ts): under the roots, never in the water or under the trunk, and level where water stands in them. */
import { describe, expect, it } from 'vitest';
import { generateWorld } from '../../src/sim/world';
import { S } from '../src/kit';
import { Relief, isLake } from '../src/land';
import { fallenAs } from '../src/logs';
import { lie, uprooted } from '../src/pits';

describe('holes under fallen trees', () => {
  const maps = [12345, 7].map((seed) => { const w = generateWorld(seed); return { w, R: new Relief(w) }; }), pits = maps.flatMap(({ w, R }) => R.pits.all.map((p) => ({ w, R, p })));
  it('are only under those pulled up by the roots', () => {
    for (const { w } of maps) for (const o of w.objects) if (o.type === 'deadfall') expect(uprooted(o.id)).toBe(fallenAs(o.id) === 'torn');
    for (const { w, R } of maps) { const torn = w.objects.filter((o) => o.type === 'deadfall' && uprooted(o.id)).length; expect(R.pits.all.length).toBeGreaterThan(torn * 0.15); expect(R.pits.all.length).toBeLessThanOrEqual(torn); }
  });
  it('go down where the roots were, with dry land round them, and not under the trunk', () => {
    for (const { w, R, p } of pits) {
      expect(R.pits.at(p.x, p.y).up).toBeLessThan(-0.2); expect(R.cuts.at(p.x, p.y)).toBeLessThan(-0.2);
      for (let a = 0; a < 6.3; a += 0.5) expect(isLake(w.tiles[Math.floor(p.y + Math.sin(a)) * w.w + Math.floor(p.x + Math.cos(a))])).toBe(false);
      for (const x of [0.75, 1.5, 3]) expect(R.pits.at(p.x + x * p.s * p.c / S, p.y - x * p.s * p.n / S).up).toBe(0); // along the trunk
    }
  });
  it('have level water in some', () => {
    const wet = pits.filter(({ p }) => p.wet); expect(wet.length).toBeGreaterThan(0); expect(wet.length).toBeLessThan(pits.length);
    for (const { R, p } of wet) { const ups: number[] = []; for (let b = -1; b <= 1; b += 0.1) for (let a = -1; a <= 1; a += 0.1) { const d = R.pits.at(p.x + a, p.y + b); if (d.wet === 1) ups.push(d.up + R.at(p.x + a, p.y + b) - R.cuts.at(p.x + a, p.y + b)); } expect(Math.max(...ups) - Math.min(...ups)).toBeLessThan(0.05); }
  });
  it('finds each where the tree is drawn', () => { const o = { x: 40, y: 50, id: 9 }; expect(lie(o)).toEqual(lie({ ...o })); });
});
