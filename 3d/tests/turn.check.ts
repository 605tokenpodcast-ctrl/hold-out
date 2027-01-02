/** As the season turns the ground changes its colours a bit at a time, and comes out as it does when it's all done at once. */
import { expect, it } from 'vitest';
import type { BufferGeometry, Mesh } from 'three';
import { generateWorld } from '../../src/sim/world';
import { Land } from '../src/land';
import type { Textures } from '../src/paint';

interface Parts { chunks: Mesh[]; cut: Mesh[][]; fine: BufferGeometry[] }
const looks = (l: Land) => { const p = l as unknown as Parts; return [...p.fine, ...p.cut.flat().map((m) => m.geometry)].map((g) => ['color', 'cover', 'position', 'normal'].map((k) => { let s = 0; const a = g.attributes[k].array; for (let i = 0; i < a.length; i++) s = Math.fround(s * 0.97 + a[i] * ((i % 13) + 1)); return s; }).join()); };
it('set up bit by bit, and turned bit by bit, it is the same ground', () => {
  const w = generateWorld(12345), once = new Land(w, {} as Textures), bits = new Land(w, {} as Textures, true); once.setSeason(5);
  for (const _ of bits.rise()); for (const _ of bits.turn(5)); for (const _ of bits.cuts(80, 30, 24)); expect(bits.whole).toBe(false); expect((bits as unknown as Parts).cut.filter((c) => c.length).length).toBeGreaterThan(0); for (const _ of bits.cuts(10, 10)); expect(bits.whole).toBe(true);
  expect(looks(bits)).toEqual(looks(once)); const was = looks(bits);
  once.setSeason(14); let n = 0; for (const _ of bits.turn(14, 40, 90)) n++; expect(n).toBeGreaterThan(100); const now = looks(bits); expect(now).toEqual(looks(once)); expect(now.filter((v, i) => v !== was[i]).length).toBeGreaterThan(now.length / 2);
});
