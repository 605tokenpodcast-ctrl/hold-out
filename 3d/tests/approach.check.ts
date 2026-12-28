/** Walking up to a job (approach.ts): you end up where the tool meets the work, facing it, on ground you can stand on, and get there on your feet. */
import { describe, expect, it } from 'vitest';
import { Way, reach, standFor, type Stance, round } from '../src/approach';

const SPOT = [-0.12, 0.74, -1.12] as const, any = () => true;
/** What's at `spot` from between the feet of somebody standing at `s`, over the map. */
const at = (s: Stance, [x, , z]: readonly [number, number, number]) => { const c = Math.cos(s.yaw), n = Math.sin(s.yaw); return { x: s.x + x * c + z * n, z: s.z + z * c - x * n }; };

describe('walking up to a job', () => {
  it('puts the near side of a trunk just where the blow lands, whatever side you come from and however thick it is', () => {
    for (const r of [0.05, 0.12, 0.2]) for (const toward of [undefined, [-0.95, -0.3] as const]) for (let a = 0; a < 6.28; a += 0.4) {
      const tree = { x: 3, z: -2, r }, to = standFor({ x: 3 + Math.sin(a) * 2, z: -2 + Math.cos(a) * 2, yaw: a * 3 }, tree, reach(SPOT, toward, r), any)!, hit = at(to, SPOT), d = Math.hypot(hit.x - 3, hit.z + 2);
      expect(d, 'on its bark').toBeCloseTo(r, 5); const l = Math.hypot(...(toward ?? [0, -1])), mid = at(to, [SPOT[0] + (toward?.[0] ?? 0) / l * r, 0, SPOT[2] + (toward?.[1] ?? -1) / l * r]); expect(Math.hypot(mid.x - 3, mid.z + 2), 'its middle beyond').toBeLessThan(1e-5);
      expect(Math.hypot(to.x - 3, to.z + 2)).toBeLessThan(1.5);
    }
  });
  it('goes round to where there is room, and stays where it is if there is none', () => {
    const tree = { x: 0, z: 0, r: 0.1 }, you = { x: 0, z: 2, yaw: 0 }, R = reach(SPOT, undefined, 0.1), to = standFor(you, tree, R, (x, z) => !(Math.abs(x) < 0.4 && z > 0 && z < 1.6))!;
    expect(Math.abs(to.x)).toBeGreaterThan(0.4); expect(Math.hypot(to.x, to.z)).toBeCloseTo(R.far, 5); expect(standFor(you, tree, R, () => false)).toBeNull();
  });
  it('is walked, at a walk, and shuffled if it is only a step; and never keeps you long', () => {
    for (const [x, z, walks] of [[0, -3, true], [0.2, -1.2, true], [0, -0.3, false], [0, 1, false], [0, 0, false]] as const) {
      const from = { x: 0, z: 0, yaw: 0 }, w = new Way(from, { x, z, yaw: 0.2 }), was = { x: 0, z: 0 }; expect(w.walked, `${x},${z}`).toBe(walks); expect(w.ms).toBeLessThanOrEqual(1500); expect(w.wait).toBeLessThanOrEqual(w.ms); expect(w.wait).toBeGreaterThanOrEqual(0);
      for (let t = 0; t <= w.ms; t += 1000 / 60) { const p = w.at(t); expect(Math.hypot(p.x - was.x, p.z - was.z) * 60, 'no leaps').toBeLessThan(4.2); expect(Number.isFinite(p.yaw + p.v)).toBe(true); was.x = p.x; was.z = p.z; }
      const end = w.at(w.ms + 1); expect(end).toMatchObject({ x, z, v: 0, yaw: 0.2 });
    }
  });
});

describe('something in the way', () => {
  const all = () => true, a = { x: 0, z: 0 }, b = { x: 0, z: -3 }, fire = { x: 0.1, z: -1.5, r: 0.5 };
  it('is gone round, on the side with less to go, or the other if there is no room there', () => {
    const p = round(a, b, [fire], all) as { x: number; z: number }; expect(p.x).toBeLessThan(-0.6); expect(p.z).toBeCloseTo(-1.5);
    const way = new Way({ ...a, yaw: 0 }, { ...b, yaw: 0 }, p); for (let t = 0; t <= way.ms; t += 40) { const q = way.at(t); expect(Math.hypot(q.x - fire.x, q.z - fire.z)).toBeGreaterThan(fire.r); }
    expect((round(a, b, [fire], (x) => x > 0) as { x: number }).x).toBeGreaterThan(0.9);
  });
  it('keeps you where you are if there is no way round, and what is not in the way is let be', () => {
    expect(round(a, b, [fire], () => false)).toBe('shut'); expect(round(a, b, [{ x: 1, z: -1.5, r: 0.5 }, { x: 0, z: 0.1, r: 0.4 }], all)).toBeNull();
  });
});
