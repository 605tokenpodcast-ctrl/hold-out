/** The low boughs of a spruce you stand beside, made of single shoots: each takes the place of one card, and only of that one. */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/models', async (real) => {
  const m = await real<typeof import('../src/models')>(), kept: Record<string, ReturnType<typeof m.unpackModel>> = {};
  return { ...m, model: (n: string) => (kept[n] ??= m.unpackModel(new Uint8Array(readFileSync(new URL(`../src/art/${n}.bin`, import.meta.url))))) };
});
const { spruceShapes } = await import('../src/plants'), { twigged } = await import('../src/needles'), { plant } = await import('../src/flora');
const marks = (g: THREE.BufferGeometry) => new Set(Array.from(g.attributes.aBough.array as Float32Array, (v) => +Math.abs(v).toFixed(5)).filter((v) => v));
const bounds = (g: THREE.BufferGeometry, ours: (i: number) => boolean) => { const b = new THREE.Box3(), p = new THREE.Vector3(); for (let i = 0; i < g.attributes.position.count; i++) if (ours(i)) b.expandByPoint(p.fromBufferAttribute(g.attributes.position as THREE.BufferAttribute, i)); return b; };

describe('a spruce\'s low boughs from close to', () => {
  for (let v = 0; v < 4; v++) it(`shape ${v}: every low bough has one of each, as wide and as high`, () => {
    const cards = spruceShapes(v)[1][0], near = twigged(cards, 4.3, 60 + v), a = cards.attributes.aBough, b = near.attributes.aBough, from = marks(cards), to = marks(near);
    expect(to.size).toBeGreaterThan(30); for (const m of to) { expect(from.has(m)).toBe(true); expect(m).toBeGreaterThan(0.03); expect(m).toBeLessThan(0.97); }
    // The cards go as the shoots come: one sign each. What's higher up always stays.
    for (let i = 0; i < a.count; i++) { expect(a.getX(i)).toBeGreaterThanOrEqual(0); if (cards.attributes.position.getY(i) > 5) expect(a.getX(i)).toBe(0); } for (let i = 0; i < b.count; i++) expect(b.getX(i)).toBeLessThan(0);
    const was = bounds(cards, (i) => to.has(+a.getX(i).toFixed(5))).getSize(new THREE.Vector3()), now = bounds(near, () => true).getSize(new THREE.Vector3()); for (const k of ['x', 'y', 'z'] as const) { expect(now[k] / was[k]).toBeGreaterThan(0.8); expect(now[k] / was[k]).toBeLessThan(1.15); }
    // Between your eye and you a bough goes whole (`aEnd`): all of it, needles, twigs and snow, says the same end, and its card does too.
    const ends = new Map<number, string>(), says = (g: THREE.BufferGeometry, i: number) => { const e = g.attributes.aEnd; return [0, 1, 2, 3].map((k) => e.getComponent(i, k).toFixed(3)).join(); };
    for (let i = 0; i < a.count; i++) { const m = +a.getX(i).toFixed(5); if (m) { if (!ends.has(m)) ends.set(m, says(cards, i)); expect(says(cards, i)).toBe(ends.get(m)); } } for (let i = 0; i < b.count; i++) expect(says(near, i)).toBe(ends.get(+Math.abs(b.getX(i)).toFixed(5)));
    expect(new Set(ends.values()).size).toBeGreaterThan(30); for (const e of ends.values()) { const [x, , z] = e.split(',').map(Number); expect(Math.hypot(x, z) * 12).toBeGreaterThan(0.3); expect(Math.hypot(x, z) * 12).toBeLessThan(6); }
    // The snow on them comes last, so that it can be left out, and is known by its colour.
    const ix = near.index!, bare = near.userData.bare as number, c = near.attributes.color; for (let i = 0; i < ix.count; i++) expect(c.getZ(ix.getX(i)) < 0).toBe(i >= bare);
    expect(bare / 3).toBeLessThan(54e3); expect(ix.count / 3).toBeLessThan(98e3);
    // It swells as more falls, by how long the normals are: most at a twig's foot, little toward its tip, and it never grows upside down: most of it looks up.
    const n = near.attributes.normal; let up = 0, all = 0, most = 0; for (let i = 0; i < n.count; i++) if (c.getZ(i) < 0) { const l = Math.hypot(n.getX(i), n.getY(i), n.getZ(i)); expect(l).toBeGreaterThan(0.005); expect(l).toBeLessThan(1.02); most = Math.max(most, l); all++; if (n.getY(i) > 0) up++; } expect(most).toBeGreaterThan(0.9); expect(up / all).toBeGreaterThan(0.5);
  });
  it('a young one from close to keeps its stem and its height, and is as wide', () => {
    const cards = plant('young', undefined, 'spruce')!, near = twigged(cards, 9, 77, true), b = near.attributes.aBough, [, n] = (cards.userData.runs as [number, number][])[0], drawn = new Set(Array.from(cards.index!.array as Uint16Array).slice(0, n));
    for (let i = 0; i < b.count; i++) expect(Math.abs(b.getX(i))).toBe(0); // (never to go by a bough at a time: all of it takes the place of all of the other)
    const was = bounds(cards, (i) => drawn.has(i)).getSize(new THREE.Vector3()), now = bounds(near, () => true).getSize(new THREE.Vector3()); for (const k of ['x', 'y', 'z'] as const) { expect(now[k] / was[k]).toBeGreaterThan(0.85); expect(now[k] / was[k]).toBeLessThan(1.15); }
    expect(near.index!.count / 3).toBeLessThan(15e3);
  });
});
