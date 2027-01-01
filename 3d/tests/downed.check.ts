import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

// What an animal does once it's shot through the heart (../src/downed.ts): it falls by its own weight, and ends as a kill is drawn.
const page = globalThis as unknown as Record<string, unknown>;
page.window ??= { innerWidth: 800, innerHeight: 600, addEventListener() {} }; page.document ??= { addEventListener() {} }; page.matchMedia ??= () => ({ matches: false });
page.Image = class { src = ''; width = 4; height = 4; async decode() {} };
const { loadBeasts, Creature, LIES } = await import('../src/beasts');
const { Downed, Dropped, lastSteps, poseOf, wayOut } = await import('../src/downed');
type Kind = 'deer' | 'moose'; type Way = 'drops' | 'topples' | 'ploughs';
const DT = 1 / 60, V = () => new THREE.Vector3();

/** Walks or runs it up to speed `v` along -z, lets go of its legs, and follows it until it lies still. */
function fell(kind: Kind, way: Way, v: number, seed: number, floor = (_x: number, _z: number) => 0, trunks: { x: number; z: number; r: number }[] = []) {
  const m = new Creature(kind), R = m.root; m.ground = () => 0; let was = poseOf(m), now = was;
  for (let i = 0, n = 90 + seed * 7; i < n; i++) { const g = v * Math.min(1, i / 60) * DT; R.position.z -= g; R.position.y = floor(0, R.position.z); m.update(DT, g); was = now; now = poseOf(m); }
  const joints = m.built.joints, where = () => { R.updateMatrixWorld(true); return joints.map((b) => b.getWorldPosition(V())); }, before = where(), from = R.position.clone();
  const D = new Downed(m, was, now, DT, way, floor, { seed, grip: 0.5, trunks }); let first: THREE.Vector3[] | null = null, low = Infinity, leap = 0, last = before, thuds = 0;
  for (let i = 0; i < 1200 && !D.still; i++) { thuds += D.update(DT).length; const at = where(); first ??= at; at.forEach((p, k) => { low = Math.min(low, p.y - floor(p.x, p.z)); leap = Math.max(leap, p.distanceTo(last[k])); }); last = at; }
  return { m, D, before, first: first!, end: last, low, leap, thuds, from };
}
const CASES: [Kind, Way, number][] = [['deer', 'drops', 0], ['deer', 'topples', 0.4], ['deer', 'ploughs', 6.5], ['moose', 'drops', 0], ['moose', 'topples', 0.4], ['moose', 'ploughs', 3.8]];

describe('a shot animal falls', () => {
  // An animal twitches its ears and starts its stride as chance has it: here by the same chances each time.
  beforeAll(async () => { let r = 41; vi.spyOn(Math, 'random').mockImplementation(() => (r = r * 16807 % 2147483647) / 2147483647); await loadBeasts(); });
  afterAll(() => { vi.restoreAllMocks(); });

  for (const [kind, way, v] of CASES) it(`${kind} ${way}: onto its left side, down for good, and never through the ground or in a jump`, () => {
    const ends: THREE.Vector3[][] = [];
    for (let seed = 1; seed <= 5; seed++) {
      const { D, before, first, end, low, leap, thuds, from } = fell(kind, way, v, seed), say = `${kind} ${way} ${seed}`;
      expect(D.still, say).toBe(true); expect(D.P.time, say).toBeGreaterThan(0.9); expect(D.P.time, say).toBeLessThan(6); expect(thuds, say).toBeGreaterThan(0);
      expect(end.every((p) => Number.isFinite(p.x + p.y + p.z)), say).toBe(true);
      expect(D.over, say).toBeGreaterThan(0.75); // its side, and the same one as the kill's
      expect(Math.abs(D.at.y - (kind === 'deer' ? 0.156 : 0.275)), say).toBeLessThan(0.09); // as high as the kill's middle
      expect(low, say).toBeGreaterThan(-0.16);
      // Nothing of it goes further in the first frame than it was going already (a hoof swings faster than the deer runs), or anywhere faster than a hoof can.
      first.forEach((p, k) => expect(p.distanceTo(before[k]), say).toBeLessThan((v * 2 + 3) * DT)); expect(leap, say).toBeLessThan(14.5 * DT);
      const gone = from.z - end[0].z; if (way === 'ploughs') expect(gone, say).toBeGreaterThan(0.8); else expect(Math.abs(gone), say).toBeLessThan(2.2);
      ends.push(end.map((p) => p.clone().sub(end[0])));
    }
    // No two alike.
    for (let i = 1; i < ends.length; i++) expect(Math.max(...ends[i].map((p, k) => p.distanceTo(ends[0][k])))).toBeGreaterThan(0.05);
  }, 60000);

  it('lies as a kill does, near enough, and is left as a plain still model', () => {
    for (const kind of ['deer', 'moose'] as const) {
      const { m, D } = fell(kind, 'topples', 0.4, 2), turn = (LIES as unknown as Record<string, { turn: Record<string, number[]> }>)[kind].turn, off = m.built.joints.filter((b) => turn[b.name]).map((b) => b.quaternion.angleTo(new THREE.Quaternion().fromArray(turn[b.name])));
      expect(off.reduce((a, b) => a + b, 0) / off.length, kind).toBeLessThan(0.45);
      const was = m.built.joints.map((b) => b.quaternion.clone()); D.update(DT); m.update(DT, 0); m.built.joints.forEach((b, k) => expect(b.quaternion.angleTo(was[k])).toBeLessThan(1e-3));
    }
  }, 30000);

  it('comes to rest on a slope too, lying along it', () => {
    for (const k of [-0.2, 0.2]) for (const along of [0, 1]) {
      const floor = (x: number, z: number) => k * (along ? z : x), { D, low } = fell('deer', 'topples', 0.4, 3, floor); expect(D.still).toBe(true); expect(D.at.y - floor(D.at.x, D.at.z), `${k} ${along}`).toBeLessThan(0.3); expect(low).toBeGreaterThan(-0.2);
    }
  }, 30000);

  it('stops at a trunk in its way', () => {
    const open = fell('deer', 'ploughs', 6.5, 1), z = open.from.z - 1.6, t = { x: 0, z, r: 0.25 }, { D, end } = fell('deer', 'ploughs', 6.5, 1, undefined, [t]);
    expect(D.still).toBe(true); expect(Math.hypot(D.at.x - t.x, D.at.z - t.z)).toBeGreaterThan(t.r); expect(end.every((p) => Number.isFinite(p.x))).toBe(true);
  }, 30000);

  it('a bird tumbles down and lies still', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const m = new Creature('grouse'); m.root.position.set(0, seed % 2 ? 2.5 : 0.02, 0); const D = new Dropped(m, V().set(0, seed % 2 ? 0.5 : 1.3, seed % 2 ? -7 : -1.6), () => 0, seed);
      let t = 0, top = 0, high = Infinity; for (; t < 7 && !D.still; t += DT) { D.update(DT); top = Math.max(top, D.at.y); high = Math.min(high, D.at.y); }
      expect(D.still).toBe(true); expect(D.P.time, `${seed}`).toBeLessThan(5); expect(D.at.y, `${seed}`).toBeLessThan(0.2); expect(high, `${seed}`).toBeGreaterThan(0.01); expect(top).toBeLessThan(3);
      expect(V().set(0, 1, 0).applyQuaternion(m.root.quaternion).y, `${seed}: on its side or its back, not its feet`).toBeLessThan(0.5);
    }
  }, 30000);
});

describe('what it does first', () => {
  it('goes down at once when hit high, and otherwise by its kind', () => {
    for (let s = 0; s < 20; s++) expect(lastSteps('deer', 0.8, false, s).way).toBe('drops');
    const count = (k: Kind) => { let n = 0; for (let s = 0; s < 400; s++) n += lastSteps(k, 0, false, s).way === 'ploughs' ? 1 : 0; return n / 400; };
    expect(count('deer')).toBeGreaterThan(0.6); expect(count('deer')).toBeLessThan(0.84); expect(count('moose')).toBeGreaterThan(0.18); expect(count('moose')).toBeLessThan(0.42);
    for (let s = 0; s < 20; s++) { expect(lastSteps('moose', 0.8, true, s).way).toBe('ploughs'); expect(lastSteps('deer', 0, false, s)).toEqual(lastSteps('deer', 0, false, s)); }
  });
  const eye = V().set(0, 1.6, 0), flat = () => 0, dry = () => false, go = (trunks: { x: number; z: number; r: number }[], ground: (x: number, z: number) => number = flat, wet: (x: number, z: number) => boolean = dry, yaw = Math.PI / 2) => { const o = wayOut(0, -18, yaw, 6, 3, trunks, eye, 0, ground, wet), all = o.far + 3; return { x: -Math.sin(o.yaw) * all, z: -18 - Math.cos(o.yaw) * all, yaw: o.yaw }; };
  it('keeps clear of trunks and water, and where you can see it', () => {
    const clear = go([]); expect(clear.z).toBeLessThan(-9); expect(Math.abs(Math.atan2(clear.x, -clear.z))).toBeLessThan(0.55);
    const t = { x: clear.x / 2, z: (clear.z - 18) / 2, r: 0.3 }, round = go([t]), dx = -Math.sin(round.yaw), dz = -Math.cos(round.yaw); expect(Math.abs((t.x) * dz - (t.z + 18) * dx)).toBeGreaterThan(0.7);
    const shore = go([], flat, (x) => x < -3); expect(shore.x).toBeGreaterThan(-4.5);
    // Not down behind a brow, when it could stay this side of it.
    const brow = (_x: number, z: number) => (z < -19 ? -(-19 - z) * 0.35 : 0); expect(go([], brow, dry, 0).z).toBeGreaterThan(-24);
  });
});
