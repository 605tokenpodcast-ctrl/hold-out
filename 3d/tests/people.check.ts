/** The figure's own promises: planted feet stay where they landed, and every joint finds its bones. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { cadence, footAt } from '../src/gait';
import { Person, strideRate } from '../src/people';
import { JOINTS } from '../src/fingers';
import { BODY, BONE, BONES, GRIP, bodyShape, loadFigure, unpackFigure } from '../src/figure';

describe('the survivor', () => {
  it('plants each foot: it goes back exactly as fast as you go forward', () => {
    for (const pace of [1, 0.75, 0.64]) for (const v of [0.7, 1.35, 2, 3, 4.5, 6.4]) { // #158: worn-out steps too
      const cycle = 2 / (cadence(v) * pace); let down = 0;
      for (let p = 0; p < 0.995; p += 0.005) {
        const a = footAt(p, v, 0, pace), b = footAt(p + 0.005, v, 0, pace);
        if (a.down && b.down) { down++; expect(b.z - a.z).toBeCloseTo(v * cycle * 0.005, 6); expect(a.y).toBe(0); }
        expect(Math.abs(b.z - a.z), `a jump at ${p}, ${v} m/s`).toBeLessThan(0.08 / pace);
        expect(a.y).toBeGreaterThanOrEqual(0);
      }
      expect(down).toBeGreaterThan(30);
    }
  });
  it('carries itself like the people it was recorded from: no jolts in the hips, and elbows that drive back behind you', () => {
    const p = new Person('you'), dt = 1 / 60, at = new THREE.Vector3(), bones = (p.root.children[0] as THREE.SkinnedMesh).skeleton.bones;
    for (const v of [1.4, 2.4, 3.5, 6.4]) {
      const hips: number[] = [], elbows: number[] = []; let stride = 0;
      for (let i = 0; i < 240; i++) { p.update(dt, i * 1000 * dt, { stride: stride += strideRate(v) * dt, speed: v }); if (i < 120) continue; p.root.updateMatrixWorld(true); hips.push(bones[BONE.pelvis].getWorldPosition(at).y); const shoulder = bones[BONE.upperL].getWorldPosition(at).z; elbows.push(bones[BONE.foreL].getWorldPosition(at).z - shoulder); }
      expect(Math.max(...hips) - Math.min(...hips), `${v} m/s: bob`).toBeLessThan(0.07); expect(Math.max(...hips) - Math.min(...hips)).toBeGreaterThan(0.02);
      expect(Math.max(...hips.slice(2).map((y, i) => Math.abs(y - 2 * hips[i + 1] + hips[i]))) / dt / dt, `${v} m/s: a jolt`).toBeLessThan(110);
      expect(Math.max(...elbows), `${v} m/s: elbow behind`).toBeGreaterThan(0.08); expect(Math.min(...elbows)).toBeLessThan(0.02);
    }
    p.dispose();
  });
  it('stands on its own feet: they stay where they were put while it shifts, looks about, turns and stops, and are lifted to step', () => {
    const p = new Person('you'), dt = 1 / 60, bones = (p.root.children[0] as THREE.SkinnedMesh).skeleton.bones, toe = [0, 1].map(() => new THREE.Vector3()), was = [0, 1].map(() => new THREE.Vector3()), q = bones.map(() => new THREE.Quaternion());
    let ph = 0, steps = 0, up = [false, false];
    for (const [what, secs, go] of [
      ['standing', 30, () => ({ v: 0, turn: 0 })], ['turning', 4, (t: number) => ({ v: 0, turn: t < 2.5 ? 2 : 0 })], ['stopping', 5, (t: number) => ({ v: t < 2 ? 3.2 : 0, turn: 0 })], ['a quick look back', 3, (t: number) => ({ v: 0, turn: t < 0.4 ? -7 : 0 })],
    ] as [string, number, (t: number) => { v: number; turn: number }][]) {
      steps = 0;
      for (let i = 0; i < secs / dt; i++) {
        const { v, turn } = go(i * dt); ph = v ? ph + strideRate(v) * dt : 0; p.root.rotation.y += turn * dt; p.root.position.z -= Math.cos(p.root.rotation.y) * v * dt; p.root.position.x -= Math.sin(p.root.rotation.y) * v * dt;
        p.update(dt, i * 1000 * dt, { stride: v ? ph : null, speed: v }); p.root.updateMatrixWorld(true);
        [BONE.toeL, BONE.toeR].forEach((b, k) => {
          bones[b].getWorldPosition(toe[k]); const slid = Math.hypot(toe[k].x - was[k].x, toe[k].z - was[k].z), high = toe[k].y > 0.045, still = !v && i > 2 && !high && was[k].y <= 0.045; was[k].copy(toe[k]);
          if (still) expect(slid, `${what}: a foot slides at ${(i * dt).toFixed(2)} s`).toBeLessThan(what.startsWith('a quick') ? 0.04 : 0.012); if (high && !up[k]) steps++; up[k] = high;
        });
        if (what !== 'stopping') bones.forEach((b, k) => { if (i > 2) expect(q[k].angleTo(b.quaternion), `${what}: ${b.name || k} jumps at ${(i * dt).toFixed(2)} s`).toBeLessThan(what.startsWith('a quick') ? 0.5 : 0.33); });
        bones.forEach((b, k) => q[k].copy(b.quaternion));
      }
      expect(steps, `${what}: steps`).toBeGreaterThan(what === 'turning' ? 4 : 1);
    }
    p.dispose();
  });
  it('#197: snowshoes stay under your feet, flat on the snow as you stand on them and never down through it', () => {
    const p = new Person('you'), dt = 1 / 60, v = new THREE.Vector3(), bones = (p.root.children[0] as THREE.SkinnedMesh).skeleton.bones, slope = (x: number, z: number) => 0.12 * z - 0.05 * x, before = p.root.children.length;
    p.update(dt, 0, { stride: null, speed: 0 }); expect(p.root.children.length).toBe(before); // none till they're worn
    for (const ground of [undefined, slope]) for (const speed of [0, 1.6, 6.4]) {
      let stride = 0, flat = 0;
      for (let i = 0; i < 150; i++) {
        p.update(dt, i * 1000 * dt, { stride: speed ? stride += strideRate(speed) * dt : null, speed, shoes: true, ground }); if (i < 60) continue;
        p.root.updateMatrixWorld(true); const pair = p.root.children.slice(before); expect(pair.length).toBe(2);
        pair.forEach((s, k) => {
          expect(s.visible).toBe(true); const toe = bones[BONE[k ? 'toeR' : 'toeL']].getWorldPosition(new THREE.Vector3()); expect(Math.hypot(toe.x - s.position.x, toe.z - s.position.z), 'under the foot').toBeLessThan(0.03); expect(toe.y - s.position.y).toBeGreaterThan(0); expect(toe.y - s.position.y).toBeLessThan(0.12);
          for (const z of [-0.33, 0, 0.46]) { v.set(0, 0, z).applyMatrix4(s.matrixWorld); expect(v.y - (ground?.(v.x, v.z) ?? 0), `${speed} m/s, under the snow`).toBeGreaterThan(-0.02); }
          if (Math.abs(s.rotation.x) < 0.02) flat++;
        });
      }
      if (!ground) expect(flat).toBeGreaterThan(20);
    }
    p.update(dt, 5000, { stride: null, speed: 0 }); expect(p.root.children.slice(before).some((s) => s.visible)).toBe(false); // and off again
    p.dispose();
  });
  it('#156: wears a plain body till the sculpted one comes, then changes into it where it stands', async () => {
    const p = new Person('you'), body = p.root.children[0] as THREE.SkinnedMesh, plain = body.geometry, bone = plain.getAttribute('skinIndex');
    expect(plain.index!.count).toBeGreaterThan(1000);
    expect(new Set(Array.from({ length: bone.count }, (_, i) => bone.getX(i))).size).toBeGreaterThan(14); // every limb moves on its own joint
    plain.computeBoundingBox(); expect(plain.boundingBox!.min.y).toBeCloseTo(0, 1); expect(plain.boundingBox!.max.y).toBeCloseTo(1.83, 1);
    await loadFigure(); p.update(1 / 30, 33, { stride: 0, speed: 0 });
    expect(body.geometry).not.toBe(plain); expect(body.geometry).toBe(bodyShape('you')); expect(body.geometry.getAttribute('position').count).toBeGreaterThan(9000);
    const full = body.geometry.index!.count;
    try { BODY.simple = true; p.update(1 / 30, 66, { stride: 0, speed: 0 }); expect(body.geometry.index!.count).toBeLessThan(full * 0.6); } finally { BODY.simple = false; }
    p.dispose();
  });
  it('has the same bones in the script as in the sculpted file', () => {
    const { head } = unpackFigure(new Uint8Array(readFileSync(new URL('../src/art/figure.bin', import.meta.url))));
    expect(head.bones.map(([name, parent, x, y, z]) => ({ name, parent, at: { x, y, z } }))).toEqual(BONES.map((b) => ({ ...b, at: { ...b.at } }))); expect(head.grip).toEqual([GRIP.down, GRIP.palm]);
  });
  it('keeps every joint sound in every pose, walking, running and at work', () => {
    const p = new Person('you'), at = new THREE.Vector3(), look = { thin: 0, hunch: 2, wet: false, headDown: true, frost: false } as const;
    const each = (st: Parameters<Person['update']>[2]) => { for (let i = 0; i < 30; i++) p.update(1 / 30, i * 33, { ...st, stride: st.stride === null ? null : i * 0.3, work: st.work && { ...st.work, strokes: i / 12 } }); p.root.updateMatrixWorld(true); let bones = 0; p.root.traverse((o) => { if ((o as THREE.Bone).isBone) { bones++; o.getWorldPosition(at); for (const c of at) { expect(Number.isFinite(c)).toBe(true); expect(Math.abs(c)).toBeLessThan(2.6); } expect(at.y).toBeGreaterThan(-0.1); } }); expect(bones).toBe(BONES.length + 2 * JOINTS); };
    for (const speed of [0, 0.6, 1.4, 3, 6.4]) each({ stride: 0, speed });
    each({ stride: null, speed: 0, look }); each({ stride: null, speed: 0, radio: true });
    for (const tool of ['match', 'ferro', 'bowdrill', 'broom', 'snow', 'stick']) each({ stride: null, speed: 0, work: { tool, strokes: 0 } }); // (and at every job: acts.check.ts)
    expect(BONE.handR).toBeGreaterThan(0);
    p.dispose();
  });
});
