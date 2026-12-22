/** The figure's own promises: planted feet stay where they landed, and every joint finds its bones. */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { cadence, footAt, Person } from '../src/people';
import { BONE, BONES } from '../src/figure';
import { POSES } from '../../src/game/work-look';

describe('the survivor', () => {
  it('plants each foot: it goes back exactly as fast as you go forward', () => {
    for (const v of [0.7, 1.35, 2, 3, 4.5, 6.4]) {
      const cycle = 2 / cadence(v); let down = 0;
      for (let p = 0; p < 0.995; p += 0.005) {
        const a = footAt(p, v), b = footAt(p + 0.005, v);
        if (a.down && b.down) { down++; expect(b.z - a.z).toBeCloseTo(v * cycle * 0.005, 6); expect(a.y).toBe(0); }
        expect(Math.abs(b.z - a.z), `a jump at ${p}, ${v} m/s`).toBeLessThan(0.08);
        expect(a.y).toBeGreaterThanOrEqual(0);
      }
      expect(down).toBeGreaterThan(30);
    }
  });
  it('keeps every joint sound in every pose, walking, running and at work', () => {
    const p = new Person('you'), at = new THREE.Vector3(), look = { thin: 0, hunch: 2, wet: false, headDown: true, frost: false } as const;
    const each = (st: Parameters<Person['update']>[2]) => { for (let i = 0; i < 30; i++) p.update(1 / 30, i * 33, { ...st, stride: st.stride === null ? null : i * 0.3, work: st.work && { ...st.work, ms: i * 33 } }); p.root.updateMatrixWorld(true); let bones = 0; p.root.traverse((o) => { if ((o as THREE.Bone).isBone) { bones++; o.getWorldPosition(at); for (const c of at) { expect(Number.isFinite(c)).toBe(true); expect(Math.abs(c)).toBeLessThan(2.6); } expect(at.y).toBeGreaterThan(-0.1); } }); expect(bones).toBe(BONES.length); };
    for (const speed of [0, 0.6, 1.4, 3, 6.4]) each({ stride: 0, speed });
    each({ stride: null, speed: 0, look }); each({ stride: null, speed: 0, radio: true });
    for (const pose of POSES) for (const tool of ['axe', 'hatchet', 'stick', undefined]) each({ stride: null, speed: 0, work: { pose, tool, frameMs: 120, ms: 0 } });
    expect(BONE.handR).toBeGreaterThan(0);
    p.dispose();
  });
});
