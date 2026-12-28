/** The survivor's needs show: each on its own terms, the face made of shapes the model has, and one stance at a time. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { begin } from '../src/acts';
import { ACTS } from '../src/acts/index';
import { loadActs } from '../src/acts/late';
import { BONE } from '../src/figure';
import { unpackModel } from '../src/models';
import { FACE, NEEDS, POSE, SKIN, TURN, mixed, needsOf, shown, stance, type Need, type State } from '../src/needs';
import { Person, strideRate, type PersonState } from '../src/people';

await loadActs();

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
  it('is fed up with camp after days shut in there, well fed or not, and not a day sooner', () => {
    expect(needsOf({ ...fine, shut: 0 }).fedup).toBe(needsOf(fine).fedup); expect(shown(needsOf({ ...fine, shut: 0.125 }))).toEqual([]);
    for (const shut of [0.25, 0.6, 1]) expect(shown(needsOf({ ...fine, shut })), String(shut)).toEqual(['fedup']);
    expect(needsOf({ ...fine, shut: 1 }).fedup).toBeGreaterThan(needsOf({ ...fine, shut: 0.25 }).fedup); expect(needsOf({ ...fine, shut: 1 }).cheer).toBe(0);
    expect(shown(needsOf({ ...fine, shut: 1, hydration: 5 }))).toContain('thirsty'); // a dry throat still shows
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
  it('#205: carries low spirits into the walk and the work, more the lower you are, and settles slowly when you stop', () => {
    const v = new THREE.Vector3(), H = new THREE.Vector3(), Q = new THREE.Quaternion();
    /** How far the head hangs (its forward looks down) and how high it's carried, averaged over a while. */
    const carried = (morale: number, how: (i: number) => Partial<PersonState>, from = 240, to = 480) => {
      const p = new Person('you'), bones = (p.root.children[0] as THREE.SkinnedMesh).skeleton.bones, needs = needsOf({ ...fine, morale }); needs.fedup = 0; let down = 0, high = 0, moved = 0; const was = new THREE.Vector3();
      for (let i = 0; i < to; i++) {
        p.update(1 / 60, i * 1000 / 60, { stride: null, speed: 0, needs, ...how(i) }); p.root.updateMatrixWorld(true); bones[BONE.head].getWorldPosition(H); if (i > from) moved = Math.max(moved, H.distanceTo(was)); was.copy(H); if (i < from) continue;
        down -= v.set(0, 0, -1).applyQuaternion(bones[BONE.head].getWorldQuaternion(Q)).y; high += H.y;
        for (const f of ['footL', 'footR']) expect(bones[BONE[f]].getWorldPosition(v).y).toBeGreaterThan(0.03);
      }
      p.dispose(); return { moved, down: down / (to - from), high: high / (to - from) };
    };
    const walk = (i: number) => ({ stride: i * strideRate(2) / 60, speed: 2 }), run = (i: number) => ({ stride: i * strideRate(6) / 60, speed: 6 }), long = (n: string) => ({ ...begin(n, ACTS[n], 3000), of: 99 }), axe = long('fell-axe'), saw = long('fell-saw'), chop = (i: number) => ({ act: { doing: axe, ms: i * 1000 / 60 } }), kneel = (i: number) => ({ act: { doing: saw, ms: i * 1000 / 60 } });
    for (const [what, how] of Object.entries({ walk, run, chop, kneel })) {
      const [well, low, worse] = [60, 26, 12].map((m) => carried(m, how));
      expect(low.down - well.down, `${what}: the head hangs`).toBeGreaterThan(0.05); expect(worse.down - low.down, `${what}: lower still`).toBeGreaterThan(0.05);
      expect(low.high, what).toBeLessThan(well.high); expect(worse.high, what).toBeLessThan(low.high); expect(well.high - worse.high, `${what}: still up to it`).toBeLessThan(0.16);
      expect(worse.moved, `${what}: no jolts`).toBeLessThan(well.moved * 1.25 + 0.003);
    }
    // Just stopped, a little low (too little to act it out): it sinks for a moment, then stands as it was.
    const stop = (i: number) => (i < 120 ? walk(i) : {}), little = 30, sunk = carried(little, stop, 180, 220).down - carried(60, stop, 180, 220).down, after = carried(little, stop, 400, 430).down - carried(60, stop, 400, 430).down;
    expect(sunk).toBeGreaterThan(0.04); expect(after).toBeLessThan(sunk * 0.5);
  });
});
