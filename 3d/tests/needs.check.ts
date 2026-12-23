/** The survivor's needs show: each on its own terms, the face made of shapes the model has, and one stance at a time. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BONE } from '../src/figure';
import { unpackModel } from '../src/models';
import { FACE, NEEDS, POSE, SKIN, TURN, mixed, needsOf, stance, type Need, type State } from '../src/needs';
import { Person, type PersonState } from '../src/people';

const fine: State = { stomach: 1500, slow: 1, lost: 0, hydration: 85, fatigue: 10, morale: 60, core: 98.6, wetness: 0, cut: -1, sprain: 0, ill: 0, blind: 0, glare: 0 };
const BAD: Record<Exclude<Need, 'cheer'>, Partial<State>> = { hungry: { stomach: 0, slow: 1.25 }, thirsty: { hydration: 8 }, tired: { fatigue: 95 }, low: { morale: 5 }, fedup: { morale: 37 }, cold: { core: 94 }, soaked: { wetness: 90 }, hurt: { cut: 2000 }, sick: { ill: 2000 }, blind: { blind: 60 } };
const keys = Object.keys(BAD) as (keyof typeof BAD)[];

describe('what the survivor needs', () => {
  it('shows nothing on a good day, and each need by itself when it comes', () => {
    const well = needsOf(fine); for (const n of NEEDS) if (n !== 'cheer') expect(well[n], n).toBe(0);
    expect(stance(well, 20)).toBeNull();
    for (const n of keys) { const s = needsOf({ ...fine, ...BAD[n] }), others = keys.filter((k) => k !== n); expect(s[n], n).toBeGreaterThan(0.6); for (const o of others) expect(s[o], `${o} with ${n}`).toBe(0); expect(stance(s, 4)?.need).toBe(n); }
  });
  it('cheers up at good news, but not at death\'s door', () => {
    expect(stance(needsOf(fine, 1), 0)?.need).toBe('cheer');
    expect(stance(needsOf({ ...fine, hydration: 5 }, 1), 4)?.need).toBe('thirsty');
  });
  it('takes them in turn, the worst first, easing in and out', () => {
    const n = needsOf({ ...fine, hydration: 9, fatigue: 82 }), each = TURN.hold + TURN.gap;
    expect(stance(n, 0.2)).toBeNull(); expect(stance(n, 4)!.need).toBe('thirsty'); expect(stance(n, 4 + each)!.need).toBe('tired'); expect(stance(n, 4 + 2 * each)!.need).toBe('thirsty');
    let was = 0; for (let t = 0; t < each * 2; t += 1 / 60) { const k = stance(n, t)?.k ?? 0; expect(Math.abs(k - was)).toBeLessThan(0.05); was = k; }
  });
  it('asks only for shapes the model has, and never for too much of one', () => {
    const s = unpackModel(new Uint8Array(readFileSync(new URL('../src/art/survivor.bin', import.meta.url)))), has = new Set<string>();
    for (const g of s.groups.values()) for (const m of g.morphs?.position ?? []) { has.add(m.name); expect(m.count).toBe(g.corners); expect(m.array.some((v) => v !== 0), m.name).toBe(true); expect(m.array.every((v) => Math.abs(v) < 0.1), m.name).toBe(true); }
    for (const n of Object.keys(FACE)) expect(has, n).toContain(n);
    expect(Object.keys(POSE).sort()).toEqual(['well', ...NEEDS].sort());
    const all = needsOf(Object.assign({ ...fine }, ...Object.values(BAD)));
    for (const v of Object.values({ ...mixed(FACE, all, { yawn: 1, blink: 1 }), ...mixed(SKIN, all) })) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
  });
  it('stands each one soundly: feet on the ground, hands within reach, and back to normal once you walk', () => {
    const at = new THREE.Vector3();
    for (const n of [...keys, 'cheer'] as Need[]) {
      const p = new Person('you'), needs = needsOf({ ...fine, ...(n === 'cheer' ? {} : BAD[n]) }, n === 'cheer' ? 1 : 0), st: PersonState = { stride: null, speed: 0, needs }, bones = (p.root.children[0] as THREE.SkinnedMesh).skeleton.bones;
      const was = new THREE.Vector3(); let jolt = 0;
      for (let i = 0; i < 540; i++) { p.update(1 / 60, i * 1000 / 60, st); p.root.updateMatrixWorld(true); for (const b of bones) for (const c of b.getWorldPosition(at)) expect(Number.isFinite(c), n).toBe(true); for (const f of ['footL', 'footR']) { const y = bones[BONE[f]].getWorldPosition(at).y; expect(y, `${n} ${f}`).toBeGreaterThan(0.03); expect(y, `${n} ${f}`).toBeLessThan(0.28); } bones[BONE.handR].getWorldPosition(at); if (i > 1) jolt = Math.max(jolt, at.distanceTo(was)); was.copy(at); }
      expect(jolt, `${n}: a hand jumps`).toBeLessThan(0.09);
      expect(p.tells, n).toBe(n !== 'cheer'); p.update(1 / 60, 9100, { ...st, stride: 0, speed: 3 }); expect(p.tells).toBe(false); p.dispose();
    }
  });
});
