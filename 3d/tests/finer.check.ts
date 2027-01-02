/** The survivor's outline made finer as it's loaded (finer.ts). Looks only. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type * as THREE from 'three';
import { BONE } from '../src/figure';
import { finer } from '../src/finer';
import { groupShape, unpackModel } from '../src/models';
import { loosen } from '../src/skirt';
import { sweater } from '../src/undone';

const load = () => unpackModel(new Uint8Array(readFileSync(new URL('../src/art/survivor.bin', import.meta.url)))).groups.get('cloth')!;
/** Edges, by where their ends are, that only one triangle has: a shape's rims, and any gap in it. */
function rims(g: THREE.BufferGeometry, [from, many]: number[]) {
  const P = g.attributes.position, I = g.index!, at = (i: number) => [P.getX(i), P.getY(i), P.getZ(i)].map((v) => Math.round(v * 2e4)).join(), n = new Map<string, number>(); let long = 0;
  for (let t = from; t < from + many; t += 3) for (let k = 0; k < 3; k++) { const a = at(I.getX(t + k)), b = at(I.getX(t + (k + 1) % 3)); if (a !== b) { const e = a < b ? a + '|' + b : b + '|' + a; n.set(e, (n.get(e) ?? 0) + 1); } }
  for (const [e, k] of n) if (k === 1) { const [a, b] = e.split('|').map((q) => q.split(',').map(Number)); long += Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 2e4; }
  return long;
}

describe('a shape made finer', () => {
  it('rounds the coat and the boots without a gap, for fewer than half as many triangles again', () => {
    for (const name of ['coat', 'boot', 'pack', 'glove']) {
      const was = groupShape(load(), [name]), runs = (was.userData.runs as number[][]).map((r) => [...r]), ran = was.index!.array.slice(), count = was.attributes.position.count, pos = was.attributes.position.array.slice(), before = rims(was, runs[0]);
      const g = finer(was), now = g.userData.runs as number[][]; expect(now[0][1], name).toBeGreaterThan(runs[0][1]); expect(now[0][1], name).toBeLessThan(runs[0][1] * 1.75);
      expect(Math.abs(rims(g, now[0]) - before), `${name}: gaps, metres of edge`).toBeLessThan(before * 0.02 + 0.004);
      // What was there stays as it was, and so do the two coarser lists.
      expect(Array.from(g.attributes.position.array.slice(0, count * 3))).toEqual(Array.from(pos)); for (const k of [1, 2]) expect(Array.from(g.index!.array.slice(now[k][0], now[k][0] + now[k][1]))).toEqual(Array.from(ran.slice(runs[k][0], runs[k][0] + runs[k][1])));
      // Everything a corner has, it has: joints that add up, and a place for every shape it can pull.
      for (const a of Object.values(g.attributes)) expect(a.count).toBe(g.attributes.position.count); for (const m of g.morphAttributes.position ?? []) expect(m.count).toBe(g.attributes.position.count);
      const W = g.attributes.skinWeight; for (let i = count; i < W.count; i++) { let s = 0; for (let k = 0; k < 4; k++) s += W.getComponent(i, k); expect(s).toBeCloseTo(1, 5); }
    }
  });
  it('leaves alone what it is told to', () => { const g = groupShape(load(), ['coat']), n = g.index!.count; finer(g, { leave: () => true }); expect(g.index!.count).toBe(n); });
  it('has joints that add up at every corner, after the coat is let go by the arms and opened too', () => {
    // (One part in 255 short, and where the shader takes a corner to be is off by that much of the whole way across the map: dark lines round it.)
    const g = load(); sweater(g); const coat = g.parts.find((p) => p.name === 'coat')!; loosen(g as never, coat.at, coat.corners, new Set(['upper', 'fore', 'hand'].flatMap((n) => [BONE[n + 'L'], BONE[n + 'R']])));
    const W = g.attributes.skinWeight.array; let off = 0; for (let i = 0; i < W.length; i += 4) if (W[i] + W[i + 1] + W[i + 2] + W[i + 3] !== 255) off++; expect(off).toBe(0);
  });
});
