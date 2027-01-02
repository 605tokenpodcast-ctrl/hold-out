/** The Blender plants stand on the right squares of their picture, whatever the season, and get simpler further off. */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/models', async (real) => {
  const m = await real<typeof import('../src/models')>(), read = (n: string) => m.unpackModel(new Uint8Array(readFileSync(new URL(`../src/art/${n}.bin`, import.meta.url)))), kept = { flora: read('flora'), spruce: read('spruce'), wild: read('wild') };
  return { ...m, model: (n: 'flora' | 'wild' | 'spruce') => kept[n] };
});
const { LOW, REED_SNOW, SQUARE, cushion, ferns, redBerries, floraMats, fallenLeaves, fireweed, birchCrown, leaved, skirted, level, drift, lingonberry, plant, wild } = await import('../src/flora'), { leafLots } = await import('../src/plants');

/** Which squares of the picture a shape's triangles look at, by their middles (their edges lie right on a square's). */
const squares = (g: THREE.BufferGeometry) => {
  const uv = g.attributes.uv, ix = g.index!, on = new Set<number>(), mid = (i: number, get: 'getX' | 'getY') => Math.floor((uv[get](ix.getX(i)) + uv[get](ix.getX(i + 1)) + uv[get](ix.getX(i + 2))) / 3 * 4);
  for (let i = 0; i < ix.count; i += 3) on.add(mid(i, 'getX') + 4 * mid(i, 'getY'));
  return [...on].sort((p, q) => p - q);
};

describe('the Blender plants', () => {
  it('birches and bushes move to the season\'s squares and stay inside them', () => {
    expect(squares(plant('birchcrown', [SQUARE.leafy, SQUARE.leafy2]))).toEqual([0, 1]);
    expect(squares(plant('birchcrown', [SQUARE.bare]))).toEqual([3]);
    for (const n of [SQUARE.bushRed, SQUARE.bushThin, SQUARE.bushBare]) expect(squares(plant('bush', [n]))).toEqual([n]);
  });
  it('a bare birch is one crown of twigs: each spray grown out from where it is joined, and all of it still on the picture taken of it for far off', () => {
    for (const k of ['birchcrown', 'birchcrown2']) {
      const was = plant(k, [SQUARE.bare]), now = birchCrown(k, [SQUARE.bare], 1, 1.3), a = was.boundingBox!, b = now.boundingBox!, p = was.attributes.position, q = now.attributes.position;
      const area = (v: typeof p) => { let sum = 0; const x = now.index!, at = (i: number) => new THREE.Vector3().fromBufferAttribute(v, x.getX(i)); for (let i = 0; i < x.count; i += 3) { const o = at(i); sum += at(i + 1).sub(o).cross(at(i + 2).sub(o)).length(); } return sum; };
      expect(area(q) / area(p)).toBeGreaterThan(1.3);
      for (const side of ['x', 'y', 'z'] as const) { expect(b.max[side]).toBeLessThanOrEqual(Math.max(a.max[side], side === 'y' ? 8.8 : 2.2) + 1e-3); expect(b.min[side]).toBeGreaterThanOrEqual(Math.min(a.min[side], -2.2) - 1e-3); }
    }
  });
  it('a tuft of grass stands level: the foot of each card lies along the ground, as wide and as tall as it was built', () => {
    for (const k of ['grass', 'sedge']) {
      const was = plant(k).attributes.position, p = level(plant(k)).attributes.position, wide = (q: typeof p, i: number) => Math.hypot(q.getX(i + 1) - q.getX(i), q.getY(i + 1) - q.getY(i), q.getZ(i + 1) - q.getZ(i)), mid = (q: typeof p, i: number) => (q.getY(i) + q.getY(i + 1)) / 2;
      expect(p.count % 2).toBe(0); let tipped = 0;
      for (let i = 0; i < p.count; i += 2) {
        tipped = Math.max(tipped, Math.abs(was.getY(i + 1) - was.getY(i))); expect(p.getY(i + 1)).toBeCloseTo(p.getY(i), 6);
        expect(wide(p, i)).toBeCloseTo(wide(was, i), 4); expect(mid(p, i)).toBeCloseTo(mid(was, i), 4);
      }
      expect(tipped).toBeGreaterThan(0.15); // as it's built it does need it
    }
  });
  it('a birch stands in two shapes, each with its leaves at its twigs, over your head, and losing them by whole cards', () => {
    for (const k of ['', '2']) {
      const wood = plant(`birchwood${k}`), all = birchCrown(`birchcrown${k}`, [SQUARE.leafy, SQUARE.leafy2]), some = birchCrown(`birchcrown${k}`, [SQUARE.thin, SQUARE.leafy2], 0.5), runs = all.userData.runs as [number, number][], left = some.userData.runs as [number, number][];
      expect(squares(all)).toEqual([0, 1]); expect(left).toHaveLength(runs.length); expect(left[0][0]).toBe(0); all.computeBoundingBox(); wood.computeBoundingBox();
      for (let i = 0; i < runs.length; i++) { expect(left[i][1] / runs[i][1]).toBeGreaterThan(0.35); expect(left[i][1] / runs[i][1]).toBeLessThan(0.65); if (i) expect(left[i][0]).toBe(left[i - 1][0] + left[i - 1][1]); }
      expect(left.at(-1)![0] + left.at(-1)![1]).toBe(some.index!.count);
      // No card is cut in half: a corner is used by as many triangles as before, or by none.
      const uses = (g: THREE.BufferGeometry, [at, n]: [number, number]) => { const m = new Map<number, number>(); for (let i = at; i < at + n; i++) { const v = g.index!.getX(i); m.set(v, (m.get(v) ?? 0) + 1); } return m; }, was = uses(all, runs[0]); for (const [v, n] of uses(some, left[0])) expect(n).toBe(was.get(v));
      expect(all.boundingBox!.min.y, 'over your head where you walk by').toBeGreaterThan(1.2); expect(all.boundingBox!.max.y).toBeLessThan(wood.boundingBox!.max.y + 0.8); expect(wood.boundingBox!.max.y).toBeGreaterThan(7);
    }
  });
  it('fallen birch leaves lie one by one, thickest under the birch, and fewer are drawn far off', () => {
    const g = fallenLeaves(), uv = g.attributes.uv, at = g.attributes.position, up = g.attributes.normal, runs = g.userData.runs as [number, number][], n = at.count / 9, span = (get: (i: number) => number, leaf: number) => { const v = [...Array(9).keys()].map((j) => get(leaf * 9 + j)); return [Math.min(...v), Math.max(...v)]; };
    expect(n).toBeGreaterThanOrEqual(12); expect(runs).toEqual([[0, n * 24], [n * 24, runs[1][1]]]); expect(runs[1][1]).toBeLessThanOrEqual(n * 3); expect(runs[1][1] % 6).toBe(0); expect(g.index!.count).toBe(n * 24 + runs[1][1]);
    let out = 0, folded = 0; const seen = new Set<string>(), kinds = new Set<string>();
    for (let i = 0; i < n; i++) {
      // One leaf of the picture each: a whole square of the eight in its upper half.
      const [u0, u1] = span((k) => uv.getX(k) * 4, i), [v0, v1] = span((k) => uv.getY(k) * 4, i);
      for (const [a, b] of [[u0, u1], [v0, v1]]) { expect(a).toBeCloseTo(Math.round(a), 6); expect(b - a).toBeCloseTo(1, 6); } expect(u0).toBeGreaterThanOrEqual(0); expect(u1).toBeLessThanOrEqual(4); expect(v0).toBeGreaterThanOrEqual(0); expect(v1).toBeLessThanOrEqual(2); kinds.add(`${u0},${v0}`);
      // A birch leaf's size, within a stride of the middle, a finger or two over the ground.
      const [x0, x1] = span((k) => at.getX(k), i), [y0, y1] = span((k) => at.getY(k), i), [z0, z1] = span((k) => at.getZ(k), i), far = Math.hypot((x0 + x1) / 2, (z0 + z1) / 2);
      for (const j of [2, 6]) { const side = Math.hypot(at.getX(i * 9 + j) - at.getX(i * 9), at.getY(i * 9 + j) - at.getY(i * 9), at.getZ(i * 9 + j) - at.getZ(i * 9)); expect(side).toBeGreaterThan(0.06); expect(side).toBeLessThan(0.125); }
      expect(far).toBeLessThan(0.8); expect(y0).toBeGreaterThan(0.01); expect(y1).toBeLessThan(0.14);
      for (let j = 0; j < 9; j++) { const k = i * 9 + j; expect(Math.hypot(up.getX(k), up.getY(k), up.getZ(k))).toBeCloseTo(1, 5); expect(up.getY(k), 'no leaf goes black').toBeGreaterThan(0.5); }
      if (y1 - y0 > 0.012) folded++; if (far > 0.3) out++; seen.add(`${Math.round((x0 + x1) * 20)},${Math.round((z0 + z1) * 20)}`);
    }
    expect(out, 'not all in a heap').toBeGreaterThan(n / 4); expect(seen.size, 'each in a place of its own').toBeGreaterThan(n * 0.8); expect(kinds.size, 'not all alike').toBeGreaterThan(4); expect(folded, 'folded and curled').toBeGreaterThan(n / 2);
    // Handfuls to a tile: most on the birch's own, none past its corners; slow devices get fewer, never none where others have some.
    for (const slow of [false, true]) { expect(leafLots(3, slow)).toBe(0); for (let off = 0; off < 2; off++) expect(leafLots(off, slow)).toBeGreaterThanOrEqual(leafLots(off + 1, slow)); expect(leafLots(2, slow)).toBeGreaterThan(0); }
    for (let off = 0; off <= 2; off++) expect(leafLots(off, true)).toBeLessThan(leafLots(off, false));
  });
  it('lingonberry stands in sprigs with their feet on the ground, some with berries, fewer far off', () => {
    const g = lingonberry(), uv = g.attributes.uv, at = g.attributes.position, runs = g.userData.runs as [number, number][], n = at.count / 6, berries = [0, 0];
    expect(runs).toEqual([[0, n * 12], [n * 12, runs[1][1]]]); expect(runs[1][1]).toBeLessThanOrEqual(n * 3); expect(g.index!.count).toBe(n * 12 + runs[1][1]);
    for (let i = 0; i < n; i++) {
      const k = Math.floor((uv.getX(i * 6) + uv.getX(i * 6 + 1)) * 2); berries[k === 0 || k === 3 ? 1 : 0]++;
      for (let j = 0; j < 6; j++) {
        expect(uv.getX(i * 6 + j) * 4).toBeGreaterThanOrEqual(k - 1e-6); expect(uv.getX(i * 6 + j) * 4).toBeLessThanOrEqual(k + 1 + 1e-6); expect(uv.getY(i * 6 + j), 'the foot at the picture\'s').toBeCloseTo(1 - (j >> 1) / 4, 6);
        const y = at.getY(i * 6 + j); if (j < 2) expect(y).toBeLessThan(0.02); else expect(y).toBeGreaterThan(at.getY(i * 6 + j - 2)); expect(y).toBeLessThan(0.25); expect(Math.hypot(at.getX(i * 6 + j), at.getZ(i * 6 + j))).toBeLessThan(0.75);
      }
    }
    expect(berries[0]).toBeGreaterThan(0); expect(berries[1]).toBeGreaterThan(0);
  });
  it('dwarf birch is a knee-high clump of many small twig-ends, turned every way, all out of one square of the picture, with fewer far off', () => {
    for (const [name, low, top] of [['heath', 0.4, 0.75], ['heath2', 0.3, 0.6], ['bush', 0.8, 1.3]] as const) for (const square of [SQUARE.bushRed, SQUARE.bushThin, SQUARE.bushBare]) {
      const g = plant(name, [square]), uv = g.attributes.uv, at = g.attributes.position, runs = g.userData.runs as [number, number][], ways = new Set<number>(); let high = 0;
      for (let i = 0; i < at.count; i++) { high = Math.max(high, at.getY(i)); expect(Math.hypot(at.getX(i), at.getZ(i))).toBeLessThan(1.1); expect(Math.floor(uv.getX(i) * 4)).toBe(square % 4); expect(Math.abs(uv.getY(i) * 4 - Math.floor(square / 4) - 0.5)).toBeLessThan(0.502); }
      for (let i = runs[0][0]; i < runs[0][0] + runs[0][1]; i += 3) { const [a, b] = [0, 1].map((k) => g.index!.getX(i + k)); ways.add(Math.round(Math.atan2(at.getZ(b) - at.getZ(a), at.getX(b) - at.getX(a)) * 3)); }
      expect(high, name).toBeGreaterThan(low); expect(high, name).toBeLessThan(top); expect(runs[1][1]).toBeLessThan(runs[0][1] / 3); expect(ways.size, 'no side from which it is flat').toBeGreaterThan(9);
    }
  });
  it('within a few steps a low bush has leaves of their own, where its cards were, no bigger than it was, and the cards still come after for further off', () => {
    for (const [name, each, size, steps] of [['bush', 24, 0.035, true], ['heath', 24, 0.03, false], ['heath2', 24, 0.03, false]] as const) {
      const was = plant(name, [SQUARE.bushRed]), now = leaved(name, SQUARE.bushRed, each, size, steps), a = was.boundingBox!, runs = now.userData.runs as [number, number][], p = now.attributes.position, n = now.attributes.normal, ix = now.index!;
      const b = now.boundingBox!; for (const side of ['x', 'y', 'z'] as const) { expect(b.max[side]).toBeLessThan(a.max[side] + 0.06); expect(b.min[side]).toBeGreaterThan(a.min[side] - 0.06); }
      expect(runs[0][1] / 3).toBeGreaterThan(2500); expect(runs[0][1] / 3).toBeLessThan(steps ? 10500 : 4000); // (there may be a hundred of the low ones)
      expect(runs.length).toBe(steps ? (was.userData.runs as unknown[]).length : 1); if (steps) expect(runs[1][1]).toBe((was.userData.runs as [number, number][])[1][1]);
      for (let i = 0; i < p.count; i++) { expect(Number.isFinite(p.getX(i) + p.getY(i) + p.getZ(i))).toBe(true); if (i < 2000) expect(Math.hypot(n.getX(i), n.getY(i), n.getZ(i))).toBeCloseTo(1, 1); }
      for (let i = 0; i < ix.count; i++) expect(ix.getX(i)).toBeLessThan(p.count);
      // The low ones wear whole leaves of the `floor` picture, all of them its second (the one they're toned by), and the brown of a dead one on their twigs; a leaf is as broad there as it is here.
      if (!steps) for (let i = 0, t = now.attributes.uv, leaves = 0; i < ix.count; i += 3) {
        const [q, w, e] = [0, 1, 2].map((k) => ix.getX(i + k)), x = [q, w, e].map((k) => t.getX(k) * 512), y = [q, w, e].map((k) => t.getY(k) * 512); if (Math.max(...x) < 192) { expect(x.every((v, k) => Math.abs(v - 191) < 1 && Math.abs(y[k] - 202) < 1)).toBe(true); continue; }
        for (let k = 0; k < 3; k++) { expect(x[k]).toBeGreaterThan(128); expect(x[k]).toBeLessThan(256); expect(y[k]).toBeLessThan(128); } const d = (g: number, h: number) => Math.hypot(p.getX(g) - p.getX(h), p.getY(g) - p.getY(h), p.getZ(g) - p.getZ(h)), on = (g: number, h: number) => Math.hypot(t.getX(g) - t.getX(h), t.getY(g) - t.getY(h)) * 512;
        for (const [g, h] of [[q, w], [w, e], [e, q]]) { const k = d(g, h) / on(g, h) / (d(q, w) / on(q, w)); expect(k).toBeGreaterThan(0.75); expect(k).toBeLessThan(1.33); } leaves++; if (i + 3 >= ix.count) expect(leaves).toBeGreaterThan(1500);
      }
    }
  });
  it('a fern near you is made shoot by shoot, as large as the one in strips, and a tuft has dead blades lying round its foot, near to only', () => {
    const size = (g: THREE.BufferGeometry, [at, n]: [number, number]) => { const b = new THREE.Box3(), v = new THREE.Vector3(), ix = g.index!, p = g.attributes.position; for (let i = at; i < at + n; i++) b.expandByPoint(v.fromBufferAttribute(p, ix.getX(i))); return b; };
    const strips = ferns(), fine = ferns(13, 7, true), runs = fine.userData.runs as [number, number][], a = size(strips, (strips.userData.runs as [number, number][])[0]), b = size(fine, runs[0]);
    expect(runs[0][1] / 3).toBeGreaterThan(2000); expect(runs[0][1] / 3).toBeLessThan(2500); for (const side of ['x', 'y', 'z'] as const) { expect(b.max[side]).toBeLessThan(a.max[side] + 0.1); expect(b.max[side] - b.min[side]).toBeGreaterThan((a.max[side] - a.min[side]) * 0.7); } expect(b.min.y).toBeGreaterThan(-0.05);
    const was = level(plant('grass')), n = was.attributes.position.count, old = was.userData.runs as [number, number][], now = skirted(level(plant('grass')), SQUARE.grass), to = now.userData.runs as [number, number][], marks = now.attributes.aSkirt, p = now.attributes.position, ix = now.index!;
    expect(to[0][1] - old[0][1]).toBe(7 * 12); expect(to.slice(1).map((r) => r[1])).toEqual(old.slice(1).map((r) => r[1]));
    for (let i = 0; i < p.count; i++) { expect(marks.getX(i)).toBe(i < n ? 0 : 1); if (i >= n) { expect(p.getY(i)).toBeGreaterThan(0); expect(p.getY(i)).toBeLessThan(0.12); } }
    for (let i = to[1][0]; i < ix.count; i++) expect(ix.getX(i), 'none of it further off').toBeLessThan(n);
  });
  it('a patch for open ground far off is a few flat cards, feet in the ground, over as much ground as it stands for', () => {
    for (const [squares, n, wide, high] of [[[SQUARE.fescue, SQUARE.sedge], 7, 2.3, 0.72], [[SQUARE.bushFar], 5, 1.7, 0.6]] as const) {
      const g = drift(squares, n, wide, high), at = g.attributes.position, uv = g.attributes.uv, used = new Set<number>(); expect(at.count).toBe(n * 4); expect(g.index!.count).toBe(n * 6);
      for (let i = 0; i < n; i++) { for (const k of [0, 1]) expect(at.getY(i * 4 + k)).toBeLessThan(0); for (const k of [2, 3]) { expect(at.getY(i * 4 + k)).toBeGreaterThan(high * 0.6); expect(at.getY(i * 4 + k)).toBeLessThan(high * 1.4); } expect(Math.hypot(at.getX(i * 4), at.getZ(i * 4))).toBeLessThan(wide); used.add(Math.floor((uv.getX(i * 4) + uv.getX(i * 4 + 1)) * 2) + 4 * Math.floor((uv.getY(i * 4) + uv.getY(i * 4 + 2)) * 2)); }
      expect([...used].sort()).toEqual([...squares].sort());
    }
  });
  it('fireweed stands in single stalks as tall as your waist, all four of them, fewer and flat far off', () => {
    const g = fireweed(), uv = g.attributes.uv, at = g.attributes.position, runs = g.userData.runs as [number, number][], n = at.count / 6, kinds = new Set<number>();
    expect(runs).toEqual([[0, n * 12], [n * 12, runs[1][1]]]); expect(runs[1][1]).toBeLessThanOrEqual(n * 4); expect(g.index!.count).toBe(n * 12 + runs[1][1]);
    for (let i = 0; i < n; i++) {
      const u = [uv.getX(i * 6) * 4, uv.getX(i * 6 + 1) * 4], k = Math.round(Math.min(...u)); kinds.add(k); expect(Math.min(...u)).toBeCloseTo(k, 6); expect(Math.max(...u)).toBeCloseTo(k + 1, 6);
      for (let j = 0; j < 6; j++) { expect(uv.getY(i * 6 + j), 'the foot at the picture\'s').toBeCloseTo(1 - (j >> 1) / 2, 6); if (j < 2) expect(at.getY(i * 6 + j), 'its foot in the ground').toBeLessThan(0); expect(Math.hypot(at.getX(i * 6 + j), at.getZ(i * 6 + j))).toBeLessThan(1); }
      expect(at.getY(i * 6 + 4)).toBeGreaterThan(0.8); expect(at.getY(i * 6 + 4)).toBeLessThan(1.25);
    }
    expect([...kinds].sort()).toEqual([0, 1, 2, 3]);
  });
  it('a low cushion or mat stays low, within its metre, its rim on the ground, and looks at its own squares of the picture', () => {
    for (const [top, side, high, heads, sides, tall] of [[LOW.moss, [LOW.moss, 1], 0.12, 9, 0, 1.5], [LOW.lichen, [LOW.lichenSide, 0.5], 0.06, 7, 46, 1.9], [LOW.red, [LOW.redSide, 0.66], 0.055, 4, 46, 2.7], [LOW.crow, [LOW.crowSide, 0.62], 0.05, 5, 46, 2.3]] as const) {
      const g = cushion(top, side, high, heads, sides, tall), at = g.attributes.position, uv = g.attributes.uv, n = g.attributes.normal, runs = g.userData.runs as [number, number][], used = new Set<number>(), ix = g.index!.array;
      for (let i = 0; i < at.count; i++) { expect(Math.hypot(at.getX(i), at.getZ(i))).toBeLessThan(0.66); expect(at.getY(i)).toBeGreaterThan(-0.06); expect(at.getY(i)).toBeLessThan(high * (1.3 + tall * 1.3)); expect(n.getY(i), 'lit from above').toBeGreaterThan(0.1); }
      for (let i = 0; i < ix.length; i += 3) used.add(Math.floor((uv.getX(ix[i]) + uv.getX(ix[i + 1]) + uv.getX(ix[i + 2])) / 3 * 4) + 4 * Math.floor((uv.getY(ix[i]) + uv.getY(ix[i + 1]) + uv.getY(ix[i + 2])) / 3 * 2));
      expect([...used].sort(), 'each triangle inside one square').toEqual([...new Set(sides ? [top, side[0]] : [top])].sort()); expect(runs[1][1]).toBeLessThan(runs[0][1] / 2); expect(runs[1][0] + runs[1][1]).toBe(g.index!.count);
    }
  });
  it('a fern goes up and arches over: its fronds start at the one foot, are highest on the way out, and come down again', () => {
    const g = ferns(), at = g.attributes.position, n = 13; let arched = 0;
    for (let f = 0; f < n; f++) { const y = Array.from({ length: 7 }, (_, j) => at.getY(f * 21 + j * 3 + 1)), top = y.indexOf(Math.max(...y)); expect(Math.hypot(at.getX(f * 21 + 1), at.getZ(f * 21 + 1))).toBeLessThan(0.06); expect(y[0]).toBeLessThan(0.02); expect(Math.min(...y.slice(1))).toBeGreaterThan(0); if (top > 1 && top < 6) arched++; }
    expect(arched).toBeGreaterThan(n * 0.6); g.computeBoundingBox(); expect(g.boundingBox!.max.y).toBeGreaterThan(0.45); expect(g.boundingBox!.max.y).toBeLessThan(0.95);
  });
  it('berries are round near by, and sit where the eight-sided ones further off do', () => {
    const g = redBerries(), at = g.attributes.position, [[a0, a1], [b0, b1]] = g.userData.runs as [number, number][], mid = (from: number, n: number) => { const m = new THREE.Vector3(); for (let i = from; i < from + n; i++) m.add(new THREE.Vector3().fromBufferAttribute(at, g.index!.array[i])); return m.divideScalar(n); };
    expect(a1).toBeGreaterThan(b1); expect(mid(a0, a1).distanceTo(mid(b0, b1))).toBeLessThan(0.01); expect(b0 + b1).toBe(g.index!.count);
  });
  it('#198: snow and rime get to the bulrushes, the made ones and the plain ones', () => {
    for (const w of ['uSnow', 'uRime', 'vUp']) expect(REED_SNOW.color).toContain(w);
    expect(readFileSync(new URL('../src/plants.ts', import.meta.url), 'utf8')).toMatch(/cattail: lam\(.*\.\.\.REED_SNOW/); expect((floraMats().reed as THREE.Material).customProgramCacheKey()).toContain('reed');
  });
  it('each has fewer triangles the further off it is', () => {
    for (const g of [plant('birchwood'), plant('birchcrown', [0, 1]), plant('birchwood2'), plant('birchcrown2', [0, 1]), plant('young', undefined, 'spruce'), ferns(), wild('snag'), wild('stump'), wild('moss')]) {
      const runs = g.userData.runs as [number, number][]; expect(runs.length).toBeGreaterThan(1);
      for (let i = 1; i < runs.length; i++) expect(runs[i][1]).toBeLessThan(runs[i - 1][1]);
      expect(runs.at(-1)![0] + runs.at(-1)![1]).toBe(g.index!.count);
    }
  });
});
