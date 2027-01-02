/** Cloth: tarps in the wind (./pitched.ts) and the skirt of a coat (./skirt.ts) hang, blow and lie as cloth does, never through what's under them, and always the same way for the same wind. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Game, newGame } from '../../src/sim/game';
import type { Structure } from '../../src/sim/state';
import { begin, lastsFor } from '../src/acts';
import { ACTS } from '../src/acts/index';
import { loadActs } from '../src/acts/late';
import { Camp } from '../src/camp';
import { Cloth, FULL, POLY, drift } from '../src/drape';
import { BONE, BONES } from '../src/figure';
import type { Land } from '../src/land';
import { loadModel } from '../src/models';
import { pace } from '../src/pace';
import type { Textures } from '../src/paint';
import { Person, type PersonState } from '../src/people';
import type { Pitched } from '../src/pitched';
import type { Plants } from '../src/plants';
import type { Skirted } from '../src/skirt';
import { WIND } from '../src/wind';

beforeAll(async () => { vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } }); await loadActs(); await loadModel('survivor'); });
const DT = 1 / 60, inside = <T>(o: unknown) => o as T;

describe('a cloth', () => {
  /** A square metre of tarp on a line. */
  const sheet = (slack = 1) => new Cloth(Array.from({ length: 81 }, (_, i) => [(i % 9) / 8, 2 - Math.floor(i / 9) / 8, 0]).flat(), 8, 8, POLY, (i) => i < 9, slack);
  const blow = (c: Cloth, secs: number, x: number, z: number) => { for (let i = 0; i < secs / DT; i++) { c.stir({ x, y: 0, z }); c.step(DT); } return c; };
  it('hangs still in still air, no longer than it was woven', () => {
    const c = blow(sheet(), 3, 0, 0); let drop = 0, fast = 0; for (let i = 0; i < 81; i++) { drop = Math.max(drop, 2 - c.p[i * 3 + 1]); fast = Math.max(fast, Math.hypot(c.v[i * 3], c.v[i * 3 + 1], c.v[i * 3 + 2])); }
    expect(drop).toBeGreaterThan(0.995); expect(drop).toBeLessThan(1.01); expect(fast).toBeLessThan(0.02);
  });
  it('blows out down the wind, further the harder it blows, and never comes apart', () => {
    const out = [0.5, 1, 2, 9, 25].map((v) => { const c = blow(sheet(), 3, 0, v); let z = 0, far = 0; for (let i = 72; i < 81; i++) z += c.p[i * 3 + 2] / 9; for (let i = 9; i < 81; i++) far = Math.max(far, Math.hypot(...[0, 1, 2].map((k) => c.p[i * 3 + k] - c.p[i * 3 - 27 + k])) * 8); expect(c.sound).toBe(true); expect(far, `in ${v} m/s`).toBeLessThan(1.1); return z; });
    // Hinged along its top, a flat sheet settles where its weight and the wind's push balance: m g sin a = half rho v^2 Cn cos^2 a.
    [0.5, 1].forEach((v, i) => { const a = Math.asin(out[i]); expect(Math.sin(a) * POLY.heavy * 9.81 / (0.5 * 1.2 * v * v * Math.cos(a) ** 2), `at ${v} m/s, as a flat plate's 1.2 or so`).toBeCloseTo(1.15, 0); });
    expect(out[1]).toBeGreaterThan(out[0] + 0.1); expect(out[2]).toBeGreaterThan(out[1] + 0.1); expect(Math.min(out[3], out[4])).toBeGreaterThan(out[2]);
  });
  it('goes the same way each time', () => { expect([...blow(sheet(1.01), 2, 3, 6).p]).toEqual([...blow(sheet(1.01), 2, 3, 6).p]); });
});

describe('a tarp', () => {
  const RIDGE = [1.72, -0.34];
  /** Blown about for some seconds: how far each of its weights was out from its roof or poles on the whole, and how far it swung about that, metres. */
  const watch = (type: Structure['type'], wind: number, more: Partial<Structure> = {}, secs = 6, step = 0, day = 0) => {
    const g = new Game(newGame('camp', 0, [])); g.s.inv = {}; g.s.minute += day * 1440; g.s.structures = [{ id: 900, type, x: Math.floor(g.s.x), y: Math.floor(g.s.y), progress: 9999, built: true, fuel: 0, lastCheck: 0, ...more } as Structure];
    const camp = new Camp(g, { relief: { at: () => 0 }, floor: () => 0 } as unknown as Land, { spots: new Map(), touch() {} } as unknown as Plants, {} as Textures, ''); const had = pace.level; pace.level = step; camp.refresh(true); pace.level = had; expect(camp.tarps.list.length).toBe(1);
    const q = camp.tarps.list[0], C = q.cloth, { rest, face } = inside<{ rest: Float64Array; face: Float64Array }>(q), sum = new Float64Array(C.count), sq = new Float64Array(C.count), me = { x: g.s.x * 2, z: g.s.y * 2 }, was = WIND.blow.value.y; WIND.blow.value.y = wind; let t = 50, n = 0, under = 0, ridge = 1;
    const off = (i: number) => (C.p[i * 3] - rest[i * 3]) * face[i * 3] + (C.p[i * 3 + 1] - rest[i * 3 + 1]) * face[i * 3 + 1] + (C.p[i * 3 + 2] - rest[i * 3 + 2]) * face[i * 3 + 2];
    for (let f = 0; f < (secs + 2) / DT; f++) {
      t += DT; drift(DT, FULL * wind * 0.7); camp.tarps.update(DT, t, me); if (f < 2 / DT) continue; n++;
      // How near it comes to the middle of a lean-to's ridge pole, which is 5 cm thick from there.
      if (type === 'leanto') { const W = q.how.nx + 1, D = q.mesh.geometry.attributes.position; for (let x = 0; x < W; x++) for (let y = 0; y < 5; y++) { const i = q.how.at + y * W + x, j = i + W, [az, ay] = [D.getZ(i) - RIDGE[1], D.getY(i) - RIDGE[0]], [bz, by] = [D.getZ(j) - D.getZ(i), D.getY(j) - D.getY(i)], k = Math.max(0, Math.min(1, -(az * bz + ay * by) / (bz * bz + by * by))); ridge = Math.min(ridge, Math.hypot(az + bz * k, ay + by * k)); } }
      for (let i = 0; i < C.count; i++) { const d = off(i); sum[i] += d; sq[i] += d * d; }
      // And how far a pole's round side is out through what's drawn: each goes from just over the ridge pole to the ground behind, and is 34 mm thick from its middle there and 24 at its foot.
      if (type === 'leanto' && f % 4 === 0) for (const { from, to, over } of q.how.bars) if (!over) { const H = q.how, D = q.mesh.geometry.attributes.position, A = [from[0], 1.74, from[1]], d = [to[0] - A[0], -0.05 - A[1], to[1] - A[2]], l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2; for (let i = H.at + H.nx + 1; i < H.at + 26 * (H.nx + 1); i++) if ((i - H.at) % (H.nx + 1) < H.nx && Math.abs(D.getX(i) - A[0]) < 0.25) for (let s = 0; s < 4; s++) { const u = [D.getX(i) + (D.getX(i + 1) - D.getX(i)) * s / 4 - A[0], D.getY(i) + (D.getY(i + 1) - D.getY(i)) * s / 4 - A[1], D.getZ(i) + (D.getZ(i + 1) - D.getZ(i)) * s / 4 - A[2]], m = (u[0] * d[0] + u[1] * d[1] + u[2] * d[2]) / l; if (m > 0 && m < 0.93) under = Math.max(under, 0.034 - 0.01 * m - Math.hypot(u[0] - d[0] * m, u[1] - d[1] * m, u[2] - d[2] * m)); } }
    }
    WIND.blow.value.y = was; let lo = 0, hi = 0, sway = 0, mean = 0; for (let i = 0; i < C.count; i++) { const m = sum[i] / n; mean += m / C.count; lo = Math.min(lo, m); hi = Math.max(hi, m); sway = Math.max(sway, Math.sqrt(Math.max(0, sq[i] / n - m * m))); }
    camp.dispose(); return { q, lo, hi, sway, under, mean, ridge };
  };
  it('hangs as it was hung in still air, and bellies and flaps in a gale, but never through a pole', () => {
    const calm = watch('leanto', 0), gale = watch('leanto', 1), coarse = watch('leanto', 1, {}, 6, 3), other = watch('leanto', -1, {}, 3); /* (the other way: into its mouth, or onto its back) */ expect(coarse.q.cloth.count).toBeLessThan(gale.q.cloth.count / 3.5); expect(calm.sway).toBeLessThan(0.006); expect(Math.max(calm.hi, -calm.lo)).toBeLessThan(0.07);
    expect(gale.sway).toBeGreaterThan(0.01); expect(gale.sway).toBeLessThan(0.15); expect(Math.max(gale.hi, -gale.lo)).toBeGreaterThan(0.06); expect(Math.max(gale.under, calm.under, coarse.under, other.under), 'a pole through it').toBeLessThan(0.004); expect(Math.min(calm.ridge, gale.ridge, coarse.ridge, other.ridge), 'the ridge pole, eight-sided').toBeGreaterThan(0.046);
  });
  it('lies on the roof it was thrown over, and is lifted off it in a gale, less where it is lashed down', () => {
    const calm = watch('aframe', 0, { tarped: true }), gale = watch('aframe', 1, { tarped: true }), tied = watch('aframe', 1, { tarped: true, lashed: true });
    for (const w of [calm, gale, tied]) expect(w.lo, 'through the roof').toBeGreaterThan(-0.008); expect(calm.hi).toBeLessThan(0.07); expect(calm.sway).toBeLessThan(0.006); expect(gale.hi).toBeGreaterThan(calm.hi + 0.03); expect(gale.mean).toBeGreaterThan(0.05); expect(tied.mean).toBeLessThan(gale.mean * 0.6);
  });
  it('lies still under the snow on a roof, however it blows', () => { const w = watch('aframe', 1, { tarped: true }, 2, 0, 60); expect(Math.max(w.hi, -w.lo)).toBeLessThan(0.006); expect(w.sway).toBeLessThan(0.003); });
  it('writes the cloth into the shape that is drawn, coarse or fine, with nothing left where it was', () => {
    const { q } = watch('leanto', 1, {}, 0), { mesh, how } = q, fine = mesh.geometry.attributes.position.array.slice(how.at * 3, (how.at + (how.nx + 1) * (how.ny + 1)) * 3) as Float32Array;
    expect(fine.length).toBe(q.cloth.p.length); fine.forEach((v, i) => { expect(Math.abs(v - q.cloth.p[i])).toBeLessThan(1e-5); });
    const C = new (q.constructor as new (m: THREE.Mesh, h: Pitched['how'], e: 2) => Pitched)(mesh, how, 2); C.draw(); const P = mesh.geometry.attributes.position.array; let most = 0; fine.forEach((v, i) => { most = Math.max(most, Math.abs(v - P[how.at * 3 + i])); }); expect(C.cloth.count).toBeLessThan(q.cloth.count / 3.5); expect(most, 'between its weights').toBeLessThan(0.05);
  });
});

describe('the skirt of a coat', () => {
  type In = { cloth: Cloth; data: Float32Array; ref: Float64Array; hung: Float64Array; bar: Float64Array; amount: number; skirt: { at: Float64Array; near: Float32Array } };
  const still = { stride: null, speed: 0, ground: () => 0 } as PersonState, skirtOf = (p: Person) => inside<In>(inside<{ body: { skirt: Skirted } }>(p).body.skirt);
  /** How far the furthest of it is from where the joints alone would have it; and how deep any of it is in a leg. */
  /** Where a weight is in the picture: a row has one more at each end. */
  const spot = (i: number) => (i + 1 + 2 * Math.floor(i / 25)) * 4;
  const off = (S: In) => { let m = 0; for (let i = 25; i < 150; i++) { const o = spot(i); m = Math.max(m, Math.hypot(S.data[o], S.data[o + 1], S.data[o + 2])); } return m; };
  const deep = (S: In) => { let m = 0; const B = S.bar, P = S.cloth.p; for (let i = 25; i < 150; i++) for (let j = 0; j < 4; j++) { const o = j * 6, b = [0, 1, 2].map((k) => B[o + 3 + k] - B[o + k]), d = [0, 1, 2].map((k) => P[i * 3 + k] - B[o + k]), q = Math.max(0, Math.min(1, (d[0] * b[0] + d[1] * b[1] + d[2] * b[2]) / (b[0] ** 2 + b[1] ** 2 + b[2] ** 2))); m = Math.max(m, S.skirt.near[i * 5 + j] - 0.006 - Math.hypot(d[0] - b[0] * q, d[1] - b[1] * q, d[2] - b[2] * q)); } return m; };
  let t = 100; const go = (p: Person, secs: number, st: Partial<PersonState> = {}, each?: (i: number) => void) => { for (let i = 0; i < secs / DT; i++) { each?.(i); p.update(DT, (t += DT) * 1000, { ...still, ...st }); } return skirtOf(p); };
  /** Running north at `v` metres a second. */
  const run = (p: Person, secs: number, v: number, st: Partial<PersonState> = {}, each?: () => void) => go(p, secs, { ...st, going: { on: v > 0, ahead: () => [0.2, 0.4, 0.7].map((q) => ({ x: p.root.position.x, z: p.root.position.z - v * q, yaw: 0 })) } }, () => { p.root.position.z -= v * DT; each?.(); });

  it('is where it was cut, for a figure standing as it was made', () => {
    const p = new Person('you'); p.update(DT, 0, still); const S = inside<Skirted>(skirtOf(p)), root = new THREE.Group(), P = BONES.map((b) => b.at.clone()), Q = BONES.map(() => new THREE.Quaternion()), fresh = new (S.constructor as new (...a: unknown[]) => Skirted)(skirtOf(p).skirt, BONES, { pelvis: BONE.pelvis, thigh: [BONE.thighL, BONE.thighR], shin: [BONE.shinL, BONE.shinR], foot: [BONE.footL, BONE.footR] });
    for (let i = 0; i < 60; i++) fresh.update(DT, P, Q, root, {}); expect(off(inside<In>(fresh))).toBeLessThan(0.002); p.dispose();
  });
  it('hangs still indoors, blows in the wind, more so undone, and trails behind you on the run', () => {
    const p = new Person('you'), swing = (st: Partial<PersonState>) => { const S = go(p, 2, st), s = new Float64Array(75), q = new Float64Array(75); let n = 0; go(p, 3, st, () => { n++; for (let i = 0; i < 75; i++) { const d = S.cloth.p[375 + i] - S.hung[375 + i]; s[i] += d; q[i] += d * d; } }); return [Math.max(...s.map((v) => Math.abs(v / n))), Math.max(...q.map((v, i) => Math.sqrt(Math.max(0, v / n - (s[i] / n) ** 2))))]; };
    const wind = { x: -9, y: 0, z: 0 }, room = swing({ air: null }), out = swing({ air: wind }), undone = swing({ air: wind, open: 1 }); expect(room[1]).toBeLessThan(0.012); expect(out[1]).toBeGreaterThan(0.015); expect(out[0]).toBeLessThan(0.16); expect(undone[0]).toBeGreaterThan(out[0]);
    // North is -z: its back hem is further behind you (+z) than it hangs.
    let back = 0, n = 0; run(p, 1.5, 5); const S = run(p, 2, 5, {}, () => { n++; for (let c = 9; c < 16; c++) back += (S0().cloth.p[(125 + c) * 3 + 2] - S0().hung[(125 + c) * 3 + 2]) / 7; }); function S0() { return skirtOf(p); } expect(back / n).toBeGreaterThan(0.01); expect(deep(S)).toBeLessThan(0.03); p.dispose();
  });
  it('is lit the way it hangs', () => {
    const p = new Person('you'), d = begin('moss', ACTS.moss, 1500), S = skirtOf((p.update(DT, 0, still), p)); go(p, 1); for (let ms = 0; ms < lastsFor(d); ms += DT * 1000) go(p, DT, { act: { doing: d, ms } });
    // The way a corner of it faces by the joints, with what the cloth adds, is the way the cloth does: out from you.
    const N = S.cloth.n, flat = inside<{ flat: Float64Array }>(S).flat; for (let i = 25; i < 150; i++) { const D = [0, 1, 2].map((k) => S.data[648 + spot(i) + k] - flat[i * 3 + k] * S.amount + N[i * 3 + k] * S.amount); expect(Math.hypot(...D)).toBeLessThan(0.001); }
    go(p, 2.5); let out = 0; for (let c = 0; c < 24; c++) { const a = c / 24 * Math.PI * 2, i = (75 + c) * 3; out += Math.sin(a) * N[i] + Math.cos(a) * N[i + 2]; } expect(out / 24).toBeGreaterThan(0.8); p.dispose();
  });
  it("is hung afresh, not flung, when you're put somewhere else", () => { const p = new Person('you'); go(p, 1); p.root.position.x += 40; const S = go(p, DT); for (let i = 0; i < 150; i++) expect(Math.abs(S.cloth.p[i * 3] - 40)).toBeLessThan(0.5); expect(off(S)).toBeLessThan(0.02); p.dispose(); });
  it('comes through every job there is: never far into a leg, never torn or thrown inside out, and hanging right again after', () => {
    const p = new Person('you'), dt = 1 / 30, bad: string[] = [], air = { x: -4, y: 0, z: 0 }; for (let i = 0; i < 20; i++) p.update(dt, (t += dt) * 1000, { ...still, air });
    for (const [name, act] of Object.entries(ACTS)) {
      const d = begin(name, act, 1500), S = skirtOf(p); let in_ = 0, far = 0; for (let ms = 0; ms < lastsFor(d); ms += dt * 1000) { p.update(dt, (t += dt) * 1000, { ...still, air, act: { doing: d, ms } }); far = Math.max(far, off(S)); if (S.amount > 0.5) in_ = Math.max(in_, deep(S)); }
      if (in_ > 0.045) bad.push(`${name}: ${(in_ * 100).toFixed(1)} cm into a leg`); if (!(far < 0.42)) bad.push(`${name}: ${(far * 100).toFixed(0)} cm from the joints`);
      // A bit over three seconds to get up and for it to drop.
      const P = S.cloth.p; let low = 1; for (let i = 0; i < 105 && (low > 0.08 || S.hung[1] < 0.9 || S.amount < 1); i++) { p.update(dt, (t += dt) * 1000, { ...still, air }); low = 0; for (let c = 0; c < 25; c++) low = Math.max(low, P[(125 + c) * 3 + 1] - S.hung[(125 + c) * 3 + 1]); } if (low > 0.08 || S.amount < 1) bad.push(`${name}: still ${(low * 100).toFixed(0)} cm up after it`);
    }
    expect(bad).toEqual([]); p.dispose();
  }, 90000);
});
