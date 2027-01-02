import { describe, expect, it } from 'vitest'; import * as THREE from 'three';
import { Person } from '../src/people'; import { loadWalks, SOON, walks } from '../src/walks'; import { Along, Coast, Swing, type Off } from '../src/coast'; import { BONE } from '../src/figure'; import { Way } from '../src/approach'; import type { Landing } from '../src/walker';

/** Someone who's told to go at `v` metres a second toward `to` (0 is north), moved as the rules and World3D.momentum() would, and drawn as World3D.glide() would. */
type Told = (t: number) => { v: number; to: number };
interface Row { t: number; off: number; v: number; is: string; held: boolean[]; feet: { x: number; z: number; y: number }[]; land: Landing[]; pelvis: number[]; head: number[]; toeL: number[]; toeR: number[]; legs: number[][] }
function go(told: Told, T: number, dt = 1 / 60, extra = {}): Row[] {
  const p = new Person('you'), C = new Coast(), Y = new Swing(), V = new THREE.Vector3(), off = { x: 0, z: 0 }, out: Row[] = [], bones = (p.root.children[0] as THREE.SkinnedMesh).skeleton.bones;
  let x = 0, z = 0, yaw = 0, hx = 0, hz = -1, gain = 0, had = 0;
  for (let t = 0; t < T; t += dt) {
    const d = told(t), on = d.v > 0; let v = 0;
    if (on) {
      let gx = -Math.sin(d.to), gz = -Math.cos(d.to);
      if (gain > 0) { if (gx * hx + gz * hz < -0.3) gain = Math.min(gain, 0.45); else { const k = 1 - Math.exp(-dt * 13); gx = hx + (gx - hx) * k; gz = hz + (gz - hz) * k; const n = Math.hypot(gx, gz); gx /= n; gz /= n; } }
      hx = gx; hz = gz; gain = Math.min(1, Math.max(0.3, gain) + dt / 0.28); had = d.v; v = d.v * gain;
    } else { gain = Math.max(0, gain - dt / 0.17); v = gain > 0.05 ? had * gain : 0; }
    const dx = hx * v * dt, dz = hz * v * dt; x += dx; z += dz; C.step(dt, dx, dz, on, off, () => {}); yaw = Y.to(dt, yaw, v > 0 ? Math.atan2(-hx, -hz) : yaw);
    p.root.position.set(x + off.x, 0, z + off.z); p.root.rotation.y = yaw;
    p.update(dt, t * 1000, { stride: null, speed: 0, going: { on, ahead: () => { const A = C.ahead(SOON, off, on ? -Math.sin(d.to) * d.v : 0, on ? -Math.cos(d.to) * d.v : 0, on), Q = Y.ahead(SOON, yaw, on ? d.to : yaw); return A.map((a, i) => ({ x: x + off.x + a.x, z: z + off.z + a.z, yaw: Q[i] })); } }, ...extra });
    p.root.updateMatrixWorld(true); const at = (n: string) => bones[BONE[n]].getWorldPosition(V).toArray();
    out.push({ t, off: Math.hypot(off.x, off.z), v: C.rolling, is: p.walker.playing, held: p.walker.feet.map((f) => f.held), feet: p.walker.feet.map((f) => ({ x: f.x, z: f.z, y: f.y })), land: p.landings(), pelvis: at('pelvis'), head: at('head'), toeL: at('toeL'), toeR: at('toeR'), legs: ['shinL', 'footL', 'toeL', 'shinR', 'footR', 'toeR'].map(at) });
  }
  p.dispose(); return out;
}
type Joint = 'pelvis' | 'head' | 'toeL' | 'toeR';
/** The hardest a joint is thrown about, metres a second a second. */
const jolt = (r: Row[], n: Joint, dt = 1 / 60) => Math.max(...r.slice(2).map((c, i) => Math.hypot(...[0, 1, 2].map((k) => (c[n][k] - 2 * r[i + 1][n][k] + r[i][n][k]) / dt / dt))));
/** How fast a foot that's down is ever drawn sliding as you go about, metres a second. (Standing, people.ts has them.) */
const slide = (r: Row[], dt = 1 / 60) => Math.max(0, ...r.slice(1).flatMap((b, i) => [0, 1].filter((f) => r[i].is !== 'standing' && b.is !== 'standing' && b.held[f] && r[i].held[f]).map((f) => Math.hypot(b.feet[f].x - r[i].feet[f].x, b.feet[f].z - r[i].feet[f].z) / dt)));
const sane = (r: Row[]) => { for (const o of r) for (const n of ['pelvis', 'head', 'toeL', 'toeR'] as const) for (const a of o[n]) expect(Number.isFinite(a), `${n} at ${o.t}`).toBe(true); };

const WAYS: Record<string, [Told, number]> = {
  'off and to a stand, strolling': [(t) => ({ v: t > 0.5 && t < 2.8 ? 1.3 : 0, to: 0 }), 4.6], 'off and to a stand, at a walk': [(t) => ({ v: t > 0.5 && t < 2.8 ? 2 : 0, to: 0 }), 4.6],
  'off and to a stand, at a jog': [(t) => ({ v: t > 0.5 && t < 2.8 ? 3.2 : 0, to: 0 }), 4.6], 'off and to a stand, at a run': [(t) => ({ v: t > 0.5 && t < 2.8 ? 6.4 : 0, to: 0 }), 4.6],
  'round a bend': [(t) => ({ v: t > 0.3 ? 1.5 : 0, to: Math.max(0, t - 1.5) * 0.9 }), 5], 'round a bend at a run': [(t) => ({ v: t > 0.3 ? 4 : 0, to: Math.max(0, t - 1.5) * 1.2 }), 5],
  'round a corner': [(t) => ({ v: t > 0.3 ? 1.5 : 0, to: t > 2 ? Math.PI / 2 : 0 }), 4], 'round a corner at a run': [(t) => ({ v: t > 0.3 ? 6.4 : 0, to: t > 2 ? -Math.PI / 2 : 0 }), 4],
  'right about': [(t) => ({ v: t > 0.3 ? 1.5 : 0, to: t > 2 ? Math.PI : 0 }), 4], 'right about at a run': [(t) => ({ v: t > 0.3 ? 6.4 : 0, to: t > 2 ? Math.PI : 0 }), 4],
  'off behind you': [(t) => ({ v: t > 0.5 ? 1.5 : 0, to: Math.PI * 0.98 }), 3], 'a step at a time': [(t) => ({ v: t % 1.2 > 0.8 ? 3.2 : 0, to: 0 }), 5],
};

describe('going about on foot', () => {
  it('goes about on the average stride alone till the recordings come, or if they never do', () => {
    expect(walks()).toBeNull(); for (const [told, T] of [WAYS['off and to a stand, at a run'], WAYS['right about']]) { const r = go(told, T); sane(r); expect(r.every((o) => o.is === 'stride' || o.is === 'standing')).toBe(true); expect(r.some((o) => o.is === 'stride')).toBe(true); expect(slide(r)).toBeLessThan(0.01); }
  });
  it('sets off, stops and turns as people were recorded doing it, without a foot sliding or a jerk', async () => {
    await loadWalks(); expect(walks()).not.toBeNull();
    for (const [name, [told, T]] of Object.entries(WAYS)) {
      const r = go(told, T); sane(r);
      expect(r.some((o) => /^[+-]\d/.test(o.is)), `${name}: recorded`).toBe(true);
      expect(slide(r), `${name}: slides`).toBeLessThan(0.01);
      // (Falling free is 10; a foot put down at a run is 300 and more in the recordings themselves.)
      expect(jolt(r, 'pelvis'), `${name}: hips`).toBeLessThan(170); expect(jolt(r, 'head'), `${name}: head`).toBeLessThan(330); for (const n of ['toeL', 'toeR'] as const) expect(jolt(r, n), `${name}: ${n}`).toBeLessThan(800);
      for (const o of r) { expect(o.pelvis[1], `${name}: hips at ${o.t}`).toBeGreaterThan(0.72); expect(o.pelvis[1]).toBeLessThan(1.15); for (const f of o.feet) expect(f.y, `${name}: under the ground at ${o.t}`).toBeGreaterThan(-0.005); }
    }
  }, 30000);
  it('puts no boot or shin through the other, whichever way you turn', async () => {
    await loadWalks(); const A = new THREE.Vector3(), B = new THREE.Vector3(), L = new THREE.Line3(), at = new THREE.Vector3();
    const apart = (a: number[], b: number[], c: number[], d: number[]) => { L.start.fromArray(c); L.end.fromArray(d); let m = 9; for (let i = 0; i <= 8; i++) { A.fromArray(a).lerp(B.fromArray(b), i / 8); m = Math.min(m, L.closestPointToPoint(A, true, at).distanceTo(A)); } return m; };
    const quarter = (to: number): [Told, number] => [(t) => ({ v: t > 1 && t < 1.2 ? 1.3 : 0, to: t > 0.8 ? to : 0 }), 3];
    for (const [name, [told, T]] of Object.entries({ ...WAYS, 'a quarter left': quarter(Math.PI / 2), 'a quarter right': quarter(-Math.PI / 2) })) for (const o of go(told, T)) {
      const [sL, fL, tL, sR, fR, tR] = o.legs, near = Math.min(apart(sL, fL, sR, fR), apart(fL, tL, fR, tR), apart(sL, fL, fR, tR), apart(sR, fR, fL, tL));
      expect(near, `${name}: one leg in the other at ${o.t.toFixed(2)} s (${o.is})`).toBeGreaterThan(0.08); // (from the middle of one to the middle of the other: a boot is 0.1 wide)
    }
  }, 30000);
  it('has every recording the other way about as well', async () => {
    await loadWalks(); const W = walks()!;
    for (let i = 3; i < 4100; i += 97) {
      const a = { ...W.pose(i, false, {} as never) }, b = { ...W.pose(i, true, {} as never) }; for (const k of ['s', 'o', 'e', 'i'] as const) { expect(b[`${k}L`]).toBeCloseTo(a[`${k}R`], 5); expect(b[`${k}R`]).toBeCloseTo(a[`${k}L`], 5); }
      for (const k of ['px', 'pyaw', 'proll', 'twist', 'roll', 'turn'] as const) expect(b[k], k).toBeCloseTo(-a[k], 5); for (const k of ['py', 'pz', 'ppitch', 'lean', 'nod'] as const) expect(b[k], k).toBeCloseTo(a[k], 5);
    }
  });
  it('puts one foot down after the other, and comes to rest on both', async () => {
    await loadWalks();
    for (const v of [1.3, 2, 3.2, 4.5, 6.4]) {
      const r = go((t) => ({ v: t > 0.5 && t < 3.5 ? v : 0, to: 0 }), 5.5), down = r.filter((o) => o.t > 1 && o.t < 3.5).flatMap((o) => o.land.map((l) => l.foot)), end = r.slice(-20);
      expect(down.length, `${v}`).toBeGreaterThan(3); for (let i = 1; i < down.length; i++) expect(down[i], `${v}: ${down.join('')}`).not.toBe(down[i - 1]);
      for (const o of end) { expect(o.held, `${v}`).toEqual([true, true]); expect(Math.hypot(o.pelvis[0] - end[0].pelvis[0], o.pelvis[2] - end[0].pelvis[2])).toBeLessThan(0.03); }
      // A landing says where the foot really is, for its print.
      for (const o of r) for (const l of o.land) if (l.v > 0) expect(Math.hypot(l.x - o.feet[l.foot].x, l.z - o.feet[l.foot].z)).toBeLessThan(0.02);
    }
  }, 30000);
  it('holds at a slow phone\'s pace, with a load, in deep snow, on snowshoes and with a limp', async () => {
    await loadWalks(); const body = { cadence: 1, limp: true };
    for (const [name, dt, extra] of [['10 a second', 0.1, {}], ['30 a second', 1 / 30, {}], ['uneven', 0, {}], ['laden', 1 / 60, { laden: 1 }], ['deep', 1 / 60, { deep: 1 }], ['shoes', 1 / 60, { shoes: true }], ['limp', 1 / 60, { motion: body }]] as const) {
      const r = go(WAYS['right about'][0], 4, dt || 1 / 47, extra), q = go(WAYS['off and to a stand, at a run'][0], 4.5, dt || 1 / 143, extra); sane(r); sane(q);
      expect(slide(r, dt || 1 / 47), name).toBeLessThan(0.01); expect(slide(q, dt || 1 / 143), name).toBeLessThan(0.01); expect(q.at(-1)!.held, name).toEqual([true, true]);
    }
  }, 30000);
});

describe('the weight of a body', () => {
  it('leaves nobody behind on the far side of what they went round for a job', async () => {
    const page = globalThis as unknown as Record<string, unknown>; page.window ??= { innerWidth: 800, innerHeight: 600, addEventListener() {}, setTimeout: () => 1, clearTimeout() {} }; page.document ??= { addEventListener() {} }; page.matchMedia ??= () => ({ matches: false });
    const World = (await import('../src/World3D')).default as unknown as { prototype: { clear(X: number, Z: number, at: Off, was: Off, dt: number, on: boolean): void } }, wall = [-1.2, 0, 1.2].map((x) => ({ x, z: -1.5, r: 0.7 })), s = { x: 0, y: 0 };
    for (const way of [[0, 1], [1, 0], [0, 0]]) {
      const w = Object.assign(Object.create(World.prototype) as { clear: (typeof World.prototype)['clear'] }, { near: wall, g: { s, canWalk: () => true }, floor: () => 0, hung: 0, barred: 0 }), C = new Coast(), off = { x: 0.01, z: -2.6 }; s.x = s.y = 0;
      for (let t = 0; t < 3; t += 1 / 60) { const dx = way[0] * 0.02, dz = way[1] * 0.02; s.x += dx / 2; s.y += dz / 2; C.step(1 / 60, dx, dz, true, off, (at, was) => w.clear(s.x * 2, s.y * 2, at, was, 1 / 60, true)); }
      expect(Math.hypot(off.x, off.z), `${way}`).toBeLessThan(1.3);
    }
  });
  it('follows where the rules have you, never far off, and stops within a step of it', () => {
    for (const v of [1, 3, 6.4]) for (const dt of [1 / 144, 1 / 60, 1 / 30, 0.1]) {
      const C = new Coast(), off = { x: 0, z: 0 }; let far = 0;
      for (let t = 0; t < 3; t += dt) { const a = Math.floor(t / 0.5) * 2.1; C.step(dt, Math.sin(a) * v * dt, Math.cos(a) * v * dt, true, off, () => {}); far = Math.max(far, Math.hypot(off.x, off.z)); } // (a new way every half second)
      expect(far, `${v} ${dt}`).toBeLessThan(1.9); for (let t = 0; t < 1.2; t += dt) C.step(dt, 0, 0, false, off, () => {});
      expect(C.rolling, `${v} ${dt}`).toBe(0); expect(Math.hypot(off.x, off.z), `${v} ${dt}`).toBeLessThan(1.9);
    }
  });
  it('never drives a drawn body through what it was put clear of', () => {
    const C = new Coast(), off = { x: 0, z: 0 }; let z = 0;
    for (let t = 0; t < 1.5; t += 1 / 60) { const dz = t < 0.8 ? 0.1 : 0; z += dz; C.step(1 / 60, 0, dz, true, off, (at) => { if (z + at.z > 4) at.z = 4 - z; }); expect(z + off.z).toBeLessThanOrEqual(4.0001); }
    expect(Math.abs(C.v.z)).toBeLessThan(0.01);
  });
  it('walks along a shore it pushes at, and stands at one it comes straight to, its feet under it', async () => {
    await loadWalks(); const facing = (x: number, z: number) => Math.atan2(-x, -z), dt = 1 / 60, EDGE = -3, r = (u: number) => Math.round(u * 128) / 128;
    for (const v of [1.5, 3.2]) for (const a of [0, 0.1, 0.3, 0.7]) {
      const p = new Person('you'), C = new Coast(), Y = new Swing(), A = new Along(), P = (b: string) => (p.root.children[0] as THREE.SkinnedMesh).skeleton.bones[BONE[b]].getWorldPosition(new THREE.Vector3()), off = { x: 0, z: 0 }, wx = -Math.sin(a), wz = -Math.cos(a);
      let x = 0, z = 0, yaw = a, stuck = 0, wide = 0, lean = 0;
      for (let t = 0; t < 4.5; t += dt) { // (as World3D.play() and glide() have it)
        const on = t > 0.3, x0 = x, z0 = z; if (on) { x = r(x + wx * v * dt); z = r(z + wz * v * dt); if (z < EDGE) z = z0; } const dx = x - x0, dz = z - z0;
        if (on) A.step(dt, wx, wz, dx, dz); const slid = A.turned && !A.held, to = slid ? facing(A.x, A.z) : a, gx = slid ? A.x : wx, gz = slid ? A.z : wz, l = Math.hypot(gx, gz);
        yaw = Y.to(dt, yaw, to); C.step(dt, dx, dz, on && (stuck < 0.15 || A.held), off, (at, was) => { if (z + at.z < EDGE - 0.5) Object.assign(at, was); }, undefined, z - 1 > EDGE);
        const s = A.held ? 0 : Math.hypot(dx, dz) / dt; stuck = !on || s > 0.05 ? 0 : stuck + dt; const go = on && stuck < 0.15, w = go ? Math.max(C.led, p.walker.on ? 0 : s) : 0;
        p.root.position.set(x + off.x, 0, z + off.z); p.root.rotation.y = yaw;
        p.update(dt, t * 1000, { stride: null, speed: 0, going: { on: go, ahead: () => { const F = C.ahead(SOON, off, gx / l * w, gz / l * w, go), Q = Y.ahead(SOON, yaw, to); return F.map((f, i) => ({ x: x + off.x + f.x, z: z + off.z + f.z, yaw: Q[i] })); } } }); p.landings();
        if (z > EDGE + 0.2) continue;
        p.root.updateMatrixWorld(true); const H = P('pelvis'), feet = [P('footL'), P('footR')]; for (const f of feet) wide = Math.max(wide, Math.abs((f.x - H.x) * Math.cos(yaw) - (f.z - H.z) * Math.sin(yaw)));
        if (t > 3) lean = Math.max(lean, Math.hypot((feet[0].x + feet[1].x) / 2 - H.x, (feet[0].z + feet[1].z) / 2 - H.z));
      }
      p.dispose(); expect(wide, `a leg out sideways at ${v} m/s, ${a}`).toBeLessThan(0.3); expect(lean, `leaning at ${v} m/s, ${a}`).toBeLessThan(0.28); if (a < 0.1) expect(lean).toBeLessThan(0.1); // (it was 0.54 m out, before)
    }
  });
  it('comes round to face a new way without going past it', () => {
    for (const to of [0.5, 1.6, 3.1, -2.4]) { const Y = new Swing(); let yaw = 0; for (let t = 0; t < 1.5; t += 1 / 60) { yaw = Y.to(1 / 60, yaw, to); expect(Math.abs(yaw)).toBeLessThan(Math.abs(to) + 0.01); } expect(yaw).toBeCloseTo(to, 1); }
  });
  it('runs into the way to a job without a jolt, and ends where the job is', () => {
    const from = { x: 0, z: 0, yaw: 0 };
    for (const to of [{ x: 0.4, z: -2.2, yaw: 0.1 }, { x: 0.1, z: -0.3, yaw: 0 }, { x: 1.5, z: 0.6, yaw: -2 }]) for (const going of [{ x: 0, z: -6.4 }, { x: 5, z: 2 }, { x: -3, z: 0 }]) {
      const w = new Way(from, to, null, going), at = (ms: number) => { const p = w.at(ms), o = w.swept(ms); return { x: p.x + o.x, z: p.z + o.z }; }, a = at(0), b = at(5), end = at(w.ms);
      expect(Math.hypot((b.x - a.x) / 0.005 - going.x, (b.z - a.z) / 0.005 - going.z), JSON.stringify({ to, going })).toBeLessThan(0.9); expect(end.x).toBeCloseTo(to.x, 5); expect(end.z).toBeCloseTo(to.z, 5); expect(w.wait).toBeLessThanOrEqual(w.ms);
      for (let t = 0; t < w.ms; t += 10) expect(Math.hypot(w.swept(t).x, w.swept(t).z)).toBeLessThan(0.85);
    }
  });
});
