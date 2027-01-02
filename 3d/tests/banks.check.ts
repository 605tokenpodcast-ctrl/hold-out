/** Creeks as they're shaped and drawn (../src/land.ts, banks.ts, stones.ts): water that runs downhill and lies level across, in a bed it has cut, with stones in it. */
import { describe, expect, it } from 'vitest';
import { Tile, generateWorld } from '../../src/sim/world';
import { banks, stream } from '../src/banks';
import { S } from '../src/kit';
import { Relief, isLake } from '../src/land';
import { creekStones, shoreStones } from '../src/stones';

describe('creeks', () => {
  const maps = [12345, 7, 99].map((seed) => { const w = generateWorld(seed); return { w, R: new Relief(w) }; });
  const tiles = ({ w }: (typeof maps)[0]) => [...w.tiles].flatMap((t, i) => (t === Tile.Creek ? [[i % w.w, Math.floor(i / w.w)]] : []));
  it('have water in the middle of every tile you can wade, and none of it over your knees and more', () => {
    for (const m of maps) for (const [x, y] of tiles(m)) { const d = m.R.creekAt(x + 0.5, y + 0.5) - m.R.at(x + 0.5, y + 0.5); expect(d).toBeGreaterThan(0.02); expect(d).toBeLessThan(0.85); }
  });
  it('run downhill: no tile but the last stands lower than all about it', () => {
    for (const m of maps) { const { R, w } = m, at = (x: number, y: number) => R.creekAt(x + 0.5, y + 0.5), way = [0, 0, 0]; let up = 0, all = 0;
      for (const [x, y] of tiles(m)) { R.flowAt(x + 0.5, y + 0.5, way); const nx = Math.round(x + way[0]), ny = Math.round(y + way[1]); if (w.tiles[ny * w.w + nx] !== Tile.Creek) continue; all++; if (at(nx, ny) > at(x, y) + 0.02) up++; }
      expect(all).toBeGreaterThan(10); expect(up / all).toBeLessThan(0.06); }
  });
  it('have banks that join the land round them without a step, and squares cut fine only along them and the shore (and, half as fine, in bogs, and under trees torn out by the roots)', () => {
    for (const { R, w } of maps) { let cut = 0, holes = 0;
      for (let j = 1; j < w.h * 2 - 1; j++) for (let i = 1; i < w.w * 2 - 1; i++) { if (!R.cuts.has(i, j)) continue; if (R.pits.in(i, j)) holes++; else if (!R.boggy(i, j)) cut++; for (let k = 0; k <= 8; k++) { if (!R.cuts.has(i - 1, j)) expect(Math.abs(R.cuts.point(i, j, 0, k))).toBeLessThan(0.003); if (!R.cuts.has(i + 1, j)) expect(Math.abs(R.cuts.point(i, j, 8, k))).toBeLessThan(0.003); } }
      expect(cut).toBeGreaterThan(50); expect(cut).toBeLessThan(w.w * w.h * 4 * 0.16); expect(holes).toBeLessThan(w.w * w.h * 4 * 0.02); }
  });
  it('are drawn where they are: the shape of the ground at every corner, and water where that is under it', () => {
    const { R, w } = maps[0]; let n = 0;
    for (let b = 0; b < w.h * 2; b += 32) for (let a = 0; a < w.w * 2; a += 32) { const g = banks(R, a, b, 32); if (!g) continue; const p = g.attributes.position; for (let k = 0; k < p.count; k += 37) { const x = p.getX(k) / S, y = p.getZ(k) / S, d = (g.userData.brinks?.has(k) ? R.plain(x, y) + R.rock(x, y) : R.at(x, y)) - p.getY(k); // (at a step in broken rock they stand on its very brink, between the points it's cut to)
      expect(Math.min(Math.abs(d), Math.abs(d - 0.08))).toBeLessThan(0.02); n++; } }
    expect(n).toBeGreaterThan(300);
    const g = stream(R, [])!, p = g.attributes.position, run = g.attributes.aRun; for (let k = 0; k < p.count; k += 53) { const x = p.getX(k) / S, y = p.getZ(k) / S, level = R.creekAt(x, y); if (Math.min(...[0, 1, 2, 3].map((c) => R.creekAt((Math.floor(x * 2) + c % 2) / 2, (Math.floor(y * 2) + (c >> 1)) / 2))) < 0.0299) continue; expect(p.getY(k)).toBeCloseTo(level, 3); expect(run.getX(k)).toBeCloseTo(Math.max(-1, p.getY(k) - R.at(p.getX(k) / S, p.getZ(k) / S)), 2); }
  });
  it('run out over the lake they end in and come down to its water, so they can thin out there, and never lie under it or stop short above it', () => {
    let out = 0; for (const { R, w } of maps) { const g = stream(R, [])!, p = g.attributes.position, far = (g.userData.parts as typeof g[]).length; expect(far).toBeGreaterThan(0);
      for (let k = 0; k < p.count; k++) { const x = p.getX(k) / S, y = p.getZ(k) / S, t = w.tiles[Math.floor(y) * w.w + Math.floor(x)]; if (!isLake(t)) continue; out++; expect(p.getY(k)).toBeGreaterThanOrEqual(0); expect(p.getY(k)).toBeLessThan(0.12); if (R.inBrook(x, y) < 0.12) expect(p.getY(k)).toBeLessThan(0.006); } }
    expect(out).toBeGreaterThan(300);
  });
  it('are felt a step or two out into the lake, and no further', () => {
    const { R, w } = maps[0]; for (let y = 2; y < w.h - 2; y++) for (let x = 2; x < w.w - 2; x++) { if (w.tiles[y * w.w + x] === Tile.Creek) expect(R.current(x + 0.5, y + 0.5)).toBe(1); else if (R.inBrook(x + 0.5, y + 0.5) === 0) expect(R.current(x + 0.5, y + 0.5)).toBe(0); }
  });
  it('have stones in them, the same each time, none in a lake or high on the bank', () => {
    for (const { R, w } of maps) { const a = creekStones(R); expect(a.length).toBeGreaterThan(100); expect(creekStones(R)).toEqual(a);
      for (const s of a) { expect(R.inBrook(s.x, s.y)).toBeGreaterThan(0.2); expect(s.wide).toBeLessThan(1); expect(s.top).toBeGreaterThan(s.foot); }
      expect(a.filter((s) => isLake(w.tiles[Math.floor(s.y) * w.w + Math.floor(s.x)])).length / a.length).toBeLessThan(0.1); }
  });
});

describe('the shore', () => {
  const w = generateWorld(12345), R = new Relief(w);
  it('runs in curves: the land is smoothed between its squares there by no more than a hand, and stays where it was at their corners', () => {
    let n = 0, most = 0; for (let j = 1; j < w.h * 2; j++) for (let i = 1; i < w.w * 2; i++) { if (!R.cuts.has(i, j) || R.stony(i, j) || R.pits.in(i, j) || R.inBrook(i / 2, j / 2) > 0 || R.inBrook(i / 2 + 0.5, j / 2 + 0.5) > 0) continue; n++; for (let k = 0; k < 81; k += 5) most = Math.max(most, Math.abs(R.cuts.point(i, j, k % 9, Math.floor(k / 9)))); }
    expect(n).toBeGreaterThan(1000); expect(most).toBeGreaterThan(0.03); expect(most).toBeLessThan(0.45);
  });
  it('lies as loose gravel does, a few degrees to some twenty from a metre out in the water to a metre up the beach, and the water ends where the rules have it', () => {
    for (const seed of [12345, 777, 4242]) { const w = generateWorld(seed), R = new Relief(w), steep: number[] = []; let wrong = 0, all = 0;
      for (let y = 2; y < w.h - 2; y += 0.37) for (let x = 2; x < w.w - 2; x += 0.37) { if (Math.abs(R.at(x, y)) > 0.03 || R.inBrook(x, y) > 0 || R.beach(x, y) < 0.6) continue;
        const e = 0.15, a = R.at(x + e, y) - R.at(x - e, y), b = R.at(x, y + e) - R.at(x, y - e), l = Math.hypot(a, b); if (!l) continue; const at = (m: number) => R.at(x + a / l * m / S, y + b / l * m / S); for (const m of [-1, 0]) steep.push(Math.atan(at(m + 1) - at(m)) * 57.3); }
      steep.sort((p, q) => p - q); expect(steep.length).toBeGreaterThan(400); const part = (k: number) => steep[Math.floor(steep.length * k)]; expect(part(0.5)).toBeGreaterThan(6); expect(part(0.5)).toBeLessThan(16); expect(part(0.95)).toBeLessThan(21);
      for (let y = 2; y < w.h - 2; y++) for (let x = 2; x < w.w - 2; x++) { const t = w.tiles[y * w.w + x]; if (t === Tile.Creek || t === Tile.Bog || R.inBrook(x + 0.5, y + 0.5) > 0 || R.pits.in(x * 2, y * 2)) continue; all++; if (isLake(t) !== R.at(x + 0.5, y + 0.5) < 0) wrong++; }
      expect(wrong / all).toBeLessThan(0.001); }
  });
  it('has stones along it, the same each time: big ones only out in the water, and none you would trip on where you walk', () => {
    const a = shoreStones(R); expect(a.length).toBeGreaterThan(1000); expect(shoreStones(R)).toEqual(a);
    for (const s of a) { const up = R.at(s.x, s.y); expect(up).toBeGreaterThan(-1.2); expect(up).toBeLessThan(0.7); if (up > 0) { expect(s.wide).toBeLessThan(0.36); expect(s.top - up).toBeLessThan(0.35); } }
  });
});
