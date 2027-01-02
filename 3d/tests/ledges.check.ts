import { expect, it } from 'vitest';
import { Tile, generateWorld } from '../../src/sim/world';
import { hashXY } from '../../src/game/art/noise';
import { Land, Relief } from '../src/land';
import type { Textures } from '../src/paint';
import { banks, type Squares } from '../src/banks';
import { S } from '../src/kit';

const w = generateWorld(12345), R = new Relief(w), smooth = (x: number, y: number) => R.at(x, y) - R.cuts.at(x, y);
const stony: [number, number][] = []; for (let j = 0; j < w.h * 2; j++) for (let i = 0; i < w.w * 2; i++) if (R.stony(i, j) && R.cuts.has(i, j)) stony.push([i, j]);

it('bare rock is broken into blocks with steps no higher than your waist, on rock and nowhere else', () => {
  expect(stony.length).toBeGreaterThan(800); let most = 0, step = 0, some = 0, n = 0;
  for (const [i, j] of stony) for (let k = 0; k < 4; k++) {
    const x = i / 2 + (k & 1) * 0.25 + 0.06, y = j / 2 + (k >> 1) * 0.25 + 0.06, c = R.cuts.at(x, y); most = Math.max(most, Math.abs(c)); n++; if (Math.abs(c) > 0.1) some++;
    step = Math.max(step, Math.abs(R.cuts.at(x + 0.0625, y) - c));
    if (Math.abs(c) > 0.01) { let rock = false; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) rock ||= w.tiles[Math.floor(y + b) * w.w + Math.floor(x + a)] === Tile.Rock; expect(rock).toBe(true); expect(R.inBrook(x, y)).toBe(0); }
  }
  expect(some / n).toBeGreaterThan(0.22); expect(most).toBeLessThan(0.7); expect(step).toBeLessThan(1);
});
it('no crack where it meets smooth ground', () => {
  for (const [i, j] of stony) for (const [a, b, along] of [[-1, 0, 0], [1, 0, 0], [0, -1, 1], [0, 1, 1]] as const) if (!R.cuts.has(i + a, j + b)) for (let p = 0; p <= 8; p++) expect(Math.abs(R.cuts.point(i, j, along ? p : a > 0 ? 8 : 0, along ? (b > 0 ? 8 : 0) : p))).toBeLessThan(0.0021);
});
it('it is level under what you build, and broken again once that is gone', () => {
  const [i, j] = stony.find(([a, b]) => Math.abs(R.cuts.at(a / 2 + 0.25, b / 2 + 0.25)) > 0.25)!, x = Math.floor(i / 2) + 0.5, y = Math.floor(j / 2) + 0.5, was = Array.from({ length: 60 }, (_, k) => R.cuts.at(x + (k % 8 - 4) / 2, y + (k / 8 - 4) / 2));
  expect(R.level([{ x, y, r: 1.5 }]).length).toBeGreaterThan(0); for (let a = -1; a <= 1; a += 0.25) for (let b = -1; b <= 1; b += 0.25) expect(R.at(x + a, y + b)).toBeCloseTo(smooth(x + a, y + b), 6), expect(R.cuts.at(x + a, y + b)).toBe(0);
  expect(R.level([{ x, y, r: 1.5 }])).toEqual([]); R.level([]); expect(Array.from({ length: 60 }, (_, k) => R.cuts.at(x + (k % 8 - 4) / 2, y + (k / 8 - 4) / 2))).toEqual(was);
});
it('a boulder lies on one top, never across a step', () => {
  let n = 0; for (const o of w.objects) if (o.type === 'rocks' && R.stony(o.x * 2, o.y * 2)) {
    const q = hashXY(o.x, o.y, o.id), x = o.x + 0.5 + ((q & 15) / 15 - 0.5) * 0.54, y = o.y + 0.5 + (((q >>> 4) & 15) / 15 - 0.5) * 0.54, up = R.cuts.at(x, y); let on = true; // (only where it's rock all round, and no other boulder near)
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) on &&= w.tiles[(o.y + b) * w.w + o.x + a] === Tile.Rock && !w.objects.some((z) => z !== o && z.x === o.x + a && z.y === o.y + b); if (!on) continue;
    n++; for (let a = 0; a < 6.2; a += 0.5) expect(R.cuts.at(x + Math.cos(a) * 0.4, y + Math.sin(a) * 0.4)).toBeCloseTo(up, 2);
  }
  expect(n).toBeGreaterThan(0);
});
it('the land drawn goes level with it', () => {
  const land = new Land(w, {} as Textures); land.setSeason(5); const [i, j] = stony[stony.length >> 1]; land.level([{ x: i >> 1, y: j >> 1, type: 'cabin' }]); expect(land.relief.cuts.at((i >> 1) + 0.5, (j >> 1) + 0.5)).toBe(0); land.dispose();
});
it('its steps are drawn as the lines they are: points stand at their brinks, at every step of detail, and its squares still cover the ground once, none turned over', () => {
  let brinks = 0; const part = [0, 0, 0];
  for (let b = 0; b < w.h * 2; b += 16) for (let a = 0; a < w.w * 2; a += 16) {
    const g = banks(R, a, b, 16), sq = g?.userData.squares as Squares, of = g?.userData.brinks as Map<number, unknown> | undefined; if (!g || !of?.size) continue; brinks += of.size; const p = g.attributes.position, ix = g.index!.array;
    for (let t = 0; t < 3; t++) { const seen = new Map<string, number>(); let sum = 0, all = 0; // (each piece's rock as a whole: a square's points may go a little way into the next)
      for (const [s, n] of sq.nth) { if (!R.broken(s % (w.w * 2), Math.floor(s / (w.w * 2)))) continue; all++;
        for (let k = sq.runs[t][n]; k < sq.runs[t][n] + (128 >> t * 2) * 3; k += 3) { const [q, r, v] = [ix[k], ix[k + 1], ix[k + 2]], area = ((p.getZ(r) - p.getZ(q)) * (p.getX(v) - p.getX(q)) - (p.getX(r) - p.getX(q)) * (p.getZ(v) - p.getZ(q))) / 2; expect(area).toBeGreaterThan(0); sum += area; for (const e of [q, r, v]) if (of.has(e)) seen.set(`${e}`, e); } }
      expect(sum).toBeCloseTo(all * (S / 2) ** 2, 3); part[t] += seen.size;
    }
  }
  expect(brinks).toBeGreaterThan(5000); for (const n of part) expect(n).toBeGreaterThan(500);
});
it('a square somebody else draws is left by its neighbours just as it is cut, without a gap between', () => {
  const land = new Land(w, {} as Textures); land.setSeason(20); const W = w.w * 2, D = new Float32Array(12 * 81), cut = (land as unknown as { cut: { geometry: import('three').BufferGeometry }[][] }).cut.flat(); let n = 0;
  for (const [i, j] of stony.filter(([i, j]) => land.relief.broken(i, j) && Math.abs(R.cuts.at(i / 2 + 0.25, j / 2) - R.cuts.at(i / 2, j / 2 + 0.25)) > 0.15).slice(0, 12)) {
    const s = j * W + i; land.hole(s, true); expect(land.points(s, D)).toBe(true); for (let q = 0; q < 81; q++) expect(D[q * 12]).toBeCloseTo(R.at((i + Math.min(q % 9 / 8, 0.9999)) / 2, (j + Math.min(Math.floor(q / 9) / 8, 0.9999)) / 2), 2);
    for (const { geometry: g } of cut) { const p = g.attributes.position; if (!g.userData.squares.nth.has(s)) continue; const used = new Set(g.index!.array); for (const k of used) { const u = p.getX(k) - i, v = p.getZ(k) - j; if (k && u > 1e-4 && v > 1e-4 && u < 1 - 1e-4 && v < 1 - 1e-4) throw new Error(`a corner at ${u}, ${v}`); } } n++; land.hole(s, false);
  }
  expect(n).toBe(12); land.dispose();
});
