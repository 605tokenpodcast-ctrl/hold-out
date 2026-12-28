/** The recorded movements (moves.ts, art/moves.json), and hands that open (fingers.ts). */
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { REST, type Hold } from '../src/hold';
import file from '../src/art/moves.json';
import { loadModel } from '../src/models';
import { curve, lasts, play, type Move } from '../src/moves';
import { Person } from '../src/people';

const MOVES = Object.keys(file) as Move[];
describe('movements recorded off people', () => {
  it('are whole: every curve one of the figure\'s own, smooth from end to end, and those that go round without a seam', () => {
    for (const m of MOVES) {
      const { k, loop } = (file as unknown as Record<string, { k: Record<string, number[]>; loop: number }>)[m]; expect(lasts(m)).toBeGreaterThan(0.8); expect(Object.keys(k).length).toBeGreaterThan(20);
      for (const n of Object.keys(k)) {
        expect(n in REST, `${m}: ${n}`).toBe(true); let was = curve(m, n as keyof Hold, 0);
        for (let q = 0; q <= 1.0001; q += 0.004) { const v = curve(m, n as keyof Hold, Math.min(1, q)); expect(Math.abs(v - was) / (0.004 * lasts(m)), `${m} ${n} at ${q.toFixed(2)}`).toBeLessThan(n[0] === 'w' ? 32 : 25); was = v; }
        if (loop) expect(Math.abs(curve(m, n as keyof Hold, 1) - curve(m, n as keyof Hold, 0)), `${m} ${n}: its seam`).toBeLessThan(0.01);
      }
    }
  });
  it('put on only what they are asked for', () => { const h = play({ ...REST }, 'chop', 0.4, ['lean']); expect(h.lean).not.toBe(REST.lean); expect({ ...h, lean: REST.lean }).toEqual(REST); });
});

describe('the hands', () => {
  it('open and close: the fingers of the sculpted gloves stretch out by as much as they are told, and nothing but them', async () => {
    vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } }); await loadModel('survivor');
    const p = new Person('you'), body = p.root.children[0] as THREE.SkinnedMesh; p.update(1 / 60, 0, { stride: null, speed: 0 }); const M = body.geometry.morphAttributes.position!, names = Object.keys(body.morphTargetDictionary ?? {}); expect(names).toEqual(expect.arrayContaining(['openL', 'openR']));
    for (const [n, side] of [['openL', -1], ['openR', 1]] as const) {
      const d = M[body.morphTargetDictionary![n]], at = body.geometry.attributes.position; let moved = 0, most = 0;
      for (let i = 0; i < d.count; i++) { const l = Math.hypot(d.getX(i), d.getY(i), d.getZ(i)); if (l < 1e-4) continue; moved++; most = Math.max(most, l); expect(at.getX(i) * side, `${n}: on the other side`).toBeGreaterThan(0.4); expect(at.getY(i)).toBeLessThan(1.1); }
      expect(moved, n).toBeGreaterThan(100); expect(most, n).toBeGreaterThan(0.04); expect(most, n).toBeLessThan(0.16);
    }
    p.dispose();
  });
});
