import { describe, it, expect } from 'vitest';
import { PAD, PIECE, pieceAt, web, type P } from '../src/game/paths';
import { runways } from '../src/sim/trapline';
import { yardOf } from '../src/sim/yard';
import { TRAIL_PACKED } from '../src/sim/balance';
import { campOn, pack, plainDay, when } from './winter-camp';

/** #104 and deep winter: the paths in the snow, worked out for painting. */
describe('the web of a path', () => {
  const of = (t: P[]) => web(t, (x, y) => t.some(([a, b]) => a === x && b === y), 0, 1);
  it('joins tiles that touch, once each, and fills what they close in', () => {
    const q = of([[0, 0], [1, 0], [0, 1], [1, 1]]);
    expect(q.lines).toHaveLength(4); expect(q.patches).toHaveLength(1); expect(q.dots).toHaveLength(0);
  });
  it('goes across a corner only where there is no way round it', () => {
    expect(of([[0, 0], [1, 1]]).lines).toEqual([[[8, 8], [24, 24]]]);
    expect(of([[1, 0], [0, 1]]).lines).toEqual([[[24, 8], [8, 24]]]);
    expect(of([[0, 0], [1, 0], [1, 1]]).lines).toHaveLength(2);
  });
  it('shows a tile on its own, and only such a one, as a trodden place', () => {
    expect(of([[3, 3]]).dots).toEqual([[56, 56]]); expect(of([[3, 3], [4, 2]]).dots).toHaveLength(0);
  });
});

describe('the paths on a piece of ground', () => {
  const g = campOn(55, 12), day = plainDay(g, 55), piece = (t: { x: number; y: number }) => pieceAt(g, Math.floor(t.x / PIECE), Math.floor(t.y / PIECE));
  it('is painted again when a path on it changes, and holds only what is packed', () => {
    when(g, day, 12); const p = { x: g.tx, y: g.ty }, was = piece(p)?.key ?? ''; pack(g, p, { x: p.x + 3, y: p.y }, TRAIL_PACKED);
    const now = piece(p)!; expect(now.key).not.toBe(was); expect(now.own!.tiles).toHaveLength(4);
    pack(g, p, { x: p.x + 3, y: p.y }, TRAIL_PACKED + 1); expect(piece(p)!.key).toBe(now.key);
    pack(g, p, { x: p.x + 3, y: p.y }, TRAIL_PACKED - 1); expect(piece(p)?.own ?? null).toBeNull();
  });
  it('joins the piece next to it: each looks past its own edge', () => {
    when(g, day, 12); const y = Math.floor(g.ty / PIECE) * PIECE + 5, edge = (Math.floor(g.tx / PIECE) + 1) * PIECE; g.s.trail = {}; pack(g, { x: edge - 3, y }, { x: edge + 2, y }, TRAIL_PACKED);
    const a = piece({ x: edge - 1, y })!.own!, b = piece({ x: edge, y })!.own!, over = (q: typeof a) => q.lines.filter(([m, n]) => m[0] < edge * 16 && n[0] > edge * 16);
    expect(over(a)).toHaveLength(1); expect(over(b)).toEqual(over(a)); expect(a.tiles).toHaveLength(3 + PAD); g.s.trail = {};
  });
  it('has the yard, its beds and the runways once they are there, and nothing in the fall', () => {
    when(g, day, 12); const yd = yardOf(g)!, run = runways(g.world, 0).lines[0][0], q = piece(yd)!; expect(q.yard!.tiles.length).toBeGreaterThan(25); expect(q.beds.length).toBeGreaterThan(1); expect(piece(run)!.runs.length).toBeGreaterThan(0);
    when(g, 40, 12); expect(piece(yd)).toBeNull(); expect(piece(run)).toBeNull(); when(g, 3, 12); pack(g, run, run, 6); expect(piece(run)).toBeNull(); g.s.trail = {};
  });
});
